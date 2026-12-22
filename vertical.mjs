import {chromium} from 'playwright-core'
import server from './server.cjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const mode=process.argv[2]||'all'
const srv=server();srv.listen(0,'127.0.0.1')
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--enable-unsafe-swiftshader']})
try{
const p=await browser.newPage({viewport:{width:900,height:960}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
const url='http://127.0.0.1:'+srv.address().port
await p.goto(url+'/index.html',{waitUntil:'domcontentloaded'})
if(mode==='atlas'||mode==='sight'){
if(mode==='sight')await p.setViewportSize({width:1800,height:1440})
const cards=mode==='sight'?await p.evaluate(()=>sightFaces):JSON.parse(fs.readFileSync('dist/wall.js','utf8').match(/const cards=(\[.*\])/)[1].replaceAll("'",'"'))
await p.evaluate(cards=>{
document.body.replaceChildren();document.head.append(Object.assign(document.createElement('style'),{textContent:'body,html{background:transparent!important}'}))
document.body.style.cssText='display:grid;grid-template-columns:repeat(auto-fill,180px);background:transparent'
document.documentElement.style.background='transparent'
for(const code of cards){const el=document.createElement('div');face(el,{c:+code[0],v:code.slice(1)});el.style.cssText+=';position:relative;width:180px;height:240px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border-width:6px;transform:none';document.body.append(el)}
},cards)
await p.waitForTimeout(500)
await p.screenshot({path:mode==='sight'?'dist/sight-atlas.png':'dist/wall-atlas.png',omitBackground:true})
}else{
if(['hands','all'].includes(mode)){
 for(const path of ['/index.html','/game.html?test=1']){
 await p.goto(url+path,{waitUntil:'domcontentloaded'})
 await p.evaluate(async()=>{
 await sightAtlas.decode()
 const panel=document.createElement('div')
 panel.style.cssText='position:fixed;inset:0;background:#303662;z-index:9999;display:grid;grid-template-columns:repeat(3,300px);align-content:start'
 document.body.append(panel)
 for(const values of [['2','7','4'],['eye','+4','shield'],['comet','ufo','⇄']]){
 for(const side of ['west','north','east']){
 const cards=values.map(v=>({v,c:({2:0,7:1,4:2,comet:0,ufo:1,'⇄':3})[v]??4}))
 const fan=opponentFan(side,6,cards)
 if(fan.outline.length!==6)throw Error('wrong count')
 const canvas=fan.querySelector('canvas')
 canvas.style.cssText='width:290px;height:auto;align-self:center'
 panel.append(canvas)
 }}
 })
 await p.screenshot({path:'E:/WWW/eye-verified.png'})
 }
 console.log('Hands OK')
 await p.goto(url+'/index.html',{waitUntil:'domcontentloaded'})
}
if(['measure','all'].includes(mode)){
await p.setViewportSize({width:390,height:740})
await p.waitForSelector('#wall canvas',{timeout:6000})
await p.waitForTimeout(600);await p.evaluate(()=>window.initialWall=document.querySelector('#wall canvas'))
for(const id of ['#training','#practiceBack','#online','#backHome']){
await p.evaluate(()=>{const samples=window.framesMs=[];let last=performance.now();document.addEventListener('pointerdown',()=>{last=performance.now();requestAnimationFrame(function tick(t){samples.push(t-last);last=t;if(samples.length<100)requestAnimationFrame(tick)})},{once:true})});const box=await p.locator(id).boundingBox()
await p.evaluate(id=>{
window.ys=[]
const el=document.querySelector(id==='#online'?'#panel':id==='#training'?'.practice-card':'nav.launch')
const start=performance.now()
requestAnimationFrame(function sample(t){
 const r=el.getBoundingClientRect()
 if(t-start>610&&r.width)ys.push(r.y+r.height/2)
 if(t-start<1900)requestAnimationFrame(sample)
})
},id)
await p.mouse.click(box.x+(id==='#backHome'?46:box.width/2),box.y+box.height/2)
await p.waitForURL(id==='#online'?'**/room.html':id==='#training'?'**/index.html?training=1':'**/index.html',{timeout:3000})
const result=await p.evaluate(async()=>{
const frames=[];let last=performance.now(),start=last
while(last-start<1950){const t=await new Promise(requestAnimationFrame);frames.push(t-last);last=t}
return [initialWall===document.querySelector('#wall canvas'),Math.round(frames.length*1000/(last-start)),Math.round(Math.max(...framesMs)),framesMs.findIndex(v=>v>80)]
})
console.log('vertical range',await p.evaluate(()=>Math.max(...ys)-Math.min(...ys)));console.log(id,'same canvas, fps, max ms',result);assert(result[0])
await p.waitForFunction(()=>!window.isFlying()&&document.querySelector('nav').hidden===(location.pathname.endsWith('/room.html')||location.search==='?training=1'),null,{timeout:5000})
}}
if(['audio','all'].includes(mode)){
await p.mouse.click(10,10)
await p.waitForFunction(()=>context?.state==='running'&&soundtrack.currentTime>0,null,{timeout:8000})
assert(await p.evaluate(async()=>{const a=context.createAnalyser();master.connect(a);effect('shield');await new Promise(r=>setTimeout(r,120));const data=new Uint8Array(a.frequencyBinCount);a.getByteFrequencyData(data);return data.some(Boolean)}));console.log('audio OK')
}
if(['fx','all'].includes(mode)){
await p.goto(url+'/game.html?test=1',{waitUntil:'domcontentloaded'})
await p.waitForSelector('.card',{timeout:8000})
assert(await p.evaluate(async()=>{const done=colorBurst(document.querySelector('.card'));const visible=!!document.querySelector('.colorBurst');await done;return visible&&!document.querySelector('.colorBurst')}));console.log('fx OK')
}
assert.deepEqual(errors,[])
}
}finally{await browser.close();srv.close()}
