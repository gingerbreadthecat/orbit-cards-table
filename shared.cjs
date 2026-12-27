const {Rooms}=require('./rooms.cjs')
const key='orbit:rooms:v1'
const compareAndSet=`
 local current=redis.call('GET',KEYS[1]) or ''
 if current~=ARGV[1] then return 0 end
 redis.call('SET',KEYS[1],ARGV[2],'EX',7200)
 return 1`

async function redis(command,tokenOverride){
 const url=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL
 const token=tokenOverride||process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN
 if(!url||!token)throw Error('Missing Redis configuration')
 const response=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:JSON.stringify(command),signal:AbortSignal.timeout(2200)})
 if(!response.ok)throw Error('Redis HTTP '+response.status)
 const data=await response.json()
 if(data.error||!Object.hasOwn(data,'result'))throw Error('Redis command failed')
 return data.result
}

function restore(raw){
 const state=new Rooms()
 if(!raw)return state
 const {rooms,closed}=JSON.parse(raw)
 state.closed=new Map(closed)
 for(const r of rooms){
  state.rooms.set(r.code,r)
  for(const p of r.players){
   p.requests=new Set(p.requests)
   state.members.set(p.key,{r,p})
  }
 }
 return state
}

function storage(command){
 const mode=process.env.ROOM_STORAGE||'upstash'
 if(!command&&mode==='neon'){
  const {connect,postgres}=require('./postgres.cjs')
  return postgres(connect(),key)
 }
 if(!command&&mode!=='upstash')throw Error('Unknown ROOM_STORAGE')
 command??=redis
 return {
  read:async()=>({payload:await command(['GET',key])}),
  save:async(prev,next)=>await command(['EVAL',compareAndSet,1,key,prev.payload||'',next])===1
 }
}

async function run(input,command){
 if(!command&&process.env.ROOM_STORAGE==='neon'&&process.env.ROOM_LAYOUT==='rooms'){
  return require('./room-store.cjs').roomsStore(require('./postgres.cjs').connect())(input)
 }
 return execute(input,storage(command))
}

async function execute(input,store){
 for(let attempt=0;attempt<7;attempt++){
  const previous=await store.read()
  const raw=previous.payload
  const state=restore(raw)
  state.tick()
  const member=state.members.get(input.key)
  const seen=member?.p.seen
  let result
  if(input.action==='SYNC'&&!member&&!state.closed.has(input.key)&&/^[a-f0-9]{64}$/.test(input.key)){
   result={left:true,reason:'Срок подключения истёк. Войдите в комнату заново.'}
  }else{
   result=state.handle(input)
  }
  // Coalesce heartbeats while keeping the nine-second disconnect threshold.
  if(member&&input.action==='SYNC'&&member.p.seen-seen<2000)member.p.seen=seen
  const next=JSON.stringify({rooms:[...state.rooms.values()],closed:[...state.closed]},(_,v)=>v instanceof Set?[...v]:v)
  if(next===raw||(!raw&&!state.rooms.size))return result
  if(await store.save(previous,next))return result
  await new Promise(resolve=>setTimeout(resolve,10+Math.random()*35))
 }
 throw Error('Room contention')
}
module.exports={run,execute,redis,key,restore}
