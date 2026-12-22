import {chromium} from 'playwright-core'
import server from './server.cjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const mode=process.argv[2]||'all'
const srv=server();srv.listen(0,'127.0.0.1')
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--enable-unsafe-swiftshader']})
try{
const p=await browser.newPage({viewport:{width:900,height:960}})
await p.addInitScript(()=>{window.played=[];const play=Audio.prototype.play;Audio.prototype.play=function(){if(this.src.includes('/flight-'))this.addEventListener('playing',()=>window.played.push([this.src,this.volume]),{once:true});return play.call(this)}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
const url='http://127.0.0.1:'+srv.address().port
await p.goto(url+'/index.html',{waitUntil:'domcontentloaded'})
if(mode==='atlas'){
const cards=JSON.parse(fs.readFileSync('dist/wall.js','utf8').match(/const cards=(\[.*\])/)[1].replaceAll("'",'"'))
await p.evaluate(cards=>{
document.body.replaceChildren();document.head.append(Object.assign(document.createElement('style'),{textContent:'body,html{background:transparent!important}'}))
document.body.style.cssText='display:grid;grid-template-columns:repeat(5,180px);background:transparent'
document.documentElement.style.background='transparent'
for(const code of cards){const el=document.createElement('div');face(el,{c:+code[0],v:code.slice(1)});el.style.cssText+=';position:relative;width:180px;height:240px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border-width:6px;transform:none';document.body.append(el)}
},cards)
await p.waitForTimeout(500)
await p.screenshot({path:'dist/wall-atlas.png',omitBackground:true})
}else{
if(['measure','all'].includes(mode)){
await p.setViewportSize({width:390,height:740})
await p.waitForSelector('#wall canvas',{timeout:6000})
await p.waitForTimeout(600);await p.evaluate(()=>window.initialWall=document.querySelector('#wall canvas'))
for(const id of ['#online','#backHome']){
await p.evaluate(()=>{const samples=window.framesMs=[];let last=performance.now();document.addEventListener('pointerdown',()=>{last=performance.now();requestAnimationFrame(function tick(t){samples.push(t-last);last=t;if(samples.length<100)requestAnimationFrame(tick)})},{once:true})});await p.click(id,{timeout:5000})
const result=await p.evaluate(async()=>{
const frames=[];let last=performance.now(),start=last
while(last-start<1950){const t=await new Promise(requestAnimationFrame);frames.push(t-last);last=t}
return [initialWall===document.querySelector('#wall canvas'),Math.round(frames.length*1000/(last-start)),Math.round(Math.max(...framesMs)),framesMs.findIndex(v=>v>80)]
})
console.log(id,'same canvas, fps, max ms',result);assert(result[0])
await p.waitForFunction(()=>document.querySelector('nav').hidden===location.pathname.endsWith('/room.html')&&(!document.querySelector('#shell').style.transform||document.querySelector('#shell').style.transform.includes('110vw')),null,{timeout:5000})
}}
const sounds=await p.evaluate(()=>window.played); console.log(sounds);assert.equal(sounds.length,2);assert.ok(sounds[0][0].endsWith('forward.wav')&&sounds[1][0].endsWith('back.wav'))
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
