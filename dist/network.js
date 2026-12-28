function randomKey(n){
 return Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('')
}
async function request(payload){
 const sent=Date.now()
 const response=await fetch('/room',{method:'POST',headers:{'Content-Type':'application/json'},
  priority:'high',body:JSON.stringify(payload),signal:AbortSignal.timeout(4000)})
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
// Fetch the public list once before the card textures start downloading.
// A saved seat always uses the normal authenticated recovery path.
let firstDirectory
function primeDirectory(){
 if(document.hidden||sessionStorage.orbitRoom||savedSeat(localStorage.orbitLastSeat)||
    new URLSearchParams(location.search).has('training'))return
 const preview={started:Date.now()}
 firstDirectory=preview
 preview.promise=request({action:'LIST',seatOnly:false}).then(result=>{
  if(Array.isArray(result.rooms))preview.rooms=result.rooms
 }).catch(()=>{}) // A speculative failure must never mark the menu offline.
}
if(document.currentScript)primeDirectory()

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
  // A fresh menu is idle until the first request. Only a saved seat needs recovery.
  this.online=!this.key
  this.clockOffset=0
  this.sequence=0
  this.backoff=1000
 }
 connectEvents(){
  if(!this.state||this.socket||typeof WebSocket==='undefined'||location.protocol!=='https:'||
     Date.now()<(this.retryAt||0))return
  let socket
  try{socket=new WebSocket('wss://'+location.host+'/api/events')}
  catch{this.retryAt=Date.now()+30000;return}
  this.socket=socket
  const fail=()=>{
   if(this.socket!==socket)return
   this.disconnectEvents()
   this.retryAt=Date.now()+this.backoff
   this.backoff=Math.min(30000,this.backoff*2)
   if(this.state)this.schedule(50)
  }
  socket.onclose=socket.onerror=fail
  socket.onopen=()=>{if(this.socket===socket)this.schedule(0)}
  socket.onmessage=event=>{
   if(this.socket!==socket)return
   try{
    const msg=JSON.parse(event.data)
    if(Number.isSafeInteger(msg.changed)){
     if(!msg.changed||msg.changed>this.state.rev){
      this.dirty=true
      if(!this.pending&&!this.busy)this.schedule(0)
     }
     return
    }
    const p=this.pending
    if(!p||msg.id!==p.id||!msg.result)return fail()
    clearTimeout(p.timer)
    this.pending=null
    this.live=true
    this.backoff=1000
    const r=msg.result
    if(Number.isFinite(r.serverTime))r.clockOffset=r.serverTime-Math.round((p.start+Date.now())/2)
    p.resolve(r)
   }catch{fail()}
  }
 }
 disconnectEvents(){
  const socket=this.socket
  this.socket=null
  this.live=false
  this.dirty=false
  if(this.pending){
   clearTimeout(this.pending.timer)
   this.pending.reject(Error('Socket closed'))
   this.pending=null
  }
  socket?.close()
 }
 async sync(payload){
  const socket=this.socket
  if(socket?.readyState!==1||this.pending)return request(payload)
  const id=++this.sequence
  try{
   return await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Socket timeout')),this.live?1200:2200)
    this.pending={id,start:Date.now(),timer,resolve,reject}
    socket.send(JSON.stringify({id,key:payload.key,rev:payload.rev,compact:payload.compact,finished:payload.finished}))
   })
  }catch{
   if(socket===this.socket){
    this.disconnectEvents()
    this.retryAt=Date.now()+2000
   }
   if(payload.key!==this.key)throw Error('Seat changed')
   return request(payload)
  }
 }
 nextCheck(){
  if(!this.state)return
  if(!this.live)return document.hidden?1200:450
  if(['FINISHED','STARTING'].includes(this.state.state))return 450
  const game=this.state.game
  if(game?.until&&game.pausedMs==null){
   return Math.min(2500,Math.max(120,game.until-Date.now()-this.clockOffset+20))
  }
  return 2500
 }
 async send(action,data={}){
  if(this.busy)return
  const enter=action==='CREATE'||action==='JOIN'
  if(enter||data.resumeCode)firstDirectory=null
  if(enter&&!this.key)this.key=randomKey(32)
  const key=this.key
  // Reopening the directory can start another poll before this one resolves.
  const cycle=this.cycle
  const outdated=()=>key!==this.key||(action==='LIST'&&cycle!==this.cycle)
  const payload={action,key,request:randomKey(16),rev:this.state?.rev,...data}
  if(action==='LIST'){
   payload.seatKey=savedSeat(localStorage.orbitLastSeat)
   payload.seatOnly=byId('list').hidden
   const preview=firstDirectory
   if(preview&&!payload.seatOnly&&!payload.seatKey&&!this.state){
    firstDirectory=null
    if(Date.now()-preview.started<(preview.rooms?8000:3500)){
     await preview.promise
     if(outdated()||this.busy)return
     if(preview.rooms){
      showList(preview.rooms)
      if(Date.now()-preview.started<1200)return
     }
    }
   }
  }
  if(action==='SYNC'&&this.state&&this.online&&!data.resumeCode)payload.compact=true
  const settingsVersion=this.state?.settingsVersion
  const silent=['SYNC','LIST'].includes(action)&&!data.resumeCode
  if(!silent){
   this.busy=true
   byId('notice').textContent=''
   controls()
  }
  try{
   let result
   try{
    result=action==='SYNC'&&this.state&&!data.resumeCode?await this.sync(payload):await request(payload)
   }catch(error){
    if(action==='SETTINGS'&&error.rejected&&error.message==='Состав или настройки изменились'){
     const latest=await request({action:'SYNC',key})
     if(latest.settingsVersion!==settingsVersion||latest.state!=='WAITING')throw error
     result=await request({...payload,rev:latest.rev})
    }else{
     if(error.rejected||silent||data.resumeCode)throw error
     result=await request(payload)
    }
   }
   if(outdated())return
   if(result.unchanged){
    if(!this.state||this.state.rev!==result.rev)return
    result={...this.state,serverTime:result.serverTime,clockOffset:result.clockOffset}
   }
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
     if(!payload.seatOnly)showList(result.rooms)
    }
   }else if(result.away){
    this.seatCode=result.code
    this.clear('',{keepSeat:true})
   }else if(result.left){
    const animate=action==='LEAVE'&&!byId('lobby').hidden&&!byId('panel').hidden
    this.clear(result.reason,{animate})
   }else if(!this.state||result.rev>this.state.rev||(recovered&&result.rev===this.state.rev)){
    if(!this.state)this.schedule(450)
    this.state=result
    sessionStorage.orbitRoom=key
    showRoom(result,enter)
   }
  }catch(error){
   if(outdated())return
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
   if(this.state){
    this.connectEvents()
    if(this.dirty&&!this.pending&&!this.busy)this.schedule(0)
    else if(!silent&&this.live)this.schedule(this.nextCheck())
   }
   controls()
  }
 }
 clear(reason,{keepSeat=false,animate=false}={}){
  this.disconnectEvents()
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
  // Clear the seat before send() refreshes controls. Only the visual swap
  // waits for the flight, since an idle main menu may never poll again.
  if(animate)window.lobbyFlight(false,showEntry)
  else showEntry()
 }
 schedule(ms){
  clearTimeout(this.timer)
  this.timer=setTimeout(()=>this.poll(),ms)
 }
 async poll(){
  clearTimeout(this.timer)
  const cycle=this.cycle=(this.cycle||0)+1
  if(window.isFlying?.()){this.schedule(150);return}
  if(this.pending||this.busy){this.schedule(100);return}
  this.dirty=false
  const seated=!!sessionStorage.orbitRoom
  const visible=!byId('list').hidden&&!document.hidden
  const checkSeat=savedSeat(localStorage.orbitLastSeat)||this.resumeCode
  if((!this.online||seated||visible||checkSeat)&&!new URLSearchParams(location.search).has('training'))
   await this.send(seated?'SYNC':'LIST',{finished:this.finished})
  // Preserve foreground cadence. Hidden tabs still renew their seat well before disconnect.
  const delay=this.dirty?0:this.state?this.nextCheck():(visible?1800:3000)
  if(cycle===this.cycle)this.schedule(delay)
 }
}
