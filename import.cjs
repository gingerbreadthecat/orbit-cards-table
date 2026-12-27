const {redis,key,restore}=require('./shared.cjs')
const {postgres,connect}=require('./postgres.cjs')

// Run only with writers stopped. Never issue a mutating Redis command.
async function transfer(source,target,apply=false){
 const get=()=>source(['GET',key])
 const raw=await get()
 if(raw===null){
  if((await target.read()).payload!==null||await get()!==null)throw Error('Source or target mismatch')
  return 'empty'
 }
 const {rooms,closed}=JSON.parse(raw)
 if(!Array.isArray(rooms)||!Array.isArray(closed))throw Error('Invalid snapshot')
 const state=restore(raw)
 if(state.rooms.size!==rooms.length||state.closed.size!==closed.length||
    state.members.size!==rooms.reduce((n,r)=>n+r.players.length,0))throw Error('Duplicate identifiers')
 const start=Date.now()
 const ttl=await source(['PTTL',key])
 if(!Number.isSafeInteger(ttl)||ttl<5000||await get()!==raw)throw Error('Source changing or expiring')
 const expires=new Date(start+ttl)
 const prev=await target.read()
 if(prev.payload!==null&&prev.payload!==raw)throw Error('Target differs')
 if(!apply)return 'validated'
 if(prev.payload===null)await target.save(prev,raw,expires)
 const copy=await target.read()
 if(copy.payload!==raw||await get()!==raw||Math.abs(copy.expires-expires)>2000)
  throw Error('Verification failed')
 return 'verified'
}
module.exports={transfer}
if(require.main===module){
 const source=args=>redis(args,process.env.KV_REST_API_READ_ONLY_TOKEN)
 Promise.resolve().then(()=>transfer(source,postgres(connect(),key),process.argv.includes('--apply')))
 .then(console.log).catch(e=>{
  console.error('Import stopped. Do not switch storage.',e.name)
  process.exitCode=1
 })
}
