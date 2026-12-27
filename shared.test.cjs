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
const {match}=require('./match.test-helper.cjs')
test('two clients, concurrent ready/load, duplicate draw',()=>match((db=>d=>run(d,db))(storage())))
test('expired session returns left',async()=>assert.ok((await run({action:'SYNC',key:hex(32)},storage())).left))
test('storage outage does not create local game',()=>assert.rejects(run({action:'LIST'},async()=>{throw Error('offline')}),/offline/))
if(process.env.ORBIT_LIVE==='1')test('production private room',()=>match(async data=>{
 const r=await fetch('https://orbit-cards-table.vercel.app/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const body=await r.json()
 assert.ok(r.ok,body.error)
 return body
}))
