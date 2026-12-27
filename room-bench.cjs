const {neonConfig}=require('@neondatabase/serverless')
const {randomBytes}=require('node:crypto')
const {connect,postgres}=require('./postgres.cjs')
const {execute}=require('./shared.cjs')
const {roomsStore}=require('./room-store.cjs')
const {sql}=require('drizzle-orm')
const hex=n=>randomBytes(n).toString('hex')
const ns='bench:'+hex(12)
let bytes=0,queries=0
neonConfig.fetchFunction=async(...args)=>{
 const r=await fetch(...args)
 bytes+=(await r.clone().arrayBuffer()).byteLength
 queries++
 return r
}
async function bench(db,modern,n){
 const send=modern?roomsStore(db,ns):d=>execute(d,postgres(db,ns))
 const keys=Array.from({length:n},()=>hex(32))
 const stats={}
 async function call(i,action,extra={},kind='setup'){
  const t=performance.now(),b=bytes,q=queries
  const result=await send({action,key:keys[i],name:'P'+i,request:hex(16),...extra})
  const s=stats[kind]??={bytes:0,queries:0,times:[]}
  s.bytes+=bytes-b;s.queries+=queries-q;s.times.push(performance.now()-t)
  return result
 }
 async function all(action,extra){
  const out=[]
  for(let i=0;i<n;i++)out.push(await call(i,action,extra))
  return out
 }
 const {code}=await call(0,'CREATE')
 for(let i=1;i<n;i++)await call(i,'JOIN',{code})
 await all('READY',{ready:true,settingsVersion:0})
 const {rev}=await call(0,'SYNC')
 const session=(await call(0,'START',{rev})).game.id
 await all('LOADED',{session})
 const views=await all('SYNC')
 for(let round=0;round<6;round++){
  for(let j=0;j<2;j++)for(let i=0;i<n;i++){
   const v=await call(i,'SYNC',{compact:true,rev:views[i].rev},'idle')
   if(modern&&!v.unchanged)throw Error('cache miss')
  }
  const i=views.findIndex(x=>x.me===x.players[x.game.turn].id)
  views[i]=await call(i,'MOVE',{session,move:views[i].game.move,draw:true},'move')
  for(let k=0;k<n;k++)if(k!==i)views[k]=await call(k,'SYNC',{compact:true,rev:views[k].rev},'changed')
 }
 for(const [kind,s] of Object.entries(stats)){
  const ts=s.times.sort((a,b)=>a-b),len=ts.length
  console.log('BENCH',modern?'new':'old',n,kind,len,Math.round(s.bytes/len),s.queries,Math.round(ts[Math.floor(len/2)]),Math.round(ts[Math.floor(len*.95)]))
 }
}
;(async()=>{
 const db=connect()
 try{
  for(const modern of [false,true])await bench(db,modern,4)
 }finally{
  await db.execute(sql`delete from orbit_rooms where space=${ns}`)
  await db.execute(sql`delete from orbit_seats where space=${ns}`)
  await db.execute(sql`delete from orbit_snapshots where id=${ns}`)
 }
})().catch(e=>{console.error(e.name,e.message.slice(0,55));process.exitCode=1})
