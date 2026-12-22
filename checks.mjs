import {chromium} from 'playwright-core'
import server from './server.cjs'
import fs from 'node:fs/promises'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const [mode='all',...flags]=process.argv.slice(2)
const modes=['all','hands','measure','audio','fx','atlas','sight']
assert.ok(modes.includes(mode),'Unknown check: '+mode)
const includes=check=>mode===check||mode==='all'

async function open(page,url,path){
 await page.goto(url+path,{waitUntil:'domcontentloaded'})
}

async function generateAtlas(page,url,sight){
 const width=sight?1800:900
 const height=sight?1440:960
 await page.setViewportSize({width,height})
 await page.route(url+'/atlas-preview.html',route=>route.fulfill({
  contentType:'text/html',
  body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="board.css"><style>body,html{margin:0;background:transparent!important}</style><script src="cards.js"></script><body></body>'
 }))
 await open(page,url,'/atlas-preview.html')
 const cards=sight?await page.evaluate(()=>sightFaces):JSON.parse(
  (await fs.readFile('dist/wall.js','utf8')).match(/const cards=(\[.*\])/)[1].replaceAll("'",'"')
 )
 await page.evaluate(async({cards,columns})=>{
  document.body.style.cssText='display:grid;grid-template-columns:repeat('+columns+',180px);background:transparent'
  await Promise.all([jesusImage.decode(),snapImage.decode(),swapImage.decode(),redSkullImage.decode(),blueGhostImage.decode(),greenChaosImage.decode(),yellowChaosImage.decode(),greenSnapImage.decode()])
  for(const code of cards){
   const el=document.createElement('div')
   face(el,{c:+code[0],v:code.slice(1)})
   el.style.cssText+=';position:relative;width:180px;height:240px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border-width:6px;transform:none'
   document.body.append(el)
  }
 },{cards,columns:sight?10:5})
 await page.screenshot({path:sight?'dist/sight-atlas.png':'dist/wall-atlas.png',omitBackground:true})
}

async function checkHands(page,url){
 for(const path of ['/index.html','/room.html','/game.html?test=1','/game.html?test=1&view=2d']){
  await open(page,url,path)
  await page.evaluate(async()=>{
   await Promise.all([sightAtlas.decode(),jesusImage.decode(),snapImage.decode(),swapImage.decode(),redSkullImage.decode(),blueGhostImage.decode(),greenChaosImage.decode(),yellowChaosImage.decode(),greenSnapImage.decode()])
   const panel=document.createElement('div')
   panel.style.cssText='position:fixed;inset:0;background:#303662;z-index:9999;display:grid;grid-template-columns:repeat(3,300px);align-content:start'
   document.body.append(panel)
   for(const values of [['2','7','4'],['eye','+4','shield'],['comet','ufo','⇄'],['swap','jesus','snap']]){
    for(const side of ['west','north','east']){
     const cards=values.map(v=>({v,c:({2:0,7:1,4:2,comet:0,ufo:1,'⇄':3})[v]??4}))
     const fan=opponentFan(side,6,cards)
     if(fan.outline.length!==6)throw Error('wrong count')
     const canvas=fan.querySelector('canvas')
     canvas.style.cssText='width:290px;height:auto;align-self:center'
     panel.append(canvas)
    }
   }
  })
  if(mode==='hands'){
   await fs.mkdir('.test-artifacts',{recursive:true})
   const label=path.includes('view=2d')?'2d':path.includes('game.html')?'3d':path==='/room.html'?'room':'lobby'
   await page.screenshot({path:'.test-artifacts/hands-'+label+'.png'})
  }
 }
 console.log('Hands OK (index, room, 3D, 2D)')
}

async function measureTransition(page,selector,destination){
 const button=page.locator(selector)
 await button.waitFor({state:'visible'})
 await page.evaluate(()=>{
  window.framesMs=[]
  window.panelY=[]
  window.transitionSampleDone=false
  document.addEventListener('pointerdown',()=>{
   const start=performance.now()
   let last=start
   requestAnimationFrame(function tick(t){
    framesMs.push(t-last)
    last=t
    if(t-start>610){
     const r=document.querySelector('#panel').getBoundingClientRect()
     if(r.width)panelY.push(r.y+r.height/2)
    }
    if(t-start<1950)requestAnimationFrame(tick)
    else window.transitionSampleDone=true
   })
  },{once:true})
 })
 const box=await button.boundingBox()
 await page.mouse.click(box.x+box.width/2,box.y+box.height/2)
 await page.locator(destination).waitFor({state:'visible',timeout:8000})
 await page.waitForFunction(()=>!window.isFlying()&&!net.busy,null,{timeout:8000})
 await page.waitForFunction(()=>window.transitionSampleDone,null,{timeout:8000})
 const result=await page.evaluate(()=>{
  const duration=framesMs.reduce((sum,frame)=>sum+frame,0)
  return {
   sameCanvas:initialWall===document.querySelector('#wall canvas'),
   fps:Math.round(framesMs.length*1000/duration),
   maxMs:Math.round(Math.max(...framesMs)),
   verticalRange:Math.max(...panelY)-Math.min(...panelY)
  }
 })
 assert.ok(result.sameCanvas,'wall was recreated during '+selector)
 console.log(selector,'same canvas, fps, max ms',result.sameCanvas,result.fps,result.maxMs)
 if(flags.includes('--vertical'))console.log('vertical range',result.verticalRange)
}

async function checkLobby(page,url){
 await page.setViewportSize({width:390,height:740})
 await open(page,url,'/index.html')
 await page.waitForSelector('#wall canvas',{timeout:15000})
 await page.waitForFunction(()=>net.online&&!document.getElementById('entry').inert)
 await page.locator('#nickname').fill('BrowserTest')
 await page.evaluate(()=>window.initialWall=document.querySelector('#wall canvas'))
 await measureTransition(page,'#create','#lobby')
 assert.ok(await page.evaluate(()=>net.state?.players.length===1))
 await measureTransition(page,'#leave','#entry')
 assert.equal(await page.evaluate(()=>net.state),null)
 await page.waitForFunction(()=>window.playedFlights.length>=2,null,{timeout:8000})
 const flights=await page.evaluate(()=>playedFlights.map(clip=>clip.url.split('/').pop()))
 assert.deepEqual(flights,['flight-forward.wav','flight-back.wav'])
 console.log('Flight audio OK')

 // The training settings are also available through their direct URL.
 await open(page,url,'/index.html?training=1')
 await page.locator('#practice').waitFor({state:'visible'})
 await page.waitForSelector('#wall canvas',{timeout:15000})
 await page.evaluate(()=>window.initialWall=document.querySelector('#wall canvas'))
 await measureTransition(page,'#practiceBack','#shell')
 assert.ok(page.url().endsWith('/room.html'))
 console.log('Training navigation OK')
}

async function checkAudio(page,url){
 await open(page,url,'/index.html')
 await page.mouse.click(10,10)
 await page.waitForFunction(()=>context?.state==='running'&&soundtrack.currentTime>0,null,{timeout:10000})
 assert.ok(await page.evaluate(async()=>{
  const analyser=context.createAnalyser()
  master.connect(analyser)
  try{
   effect('shield')
   await new Promise(resolve=>setTimeout(resolve,120))
   const data=new Uint8Array(analyser.frequencyBinCount)
   analyser.getByteFrequencyData(data)
   return data.some(Boolean)
  }finally{master.disconnect(analyser)}
 }))
 console.log('Audio OK')
}

async function checkEffects(page,url){
 await open(page,url,'/game.html?test=1')
 await page.waitForSelector('.card',{timeout:12000})
 assert.ok(await page.evaluate(async()=>{
  const done=colorBurst(document.querySelector('.card'))
  const visible=!!document.querySelector('.colorBurst')
  await done
  return visible&&!document.querySelector('.colorBurst')
 }))
 console.log('FX OK')
}

const srv=server()
let browser
try{
 srv.listen(0,'127.0.0.1')
 await once(srv,'listening')
 const url='http://127.0.0.1:'+srv.address().port
 browser=await chromium.launch({
  executablePath:process.env.CHROME_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  args:['--enable-unsafe-swiftshader']
 })
 const page=await browser.newPage({viewport:{width:900,height:960}})
 const errors=[]
 const missing=[]
 page.on('pageerror',error=>errors.push(error.message))
 page.on('response',response=>{
  if(response.url().startsWith(url)&&response.status()>=400&&!response.url().endsWith('/favicon.ico')){
   missing.push(response.status()+' '+response.url())
  }
 })
 await page.addInitScript(()=>{
  window.playedFlights=[]
  const play=Audio.prototype.play
  Audio.prototype.play=function(){
   if(this.src.includes('/flight-'))this.addEventListener('playing',()=>window.playedFlights.push({url:this.src,volume:this.volume}),{once:true})
   return play.call(this)
  }
 })
 if(flags.includes('--diagnostics')){
  page.on('console',message=>console.log(message.text().slice(0,120)))
  await page.addInitScript(()=>new PerformanceObserver(list=>list.getEntries().forEach(entry=>
   console.log('long',entry.duration,entry.scripts?.map(script=>script.sourceURL+' '+script.sourceFunctionName).join(','))))
   .observe({type:'long-animation-frame'}))
 }
 if(mode==='atlas'||mode==='sight')await generateAtlas(page,url,mode==='sight')
 else{
  if(includes('hands'))await checkHands(page,url)
  if(includes('measure'))await checkLobby(page,url)
  if(includes('audio'))await checkAudio(page,url)
  if(includes('fx'))await checkEffects(page,url)
 }
 assert.deepEqual(errors,[],'Browser JavaScript errors')
 assert.deepEqual(missing,[],'Failed HTTP responses')
}finally{
 if(browser)await browser.close()
 if(srv.listening)await new Promise(resolve=>srv.close(resolve))
}