(()=>{
 const board=document.getElementById('board')
 const outer=document.getElementById('wall');const wall=document.createElement('div');wall.style.cssText='position:absolute;inset:0';outer.append(wall);const tiles=new Map()
 const cards=['0comet','1ufo','3⇄','27','4shield','1+2','0⊘','4eye','25','32','0+2','4✦','18','2⇄','3⊘','4+4','03','19','2+2','36']
 let x=0,y=0,last=0,angle=.4,target=.4,change=0,cols,rows,w,h,prev=''
 try{const saved=JSON.parse(sessionStorage.orbitWallState||'null');if(saved){x=saved.x;y=saved.y;angle=saved.angle;target=angle}}catch{}
 let flight=null;window.isFlying=()=>!!flight
 wall.style.willChange="transform"
 function fill(){
  const left=Math.floor(x/w)-2,top=Math.floor(y/h)-2
  const key=left+','+top
  if(prev===key)return
  prev=key
  for(const [id,t] of tiles)if(t.i<left||t.i>=left+cols||t.j<top||t.j>=top+rows){t.el.remove();tiles.delete(id)}
  for(let j=top;j<top+rows;j++)for(let i=left;i<left+cols;i++){
   const id=i+','+j
   if(tiles.has(id))continue
   let hash=Math.imul(i,374761393)^Math.imul(j,668265263)
   hash=Math.imul(hash^(hash>>>13),1274126177)
   const card=cards[((hash^(hash>>>16))>>>0)%cards.length]
   const el=document.createElement('div')
   face(el,{c:+card[0],v:card.slice(1)})
   el.style.left=(i+(j&1)*.5)*w+'px'
   el.style.top=j*h+'px'
   wall.append(el)
   tiles.set(id,{el,i,j})
  }
 }
 function resize(){
  w=Math.round(Math.max(60,Math.min(innerWidth/6,innerHeight/5,136)))
  h=Math.ceil((w-4)*4/3)+4
  cols=Math.ceil(innerWidth/w)+5;rows=Math.ceil(innerHeight/h)+5
  wall.style.setProperty('--width',w-4+'px')
  tiles.clear();wall.replaceChildren();prev='';fill()
 }
 window.flyWall=(dx,draw,progress,duration)=>{flight={dx,draw,progress,duration,elapsed:0,previous:0};last=performance.now()}
 let gpu
 addEventListener('DOMContentLoaded',async()=>{
  if(!window.OrbitWall||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  try{
   gpu=await window.OrbitWall.start(outer)
   outer.querySelector('canvas').addEventListener('webglcontextlost',()=>{gpu=null;prev='';fill();wall.hidden=false})
  }catch(error){console.warn('DOM wall fallback',error)}
 })
 function frame(now){
  if(board&&!board.hidden){requestAnimationFrame(frame);return}
  const dt=Math.min(.04,(now-last)/1000);last=now
  if(now>change){target=angle+(Math.random()-.5)*3.6;change=now+2500+Math.random()*3500}
  angle+=(target-angle)*dt*.6
  
  let drift=1,roll=0
  if(flight){
   const f=flight
   f.start??=now;f.elapsed=(now-f.start)/1000
   const t=Math.min(1,f.elapsed*1000/f.duration)
   // Smooth acceleration at both ends, with continuous background drift.
   const k=f.progress(t)
   drift=1-16*t*t*(1-t)*(1-t)
   x+=f.dx*(k-f.previous)
   f.previous=k
   const u=Math.max(0,(t-.28)/.72)
   roll=Math.sign(f.dx)*2.5*Math.sin(2.6*Math.PI*u)*Math.sin(Math.PI*Math.min(1,u*3)/2)**2*(1-u*u)**3
   f.draw(k,t===1)
   if(t===1)flight=null
  }
  window.menuFrame?.(now,roll)
  x+=Math.cos(angle)*dt*32*drift
  y+=Math.sin(angle)*dt*32*drift
  if(gpu){gpu(x,y,w,h);wall.hidden=true}else fill()
  wall.style.transform='translate3d('+(-x)+'px,'+(-y)+'px,0)'
  requestAnimationFrame(frame)
 }
 resize();wall.style.transform='translate3d('+(-x)+'px,'+(-y)+'px,0)';addEventListener('resize',resize)
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)requestAnimationFrame(frame)
})()
