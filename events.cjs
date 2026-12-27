const http=require('node:http')
const {WebSocketServer}=require('ws')
const {Client}=require('pg')
const {run}=require('./shared.cjs')

// Membership and game state live in PostgreSQL. Only sockets of this instance are local.
function eventServer(){
 const server=http.createServer((req,res)=>{res.writeHead(426);res.end()})
 const sockets=new WebSocketServer({server,maxPayload:1024,perMessageDeflate:false})
 let feed=null
 function stop(f){
  if(feed!==f)return
  feed=null
  for(const peer of sockets.clients)peer.terminate()
  f.db.end().catch(()=>{})
 }
 function listen(){
  if(feed)return feed
  const db=new Client({connectionString:process.env.DATABASE_URL_UNPOOLED,
   connectionTimeoutMillis:3500,keepAlive:true,keepAliveInitialDelayMillis:5000})
  const f=feed={db,seq:0}
  db.on('error',()=>stop(f))
  db.on('end',()=>stop(f))
  db.on('notification',({payload})=>{
   const [code,rev]=payload.split(':')
   f.seq++
   for(const peer of sockets.clients){
    if(peer.code===code&&peer.readyState===1)peer.send(JSON.stringify({changed:Number(rev)}))
   }
  })
  f.ready=db.connect().then(()=>db.query('LISTEN orbit_changes')).catch(()=>{stop(f);throw Error('listener unavailable')})
  return f
 }
 sockets.on('connection',(peer,req)=>{
  peer.on('error',()=>peer.terminate())
  if(process.env.ROOM_STORAGE!=='neon'||process.env.ROOM_LAYOUT!=='rooms'||
     !process.env.DATABASE_URL_UNPOOLED||process.env.ROOM_EVENTS==='off'||
     (req.headers.origin&&req.headers.origin!=='https://'+req.headers.host)){
   peer.close(1008);return
  }
  let key,busy=false
  let timer=setTimeout(()=>peer.terminate(),5000)
  peer.on('close',()=>{
   clearTimeout(timer)
   if(!sockets.clients.size&&feed)stop(feed)
  })
  peer.on('message',async(raw,binary)=>{
   try{
    if(binary||busy||peer.bufferedAmount>131072)throw Error('invalid frame')
    const m=JSON.parse(raw.toString())
    if(!Number.isSafeInteger(m.id)||typeof m.key!=='string'||!/^[a-f0-9]{64}$/.test(m.key)||
       (key&&key!==m.key))throw Error('invalid identity')
    busy=true
    clearTimeout(timer)
    timer=setTimeout(()=>peer.terminate(),8500)
    key=m.key
    const initial=!peer.code
    const f=listen()
    await f.ready
    if(peer.readyState!==1)return
    const seq=f.seq
    const result=await run({action:'SYNC',key,rev:m.rev,compact:!initial&&m.compact===true,
      finished:typeof m.finished==='string'?m.finished:undefined})
    if(peer.readyState!==1)return
    if(result.me)peer.code=result.code
    peer.send(JSON.stringify({id:m.id,result}))
    if(result.left||result.away)peer.close()
    else if(initial&&seq!==f.seq)peer.send(JSON.stringify({changed:0}))
   }catch{peer.close(1011)}
   finally{busy=false}
  })
 })
 return server
}
module.exports={eventServer}
