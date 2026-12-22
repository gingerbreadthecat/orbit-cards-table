const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')
const {run}=require('./shared.cjs')
const hex=n=>randomBytes(n).toString('hex')
function storage(){
 let raw=null
 return async args=>{
  if(args[0]==='GET')return raw
  assert.equal(args[0],'EVAL')
  if((raw||'')!==args[4])return 0
  raw=args[5]
  return 1
 }
}
async function match(send){
 const keys=[hex(32),hex(32)]
 const call=(i,action,extra={})=>send({action,key:keys[i],name:'Test'+i,request:hex(16),...extra})
 const both=(action,extra)=>Promise.all(keys.map((_,i)=>call(i,action,extra)))
 const {code}=await call(0,'CREATE')
 try{
  await call(1,'JOIN',{code})
  await both('READY',{ready:true,settingsVersion:0})
  const {rev}=await call(0,'SYNC')
  const {game}=await call(0,'START',{rev})
  const session=game.id
  await both('LOADED',{session})
  const before=await call(0,'SYNC')
  assert.equal(before.state,'IN_PROGRESS')
  const {turn,move}=before.game
  const draw=()=>call(turn,'MOVE',{session,move,draw:true,request:id})
  const id=hex(16)
  await Promise.all([draw(),draw()])
  const [a,b]=await both('SYNC')
  assert.equal(a.game.move,move+1)
  assert.equal(b.rev,a.rev)
  assert.deepEqual(a.game.counts,b.game.counts)
  assert.notEqual(a.me,b.me)
  assert.ok(!JSON.stringify(a).includes(keys[1]))
  let views=[a,b]
  for(let n=0;n<1000&&views[0].state==='IN_PROGRESS';n++){
   const i=views[0].game.turn
   const g=views[i].game
   const index=g.hand.findIndex(c=>c.legal)
   const data={session,move:g.move,index,color:1,draw:index<0}
   if(g.hand[index]?.v==='swap'&&g.hand.length>1)data.target=1-i
   views[i]=await call(i,'MOVE',data)
   views[1-i]=await call(1-i,'SYNC')
   assert.equal(views[0].rev,views[1].rev)
  }
  assert.equal(views[0].state,'FINISHED')
  assert.equal(views[0].result,views[1].result)
  console.log('Finished',views[0].game.move)
  assert.equal((await call(0,'SYNC',{finished:session})).state,'IN_PROGRESS')
  const next=await call(1,'SYNC',{finished:session})
  assert.equal(next.state,'IN_PROGRESS')
  assert.equal(next.code,code)
  assert.deepEqual(next.game.counts,[8,8])
  assert.notEqual(next.game.id,session)
  assert.equal((await call(0,'SYNC',{finished:session})).game.id,next.game.id)
 }finally{await both('LEAVE')}
}
test('two clients, concurrent ready/load, duplicate draw',()=>match((db=>d=>run(d,db))(storage())))
test('expired session returns left',async()=>assert.ok((await run({action:'SYNC',key:hex(32)},storage())).left))
test('storage outage does not create local game',()=>assert.rejects(run({action:'LIST'},async()=>{throw Error('offline')}),/offline/))
if(process.env.ORBIT_LIVE==='1')test('production private room',()=>match(async data=>{
 const r=await fetch('https://orbit-cards-table.vercel.app/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const body=await r.json()
 assert.ok(r.ok,body.error)
 return body
}))

