const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const {test}=require('node:test')
const {once}=require('node:events')
const {setTimeout:wait}=require('node:timers/promises')
const source=fs.readFileSync('dist/network.js','utf8')
const url=process.env.EVENT_TEST_ORIGIN
const enabled=process.env.ORBIT_NEON_TEST==='1'
async function until(check,timeout=6500){
 const start=Date.now()
 while(!check()){
  if(Date.now()-start>timeout)throw Error('timeout '+check.toString())
  await wait(20)
 }
}
const sample=process.env.ORBIT_SAMPLE==='1'
for(const n of sample?[4]:[2,3,4])test(n+' clients: changes, reconnect, fallback and isolation',{skip:!enabled},async t=>{
 const counters={http:0,opens:0,sync:0,moves:0}
 const clients=[]
 const servers=[]
 let block=false
 const origin=url||'https://localhost'
 if(!url){
  for(let i=0;i<2;i++){
   const server=require('./events.cjs').eventServer()
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   servers.push(server)
  }
 }
 t.after(async()=>{
  for(const client of clients.reverse()){
   if(client.state)await client.send('LEAVE')
   client.disconnectEvents()
   clearTimeout(client.timer)
  }
  for(const server of servers)server.close()
 })
 for(let i=0;i<n;i++){
  const ctx={sessionStorage:{},localStorage:{setItem(k,v){this[k]=v},getItem(k){return this[k]},removeItem(k){delete this[k]}},
   document:{hidden:false},window:{},location:new URL(origin),crypto,URLSearchParams,AbortSignal,
   controls(){},showEntry(){},showRoom(){},showList(){},byId:()=>({hidden:true}),
   clearTimeout,setTimeout,
   WebSocket:class extends require('ws'){
    constructor(endpoint){
     if(block)throw Error('test outage')
     super(url?endpoint:'ws://127.0.0.1:'+servers[i%2].address().port+'/api/events',url?{origin}:undefined)
     counters.opens++
    }
   },
   async fetch(path,opts){
    counters.http++
    if(JSON.parse(opts.body).action==='SYNC')counters.sync++
    const action=JSON.parse(opts.body).action
    if(action==='MOVE')counters.moves++
    if(url){
     try{
      const response=await fetch(new URL(path,origin),opts)
      if(!response.ok)console.log('HTTP status',action,response.status)
      return response
     }catch(e){console.log('transport',action,e.name,e.cause?.code);throw e}
    }
    let data
    await require('./api/room.js')({method:'POST',headers:{'content-type':'application/json'},body:JSON.parse(opts.body)},
      {setHeader(){},status(s){throw Error('status '+s)},json(v){data=v}})
    return {status:200,json:async()=>data}
   }}
  const c=vm.runInNewContext(source+'\nnew Connection()',ctx)
  clients.push(c)
  await c.send(i?'JOIN':'CREATE',{code:clients[0].state?.code,name:'Events'+i})
  assert.ok(c.state,'create/join')
 }
 const all=fn=>clients.every(fn)
 const host=clients[0]
 await until(()=>all(c=>c.live&&c.state.players.length===n),10000)
 for(const c of clients)await c.send('READY',{ready:true,settingsVersion:0})
 await until(()=>all(c=>c.state.players.every(p=>p.ready)))
 await host.send('START')
 await until(()=>all(c=>c.state.state==='STARTING'))
 const session=host.state.game.id
 for(const c of clients)await c.send('LOADED',{session})
 await until(()=>all(c=>c.state.state==='IN_PROGRESS'))
 console.log('before moves',counters)
 const before=counters.http
 const delays=[]
 const moves=sample?12:6
 for(let j=0;j<moves;j++){
  if(sample)await wait(9700)
  const {move,turn}=host.state.game
  const actor=clients.find(c=>c.state.me===c.state.players[turn].id)
  await actor.send('MOVE',{session,move,draw:true})
  const start=Date.now()
  await until(()=>all(c=>c.state.game.move===move+1))
  delays.push(Date.now()-start)
  assert.ok(all(c=>c.state.rev===host.state.rev))
  assert.ok(all(c=>!clients.some(other=>other!==c&&JSON.stringify(c.state).includes(other.key))))
 }
 await wait(3100)
 console.log('RESULT',n,counters,'httpDuringMoves',counters.http-before,'deliveryMs',delays)
 assert.equal(counters.http-before,moves)
 if(sample)return
 block=true
 host.socket.close()
 await until(()=>!host.live)
 const other=clients[1]
 await other.send('AWAY',{session})
 await until(()=>host.state.players.some(p=>!p.online))
 block=false
 host.retryAt=0
 await other.resume(other.resumeCode)
 await until(()=>all(c=>c.live&&c.state.players.every(p=>p.online)),10000)
 assert.ok(counters.sync>0)
})
