const {Rooms}=require('./rooms.cjs')
const key='orbit:rooms:v1'
const compareAndSet=`
 local current=redis.call('GET',KEYS[1]) or ''
 if current~=ARGV[1] then return 0 end
 redis.call('SET',KEYS[1],ARGV[2],'EX',7200)
 return 1`

async function redis(command){
 const url=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL
 const token=process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN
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

async function run(input,command=redis){
 for(let attempt=0;attempt<7;attempt++){
  const raw=await command(['GET',key])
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
  if(await command(['EVAL',compareAndSet,1,key,raw||'',next])===1)return result
  await new Promise(resolve=>setTimeout(resolve,10+Math.random()*35))
 }
 throw Error('Redis contention')
}
module.exports={run}
