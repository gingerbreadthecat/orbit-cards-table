const assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')
const hex=n=>randomBytes(n).toString('hex')
const {match}=require('./match.test-helper.cjs')
const {roomsStore}=require('./room-store.cjs')
const {sql}=require('drizzle-orm')
async function checkRooms(t,db,prefix){
 const ns=prefix+'v2'
 const send=roomsStore(db,ns)
 t.after(async()=>{
  await db.execute(sql`delete from orbit_rooms where space=${ns}`)
  await db.execute(sql`delete from orbit_seats where space=${ns}`)
 })
 await t.test('independent rooms full match',()=>match(send))
 await t.test('compact sync, stale revision, closed seats and concurrent membership',async()=>{
  const keys=[hex(32),hex(32),hex(32)]
  const call=(i,action,extra={})=>send({action,key:keys[i],name:'P'+i,request:hex(16),...extra})
  const [a,b]=await Promise.all([call(0,'CREATE'),call(1,'CREATE')])
  const [x,y]=await Promise.allSettled([call(2,'JOIN',{code:a.code}),call(2,'JOIN',{code:b.code})])
  assert.equal([x,y].filter(r=>r.status==='fulfilled').length,1)
  const host=x.status==='fulfilled'?0:1
  const v=await call(host,'SYNC',{compact:true,rev:1})
  assert.equal(v.players.length,2)
  assert.ok((await call(host,'SYNC',{compact:true,rev:v.rev})).unchanged)
  assert.equal((await call(host,'SYNC',{rev:v.rev})).code,v.code)
  await call(host,'SETTINGS',{rev:v.rev,settings:{...v.settings,public:true}})
  const list=await send({action:'LIST'})
  assert.equal(list.rooms.length,1)
  assert.equal(list.rooms[0].code,v.code)
  assert.ok(!JSON.stringify(list).includes(keys[2]))
  await db.execute(sql`update orbit_seats set seen=seen-11000 where space=${ns} and token=${keys[2]}`)
  assert.equal((await send({action:'LIST',seatKey:keys[2]})).resumeCode,v.code)
  assert.equal((await call(2,'SYNC',{resumeCode:v.code})).event,'PLAYER_RECONNECTED')
  await call(2,'LEAVE')
  assert.ok((await call(2,'SYNC')).left)
  await call(0,'LEAVE')
  await call(1,'LEAVE')
 })
 for(const n of [2,3,4])await t.test('compact '+n+' players',async()=>{
  const keys=Array.from({length:n},()=>hex(32))
  const call=(i,action,data={})=>send({action,key:keys[i],name:'P'+i,request:hex(16),...data})
  const all=(action,data)=>Promise.all(keys.map((_,i)=>call(i,action,data)))
  const {code}=await call(0,'CREATE')
  await Promise.all(keys.slice(1).map((_,i)=>call(i+1,'JOIN',{code})))
  await all('READY',{ready:true,settingsVersion:0})
  const {rev}=await call(0,'SYNC')
  const session=(await call(0,'START',{rev})).game.id
  await all('LOADED',{session})
  const views=await all('SYNC')
  const v=views[0]
  assert.ok((await all('SYNC',{rev:v.rev,compact:true})).every(x=>x.unchanged))
  await call(1,'AWAY',{session})
  assert.ok((await call(1,'SYNC',{compact:true,rev:v.rev})).away)
  await call(1,'SYNC',{resumeCode:code})
  const i=views.findIndex(x=>x.me===v.players[v.game.turn].id)
  const move={session,move:v.game.move,draw:true,request:hex(16)}
  await Promise.all([call(i,'MOVE',move),call(i,'MOVE',move)])
  const after=await all('SYNC',{compact:true,rev:v.rev})
  assert.ok(after.every(x=>x.game.move===v.game.move+1&&x.rev===after[0].rev))
  await all('LEAVE')
 })
}
module.exports=checkRooms
