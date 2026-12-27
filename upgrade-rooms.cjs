// Run once against a migrated Neon database before routing traffic to ROOM_LAYOUT=rooms.
const {Client}=require('pg')
const {key,restore}=require('./shared.cjs')
const {encode}=require('./room-store.cjs')
async function upgrade(db){
 await db.query('begin')
 try{
  await db.query('lock table orbit_snapshots,orbit_rooms,orbit_seats in access exclusive mode')
  const {rows:[done]}=await db.query("select 1 from pg_constraint where conrelid='orbit_snapshots'::regclass and conname='orbit_v1_frozen'")
  if(done){await db.query('rollback');return 'already converted'}
  const {rows:[other]}=await db.query("select 1 from orbit_seats where space='live' union all select 1 from orbit_rooms where space='live' limit 1")
  if(other)throw Error('Target is not empty')
  const {rows:[old]}=await db.query('select payload,expires from orbit_snapshots where id=$1 and expires>now()',[key])
  const state=restore(old?.payload)
  const now=Date.now()
  if([...state.rooms.values()].some(r=>r.players.some(p=>now-p.seen<300000)))throw Error('Recent players, defer switch')
  for(const r of state.rooms.values()){
   const data=encode(state,r)
   data.closed={}
   const {rows:[saved]}=await db.query("select orbit_save('live',$1,null,$2,$3) ok",[r.code,JSON.stringify(data),now])
   if(!saved.ok)throw Error('Room conflict')
  }
  if(old)await db.query("update orbit_rooms set expires=$1 where space='live'",[old.expires])
  for(const [token,item] of state.closed){
   if(now-item.time<=3600000)await db.query("insert into orbit_seats(space,token,seen,online,timeout_ms,closed) values('live',$1,$2,false,0,$3)",[token,item.time,JSON.stringify(item)])
  }
  const {rows:[counts]}=await db.query("select count(*)::int as seats from orbit_seats where space='live' and code is not null")
  if(counts.seats!==state.members.size)throw Error('Seat count mismatch')
  // Keep the original payload for recovery. Old deployments must never write a divergent snapshot.
  await db.query('update orbit_snapshots set expires=now() where id=$1',[key])
  await db.query("alter table orbit_snapshots add constraint orbit_v1_frozen check(id<>'orbit:rooms:v1') not valid")
  await db.query('commit')
  return {rooms:state.rooms.size,seats:counts.seats}
 }catch(e){await db.query('rollback');throw e}
}
module.exports={upgrade}
if(require.main===module){
 const db=new Client({connectionString:process.env.DATABASE_URL_UNPOOLED})
 db.connect().then(()=>upgrade(db)).then(console.log).catch(e=>{
  console.error(e.code||e.message.slice(0,55))
  process.exitCode=1
 }).finally(()=>db.end())
}
