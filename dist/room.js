function animateLobbyEye(){
 const host=document.querySelector('#entry .menuArt')
 host.innerHTML=`<svg viewBox="0 14 100 72" fill="white" stroke="#101020" stroke-width="5">
 <defs>
 <path id="lid" d="M3 50Q50 -11 97 50Q50 111 3 50Z"/>
 <clipPath id="opening"><use href="#lid"/></clipPath>
 <clipPath id="iris"><circle cx="50" cy="50" r="27"/></clipPath>
 </defs>
 <g clip-path="url(#opening)">
 <rect width="100" height="100" stroke="none"/>
 <g id="gaze">
 <g clip-path="url(#iris)">${quadrants}</g>
 <circle cx="50" cy="50" r="27" fill="none"/>
 <circle fill="black" cx="50" cy="50" r="11"/>
 <circle stroke="none" cx="55" cy="44" r="5"/>
 <path id="spark" fill="white" stroke="none" d="M55 32L57 42L67 44L57 46L55 56L53 46L43 44L53 42Z"/>
 </g></g><use href="#lid" fill="none" stroke-linejoin="round"/></svg>`
 const {PI,sin,cos}=Math
 const lid=byId('lid'),gaze=byId('gaze')
 const texture=new Image()
 texture.fetchPriority='low'
 const layer=()=>{
  const canvas=document.createElement('canvas')
  canvas.className='orbitSky'
  canvas.width=672
  canvas.height=328
  canvas.setAttribute('aria-hidden','true')
  return canvas.getContext('2d')
 }
 const back=layer(),front=layer()
 host.before(back.canvas)
 host.after(front.canvas)
 const mask=front.createLinearGradient(0,0,0,164)
 for(const [v,a] of [[0,0],[.3,0],[.45,1],[.81,1],[1,0]])mask.addColorStop(v,'rgba(0,0,0,'+a+')')
 const warm=['#fff5b0','#ffb768','#ea5c55','#733365','#301c52']
 const cool=['#ecffff','#74d7fa','#8166ee','#39225d','#21143c']
 const dust=Array.from({length:260},()=>[Math.random(),Math.random(),Math.random()])
 function dot(c,x,y,r,color){
  c.fillStyle=color
  c.beginPath()
  c.arc(x,y,r,0,2*PI)
  c.fill()
 }
 function sphere(c,x,y,r,palette){
  const g=c.createRadialGradient(x-.46*r,y-.75*r,0,x-.46*r,y-.75*r,r*1.76)
  palette.forEach((v,i)=>g.addColorStop(i/4,v))
  dot(c,x,y,r,g)
 }
 // Project inclined orbits on either side of the eye. Periods are in seconds.
 function planet(t,period,start,rx,ry,shear,r,palette,ring=false){
  const q=start-t*2*PI/period,z=sin(q),dx=rx*cos(q)
  const x=168+dx,y=97+ry*z+shear*dx,c=z>0?front:back
  r*=1+.1*z
  c.save()
  c.translate(x,y)
  c.rotate(-.4+.07*sin(t*.06))
  function band(end){
   c.beginPath()
   c.ellipse(0,0,r*1.9,r*.43,0,0,end,end<0)
   c.strokeStyle='#ffdbab'
   c.lineWidth=1.05
   c.stroke()
  }
  if(ring){
   c.shadowColor='#ff9550'
   c.shadowBlur=15
   band(-PI)
  }
  sphere(c,0,0,r,palette)
  if(ring)band(PI)
  c.restore()
  return [dx*.096,(y-97)*.12]
 }
 function sky(t){
  const f=t*PI/50,ready=texture.naturalWidth>0
  for(const c of [back,front]){
   c.setTransform(2,0,0,2,0,0)
   c.clearRect(0,0,336,164)
  }
  if(ready)back.drawImage(texture,0,0,420,205,-14+13*sin(f),-7+6*cos(f),364,176)
  dust.forEach(([u,v,w],i)=>{
   const q=2*PI*u-f*(.65+i%7*.105)
   const belt=i<108,z=sin(q)
   const c=belt&&z>0?front:back
   c.globalAlpha=.57+.39*sin(f*4+i)
   const x=(121+v*17)*cos(q),y=(30+w*10)*z
   if(belt)dot(c,168+.978*x+.208*y,99-.208*x+.978*y,.18+w**3*.99,i%4?'#fff5cd':'#94fcff')
   else dot(c,336*u+10*cos(f+i),8+v*147+5*sin(f+i),.2+w**4*.86,'#fff5ed')
  })
  front.globalAlpha=back.globalAlpha=1
  for(let i=0;i<4;i++){
   const c=i===3?front:back,u=(t/62+[.21,.54,.88,.49][i])%1
   c.save()
   c.translate(411-530*u,(i===3?65:14+i*14)+u*154)
   c.rotate(-.28)
   const g=c.createLinearGradient(0,0,73,0)
   g.addColorStop(0,'#cfffff')
   g.addColorStop(1,'#44deff00')
   c.fillStyle=g
   c.shadowColor='#63deff'
   c.shadowBlur=7
   c.fillRect(0,-.7,73,1.4)
   dot(c,0,0,1.55,'white')
   c.restore()
  }
  front.save()
  front.globalCompositeOperation='lighter'
  front.translate(168,100+12*sin(f))
  front.rotate(-.27+.18*sin(f*1.6+.6))
  if(ready)for(let i=0;i<3;i++){
   front.globalAlpha=.83+.17*cos(f+i)
   front.drawImage(texture,0,205+145*i,420,145,-260+[52,36,47][i]*sin(f*(i===1?2:1)+i*1.9),-90+10*sin(f*2+i*1.2)+[4,9,-12][i],520,180)
  }
  dust.forEach(([u,v,w],i)=>{
   if(i>=110)return
   front.globalAlpha=(.52+.45*sin(i+3*f))*w
   dot(front,300*u-150+19*cos(f+i),46*v-23+5*sin(f+i),.2+.65*w,'#dbfbff')
  })
  front.restore()
  front.globalCompositeOperation='destination-in'
  front.fillStyle=mask
  front.fillRect(0,0,336,164)
  front.globalCompositeOperation='source-over'
  const orange=planet(t,92,3.10,125,36,-.105,8.1,warm,true)
  const blue=planet(t,68,.28,112,56,.095,7.08,cool)
  planet(t,116,1.34,141,52,-.035,2,warm)
  planet(t,132,4.02,132,43,-.055,2.8,cool)
  return [orange,blue]
 }
 // Hold each look briefly, then ease towards the next moving target.
 const looks=[[0,0],[12,-2],[0,0],[-12,2],null,[3,-6],[0,0],null,[-5,6]]
 let step=0,start=0,next=1.1,from=[0,0],position=from,blink=4.8
 function draw(t){
  const planets=sky(t)
  if(t>=next){
   step=(step+1)%looks.length
   from=position
   start=t
   next=t+1.55+Math.random()*1.35
  }
  const target=looks[step]||planets[step===4?0:1]
  const u=Math.min(1,(t-start)/.65)
  position=target.map((v,i)=>from[i]+(v-from[i])*u*u*(3-2*u))
  gaze.setAttribute('transform','translate('+position.join(' ')+')')
  if(t>blink+.3)blink=t+7+Math.random()*5
  const gap=Math.min(1,Math.abs(t-blink)/.25)
  const h=gap*gap*(3-2*gap)
  lid.setAttribute('d','M3 50Q50 '+(54-65*h)+' 97 50Q50 '+(54+57*h)+' 3 50Z')
 }
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let elapsed=0,last=0,frame=0
 function tick(now){
  if(now-last>=40){
   if(last)elapsed+=Math.min(now-last,100)/1000
   last=now
   draw(elapsed)
  }
  frame=requestAnimationFrame(tick)
 }
 function sync(){
  cancelAnimationFrame(frame)
  last=0
  if(document.hidden||host.closest('[inert],[hidden]'))return
  if(reduced.matches){
   step=0
   elapsed=start=0
   next=1.1
   from=[0,0]
   blink=4.8
  }
  draw(elapsed)
  if(!reduced.matches)frame=requestAnimationFrame(tick)
 }
 const observer=new MutationObserver(sync)
 for(let el=host;el;el=el.parentElement)observer.observe(el,{attributes:true,attributeFilter:['hidden','inert']})
 document.addEventListener('visibilitychange',sync)
 reduced.addEventListener('change',sync)
 texture.onload=sync
 texture.src='eye-space.webp'
 sync()
}
animateLobbyEye()
const net=new Connection()
let savedRoomView=null
try{savedRoomView=JSON.parse(sessionStorage.orbitRoomView||'null')}catch{}
function restoreRoomView(r){
 const view=savedRoomView
 if(!view||view.key!==net.key)return
 savedRoomView=null
 requestAnimationFrame(()=>{
  if(r.state==='WAITING'&&view.profile){
   const me=r.players.find(p=>p.id===r.me)
   if(me){
    editProfile(me)
    if(typeof view.name==='string')profileName.value=view.name
    if(view.avatar!==undefined){pendingAvatar=view.avatar;markAvatar(pendingAvatar)}
    queueProfileSave(0)
   }
  }else if(r.state==='IN_PROGRESS'&&view.game){
   sequence.then(()=>restoreGameView(view.game,view.session===displayed?.game.id&&view.move===displayed?.game.move))
  }
  byId('shell').scrollTop=view.scroll||0
  document.scrollingElement.scrollTop=view.pageScroll||0
 })
}
window.addEventListener('pagehide',()=>{
 const view={key:net.key,profile:!!document.querySelector('#portraitPicker[open]'),menu:byId('menu').open,list:entryCard.classList.contains('turned'),scroll:byId('shell').scrollTop,pageScroll:document.scrollingElement.scrollTop}
 if(view.profile){view.name=profileName.value;view.avatar=pendingAvatar}
 if(net.state?.game){view.game=captureGameView();view.session=displayed?.game.id;view.move=displayed?.game.move}
 if(!net.state){view.entryName=byId('nickname').value;view.entryCode=byId('code').value;view.search=directoryName.value}
 sessionStorage.orbitRoomView=JSON.stringify(view)
})
function button(text,run,style=''){
 const el=document.createElement('button')
 el.textContent=text
 el.onclick=run
 el.className=style
 return el
}
// Reuse the game's live volume controls, including saved values and mute.
const soundMenu=document.createElement('dialog')
soundMenu.id='soundMenu'
soundMenu.setAttribute('aria-labelledby','soundHeading')
soundMenu.innerHTML='<h2 id="soundHeading">Настройки звука</h2><form method="dialog"><button>Готово</button></form>'
document.body.append(soundMenu)
const preferences=byId('preferences')
const pauseSlot=preferences.previousElementSibling
function restorePreferences(){
 if(soundMenu.contains(preferences)){
  preferences.open=false
  pauseSlot.after(preferences)
 }
}
soundMenu.addEventListener('close',()=>{if(!soundMenu.open)restorePreferences()})
const panelSettings=button('',()=>{
 soundMenu.querySelector('form').before(preferences)
 preferences.open=true
 soundMenu.showModal()
})
panelSettings.id='panelSettings'
panelSettings.setAttribute('aria-label','Настройки звука')
panelSettings.setAttribute('aria-haspopup','dialog')
panelSettings.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="#f1ecff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="8.94,4.61 10.01,4.25 10.10,1.57 13.90,1.57 13.99,4.25 15.06,4.61 16.07,5.11 18.03,3.28 20.72,5.97 18.89,7.93 19.39,8.94 19.75,10.01 22.43,10.10 22.43,13.90 19.75,13.99 19.39,15.06 18.89,16.07 20.72,18.03 18.03,20.72 16.07,18.89 15.06,19.39 13.99,19.75 13.90,22.43 10.10,22.43 10.01,19.75 8.94,19.39 7.93,18.89 5.97,20.72 3.28,18.03 5.11,16.07 4.61,15.06 4.25,13.99 1.57,13.90 1.57,10.10 4.25,10.01 4.61,8.94 5.11,7.93 3.28,5.97 5.97,3.28 7.93,5.11 8.94,4.61" stroke="#ffd2b2" stroke-width="1.7" fill="#3a2a3c"/><path stroke-width="2.1" stroke="#ffb36b" d="M8.5 11v3m3.5-6v8m3.5-6v3.5"/></svg>'
byId('entryFront').append(panelSettings)

const resumeRoom=byId('resumeRoom')
resumeRoom.onclick=()=>net.resume(net.resumeCode)
const leaveIcon=byId('leave')
leaveIcon.replaceChildren(byId('backHome').querySelector('svg').cloneNode(true))
leaveIcon.setAttribute('aria-label','Выйти из лобби')
function closeLobbyDialogs(){
 byId('portraitPicker')?.close()
 soundMenu.close()
 restorePreferences()
}
function showEntry(){
 displayed=null
 closeLobbyDialogs()
 nicknameDialog.close()
 byId('menu').close()
 byId('board').hidden=true
 byId('panel').hidden=false
 entryCard.hidden=false
 byId('entryFront').append(panelSettings)
 setDirectory(false,false)
 byId('entry').hidden=false
 byId('lobby').hidden=true
 lastListing=''
 directoryRooms=[]
 directoryName.value=''
 roomList.textContent='Поиск лобби…'
 roomList.classList.remove('empty-rooms')
 byId('roomsTotal').textContent=''
 directoryName.hidden=true
}
function enter(action,code){
 if(action==='JOIN'&&net.resumeCode===code&&net.resumeKey===savedSeat(code))return net.resume(code)
 const field=byId('nickname')
 const name=field.value.trim()
 if(!name||[...name].length>12){
  if(!directory.inert){
   // Keep the intended destination if the visitor has not entered a name yet.
   byId('code').value=code
   setDirectory(false,true,field)
  }else field.focus()
  return
 }
 localStorage.orbitNickname=sessionStorage.playerName=name
 net.send(action,{name,code,avatar:chosenAvatar})
}
byId('nickname').value=(sessionStorage.playerName||'').slice(0,12)
byId('joinForm').onsubmit=e=>{
 e.preventDefault()
 const code=byId('code').value.trim().toUpperCase()
 if(!code){byId('code').focus();return}
 enter('JOIN',code)
}
byId('create').onclick=()=>enter('CREATE')
byId('leave').onclick=()=>net.send('LEAVE')
const awayButton=button('В меню на 5 минут',()=>net.send('AWAY',{session:net.state.game.id}))
awayButton.id='away'
byId('quit').before(awayButton)
awayButton.insertAdjacentHTML('afterbegin','<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5v6h6M4 11a8.3 8.3 0 1 1 2.2 7M12 8.3v4l2.8 1.8"/></svg>')
byId('quit').onclick=()=>{
 const next=net.state.players.length>2?'Остальные продолжат играть.':'Партия завершится.'
 if(confirm('Покинуть партию без возможности вернуться? '+next))net.send('LEAVE')
}
byId('copy').onclick=async()=>{
 try{
  await navigator.clipboard.writeText(net.state.code)
  byId('notice').textContent='Код скопирован'
 }catch{prompt('Код лобби',net.state.code)}
}
byId('ready').onclick=e=>{
 e.stopPropagation()
 const r=net.state
 net.send('READY',{ready:!r.players.find(p=>p.id===r.me).ready,settingsVersion:r.settingsVersion})
}
byId('start').onclick=()=>net.send(net.state.state==='FINISHED'?'RESET':'START')


const choices=byId('options').querySelectorAll('[data-key]')
function highlightModes(){
 for(const b of choices)b.setAttribute('aria-pressed',String(byId(b.dataset.key).value===b.dataset.choice))

}
for(const b of choices)b.onclick=()=>{
 if(b.getAttribute('aria-pressed')==='true'||net.busy)return
 byId(b.dataset.key).value=b.dataset.choice
 highlightModes()
 const settings={min:2,view:byId('view').value,timing:byId('timing').value,max:+byId('max').value,mode:byId('mode').value,
  public:byId('public').value==='true',cards:+byId('cards').value}
 if(settings.min>settings.max){
  if(document.activeElement===byId('min'))settings.max=settings.min
  else settings.min=settings.max
 }

 net.send('SETTINGS',{settings}).finally(()=>{if(net.state)fillSettings(net.state.settings)})
}
function fillSettings(settings){


 for(const [key,value] of Object.entries({view:'3d',timing:'off',...settings})){
  if(key==='public')byId(key).value=String(value)
  else byId(key).value=value
 }
 highlightModes()
}
function controls(){
 const r=net.state
 const blocked=net.busy||!net.online
 // A directory timeout should not disable local controls on the front face.
 // Keep the seat lock while joining, sending a command or restoring a room.
 byId('entry').inert=net.busy||!!sessionStorage.orbitRoom
 roomList.inert=byId('entry').inert
 directoryName.disabled=byId('entry').inert
 resumeRoom.hidden=!!r||!net.resumeCode||!net.resumeKey||net.resumeKey!==savedSeat(net.resumeCode)
 const waiting=r?.players.filter(p=>!p.online)||[]
 const paused=r?.game&&r.state!=='STARTING'&&waiting.length>0
 // Stop moves, but leave the menu and the exit accessible while a peer reconnects.
 byId('playArea').inert=blocked||paused
 prizeButton.inert=blocked||paused
 const banner=byId('network')
 let message=''
 if(!net.online)message='Связь потеряна. Переподключаемся…'
 else if(paused){
  message='Пауза. Ждём '+waiting.map(p=>p.name).join(', ')
  const until=Math.min(...waiting.map(p=>p.reconnectUntil))
  if(Number.isFinite(until)){
   const left=Math.max(0,Math.ceil((until-Date.now()-net.clockOffset)/1000))
   message+=' · На возврат '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
  }
 }
 if(banner.textContent!==message)banner.textContent=message
 if(r?.game&&r.settings.timing==='on')tick()
 awayButton.disabled=blocked||!!pendingFrames||!r?.game
 byId('quit').disabled=blocked
 if(!r)return
 const host=r.players[0].id===r.me

 byId('options').disabled=blocked||!host||r.state!=='WAITING'
 byId('start').disabled=blocked||!!r.reason&&r.state!=='FINISHED'
 byId('ready').disabled=blocked||r.state!=='WAITING'
 byId('leave').disabled=blocked
}
const entryCard=byId('entryCard')
const flipDuration=320
entryCard.style.setProperty('--flip-duration',flipDuration+'ms')
const directory=byId('directory')
const directoryName=byId('directoryName')
const roomList=byId('list')
const reduceFlip=matchMedia('(prefers-reduced-motion: reduce)')
let flip=null
let lastListing='',directoryRooms=[]
directoryName.oninput=()=>{
 roomList.scrollTop=0
 showList(directoryRooms)
}

// Keep both faces mounted so text, focus and live data survive a turn.
function setDirectory(open,animate=true,focusAfter=null){
 if(animate&&(flip||net.busy||net.state))return
 flip?.cancel()
 flip=null
 entryCard.classList.toggle('turned',open)
 byId('openRooms').setAttribute('aria-expanded',String(open))
 if(open){
  roomList.hidden=false
  if(animate)net.poll()
 }
 const finish=()=>{
  flip=null
  entryCard.inert=false
  byId('entryFront').inert=open
  directory.inert=!open
  roomList.hidden=!open
  if(animate)(focusAfter||byId(open?'closeRooms':'openRooms')).focus({preventScroll:true})
 }
 if(!animate){finish();return}
 if(reduceFlip.matches){
  uiSound(open?'open':'close')
  finish()
  return
 }
 entryCard.inert=true
 foley.flip(open,flipDuration/1000)
 const frames=[
  {transform:'translateZ(0px) rotateZ(0deg) rotateY(0deg)',easing:'cubic-bezier(.43,0,.72,.54)'},
  {transform:'translateZ(-92px) rotateZ(-3deg) rotateY(-90deg)',offset:.48,easing:'cubic-bezier(.24,.43,.46,1)'},
  {transform:'translateZ(0px) rotateZ(0deg) rotateY(-180deg)'}
 ]
 const animation=entryCard.animate(frames,{duration:flipDuration,direction:open?'normal':'reverse'})
 flip=animation
 animation.onfinish=animation.oncancel=()=>{if(flip===animation)finish()}
}
reduceFlip.addEventListener('change',()=>{if(reduceFlip.matches)flip?.finish()})
byId('openRooms').onclick=()=>setDirectory(true)
byId('closeRooms').onclick=()=>setDirectory(false)
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||directory.inert||soundMenu.open||byId('shell').hidden)return
 if(directoryName.value){
  e.preventDefault()
  directoryName.value=''
  directoryName.dispatchEvent(new Event('input'))
 }else setDirectory(false)
})

function showList(allRooms){
 if(roomList.hidden)return
 directoryRooms=allRooms
 const query=directoryName.value.trim().toLowerCase()
 const rooms=query?allRooms.filter(room=>room.name.toLowerCase().includes(query)):allRooms
 const resumeCode=net.resumeCode&&net.resumeKey===savedSeat(net.resumeCode)?net.resumeCode:null
 // Polling must not steal focus or reset the scroll position.
 const signature=JSON.stringify([rooms,resumeCode,query,allRooms.length])
 if(signature===lastListing)return
 lastListing=signature
 const scroll=roomList.scrollTop
 const focused=roomList.contains(document.activeElement)?document.activeElement.dataset.code:null
 const items=document.createDocumentFragment()
 byId('roomsTotal').textContent=rooms.length
 directoryName.hidden=!allRooms.length&&!query
 roomList.classList.toggle('empty-rooms',!rooms.length)
 if(!rooms.length){
  const empty=byId('noRooms').content.cloneNode(true)
  if(query){
   empty.querySelector('strong').textContent='Лобби не найдено'
   empty.querySelector('span').textContent='Попробуйте другое имя'
  }
  items.append(empty)
 }
 for(const room of rooms){
  const row=byId('roomLine').content.firstElementChild.cloneNode(true)
  row.querySelector('b').textContent=Array.from(room.name)[0].toUpperCase()
  row.querySelector('strong').textContent=room.name
  row.querySelector('small span').textContent=room.n+' / '+room.max
  const resume=resumeCode===room.code
  const playing=room.state!=='WAITING'
  const full=room.n>=room.max
  const join=row.querySelector('button')
  join.dataset.code=room.code
  join.textContent=resume?'Вернуться':playing?'В игре':full?'Мест нет':'Войти'
  join.disabled=!resume&&(playing||full)
  join.classList.toggle('started',playing&&!resume)
  join.setAttribute('aria-label',join.textContent+' · '+room.name)
  join.onclick=()=>resume?net.resume(room.code):enter('JOIN',room.code)
  items.append(row)
 }
 roomList.replaceChildren(items)
 roomList.scrollTop=scroll
 if(focused){
  const next=Array.from(roomList.querySelectorAll('button:enabled')).find(b=>b.dataset.code===focused)
  const target=next||byId('closeRooms')
  target.focus({preventScroll:true})
 }
}
let loading=null
async function prepare(session){
 if(loading===session)return
 loading=session
 let action='LOADED'
 try{
  await Promise.all(['pilots.png','arrows.svg'].map(src=>{
   const image=new Image()
   image.src=src
   return image.decode()
  }))
  await document.fonts.ready
 }catch{action='FAILED'}
 while(net.state?.state==='STARTING'&&net.state.game.id===session){
  if(!net.busy&&net.online){
   await net.send(action,{session})
   if(net.state?.players.find(p=>p.id===net.state.me)?.loaded)break
  }
  await new Promise(resolve=>setTimeout(resolve,500))
 }
 if(loading===session)loading=null
}
function showRoom(r,enter=false){
 loadTableTextures()
 const active=r.state==='IN_PROGRESS'||(r.state==='FINISHED'&&r.game)
 if(active||r.state==='STARTING')closeLobbyDialogs()
 if(!active)nicknameDialog.close()
 if(!active)byId('menu').close()
 const host=r.players[0].id===r.me
 const me=r.players.find(p=>p.id===r.me)
 const starting=r.state==='STARTING'
 document.body.classList.toggle('flat-table',r.settings.view==='2d')
 byId('clock').hidden=r.settings.timing!=='on'
 byId('panel').hidden=active
 byId('board').hidden=!active
 const revealLobby=()=>{
  setDirectory(false,false)
  entryCard.hidden=true
  byId('copy').before(panelSettings)
  byId('entry').hidden=true
  byId('lobby').hidden=false
 }
 if(enter&&!active)window.lobbyFlight(true,revealLobby)
 else if(active||!byId('shell').inert)revealLobby()
 if(active){if(r.game.id!==net.finished)drawBoard(r);restoreRoomView(r);return}
 byId('title').textContent=''
 const codeLabel=document.createElement('strong')
 codeLabel.textContent=r.code
 byId('title').append(codeLabel)
 byId('count').textContent='Игроки · '+r.players.length+' / '+r.settings.max
 const readyButton=byId('ready')
 byId('members').replaceChildren()
 r.players.forEach((p,i)=>{
  const row=document.createElement('div')
  row.className='row'
  const avatar=document.createElement('div')
  avatar.className='portrait p'+i;setPortrait(avatar,p.avatar??i)
  const label=document.createElement('div')
  label.className='person'
  const nickname=document.createElement('span')
  nickname.className='nickname'
  nickname.textContent=p.name+(p.id===r.me?' (вы)':'')
  label.append(nickname)
  const tag=document.createElement('small')
  tag.textContent=!p.online?'Потеряно соединение':starting?(p.loaded?'Загружено':'Загрузка…'):p.ready?'Готов':'Не готов'
  if(!p.online||r.state!=='WAITING')label.append(tag)
  row.append(avatar,label)
  if(p.id===r.me){
   row.append(readyButton)
  }else if(r.state==='WAITING'){
   const readiness=document.createElement('span')
   readiness.className='playerReady'
   readiness.dataset.ready=String(p.ready)
   readiness.textContent=p.ready?'Готов':'Не готов'
   row.append(readiness)
  }
  if(p.id===r.me&&r.state==='WAITING'){
   row.tabIndex=0
   row.setAttribute('role','button')
   row.title='Изменить ник и аватарку'
   row.onclick=()=>editProfile(p)
   row.onkeydown=e=>{if(e.target===row&&(e.key==='Enter'||e.key===' ')){e.preventDefault();row.click()}}
  }
  if(host&&i&&r.state==='WAITING')label.append(button('Исключить',()=>net.send('KICK',{player:p.id}),'remove'))
  byId('members').append(row)
 })
 for(let i=r.players.length;i<r.settings.max;i++){
  const seat=document.createElement('div')
  seat.className='row emptySeat'
  seat.textContent='Пусто'
  byId('members').append(seat)
 }
 fillSettings(r.settings)
 byId('note').textContent=r.note||''
 byId('reason').textContent=r.result||(starting?'Подготовка игры…':'')
 byId('ready').hidden=r.state==='FINISHED'
 byId('ready').textContent=me.ready?'Готов':'Не готов'
 byId('ready').setAttribute('aria-pressed',String(me.ready))
 byId('start').hidden=!host
 byId('start').textContent=starting?'Запускаем…':r.state==='FINISHED'?'Вернуться в лобби':'Поехали'
 if(starting&&!me.loaded)prepare(r.game.id)
 restoreRoomView(r)
}
let roomNames=[],roomAvatars=[]
let displayed=null
let pendingFrames=0
let sequence=Promise.resolve()
function roundOver(r){
 if(net.state?.game?.id!==r.game.id)return
 net.finished=r.game.id
 net.send('SYNC',{finished:r.game.id})
 byId('status').textContent=r.result+' · Следующий раунд начнётся автоматически'
 byId('settings').disabled=false
}
function sendMove(data){
 const g=displayed.game
 byId('hand').style.opacity=''
 byId('actions').replaceChildren()
 return net.send('MOVE',{session:g.id,move:g.move,...data}).then(()=>{
  if(!pendingFrames&&net.state===displayed)render()
 })
}
function localIndex(r,id){
 const self=r.players.findIndex(p=>p.id===r.me)
 return (id-self+r.players.length)%r.players.length
}
function applyBoard(r,reset,notice=""){
 const g=r.game
 count=r.players.length
 revealed=[]
 roomNames=[]
 hands.length=count
 r.players.forEach((p,i)=>{
  const slot=localIndex(r,i)
  revealed[slot]=g.revealed?.[i]||[]
  roomNames[slot]=p.name;roomAvatars[slot]=p.avatar
  hands[slot]=slot?new Array(g.counts[i]):g.hand.map((c,index)=>({...c,index})).sort(compareCards)
 })
 if(reset){
  orbit.style.visibility=""
  pile.length=0
  deckPose=parseInt(g.id.slice(0,2),16)%3
  byId('settings').disabled=false
 }
 if(!pile.length||pile.at(-1).c!==g.top.c||pile.at(-1).v!==g.top.v){
  pile.push(g.top)
  angles.set(g.top,-16)
 }
 const top=pile.at(-1)
 if(top.c===4)discardColors.set(top,g.color)
 deck=new Array(g.deck)
 onlineRefill=g.refill??(pile.length>1)
 direction=g.dir
 syncOrbitDirection()
 if(reset)spin.play()
 color=g.color
 debt=g.debt
 turn=localIndex(r,g.turn)
 started=g.start-net.clockOffset
 chainedPlayers.clear()
 g.locks.forEach(id=>chainedPlayers.add(localIndex(r,id)))
 byId('hand').style.opacity=''
 tick()
 render(notice)
}
async function refillOnline(){
 await gatherDepth()
 pile.splice(0,pile.length-1)
 deck=new Array(Math.max(1,net.state?.game?.deck||1))
 deckPose=rollDeck()
 showPile()
 const stack=document.querySelector('.deck')
 paintDeck(stack)
 await animateRefill(stack)
}
async function replayMove(previous,r){
 const g=r.game
 const player=previous.game.turn
 const change=g.counts[player]-previous.game.counts[player]
 // Own draws are appended by the server before client-side sorting.
 const take=(slot,n)=>drawTo(slot,n,slot===0?g.hand.slice(-n):[])
 lock()
 if(g.snapped){
  const i=turn===0?hands[0].findIndex(c=>c.v==='snap'):0
  const indices=hands[0].filter((_,j)=>turn!==0||j!==i).map(c=>c.index).sort((a,b)=>a-b)
  const lost=g.snapped.map(j=>indices[j])
  const removed=hands[0].filter((_,j)=>turn!==0||j!==i).map((c,j)=>lost.includes(c.index)?j:-1).filter(j=>j>=0)
  await resolve(Math.max(i,0),g.color,g.top,null,removed)
 }else if(g.redealt){
  const i=turn===0?hands[0].findIndex(c=>c.v==='jesus'):0
  await resolve(Math.max(i,0),g.color,g.top,null,[...g.hand].sort(compareCards))
 }else if(g.swap!=null){
  const i=turn===0?hands[0].findIndex(c=>c.v==='swap'):0
  await resolve(Math.max(i,0),g.color,g.top,localIndex(r,g.swap))
 }else if(g.phantom||change<0){
  const i=turn===0?hands[0].findIndex(c=>c.c===g.top.c&&c.v===g.top.v):0
  await resolve(Math.max(i,0),g.color,g.top)
  for(let k=0;k<g.counts.length;k++){
   const gain=g.phantom?(k===g.phantom.target?g.phantom.count:0):g.counts[k]-previous.game.counts[k]
   if(gain>0)await take(localIndex(r,k),gain)
  }
 }else if(change>0){
  await take(turn,change)
 }
 for(const slot of chainedPlayers){
  if(g.locks.some(id=>localIndex(r,id)===slot))continue
  const el=slot===0?byId('hand'):document.querySelector('[data-player="'+slot+'"]')
  const canvas=el?.querySelector('.cardChains')
  if(canvas)await canvas.release()
 }
}
async function present(r){
 const previous=displayed
 const fresh=previous?.game.id!==r.game.id
 const changed=!fresh&&previous.players.length!==r.players.length
 const nextMove=!fresh&&!changed&&r.game.move===previous.game.move+1
 if(fresh&&previous?.state==='FINISHED')await collectCards().catch(console.error)
 if(!fresh&&!changed&&r.state===previous.state&&r.game.move===previous.game.move){
  if(r.game.alias&&!previous.game.alias){
   r.players.forEach((p,i)=>roomNames[localIndex(r,i)]=p.name)
   // Keep the current selection and its seat index while labels change.
   for(const el of document.querySelectorAll('[data-seat-name]'))el.textContent=roomNames[el.dataset.seatName]
   seats()
  }
  displayed=r
  showPrize(r)
  if(previous.players.some(p=>!p.online)&&r.players.every(p=>p.online))signalTurn()
  return
 }
 if(nextMove)await replayMove(previous,r)
 let moveText=''
 if(changed){
  nicknameDialog.close()
  const gone=previous.players.filter(p=>!r.players.some(o=>o.id===p.id))
  moveText=r.event==='PLAYER_LEFT'?r.note:'За столом осталось '+r.players.length+' · '+gone.map(p=>p.name).join(', ')+' вне игры'
 }else if(nextMove){
  const actor=previous.game.turn
  const delta=r.game.counts[actor]-previous.game.counts[actor]
  const card=r.game.top
  const name=previous.players[actor].name
  if(r.game.phantom)moveText='Фантом · '+r.players[r.game.phantom.target].name+' +'+r.game.phantom.count
  else if(r.game.snapped)moveText=name+' · Щелчок'
  else if(r.game.redealt)moveText=name+' · Хаос · по '+r.game.counts[0]
  else if(r.game.swap!=null)moveText=name+' ⇄ '+r.players[r.game.swap].name
  else if(delta<0)moveText=name+' · '+(names[card.v]||card.v)+(card.c===4?'':' · '+colors[card.c])
  else if(delta>0)moveText=name+' · добор '+delta
 }
 applyBoard(r,fresh,moveText)
 displayed=r
 if(fresh&&r.game.move===0&&(previous?.state==='FINISHED'||Date.now()+net.clockOffset-r.game.start<2500))await openingDeal()
 showPrize(r)
 if(r.state==='IN_PROGRESS')signalTurn()
 if(r.state==='FINISHED'){
  lock()
  byId('menu').close()
  byId('settings').disabled=true
  byId('status').textContent=r.result
  spin.pause()
  if(r.result==='Ничья'){effect('penalty');await new Promise(done=>setTimeout(done,2000))}
  else{
   effect('win')
   await new Promise(done=>finishRound(done))
  }
  roundOver(r)
 }
}
function drawBoard(r){
 pendingFrames++
 controls()
 sequence=sequence.then(()=>present(r)).catch(error=>{
  console.error(error)
  applyBoard(r,true)
  displayed=r
  showPrize(r)
  if(r.state==='FINISHED'){
   roundOver(r)
  }
 }).finally(()=>{
  pendingFrames--
  controls()
 })
}
showEntry()
if(savedRoomView&&!savedRoomView.key){
 if(typeof savedRoomView.entryName==='string')byId('nickname').value=savedRoomView.entryName
 if(typeof savedRoomView.entryCode==='string')byId('code').value=savedRoomView.entryCode
 if(typeof savedRoomView.search==='string')directoryName.value=savedRoomView.search
 if(savedRoomView.list)setDirectory(true,false)
 savedRoomView=null
}
controls()
net.poll()
document.addEventListener('visibilitychange',()=>{if(!document.hidden)net.poll()})
window.addEventListener('online',()=>{if(!net.online)net.poll()})

byId('code').addEventListener('input',()=>{byId('code').value=byId('code').value.replace(/[^0-9]/g,'').slice(0,6)})

window.turnEnd=()=>{
 const g=net.state?.game
 if(!g?.until)return
 return g.pausedMs!=null?Date.now()+g.pausedMs:g.until-net.clockOffset
}

byId('warmup').onclick=()=>{
 const me=net.state.players.find(p=>p.id===net.state.me)
 localStorage.orbitNickname=me.name
 if(me.avatar!=null)rememberAvatar(me.avatar)
 const {view='3d',timing='off',mode,max}=net.state.settings
 const params=new URLSearchParams({test:1,view,timing,mode,bots:max-1})
 location.href='game.html?'+params
}

const avatarChoices=new Map([
 [83,'Айсара'],[84,'Огненный титан'],[85,'Эйра'],[86,'Затмение'],[87,'Рубиновая владычица'],
 [88,'Повелитель глубин'],[89,'Соларис'],[90,'Аметистовый страж'],[91,'Богомол'],[92,'Лунный ветер'],
 [93,'Гелион'],[94,'Сирена'],[95,'Тень бездны'],[96,'Древний оракул'],[97,'Аврора'],
 [98,'Звёздный дракон'],[99,'Королева ночи'],[100,'Громовержец'],[101,'Лира'],[102,'Око вечности'],
 [2,'Лазурь'],[7,'Сирена · Классика'],[33,'Аврора · Классика']
])
const storedAvatar=localStorage.getItem('orbitAvatar')
let chosenAvatar=storedAvatar?.startsWith('data:image/jpeg;base64,')?storedAvatar:Number(storedAvatar)
if(typeof chosenAvatar!=='string'&&!avatarChoices.has(chosenAvatar))chosenAvatar=83
const entryAvatar=byId('entryAvatar')
function rememberAvatar(value){
 chosenAvatar=value
 setPortrait(entryAvatar.querySelector('.portrait'),value)
 localStorage.setItem('orbitAvatar',String(value))
}
setPortrait(entryAvatar.querySelector('.portrait'),chosenAvatar)
entryAvatar.onclick=()=>editProfile()
const portraitPicker=document.createElement('dialog')
portraitPicker.id='portraitPicker'
portraitPicker.setAttribute('aria-labelledby','profileHeading')
portraitPicker.innerHTML='<header><h2 id="profileHeading"></h2><button type="button" class="profileDone">Готово</button></header><div class="avatarGrid" role="group" aria-label="Галерея аватарок"></div>'
document.body.append(portraitPicker)
const profileDone=portraitPicker.querySelector('.profileDone')
profileDone.onclick=closeProfile
portraitPicker.oncancel=e=>{e.preventDefault();closeProfile()}
const avatarGrid=portraitPicker.querySelector('.avatarGrid')
for(const [i,name] of avatarChoices){
 const tile=button('',()=>chooseAvatar(i),'portrait')
 tile.setAttribute('aria-label',name)
 tile.title=name
 setPortrait(tile,i)
 avatarGrid.append(tile)
}
let profileMode=false,pendingAvatar,photoVersion=0
const profileName=document.createElement('input')
profileName.placeholder='Ваш ник'
profileName.setAttribute('aria-label','Ваш ник')
profileName.autocomplete='off'
const profileError=document.createElement('small')
profileError.setAttribute('role','alert')
const profilePreview=document.createElement('div')
profilePreview.className='profilePreview'
const previewAvatar=document.createElement('div')
previewAvatar.className='portrait previewAvatar'
previewAvatar.setAttribute('aria-label','Выбранная аватарка')
const profileFields=document.createElement('div')
profileFields.className='profileFields'
const photoInput=document.createElement('input')
photoInput.type='file'
photoInput.accept='image/*'
photoInput.hidden=true
const avatarName=document.createElement('strong')
const uploadPhoto=document.createElement('button')
uploadPhoto.type='button'
uploadPhoto.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V3m-5 5 5-5 5 5M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>Загрузить фото'
uploadPhoto.onclick=()=>photoInput.click()
photoInput.onchange=async()=>{
 const file=photoInput.files[0]
 photoInput.value=''
 if(!file||!portraitPicker.open)return
 const version=++photoVersion
 profileDone.disabled=true
 try{
  const photo=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const side=Math.min(photo.width,photo.height)
  canvas.getContext('2d').drawImage(photo,(photo.width-side)/2,(photo.height-side)/2,side,side,0,0,128,128)
  photo.close()
  let quality=.8,data=canvas.toDataURL('image/jpeg',quality)
  while(data.length>24000&&quality>.2){quality-=.1;data=canvas.toDataURL('image/jpeg',quality)}
  if(data.length>24000)throw Error('Фото слишком большое')
  if(version===photoVersion&&portraitPicker.open)chooseAvatar(data)
 }catch{
  if(version===photoVersion)profileError.textContent='Не удалось открыть фото. Выберите другое изображение.'
 }finally{
  if(version===photoVersion)profileDone.disabled=false
 }
}
profileFields.append(avatarName,profileName,uploadPhoto,photoInput)
profilePreview.append(previewAvatar,profileFields)
portraitPicker.querySelector('header').after(profilePreview)
portraitPicker.append(profileError)
function markAvatar(n){
 setPortrait(previewAvatar,n)
 avatarName.textContent=avatarChoices.get(n)||'Ваше фото'
 for(const el of avatarGrid.children)el.setAttribute('aria-pressed',String(+el.dataset.avatar===n))
}
function chooseAvatar(value){
 photoVersion++
 profileDone.disabled=false
 pendingAvatar=value
 profileError.textContent=''
 markAvatar(value)
 if(profileMode)queueProfileSave(0)
 else rememberAvatar(value)
}
function editProfile(p=null){
 profileDone.disabled=false
 profileMode=!!p
 pendingAvatar=p?.avatar??chosenAvatar
 profileName.value=p?.name||''
 profileName.hidden=!p
 avatarName.hidden=!!p
 byId('profileHeading').textContent=p?'Профиль':'Аватарка'
 profileError.textContent=''
 markAvatar(pendingAvatar)
 portraitPicker.classList.add('editing')
 portraitPicker.showModal()
 const selected=avatarGrid.querySelector('[aria-pressed=true]')
 avatarGrid.scrollTop=selected?selected.offsetTop-(avatarGrid.clientHeight-selected.offsetHeight)/2:0
}
function closeProfile(){
 if(portraitPicker.open)portraitPicker.close()
}
portraitPicker.onclose=()=>{
 photoVersion++
 if(profileMode&&net.state?.state==='WAITING')queueProfileSave(0)
 profileMode=false
 portraitPicker.classList.remove('editing')
}
let profileSaveTimer,desiredProfile,savingProfile=false
profileName.maxLength=12
profileName.oninput=()=>queueProfileSave(250)
profileName.onblur=()=>{if(profileMode)queueProfileSave(0)}
profileName.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();queueProfileSave(0)}}
function queueProfileSave(delay){
 const name=profileName.value.trim(),avatar=pendingAvatar
 if(!name||[...name].length>12){profileError.textContent='Ник от 1 до 12 символов';return}
 profileError.textContent=''
 desiredProfile={name,avatar,key:net.key}
 clearTimeout(profileSaveTimer)
 profileSaveTimer=setTimeout(saveProfileChanges,delay)
}
async function saveProfileChanges(){
 if(!desiredProfile||savingProfile)return
 const draft=desiredProfile
 if(net.key!==draft.key||net.state?.state!=='WAITING'){desiredProfile=null;return}
 if(net.busy||!net.online){profileSaveTimer=setTimeout(saveProfileChanges,250);return}
 const me=net.state.players.find(p=>p.id===net.state.me)
 if(me?.name===draft.name&&me.avatar===draft.avatar){desiredProfile=null;return}
 desiredProfile=null
 savingProfile=true
 try{
  await net.send('PROFILE',{name:draft.name,avatar:draft.avatar})
  const saved=net.state?.players.find(p=>p.id===net.state.me)
  if(net.key===draft.key&&saved?.name===draft.name&&saved.avatar===draft.avatar){
   localStorage.orbitNickname=sessionStorage.playerName=byId('nickname').value=draft.name
   rememberAvatar(draft.avatar)
  }else if(!desiredProfile&&net.key===draft.key){
   if(!net.online)desiredProfile=draft
   else profileError.textContent=byId('notice').textContent||'Попробуйте ещё раз'
  }
 }finally{
  savingProfile=false
  if(desiredProfile)profileSaveTimer=setTimeout(saveProfileChanges,250)
 }
}

// Keep the cards in the visible area when the keyboard reduces the viewport.
;(()=>{
 const fit=()=>{
  const view=window.visualViewport
  const w=view?.width||innerWidth,h=view?.height||innerHeight
  const scale=Math.max(.25,Math.min(1.25,(w-32)/336,(h-40)/568))
  const style=document.documentElement.style
  style.setProperty('--menu-scale',scale)
  style.setProperty('--menu-top',((view?.offsetTop||0)+(h-innerHeight)/2)+'px')
  style.setProperty('--menu-left',((view?.offsetLeft||0)+(w-innerWidth)/2)+'px')
 }
 window.addEventListener('resize',fit)
 window.visualViewport?.addEventListener('resize',fit)
 window.visualViewport?.addEventListener('scroll',fit)
 fit()
})()
