const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')
const {PGlite}=require('@electric-sql/pglite')
const {drizzle}=require('drizzle-orm/pglite')
const {migrate}=require('drizzle-orm/pglite/migrator')
const {postgres}=require('./postgres.cjs')
const {execute}=require('./shared.cjs')
const {transfer}=require('./import.cjs')
const {match}=require('./match.test-helper.cjs')
const hex=n=>randomBytes(n).toString('hex')

test('PostgreSQL storage',async t=>{
 let db
 let prefix=''
 if(process.env.ORBIT_NEON_TEST==='1'){
  db=require('./postgres.cjs').connect()
  prefix='test:'+hex(16)+':'
  const {snapshots}=require('./schema.js')
  const {like}=require('drizzle-orm')
  t.after(async()=>{await db.delete(snapshots).where(like(snapshots.id,prefix+'%'))})
 }else{
 const client=new PGlite()
 t.after(()=>client.close())
 db=drizzle(client)
 await migrate(db,{migrationsFolder:'./drizzle'})
 }
 await t.test('room storage',child=>require('./room-checks.cjs')(child,db,prefix))
 const store=id=>postgres(db,prefix+id)
 await t.test('full match and result across independent reads',()=>match(d=>execute(d,store('match'))))
 for(const n of [2,3,4])await t.test(n+' players reconnect',async()=>{
  const keys=Array.from({length:n},()=>hex(32))
  const call=(i,action,data={})=>execute({action,key:keys[i],name:'P'+i,request:hex(16),...data},store('room'+n))
  const all=(action,data)=>Promise.all(keys.map((_,i)=>call(i,action,data)))
  const {code}=await call(0,'CREATE')
  await Promise.all(keys.slice(1).map((_,i)=>call(i+1,'JOIN',{code})))
  await all('READY',{ready:true,settingsVersion:0})
  const {rev}=await call(0,'SYNC')
  const session=(await call(0,'START',{rev})).game.id
  await all('LOADED',{session})
  const views=await all('SYNC')
  const {turn,move}=views[0].game
  await call(views.findIndex(v=>v.me===v.players[turn].id),'MOVE',{session,move,draw:true})
  await call(1,'AWAY',{session})
  assert.ok((await call(1,'SYNC')).away)
  await call(1,'SYNC',{resumeCode:code})
  const after=await all('SYNC')
  for(const v of after){
   assert.equal(v.players.length,n)
   assert.ok(v.players.every(p=>p.online))
   assert.equal(v.game.id,session)
   assert.equal(v.game.move,move+1)
   assert.equal(v.rev,after[0].rev)
  }
 })
 await t.test('import, conflict and expiry',async()=>{
  const target=store('copy')
  let raw=(await store('room4').read()).payload
  const source=async ([cmd])=>cmd==='GET'?raw:60000
  assert.equal(await transfer(source,target),'validated')
  assert.equal((await target.read()).payload,null)
  await transfer(source,target,true)
  const copy=await target.read()
  assert.equal(copy.payload,raw)
  await transfer(source,target,true)
  assert.equal((await target.read()).version,copy.version)
  raw='{"rooms":[],"closed":[]}'
  await assert.rejects(transfer(source,target,true),/differs/)
  assert.ok(await target.save(copy,raw,new Date(0)))
  assert.equal((await target.read()).payload,null)
  assert.ok(await target.save({},raw))
  assert.equal(await target.save(copy,raw),false)
 })
})
