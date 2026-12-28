import {chromium} from 'playwright-core'
import server from './server.cjs'
import {Rooms} from './rooms.cjs'
import {randomBytes} from 'node:crypto'
import fs from 'node:fs/promises'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const [mode='all',...flags]=process.argv.slice(2)
const modes=['all','hands','measure','audio','fx','motion','edge','online','atlas','sight']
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
   if(document.getElementById('entryCard')&&(sightAtlas.src||blueGhostImage.src))throw Error('Table textures fetched in menu')
   loadTableTextures()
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

// Menu cards keep moving gently, so click their current on-screen position.
async function clickMenuButton(page,selector){
 const box=await page.locator(selector).boundingBox()
 await page.mouse.click(box.x+box.width/2,box.y+box.height/2)
}

async function checkReturnedMenu(page){
 await page.waitForFunction(()=>!net.busy&&!net.state&&!isFlying()&&!byId('entry').hidden,null,{timeout:5000})
 assert.ok(await page.evaluate(()=>!sessionStorage.orbitRoom&&!document.querySelector('dialog[open]')&&
  !byId('entry').inert&&!byId('list').inert&&!byId('shell').inert),'Menu stayed blocked after exit')
 await clickMenuButton(page,'#openRooms')
 await page.waitForFunction(()=>!byId('directory').inert,null,{timeout:2500})
 await clickMenuButton(page,'#closeRooms')
 await page.waitForFunction(()=>!byId('entryFront').inert,null,{timeout:2500})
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
 await clickMenuButton(page,selector)
 await page.locator(destination).waitFor({state:'visible',timeout:8000})
 await page.waitForFunction(()=>!window.isFlying()&&!net.busy,null,{timeout:8000})
 await page.waitForFunction(()=>window.transitionSampleDone,null,{timeout:8000})
 const result=await page.evaluate(()=>{
  const duration=framesMs.reduce((sum,frame)=>sum+frame,0)
  return {
   sameWall:initialWall===document.querySelector('#wall .floatCards'),
   fps:Math.round(framesMs.length*1000/duration),
   maxMs:Math.round(Math.max(...framesMs)),
   verticalRange:Math.max(...panelY)-Math.min(...panelY)
  }
 })
 assert.ok(result.sameWall,'wall was recreated during '+selector)
 console.log(selector,'same wall, fps, max ms',result.sameWall,result.fps,result.maxMs)
 if(flags.includes('--vertical'))console.log('vertical range',result.verticalRange)
}

async function checkLobby(page,url){
 async function centered(){
  await page.waitForFunction(()=>{
   const box=byId('panel').getBoundingClientRect()
   return Math.abs(box.top+box.bottom-innerHeight)<4&&Math.abs(box.left+box.right-innerWidth)<8&&
    box.top>=0&&box.left>=0&&byId('shell').scrollTop===0&&document.scrollingElement.scrollTop===0
  },null,{timeout:4000})
 }
 await page.setViewportSize({width:319,height:366})
 await open(page,url,'/index.html')
 await page.waitForSelector('#wall .floatCards',{timeout:15000})
 await page.waitForFunction(()=>net.online&&!document.getElementById('entry').inert)
 await centered()
 const layout=await page.evaluate(async()=>{
  const hero=document.querySelector('#entry .menuArt')
  await document.fonts.ready
  if(!hero.querySelector('#lid')||!hero.querySelector('#gaze'))throw Error('Missing Orbit eye')
  const rect=el=>el.getBoundingClientRect()
  const measure=()=>[hero,document.querySelector('#entry .eye'),byId('entryAvatar'),byId('nickname'),
   byId('create'),byId('openRooms'),byId('code')].map(el=>rect(el).toJSON())
  const before=measure()
  byId('resumeRoom').hidden=false
  const after=measure()
  const button=rect(byId('resumeRoom'))
  const fits=button.top>=rect(byId('entryAvatar')).bottom&&button.bottom<=rect(byId('create')).top
  byId('resumeRoom').hidden=true
  return {before,after,fits}
 })
 assert.deepEqual(layout.before,layout.after,'Reconnecting must not move any entry control')
 assert.ok(layout.fits,'Reconnecting occupies its own slot below the portrait')
 await clickMenuButton(page,'#openRooms')
 await page.waitForSelector('#list.empty-rooms')
 await page.waitForFunction(()=>!byId('directory').inert)
 await centered()
 assert.ok(await page.evaluate(()=>{
  const list=byId('list'),box=list.getBoundingClientRect()
  return byId('entryFront').inert&&list.textContent.includes('Пустота')&&box.height>0&&
   box.top>=byId('closeRooms').getBoundingClientRect().bottom&&
   box.bottom<byId('panel').getBoundingClientRect().bottom
 }),'Empty room list is visible on the reverse face')
 await clickMenuButton(page,'#closeRooms')
 await page.waitForFunction(()=>byId('list').hidden&&!byId('entryFront').inert)
 await page.locator('#code').focus()
 await page.mouse.move(150,210)
 await page.mouse.wheel(0,480)
 await page.waitForTimeout(140)
 await centered()
 assert.ok(await page.evaluate(()=>['nickname','create','code','openRooms'].every(id=>{
  const el=byId(id),box=el.getBoundingClientRect()
  return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
 })))
 await page.setViewportSize({width:390,height:740})
 await centered()
 await page.locator('#nickname').fill('BrowserTest')
 await page.evaluate(()=>window.initialWall=document.querySelector('#wall .floatCards'))
 await measureTransition(page,'#create','#lobby')
 assert.ok(await page.evaluate(()=>net.state?.players.length===1))
 await page.setViewportSize({width:340,height:352})
 await centered()
 assert.ok(await page.evaluate(()=>{
  const settings=byId('panelSettings').getBoundingClientRect()
  const code=byId('copy').getBoundingClientRect()
  const icon=byId('panelSettings').querySelector('svg').getBoundingClientRect()
  return icon.width>=settings.width*.6&&!document.querySelector('#lobby h1')&&settings.right<code.left&&
   Math.abs(settings.top-code.top)<2&&code.right<=byId('lobby').getBoundingClientRect().right+1
 }),'Sound settings precede the room code')
 await clickMenuButton(page,'#panelSettings')
 await page.waitForSelector('#soundMenu[open]',{timeout:2500})
 await page.locator('#soundMenu form button').click()
 assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#lobby button:not([hidden])')].every(el=>{
  const box=el.getBoundingClientRect()
  return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
 })),'Compact lobby controls remain unobstructed')
 await page.setViewportSize({width:390,height:740})
 await centered()
 assert.ok(await page.evaluate(()=>{
  const seats=document.querySelectorAll('#members .row')
  const last=seats[seats.length-1].getBoundingClientRect()
  const go=byId('start').getBoundingClientRect()
  return seats.length===4&&last.bottom<go.top&&go.bottom<byId('lobby').getBoundingClientRect().bottom
 }),'The fourth seat must be visible above the start button')
 console.log('Compact entry and lobby centering OK')
 await measureTransition(page,'#leave','#entry')
 assert.equal(await page.evaluate(()=>net.state),null)
 await page.waitForFunction(()=>window.playedFlights.length>=2,null,{timeout:8000})
 const flights=await page.evaluate(()=>playedFlights.map(clip=>clip.url.split('/').pop()))
 assert.deepEqual(flights,['flight-forward.wav','flight-back.wav'])
 console.log('Flight audio OK')
 await checkReturnedMenu(page)
 assert.ok(await page.evaluate(()=>{
  const style=getComputedStyle(byId('panelSettings'))
  return style.borderTopWidth==='0px'&&style.boxShadow==='none'
 }),'Settings has no ring on the entry card')
 await clickMenuButton(page,'#create')
 await page.waitForFunction(()=>!isFlying()&&!byId('lobby').hidden,null,{timeout:6500})
 await clickMenuButton(page,'#members [role=button] .portrait')
 await page.waitForSelector('#portraitPicker[open]',{timeout:2500})
 // The room can close while a modal blocks ordinary clicks.
 await page.evaluate(()=>net.send('LEAVE'))
 await checkReturnedMenu(page)
 console.log('Repeated animated exit and profile cleanup OK')

 // The training settings are also available through their direct URL.
 await open(page,url,'/index.html?training=1')
 await page.locator('#practice').waitFor({state:'visible'})
 await page.waitForSelector('#wall .floatCards',{timeout:15000})
 await page.evaluate(()=>window.initialWall=document.querySelector('#wall .floatCards'))
 await measureTransition(page,'#practiceBack','#shell')
 assert.ok(page.url().endsWith('/room.html'))
 console.log('Training navigation OK')
}

async function checkDirectoryRecovery(page,url){
 const endpoint=url+'/room'
 let offline=true
 const intercept=route=>offline&&route.request().postDataJSON().action==='LIST'
  ?route.abort('failed'):route.continue()
 await page.route(endpoint,intercept)
 try{
  await open(page,url,'/index.html')
  await page.waitForFunction(()=>net.online&&!byId('entry').inert)
  await clickMenuButton(page,'#openRooms')
  await page.waitForFunction(()=>!net.online&&!byId('directory').inert,null,{timeout:3500})
  await clickMenuButton(page,'#closeRooms')
  await page.waitForFunction(()=>!byId('entryFront').inert)
  await clickMenuButton(page,'#entryAvatar')
  await page.waitForSelector('#portraitPicker[open]',{timeout:2500})
  await clickMenuButton(page,'.profileDone')
  await page.waitForSelector('#portraitPicker',{state:'hidden',timeout:2500})
  await page.locator('#nickname').fill('OrbitGuest')
  offline=false
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
  await page.waitForFunction(()=>net.online&&!byId('network').textContent,null,{timeout:4000})
  await clickMenuButton(page,'#openRooms')
  await page.waitForFunction(()=>!byId('directory').inert&&!!document.querySelector('#list .vacant'))
  await clickMenuButton(page,'#closeRooms')
  await page.waitForFunction(()=>!byId('entryFront').inert,null,{timeout:2500})
  assert.equal(await page.locator('#nickname').inputValue(),'OrbitGuest')
  console.log('Directory outage, local profile and recovery without a reload OK')
 }finally{
  await page.unroute(endpoint,intercept)
 }
}

async function checkDirectory(page,url,rooms){
 const hosts=[]
 function publish(i){
  const key=randomBytes(32).toString('hex')
  const host=rooms.handle({key,action:'CREATE',name:'Pilot'+i})
  rooms.handle({key,action:'SETTINGS',request:randomBytes(16).toString('hex'),
   rev:host.rev,settings:{...host.settings,public:true}})
  hosts.push({key,code:host.code})
 }
 await page.setViewportSize({width:390,height:844})
 await page.emulateMedia({reducedMotion:'reduce'})
 try{
  for(let i=0;i<24;i++)publish(i)
  await open(page,url,'/room.html')
  await page.waitForFunction(()=>net.online&&!byId('entry').inert)
  const cardSize=()=>page.locator('#entryCard').evaluate(el=>[el.offsetWidth,el.offsetHeight])
  const front=await cardSize()
  await page.waitForFunction(()=>firstDirectory?.rooms?.length===24,null,{timeout:3500})
  assert.equal(await page.locator('#list .roomLine').count(),0,'Preloading does not render the reverse side')
  await clickMenuButton(page,'#entryAvatar')
  await page.waitForSelector('#portraitPicker[open]')
  assert.deepEqual(await page.locator('.avatarGrid button').evaluateAll(tiles=>tiles.map(el=>Number(el.dataset.avatar))),
   [...Array.from({length:20},(_,i)=>83+i),2,7,33])
  assert.ok(await page.evaluate(()=>{
   const grid=document.querySelector('.avatarGrid')
   return grid.firstElementChild.getBoundingClientRect().top>=grid.getBoundingClientRect().top
  }),'Default portrait must be visible in the first gallery row')
  await page.locator('.avatarGrid [data-avatar="33"]').click()
  assert.equal(await page.locator('#entryAvatar .portrait').getAttribute('data-avatar'),'33')
  await page.locator('.avatarGrid [data-avatar="102"]').click()
  await page.locator('.profileDone').click()
  await page.locator('#nickname').fill('OrbitGuest')
  await clickMenuButton(page,'#openRooms')
  await page.waitForFunction(()=>document.querySelectorAll('.roomLine').length===24)
  const search=page.locator('#directoryName')
  assert.equal(await search.inputValue(),'')
  await search.fill('NoSuchHost')
  assert.equal(await page.locator('.roomLine').count(),0)
  assert.ok(await search.isVisible())
  await search.fill('pIlOt23')
  assert.equal(await page.locator('.roomLine strong').innerText(),'Pilot23')
  await page.keyboard.press('Escape')
  assert.equal(await search.inputValue(),'')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#nickname').inputValue(),'OrbitGuest')
  await clickMenuButton(page,'#openRooms')
  await search.fill('Pilot')
  await page.reload()
  await page.waitForFunction(()=>document.querySelectorAll('.roomLine').length===24)
  assert.equal(await search.inputValue(),'Pilot')
  assert.equal(await page.locator('#entryAvatar .portrait').getAttribute('data-avatar'),'102')
  assert.deepEqual(await cardSize(),front,'Long room list changed the card size')
  const box=await page.locator('#list').boundingBox()
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
  await page.mouse.wheel(0,3200)
  await page.waitForFunction(()=>{
   const list=byId('list')
   return list.scrollTop>0&&list.scrollHeight-list.clientHeight-list.scrollTop<2
  },null,{timeout:4000})
  const scroll=await page.evaluate(()=>{
   const list=byId('list'),last=list.lastElementChild.getBoundingClientRect()
   if(byId('shell').scrollTop||document.scrollingElement.scrollTop||
       byId('directoryName').getBoundingClientRect().bottom>list.getBoundingClientRect().top||
       last.bottom>list.getBoundingClientRect().bottom+1)throw Error('Only the room list should scroll')
   return list.scrollTop
  })
  publish(24)
  await page.evaluate(()=>net.poll())
  await page.waitForFunction(()=>document.querySelectorAll('.roomLine').length===25)
  assert.deepEqual(await cardSize(),front,'Refresh changed the card size')
  assert.equal(await page.locator('#list').evaluate(el=>el.scrollTop),scroll)
  await page.locator('#list button[data-code="'+hosts[23].code+'"]').click({timeout:4000})
  await page.waitForFunction(()=>net.state?.players.length===2&&!byId('lobby').hidden)
  const guest=rooms.rooms.get(hosts[23].code).players[1]
  assert.equal(guest.name,'OrbitGuest')
  assert.equal(guest.avatar,102)
  assert.ok(await page.locator('#members [data-avatar="102"]').isVisible())
  await clickMenuButton(page,'#leave')
  await page.waitForFunction(()=>!net.state&&!byId('entry').hidden)
  assert.ok(await page.locator('#list').isHidden())
  await page.locator('#nickname').fill('')
  await clickMenuButton(page,'#openRooms')
  await page.locator('#list button[data-code="'+hosts[0].code+'"]').click({timeout:4000})
  assert.equal(await page.locator('#code').inputValue(),hosts[0].code)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'nickname')
  console.log('Directory search, avatar, refresh, scroll, keyboard, join and return OK')
 }finally{
  for(const {key} of hosts)rooms.handle({key,action:'LEAVE',request:randomBytes(16).toString('hex')})
  await page.emulateMedia({reducedMotion:'no-preference'})
 }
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
 // Count real scheduled audio clips, including text inserted without keydown.
 await page.evaluate(()=>{
  byId('nickname').value=''
  byId('code').value=''
  window.typedKeys=[]
  window.flipClips=[]
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(when,offset,...args){
   if(offset>=15)typedKeys.push(offset)
   else flipClips.push({offset,when})
   return start.call(this,when,offset,...args)
  }
 })
 await page.locator('#nickname').focus()
 await page.keyboard.insertText('Л')
 await page.keyboard.insertText('и')
 await page.keyboard.press('Backspace')
 await page.locator('#code').focus()
 await page.keyboard.type('12x')
 await page.keyboard.insertText('3456')
 await page.keyboard.press('ArrowLeft')
 await page.keyboard.type('7')
 const keys=await page.evaluate(()=>typedKeys)
 assert.equal(keys.length,9)
 assert.ok(keys.every((id,i)=>!i||id!==keys[i-1]))
 for(const open of [true,false]){
  await page.evaluate(()=>{flipClips.length=0})
  if(open){
   // On first touch the audio engine can still be waking up at click time.
   await page.evaluate(()=>context.suspend())
   const duration=await page.evaluate(()=>{
    byId('openRooms').click()
    return flip.effect.getTiming().duration
   })
   assert.equal(duration,320)
  }else await clickMenuButton(page,'#closeRooms')
  await page.waitForFunction(open=>byId('entryFront').inert===open,open,{timeout:2500})
  const clips=await page.evaluate(()=>flipClips)
  assert.equal(clips.length,3,'Expected just two swishes and a tap per flip')
  assert.deepEqual(clips.slice(0,2).map(c=>c.offset),[1.26,2])
  assert.ok(clips[2].offset<.92&&clips[0].when<clips[1].when&&clips[1].when<clips[2].when)
  assert.ok(clips[2].when-clips[0].when<.46)
 }
 await page.evaluate(()=>{byId('effects').value=0;byId('effects').oninput();flipClips.length=0})
 await clickMenuButton(page,'#openRooms')
 await page.waitForFunction(()=>!byId('directory').inert,null,{timeout:2500})
 await clickMenuButton(page,'#closeRooms')
 await page.waitForFunction(()=>!byId('entryFront').inert,null,{timeout:2500})
 assert.equal(await page.evaluate(()=>flipClips.length),0)
 await page.locator('#nickname').focus()
 await page.keyboard.insertText('т')
 assert.equal(await page.evaluate(()=>typedKeys.length),keys.length)
 await page.evaluate(()=>{byId('effects').value=100;byId('effects').oninput()})
 console.log('Audio OK including card flips, typing, filtered input, paste and mute')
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

async function checkMotion(page,url){
 const capture=async name=>{
  if(!flags.includes('--capture'))return
  await fs.mkdir('.test-artifacts',{recursive:true})
  await page.screenshot({path:'.test-artifacts/orbit-'+name+'.jpg',quality:90})
 }
 await page.setViewportSize({width:390,height:780})
 await open(page,url,'/game.html?test=1&bots=3')
 await page.mouse.click(12,150)
 await page.waitForSelector('.dealtCard')
 await capture('deal')
 await page.waitForSelector('.dealStage',{state:'detached'})
 await page.evaluate(()=>{clearTimeout(turnTimer);turn=0;render();clearTimeout(turnTimer);lock()})
 await capture('board')
 await page.evaluate(()=>{window.receiving=drawTo(0,3)})
 await page.waitForTimeout(140)
 await capture('draw')
 assert.equal(await page.evaluate(()=>receiving),3)
 assert.deepEqual(await page.evaluate(()=>[...byId('hand').querySelectorAll('button')].map(c=>c.dataset.value)),await page.evaluate(()=>hands[0].map(c=>c.v)))
 await page.evaluate(()=>{window.away=drawTo(2,1)})
 await page.waitForSelector('.flight.back')
 assert.equal(await page.locator('.flight .card').count(),0)
 await page.evaluate(()=>away)
 for(const v of ['0','7','⇄','⊘','+2','+4','✦','eye','shield','comet','ufo','snap','swap','jesus']){
  await page.evaluate(v=>{
   turn=0;debt=0;direction=1;chainedPlayers.clear()
   const c=orbitRules.deck().find(c=>c.v===v)
   color=c.c===4?1:c.c
   const other=()=>[{c:0,v:'3'},{c:1,v:'5'},{c:2,v:'2'},{c:3,v:'4'}]
   hands[0]=[c,...other()]
   for(let j=1;j<count;j++)hands[j]=other()
   render()
   window.played=resolve(0,color,null,v==='swap'?1:null).then(()=>clearTimeout(turnTimer))
  },v)
  if(flags.includes('--capture')&&['7','shield','+4','snap','comet','jesus'].includes(v)){
   await page.waitForSelector('.rankPulse,.orbitAura,.actionPulse',{state:'attached'})
   await page.waitForTimeout(v==='7'?75:245)
   await capture(v)
  }
  await page.evaluate(()=>played)
  assert.equal(await page.locator('.topCard').getAttribute('data-value'),v)
  assert.equal(await page.locator('.flight,.dealStage,.orbitAura,.orbitEmblem,.rankPulse,.actionPulse,.colorBurst').count(),0)
 }
 console.log('Draw, privacy, ranks, specials, illustrated cards OK')
 await page.setViewportSize({width:960,height:540})
 await page.evaluate(()=>{
  document.body.classList.add('flat-table')
  turn=0;render();clearTimeout(turnTimer);lock()
  byId('status').textContent='Вы победили!'
  window.finaleDone=new Promise(done=>finishRound(done))
 })
 await page.waitForTimeout(1700);await capture('comet-flight')
 await page.waitForTimeout(720);await capture('burst')
 await page.waitForTimeout(650);await capture('winner')
 await page.evaluate(()=>finaleDone)
 assert.equal(await page.locator('.orbitFinale').count(),0)
 await page.emulateMedia({reducedMotion:'reduce'})
 await open(page,url,'/game.html?test=1&view=2d')
 assert.equal(await page.locator('.dealStage').count(),0)
 await page.evaluate(()=>{clearTimeout(turnTimer);lock()})
 await capture('flat')
 await page.emulateMedia({reducedMotion:'no-preference'})
 console.log('Finale and reduced motion OK')
}

async function checkEdgeCases(page,url){
 const failures=[]
 function verify(ok,msg){if(!ok)failures.push(msg)}
 // Start with animations disabled, then change the system preference without a reload.
 await page.emulateMedia({reducedMotion:'reduce'})
 await open(page,url,'/index.html?training=1')
 await page.waitForSelector('#practiceBack')
 await page.emulateMedia({reducedMotion:'no-preference'})
 await page.evaluate(()=>byId('practiceBack').click())
 await page.waitForFunction(()=>!isFlying()&&!byId('shell').hidden,null,{timeout:5000})
 verify(await page.evaluate(()=>!isFlying()&&!byId('shell').inert&&!byId('shell').hidden),'blocked menu after reduced motion')
 // Switching back during the flight must release both panels immediately.
 if(!failures.length){
  await page.evaluate(()=>{history.back()})
  await page.waitForFunction(()=>isFlying())
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForFunction(()=>!isFlying(),null,{timeout:3000})
  verify(await page.evaluate(()=>!isFlying()&&!byId('practice').hidden&&!byId('practice').inert),'preference change stranded training')
 }
 // Avoid opening animations so that the test controls the first turn.
 await page.emulateMedia({reducedMotion:'reduce'})
 await open(page,url,'/game.html?test=1&bots=1&timing=on')
 await page.evaluate(()=>{
  turn=0;direction=1;debt=0
  hands[0]=[{c:1,v:'3'}]
  hands[1]=[{c:0,v:'2'}]
  pile.splice(0,pile.length,{c:0,v:'7'})
  angles.set(pile[0],0);color=0
  deck=[{c:2,v:'1'},{c:1,v:'5'},{c:3,v:'4'}]
  render();clearTimeout(turnTimer)
  lastTick=performance.now()-60000
  document.dispatchEvent(new Event('visibilitychange'))
  tick()
  if(remaining<44000||byId('table').inert)throw Error('Background time consumed the turn')
  // Place the 45 second deadline just before the no-move delay.
  turnTimer=setTimeout(autoDraw,40)
  remaining=0;tick()
 })
 await page.waitForTimeout(385)
 const after=await page.evaluate(()=>{clearTimeout(turnTimer);return [hands[0].length,deck.length,turn]})
 verify(after.join(',')==='2,2,1','a single deadline took multiple cards: '+after)
 await page.evaluate(()=>{
  turn=0;direction=1;debt=0;deck=[]
  hands[0]=[{c:1,v:'7'},{c:1,v:'8'}]
  hands[1]=[{c:1,v:'2'}]
  pile.splice(0,pile.length,{c:0,v:'7'});angles.set(pile[0],0);color=0
  render();remaining=0;tick()
 })
 // Wait for the reshuffle to finish before resetting the hands for the next turn.
 await page.waitForFunction(()=>turn===1,null,{timeout:3000})
 verify(await page.evaluate(()=>{clearTimeout(turnTimer);return color===1&&pile.at(-1).c===1}),'timeout kept old colour after same-rank play')
 // Check that an expired timer cannot keep a stale choice active.
 await page.evaluate(()=>{
  turn=0;debt=0;deck=[{c:2,v:'1'},{c:1,v:'5'}]
  hands[0]=[{c:4,v:'swap'},{c:1,v:'8'}]
  hands[1]=[{c:1,v:'2'}]
  render()
  play(0);remaining=0;tick()
 })
 await page.waitForFunction(()=>turn===1,null,{timeout:3000})
 verify(await page.evaluate(()=>{clearTimeout(turnTimer);return pendingChoice===null&&byId('actions').childElementCount===0&&turn===1}),'expired choice remained active')
 await page.emulateMedia({reducedMotion:'no-preference'})
 assert.deepEqual(failures,[])
 console.log('Motion preference, single draw, timed colour and choice OK')
}


async function checkRematch(page,url,rooms){
 // Seed a completed four-seat game on the local server. The winner reloads
 // with an empty draw pile and a playable card, so automatic drawing is off.
 const keys=Array.from({length:4},()=>randomBytes(32).toString('hex'))
 let room
 const send=(i,action,extra={})=>rooms.handle({key:keys[i],action,name:'Seat'+i,
  request:randomBytes(16).toString('hex'),rev:room?.rev,settingsVersion:0,...extra})
 const {code}=send(0,'CREATE')
 room=rooms.rooms.get(code)
 keys.slice(1).forEach((_,i)=>send(i+1,'JOIN',{code}))
 keys.forEach((_,i)=>send(i,'READY',{ready:true}))
 const session=send(0,'START').game.id
 keys.forEach((_,i)=>send(i,'LOADED',{session}))
 room.game.turn=0
 room.game.hands[0]=[{c:room.game.color,v:'1'}]
 send(0,'MOVE',{session,move:0,index:0})
 send(0,'SYNC',{finished:session})
 const g=room.game
 g.turn=0
 g.move=60
 g.start-=60000
 g.hands[0]=[{c:4,v:'swap'},{c:4,v:'eye'}]
 g.hands[1]=[{c:g.color,v:'⇄'},{c:3,v:'2'}]
 g.hands[3]=[{c:4,v:'✦'}]
 g.deck=[]
 g.pile.unshift({c:2,v:'3'},{c:1,v:'5'})
 const heartbeat=setInterval(()=>keys.slice(1).forEach((_,i)=>send(i+1,'SYNC')),3000)
 try{
  await page.emulateMedia({reducedMotion:'reduce'})
  room.settings.view='2d'
  await page.setViewportSize({width:768,height:1024})
  await page.goto(url+'/arrows.svg')
  // A new tab has no session storage. Only the original browser may
  // recover this seat without knowing the private room's code.
  room.players[0].seen-=12000
  rooms.tick()
  await page.evaluate(([code,key])=>{
   delete sessionStorage.orbitRoom
   localStorage.orbitLastSeat=code
   localStorage.setItem('orbit.seat.'+code,key+':'+(Date.now()+280000))
  },[code,keys[0]])
  await open(page,url,'/index.html')
  // The host owns the turn but cannot act until the last guest returns.
  send(1,'AWAY',{session:g.id})
  await page.evaluate(()=>{
   window.turnBells=0
   const play=foley.play
   foley.play=(id,...args)=>{
    if(id==='bell')turnBells++
    return play(id,...args)
   }
  })
  await page.locator('#resumeRoom').click({timeout:5000})
  await page.waitForSelector('#nicknamePrize',{timeout:5000})
  assert.equal(await page.evaluate(()=>net.state.me),room.players[0].id)
  assert.ok(await page.locator('#resumeRoom').isHidden())
  assert.ok(await page.evaluate(()=>byId('playArea').inert))
  const duringPause=await page.evaluate(()=>turnBells)
  send(1,'SYNC',{resumeCode:code})
  await page.waitForFunction(()=>!byId('playArea').inert&&!pendingFrames)
  assert.deepEqual([duringPause,await page.evaluate(()=>turnBells)],[0,1])
  await page.locator('#settings').click()
  await page.locator('#away').click()
  await page.locator('#resumeRoom').waitFor({state:'visible'})
  assert.equal(room.players[0].online,false)
  await checkReturnedMenu(page)
  await page.reload()
  await page.locator('#resumeRoom').click()
  await page.waitForFunction(()=>displayed?.game.move===60&&!pendingFrames)
  assert.equal(await page.evaluate(()=>net.state.me),room.players[0].id)
  assert.ok(room.players[0].online)
  const deck=page.locator('#table .deck')
  const ready=async()=>await deck.isEnabled()&&await deck.locator('.lid').isVisible()
  const before=await ready()
  const swap=page.locator('#hand [data-value="swap"]')
  await swap.click()
  await page.locator('#table .topCard').click()
  const target=page.locator('#actions button').first()
  assert.equal(await target.textContent(),room.players[1].name)
  await page.locator('#nicknamePrize').click()
  const field=page.locator('#nicknamePrize + dialog input')
  const alias='Астроном1234'
  assert.ok(await field.isDisabled())
  const choices=page.locator('#targets button')
  assert.equal(await choices.count(),room.players.length-1)
  await choices.first().click()
  assert.equal(await choices.first().getAttribute('aria-pressed'),'true')
  assert.ok(await field.evaluate(el=>document.activeElement===el))
  await field.fill(alias+'5')
  const limit=await field.inputValue()
  await field.fill(alias)
  await page.locator('#prizePicker .apply').click()
  await page.waitForFunction(()=>displayed.game.alias&&!pendingFrames)
  assert.equal(g.alias.name,alias)
  assert.ok(await page.locator('#nicknamePrize').isHidden())
  assert.equal(await page.locator('#players span').first().evaluate(el=>el.firstChild.textContent),alias)
  assert.deepEqual({before,limit},{before:true,limit:alias})
  assert.equal(await target.textContent(),alias)
  await page.locator('#actions button').last().click()
  await page.reload()
  await page.waitForSelector('#table .deck')
  assert.ok(await ready())
  await deck.click()
  await page.waitForFunction(()=>displayed?.game.move===61&&!pendingFrames)
  assert.equal(g.hands[0].length,3)
  assert.equal(g.deck.length,1)
  assert.equal(g.pile.length,1)
  assert.equal(g.turn,1)
  assert.equal(await page.locator('#hand .card').count(),3)
  // A long spell in reverse used to run the infinite animation back to zero.
  // Its next play() then threw, stranding the table on the victory screen.
  const play=(seat,index)=>send(keys.indexOf(room.players[seat].key),'MOVE',{session:g.id,move:g.move,index,color:1})
  play(1,0)
  await page.waitForFunction(()=>displayed.game.move===62&&!pendingFrames)
  assert.equal(g.dir,-1)
  await page.evaluate(()=>{spin.currentTime=40})
  await page.waitForTimeout(200)
  const stillTurning=await page.evaluate(()=>spin.playState==='running'&&spin.currentTime>40)
  play(0,1)
  await page.waitForFunction(()=>displayed.game.move===63&&!pendingFrames)
  play(3,0)
  assert.equal(room.state,'FINISHED')
  await page.waitForFunction(id=>displayed.game.id!==id&&!pendingFrames,g.id,{timeout:8500})
  assert.ok(stillTurning,'reverse rotation stopped')
  assert.ok(await page.evaluate(()=>spin.playState==='running'&&!orbit.classList.contains('reverse')&&
   displayed.game.dir===1&&!displayed.game.alias&&byId('hand').querySelectorAll('.card').length===8))
  const rematch=room.game.id
  for(const i of [1,2]){
   send(i,'LEAVE')
   await page.waitForFunction(n=>displayed.players.length===n&&!pendingFrames,4-i)
   assert.equal(await page.locator('#players .seat').count(),3-i)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),768)
   assert.equal(await page.evaluate(()=>displayed.game.id),rematch)
   assert.equal(room.state,'IN_PROGRESS')
  }
  await page.locator('#settings').click()
  page.once('dialog',dialog=>dialog.accept())
  await page.locator('#quit').click()
  await checkReturnedMenu(page)
  console.log('Online return, prize, empty deck, reverse finish, 4→3→2 seats and quit OK')
 }finally{
  clearInterval(heartbeat)
  keys.forEach((_,i)=>send(i,'LEAVE'))
  await page.emulateMedia({reducedMotion:'no-preference'})
 }
}

const rooms=new Rooms()
const srv=server(rooms)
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
  if(includes('measure')){await checkLobby(page,url);await checkDirectoryRecovery(page,url);await checkDirectory(page,url,rooms)}
  if(includes('audio'))await checkAudio(page,url)
  if(includes('fx'))await checkEffects(page,url)
  if(includes('motion'))await checkMotion(page,url)
  if(includes('edge'))await checkEdgeCases(page,url)
  if(includes('online'))await checkRematch(page,url,rooms)
 }
 assert.deepEqual(errors,[],'Browser JavaScript errors')
 assert.deepEqual(missing,[],'Failed HTTP responses')
}finally{
 if(browser)await browser.close()
 if(srv.listening)await new Promise(resolve=>srv.close(resolve))
}