const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
test('client poll, cache hit and reconnect through real handler',{skip:process.env.ORBIT_NEON_TEST!=='1'},async()=>{
 const api=require('./api/room.js')
 const list={hidden:true}
 let ms,net,requests=0,compact=0,offline=false
 const ctx={sessionStorage:{},localStorage:{setItem(k,v){this[k]=v},getItem(k){return this[k]},removeItem(k){delete this[k]}},
  document:{hidden:false},window:{},location:{search:''},crypto,URLSearchParams,AbortSignal,
  controls(){},showEntry(){},showRoom(){},showList(){},byId:()=>list,
  clearTimeout(){},setTimeout(fn,delay){ms=delay},
  async fetch(url,{body}){
   if(offline)throw Error('offline')
   requests++
   let data
   await api({method:'POST',headers:{'content-type':'application/json'},body:JSON.parse(body)},
    {setHeader(){},status(s){throw Error('status '+s)},json(v){data=v}})
   if(data.unchanged)compact++
   return {status:200,json:async()=>data}
  }}
 net=vm.runInNewContext(fs.readFileSync('dist/network.js','utf8')+'\nnew Connection()',ctx)
 await net.poll()
 assert.equal(requests,0)
 list.hidden=false
 await net.poll()
 assert.equal(requests,1)
 await net.send('CREATE',{name:'ClientTest'})
 assert.ok(net.state)
 try{
  const prev=net.state
  await net.poll()
  assert.equal(net.state,prev)
  assert.equal(compact,1)
  assert.equal(ms,450)
  ctx.document.hidden=true
  await net.poll()
  assert.equal(ms,1200)
  offline=true
  await net.poll()
  assert.equal(net.online,false)
  offline=false
  await net.poll()
  assert.equal(net.online,true)
  assert.equal(net.state.code,prev.code)
  assert.equal(compact,2)
 }finally{
  await net.send('LEAVE')
 }
})

test('fresh menu is usable and retries a failed list after it closes',async()=>{
 const list={hidden:true}
 let offline=true,requests=0
 const ctx={sessionStorage:{},localStorage:{},document:{hidden:false},window:{},location:{search:''},
  crypto,URLSearchParams,AbortSignal,controls(){},byId:()=>list,clearTimeout(){},setTimeout(){},
  async fetch(){
   requests++
   if(offline)throw Error('offline')
   return {status:200,json:async()=>({rooms:[]})}
  }}
 const net=vm.runInNewContext(fs.readFileSync('dist/network.js','utf8')+'\nnew Connection()',ctx)
 await net.poll()
 assert.equal(net.online,true)
 assert.equal(requests,0)
 list.hidden=false
 await net.poll()
 assert.equal(net.online,false)
 list.hidden=true
 offline=false
 await net.poll()
 assert.equal(net.online,true)
 await net.poll()
 assert.equal(requests,2)
})
