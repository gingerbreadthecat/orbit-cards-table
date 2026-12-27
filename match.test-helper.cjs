const assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')

const hex=n=>randomBytes(n).toString('hex')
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
module.exports={match}
