(()=>{
 const network=document.querySelector('#shell')
 const practice=document.createElement('section')
 practice.id='practice'
 practice.hidden=true
 const card=document.createElement('div')
 card.className='practice-card'
 const back=document.getElementById('backHome').cloneNode(true)
 back.id='practiceBack'
 back.href='room.html'
 document.getElementById('backHome').hidden=true
 const solo=document.createElement('form')
 solo.action='game.html'
 solo.innerHTML=`<input type="hidden" name="test" value="1">
 <fieldset id="soloOptions" aria-label="Настройки одиночной игры"></fieldset>
 <button type="submit">Начать игру ›</button>`
 const fields=solo.querySelector('fieldset')
 for(const item of document.querySelectorAll('#options > [data-key=view], #options > .seats:not(.accessTiles)')){
  const tile=item.cloneNode(true)
  if(tile.querySelector('[data-key=max]')){
   tile.setAttribute('aria-label','Ботов')
   tile.querySelector('span').textContent='Ботов'
   tile.querySelectorAll('button').forEach((btn,i)=>{
    btn.dataset.key='bots'
    btn.dataset.choice=btn.textContent=String(i+1)
   })
  }
  fields.append(tile)
 }
 for(const [key,value] of Object.entries({view:'3d',timing:'off',bots:'3',mode:'stack'})){
  const input=document.createElement('input')
  input.type='hidden'
  input.name=key
  fields.append(input)
  const buttons=fields.querySelectorAll('[data-key='+key+']')
  function choose(choice){
   input.value=choice
   sessionStorage.setItem('orbitTraining.'+key,choice)
   for(const btn of buttons)btn.setAttribute('aria-pressed',String(btn.dataset.choice===choice))
  }
  for(const btn of buttons){
   btn.type='button'
   btn.onclick=()=>choose(btn.dataset.choice)
  }
  const saved=sessionStorage.getItem('orbitTraining.'+key)
  choose([...buttons].some(btn=>btn.dataset.choice===saved)?saved:value)
 }
 card.append(back,solo)
 const handPreview=Array.from({length:8},()=>Math.floor(Math.random()*40)).sort((a,b)=>a-b)
 for(const sample of [...document.querySelectorAll('#options .sample'),...fields.querySelectorAll('.sample')]){
  sample.setAttribute('aria-hidden','true')
  sample.replaceChildren(...handPreview.map((n,i)=>{
   const tile=document.createElement('span')
   tile.textContent=n%10
   tile.style.backgroundColor=['#dc1425','#0649df','#098830','#f4bd00'][Math.floor(n/10)]
   tile.style.transform='translateY('+((i-3.5)**2*.23)+'px) rotate('+((i-3.5)*4)+'deg)'
   return tile
  }))
 }
 practice.append(card)
 document.body.append(practice)
 let room=network
 function selectPanel(){
  room=new URLSearchParams(location.search).has('training')?practice:network
  practice.hidden=room!==practice
  network.hidden=room!==network
 }
 selectPanel()
 const flights=['back','forward'].map(dir=>new Audio('flight-'+dir+'.wav'))
 const volume=document.getElementById('sound')
 const effects=document.getElementById('effects')
 function syncFlightVolume(){for(const clip of flights)clip.volume=(document.hidden?0:.58)*volume.valueAsNumber*effects.valueAsNumber/10000}
 volume.addEventListener('input',syncFlightVolume)
 effects.addEventListener('input',syncFlightVolume)
 function flightSound(to){
  syncFlightVolume()
  for(const clip of flights)clip.pause()
  const clip=flights[Number(to)]
  if(!clip.volume)return
  duckMusic(.82)
  clip.currentTime=0
  clip.play().catch(()=>{})
 }

 window.syncFlightVolume=syncFlightVolume
 const panel=document.querySelector('#panel'),wall=document.querySelector('#wall')
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 let phase=0,previousTime
 const smooth=t=>t*t*t*(10+t*(-15+6*t))
 window.menuFrame=(now,roll)=>{
  const dt=previousTime===undefined?0:Math.min(50,now-previousTime)
  previousTime=now
  phase+=dt*Math.PI/2600
  const wave=Math.sin(phase)
  const tilt=(0.35*wave+roll)+'deg'
  const shift=0.8*wave+roll*1.6
  const profile=document.querySelector('#portraitPicker[open]')
  for(const node of [room===practice?card:panel,profile]){
   if(!node)continue
   if(node.hidden)continue
   node.style.rotate=tilt
   node.style.translate=shift+'px 0'
  }
  wall.style.rotate=roll*.52+'deg'
 }
 // Accelerate away, then coast into the last few pixels of the new panel.
 function travelCurve(t){
  if(t<.76)return 1.014*smooth(t/.76)
  return 1+.014*(1-smooth((t-.76)/.24))
 }
 let landing=null
 window.lobbyFlight=(to,swap,overlay=null)=>{
  if(landing)landing()
  if(motion.matches){swap();return}
  const dx=innerWidth*2.12*(to?1:-1)
  let changed=false
  network.inert=practice.inert=true
  if(overlay)overlay.inert=true
  function switchCard(){
   if(changed)return
   changed=true
   room.style.transform=""
   if(overlay)overlay.style.transform=""
   swap()
   network.scrollTop=0
  }
  landing=()=>{
   switchCard()
   room.style.transform='translate3d(0,0,0)'
   if(overlay){overlay.style.transform='';overlay.inert=false}
   network.inert=practice.inert=false
   landing=null
  }
  flightSound(to)
  window.flyWall(dx,(k,done)=>{
   if(k>=.5)switchCard()
   const moving=overlay&&(changed===to)?overlay:room
   const shift=dx*((changed?1:0)-k)
   const arc=Math.min(1,Math.abs(shift)/innerWidth)
   moving.style.transform='perspective(1050px) translate3d('+shift+'px,'+(-arc*16)+'px,'+(-arc*135)+'px) rotateY('+(-shift/innerWidth*21)+'deg) rotateZ('+(shift/innerWidth*4)+'deg)'
   if(done&&landing)landing()
  },travelCurve,1120)
 }

 function navigate(){
  const to=new URLSearchParams(location.search).has('training')
  if(to!==(room===practice))window.lobbyFlight(to,selectPanel)
 }
 back.onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
  e.preventDefault()
  history.pushState(null,'',back.href)
  navigate()
 }
 addEventListener('popstate',navigate)
})()
