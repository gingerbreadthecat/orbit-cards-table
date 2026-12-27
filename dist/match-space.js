(()=>{
 const canvas=document.querySelector('#space')
 const c=canvas.getContext('2d',{alpha:false})
 const board=document.getElementById('board')
 const sky=new Image()
 sky.src='menu-bg.webp'
 const still=matchMedia('(prefers-reduced-motion: reduce)')
 const {sin,cos,PI}=Math, tau=2*PI
 const stars=Array.from({length:420},()=>[Math.random(),Math.random(),Math.random()])
 function oval(x,y,a,b,color){
  c.fillStyle=color
  c.beginPath()
  c.ellipse(x,y,a,b,0,0,tau)
  c.fill()
 }
 function glow(x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color)
  g.addColorStop(1,color.slice(0,7)+'00')
  c.fillStyle=g
  c.fillRect(x-r,y-r,2*r,2*r)
 }
 function box(x,y,w,h,color){
  c.fillStyle=color
  c.fillRect(x,y,w,h)
 }
 function comet(t,w,h){
  const n=Math.floor(t/5), f=t%5/2
  if(f>1)return
  c.save()
  c.translate(w*((n%2?.42:1.04)-f*.55),h*(f*.68-.12))
  c.rotate(-Math.atan2(h*.68,w*.55))
  const tail=c.createLinearGradient(0,0,210,0)
  tail.addColorStop(0,'#eaffff')
  tail.addColorStop(.18,'#70ddff99')
  tail.addColorStop(1,'#737aff00')
  c.globalAlpha*=sin(PI*f)
  for(const a of [-.025,0,.025]){
   c.rotate(a)
   oval(104,0,105,a?1:2.3,tail)
  }
  glow(0,0,19,'#64deff')
  oval(0,0,4,2,'white')
  c.restore()
 }
 function satellite(t,broken,station){
  c.rotate(broken?t*.65:-.35+.15*sin(t))
  const metal=c.createLinearGradient(0,-10,0,10)
  ;['#d7faff','#889bc2','#363459','#101329'].forEach((v,i)=>metal.addColorStop(i/3,v))
  for(const side of [-1,1]){
   c.save()
   c.scale(side,1)
   box(0,-2,22,4,metal)
   if(broken&&side===1){
    c.translate(25,21)
    c.rotate(t)
    for(let i=1;i<6;i++)box(i*8,12*sin(i),3,2,'#acb8d5')
   }
   for(let i=0;i<(station?2:1);i++){
    const x=18+i*39
    box(x,-12,37,24,'#98a7cb')
    for(let j=0;j<6;j++)for(let k=0;k<4;k++)
     box(x+1+j*6,k*6-11,5,5,k?'#20326b':'#466ccc')
   }
   c.restore()
  }
  if(station){
   box(-4,-31,8,62,metal)
   for(const y of [-27,27])box(-15,y-4,30,9,metal)
   c.strokeStyle='#acbde2'
   c.lineWidth=3
   c.beginPath();c.ellipse(0,0,22,33,0,0,tau);c.stroke()
  }
  box(-12,-9,24,18,metal)
  oval(0,-10,12,4,'#dde4ff')
  box(-1,-18,2,9,'#94aec9')
  if(sin(t*6)>0)glow(0,-18,8,broken?'#ff643a':'#63ffff')
 }
 function visitor(t){
  c.rotate(.16*sin(t*3))
  glow(0,0,42,'#25ffcf99')
  oval(0,-5,16,15,'#8deaff99')
  oval(0,-8,8,9,'#9bffcc')
  for(const s of [-1,1])oval(s*4,-9,2,3,'#08132a')
  oval(0,1,30,7,'#a5cbef')
  oval(0,4,27,6,'#27264f')
  for(let i=-3;i<=3;i++)oval(i*7,4,2,1.6,sin(t*7+i)>0?'white':'#5fffd7')
 }
 function titan(t){
  glow(0,0,195,'#9c62ffbb')
  c.strokeStyle='#efb7ff99'
  for(let i=0;i<3;i++){
   c.beginPath();c.ellipse(0,-25,115+i*10,100+i*10,t*.1,0,tau);c.stroke()
  }
  for(const s of [-1,1]){
   c.save()
   c.scale(s,1)
   const fog=c.createLinearGradient(0,-80,0,146)
   fog.addColorStop(0,'#080721')
   fog.addColorStop(.65,'#171138')
   fog.addColorStop(1,'#26145200')
   c.fillStyle=fog
   c.beginPath()
   c.moveTo(-1,-98);c.quadraticCurveTo(58,-90,57,-30)
   c.lineTo(86,-65);c.lineTo(66,15);c.lineTo(38,42)
   c.lineTo(132,72);c.lineTo(185,146);c.lineTo(-1,146);c.fill()
   c.rotate(-.27)
   glow(25,-3,27,'#ed74ff')
   oval(25,-3,15,3,'#fff4ff')
   c.restore()
  }
  glow(0,-48,23,'#62eaff')
  oval(0,-48,4,11,'white')
 }
 // Cache the spiral arms so only their orbit and inclination change per frame.
 function spiral(color){
  const layer=document.createElement('canvas')
  layer.width=layer.height=300
  const g=layer.getContext('2d')
  g.fillStyle=color
  for(let i=0;i<9500;i++){
   const r=145*Math.random(),a=r*.043+i%3*tau/3+Math.random()**3
   g.globalAlpha=(1-r/145)*.55
   g.fillRect(150+r*cos(a),150+r*sin(a),1.6,1.6)
  }
  return layer
 }
 const arms=[spiral('#86dfff'),spiral('#ffa8ed')]
 function collision(f){
  c.globalCompositeOperation='lighter'
  for(const [i,layer] of arms.entries()){
   const s=i?1:-1
   c.save()
   c.translate(s*105*cos(f*PI),s*24*sin(tau*f))
   c.rotate(s*.47)
   c.scale(1,.42)
   c.rotate(s*f*4)
   c.drawImage(layer,-150,-150)
   glow(0,0,52,'#ffa6d7')
   glow(0,0,18,'#fffae5')
   c.restore()
  }
  glow(0,0,95,'#ffd9ff'+Math.round(160*sin(PI*f)**30).toString(16).padStart(2,'0'))
 }
 function paint(t,eventTime=t){
  const w=canvas.width,h=canvas.height,u=Math.min(w,h)/720
  box(0,0,w,h,'#040619')
  if(sky.naturalWidth){
   const H=Math.max(h*1.52,w*.76),W=H*sky.naturalWidth/sky.naturalHeight
   c.drawImage(sky,(w-W)/2+W*.028*sin(t*.09),h*.5-H*(.414+.018*sin(t*.13)),W,H)
  }
  box(0,0,w,h,'#03051c55')
  c.save()
  c.scale(u,u)
  const W=w/u,H=h/u
  for(const [a,b,z] of stars){
   const x=(a*W+t*(2+38*z**4))%W,y=(b*H+t*5*z)%H
   c.globalAlpha=.48+.31*sin(a*233+t*(1+z))
   oval(x,y,.5+z**5*1.6,.5+z**5,'#cceaff')
   if(z>.96)glow(x,y,9,'#859aff88')
  }
  c.globalAlpha=1
  const slot=Math.floor(eventTime/22)%8,f=eventTime%22/22
  c.save()
  c.globalAlpha=Math.min(1,f*7,(1-f)*7)
  if(slot===2||slot===6){
   c.translate(W*(W>900?.25:.31),H*.16)
   c.scale(.78,.78)
   collision(f)
  }else if(slot===5){
   c.translate(W*(.71+.1*f),H*(.24-.08*f))
   titan(t)
  }else{
   const alien=slot===1||slot===7
   c.translate((W+220)*(slot%2?f:1-f)-110,H*(alien?.13+.046*sin(f*15):.65-.55*f))
   if(alien)visitor(t)
   else satellite(t,slot===3,slot===0||slot===4)
  }
  c.restore()
  comet(t+.45,W,H)
  comet(t+2.9,W,H)
  c.restore()
 }
 let t=0,last=0,frame
 function loop(now){
  if(document.hidden||still.matches)return
  t+=Math.min(.08,(now-last)/1000)
  last=now
  paint(t)
  frame=requestAnimationFrame(loop)
 }
 function reset(){
  cancelAnimationFrame(frame)
  if(board?.hidden)return
  const scale=Math.min(devicePixelRatio,1920/Math.max(innerWidth,innerHeight))
  canvas.width=innerWidth*scale
  canvas.height=innerHeight*scale
  last=performance.now()
  paint(t)
  if(!still.matches&&!document.hidden)frame=requestAnimationFrame(loop)
 }
 if(board)new MutationObserver(reset).observe(board,{attributes:true,attributeFilter:['hidden']})
 sky.onload=reset
 still.addEventListener('change',reset)
 document.addEventListener('visibilitychange',reset)
 addEventListener('resize',reset)
 reset()
})()
