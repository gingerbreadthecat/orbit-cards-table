(()=>{
 const wall=document.getElementById('wall');
 if(!wall)return;
 const board=document.getElementById('board');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const layer=document.createElement('div');
 layer.className='floatCards';
 layer.setAttribute('aria-hidden','true');

 // Card ID, x, y, projected width, horizontal and vertical velocity, roll, pitch, yaw, spin per second, spin axis, depth change.
 const specs=[
  ['1ufo',.093,.326,.219,  .012,-.009,-23,10,-16, 30, .27,.96,-.38, .20],
  ['0comet',.888,.241,.179,-.009,.021, 21,-19,17,-18, .34,.20,1,.28],
  ['4eye',.816,.873,.166, .009,-.018,-24,24,17, 16, .37,-.28,1,-.25],
  ['37',.157,.849,.157,-.008,-.023,16,-24,9,-41, .62,.82,.16,.17],
  ['2snap',.259,.637,.107,-.002,.013,-16,27,22,19,.16,.89,.45,.32],
  ['1+2',.728,.396,.095,-.005,-.022,31,9,-8,-38,1,.14,.42,-.22],
  ['4shield',.237,.109,.081, .007,-.008,32,12,-23,18,.05,.22,1,.31],
  ['3jesus',.935,.573,.092,-.002,.021,16,5,21,-47,.61,.89,.72,.24],
  ['0⇄',.031,.615,.074,.009,-.018,24,22,-7,44,.8,.25,-.6,-.21],
  ['25',.718,.715,.068,-.006,.016,-21,14,32,18,.54,.23,.87,.19],
  ['4+4',.711,.049,.062,.007,.018,-24,-17,-9,24,.13,.86,.37,.31],
  ['4swap',.311,.895,.064,.006,-.019,15,12,11,39,.2,.91,-.62,.29],
  ['19',.335,.259,.055,-.007,.014,-35,7,9,24,.61,.14,-.94,.18]
 ];
 let seed=711;
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 const tiny=['0⊘','3+2','2⇄','1ufo','18','04','4✦','3jesus','4shield','4eye','25','4swap'];
 const points=[[.034,.095],[.145,.052],[.285,.323],[.21,.445],[.117,.63],[.343,.723],[.246,.965],[.04,.954],[.404,.049],[.595,.94],[.664,.275],[.809,.06],[.836,.469],[.938,.923],[.631,.663],[.96,.367],[.81,.67],[.977,.079],[.188,.751],[.304,.535],[.084,.443],[.682,.522],[.704,.944],[.531,.05],[.485,.975],[.283,.016],[.899,.774],[.065,.762],[.603,.132],[.397,.875],[.641,.835],[.641,.043]];
 for(const [x,y] of points){
  const u=rand();
  specs.push([tiny[Math.floor(rand()*tiny.length)],x,y,.015+u*u*.03,(rand()-.5)*.011,(rand()-.5)*.017,rand()*138-69,rand()*79-37,rand()*130-65,rand()*38+12,rand()-.5,rand()-.5,rand()-.5,.2]);
 }
 const cards=specs.map(([id,x,y,size,dx,dy,rz,rx,ry,spin,ax,ay,az,dz],i)=>{
  const el=document.createElement('div'),front=document.createElement('div'),back=document.createElement('div');
  el.className=i<10?'tumbler solid':'tumbler';
  face(front,{c:Number(id[0]),v:id.slice(1)});
  if(id==='1ufo'||id==='0comet'||id==='3jesus'){
   const texture={'1ufo':'blue-ghost','0comet':'red-skull','3jesus':'chaos'}[id];
   front.style.setProperty('--icon','url(menu-'+texture+'.webp)');
  }
  front.classList.add('floatCard');
  back.className='back';
  if(i<13){
   const gloss=document.createElement('span');
   gloss.className='finish';
   front.append(gloss);back.append(gloss.cloneNode());
  }
  el.append(front,back);
  const a=Math.min(1,.24+size*8.6);
  if(i>=13){
   Object.assign(el.style,{width:'54px',height:'72px'});
   for(const node of [front,back]){node.style.fontSize='32px';node.style.borderWidth='2px'}
  }
  for(const node of [front,back])node.style.opacity=a;
  return {el,front,back,x,y,size,dx,dy,rz,rx,ry,spin,ax,ay,az,dz,i,p:i*2.39};
 });
 cards.slice().sort((a,b)=>a.size-b.size).forEach((c,n)=>{c.el.style.zIndex=n+1;layer.append(c.el)});
 wall.replaceChildren(layer);
 let vw,vh,f,visible;
 function layout(){
  vw=innerWidth;vh=innerHeight;f=Math.max(vh*1.52,vw*1.08);
  layer.style.perspective=f+'px';
  visible=cards.filter(c=>{
   c.el.hidden=vw<560&&c.i>=13&&c.i%2===1;
   return !c.el.hidden;
  });
 }
 layout();
 addEventListener('resize',()=>{layout();if(reduce.matches)render(time)});
 const rad=Math.PI/180;
 function render(t){
  const unit=Math.min(vh, vw*.86);
  const arc=Math.sin(t*.145)/.145,wave=1-Math.cos(t*.145);
  for(const c of visible){
   const {el,front,back,x,y,size,dx,dy,rz,rx,ry,spin,ax,ay,az,dz,i,p}=c;
   const cx=(x-.5+dx*arc-.017*wave*Math.sin(p))*vw;
   const cy=(y-.5+dy*arc+.04*wave*Math.cos(p))*vh;
   const base=i>=13?54:180, scale=unit*size/base, d=1+dz*Math.sin(.153*t+p*.3);
   const z=f*(1-1/d);
   const roll=rz+Math.sin(p+t*.26)*10;
   // Orient in the local view plane first, then tumble about a fixed axis through the center.
   const tiltX=rx+Math.atan(cy/f)/rad, tiltY=ry-Math.atan(cx/f)/rad;
   const phase=t*spin;
   el.style.transform='translate3d('+(cx/d-base/2)+'px,'+(cy/d-base*2/3)+'px,'+z+'px) scale3d('+scale+','+scale+','+scale+') rotate3d('+[ax,ay,az,phase+'deg'].join(',')+') rotateZ('+roll+'deg) rotateY('+tiltY+'deg) rotateX('+tiltX+'deg)';
   if(i<13){
    const sweep=50+83*Math.sin((phase+ry)*rad+p*.7);
    front.lastChild.style.backgroundPosition='center,'+sweep+'% center';
    back.lastChild.style.backgroundPosition='center,'+(100-sweep)+'% center';
   }
  }
 }
 let flight=null,last=performance.now(),time=0,frameId;
 window.isFlying=()=>!!flight;
 window.flyWall=(dx,draw,progress,duration)=>{flight={dx,draw,progress,duration,elapsed:0,previous:0};last=performance.now()};
 function frame(now){
  frameId=requestAnimationFrame(frame);
  if(board&&!board.hidden){
   finishFlight();
   last=now;return
  }
  const dt=Math.min(.04,(now-last)/1000);last=now;
  let drift=1,roll=0;
  if(flight){
   const f=flight;
   f.start??=now;f.elapsed=(now-f.start)/1000;
   const t=Math.min(1,f.elapsed*1000/f.duration);
   // Smooth acceleration at both ends, with continuous motion in the middle.
   const k=f.progress(t);
   drift=1-16*t*t*(1-t)*(1-t);
   const u=Math.max(0,(t-.28)/.72);
   roll=Math.sign(f.dx)*2.5*Math.sin(2.6*Math.PI*u)*Math.sin(Math.PI*Math.min(1,u*3)/2)**2*(1-u*u)**3;
   f.draw(k,t===1);
   if(t===1)flight=null;
  }
  window.menuFrame?.(now,roll);
  time+=dt*drift;
  render(time);
 }
 function finishFlight(){
  if(!flight)return;
  const pending=flight;
  flight=null;
  pending.draw(1,true);
 }
 function syncMotion(){
  cancelAnimationFrame(frameId);
  last=performance.now();
  if(reduce.matches){
   finishFlight();
   window.menuFrame?.(last,0);
   render(0);
  }else{
   render(time);
   frameId=requestAnimationFrame(frame);
  }
 }
 syncMotion();
 reduce.addEventListener?.('change',syncMotion);
})();
