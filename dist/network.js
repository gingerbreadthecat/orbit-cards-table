function randomKey(n){
 return Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('')
}
async function request(payload){
 const sent=Date.now()
 const response=await fetch('/room',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(payload),signal:AbortSignal.timeout(4000)})
 if(response.status>=500||response.status===429)throw Error('Offline')
 const result=await response.json()
 if(result.error)throw Object.assign(new Error(result.error),{rejected:true})
 if(Number.isFinite(result.serverTime))result.clockOffset=result.serverTime-Math.round((sent+Date.now())/2)
 return result
}
// Keep the seat credential local to this browser, never in the public list.
function savedSeat(code){
 if(!/^[0-9]{6}$/.test(code))return null
 const id='orbit.seat.'+code
 const [key,expires]=(localStorage.getItem(id)||'').split(':')
 if(Number(expires)>Date.now()&&/^[a-f0-9]{64}$/.test(key))return key
 localStorage.removeItem(id)
 return null
}
class Connection{
 async resume(code){
  const key=savedSeat(code)
  if(!key||code!==this.resumeCode||key!==this.resumeKey||this.busy||this.state)return
  this.key=key
  this.seatCode=code
  controls()
  await this.send('SYNC',{resumeCode:code})
 }
 constructor(){
  this.key=sessionStorage.orbitRoom
  this.state=null
  this.busy=false
  this.online=false
  this.clockOffset=0
 }
 async send(action,data={}){
  if(this.busy)return
  const enter=action==='CREATE'||action==='JOIN'
  if(enter&&!this.key)this.key=randomKey(32)
  const key=this.key
  const payload={action,key,request:randomKey(16),rev:this.state?.rev,...data}
  if(action==='LIST')payload.seatKey=savedSeat(localStorage.orbitLastSeat)
  const settingsVersion=this.state?.settingsVersion
  const silent=['SYNC','LIST'].includes(action)&&!data.resumeCode
  if(!silent){
   this.busy=true
   byId('notice').textContent=''
   controls()
  }
  try{
   let result
   try{result=await request(payload)}catch(error){
    if(action==='SETTINGS'&&error.rejected&&error.message==='Состав или настройки изменились'){
     const latest=await request({action:'SYNC',key})
     if(latest.settingsVersion!==settingsVersion||latest.state!=='WAITING')throw error
     result=await request({...payload,rev:latest.rev})
    }else{
     if(error.rejected||silent||data.resumeCode)throw error
     result=await request(payload)
    }
   }
   if(key!==this.key)return
   const recovered=!this.online
   this.online=true
   if(Number.isFinite(result.clockOffset)&&(!this.state||result.rev>=this.state.rev)){
    // Smooth round-trip jitter, but accept a device clock change immediately.
    const delta=result.clockOffset-this.clockOffset
    this.clockOffset=!this.state||Math.abs(delta)>2000?result.clockOffset:this.clockOffset+Math.round(delta/5)
   }
   if(result.me&&result.code){
    this.seatCode=result.code
    const id='orbit.seat.'+result.code
    const ttl=result.game&&result.state!=='STARTING'?300000:45000
    if(!this.savedAt||Date.now()-this.savedAt>2000||this.seatTTL!==ttl){
     localStorage.orbitLastSeat=result.code
     localStorage.setItem(id,key+':'+(Date.now()+ttl))
     this.savedAt=Date.now()
     this.seatTTL=ttl
    }
   }
   if(result.rooms){
    if(!this.state){
     this.resumeCode=result.resumeCode
     this.resumeKey=payload.seatKey
     showList(result.rooms)
    }
   }else if(result.away){
    this.seatCode=result.code
    this.clear('',true)
   }else if(result.left){
    if(action==='LEAVE'&&!byId('lobby').hidden&&!byId('panel').hidden)window.lobbyFlight(false,()=>this.clear())
    else this.clear(result.reason)
   }else if(!this.state||result.rev>this.state.rev||(recovered&&result.rev===this.state.rev)){
    this.state=result
    sessionStorage.orbitRoom=key
    showRoom(result,enter)
   }
  }catch(error){
   if(key!==this.key)return
   if(error.rejected){
    this.online=true
    if(data.resumeCode){this.key=null;this.resumeCode=null;byId('notice').textContent=error.message}
    else if(!this.state&&action==='SYNC')this.clear(error.message)
    else byId('notice').textContent=error.message
   }else{
    this.online=false
    if(data.resumeCode)this.key=null
    if(enter)sessionStorage.orbitRoom=key
   }
  }finally{
   if(!silent)this.busy=false
   controls()
  }
 }
 clear(reason,keepSeat=false){
  const code=this.seatCode||this.state?.code
  if(keepSeat){
   this.resumeKey=this.key
   this.resumeCode=code
   localStorage.orbitLastSeat=code
   localStorage.setItem('orbit.seat.'+code,this.key+':'+(Date.now()+300000))
  }else{
   if(code&&savedSeat(code)===this.key)localStorage.removeItem('orbit.seat.'+code)
   this.resumeKey=this.resumeCode=null
  }
  this.seatCode=null
  this.savedAt=0
  this.finished=null
  this.key=null
  delete sessionStorage.orbitRoom
  this.state=null
  byId('notice').textContent=reason||''
  showEntry()
 }
 async poll(){
  if(window.isFlying?.()){setTimeout(()=>this.poll(),150);return}
  if(!new URLSearchParams(location.search).has('training'))await this.send(sessionStorage.orbitRoom?'SYNC':'LIST',{finished:this.finished})
  setTimeout(()=>this.poll(),this.state?450:1800)
 }
}
