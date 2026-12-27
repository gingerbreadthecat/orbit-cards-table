(()=>{
 const wall=document.getElementById('wall');
 if(!wall)return;
 const board=document.getElementById('board');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const layer=document.createElement('div');
 layer.className='floatCards';
 layer.setAttribute('aria-hidden','true');
 const deck=[
  {c:1,v:'+2',x:.085,y:.18,z:.62,rx:12,ry:-24,rz:-14,vx:.10,vy:.21,vz:.07,amp:1,ph:.4},
  {c:3,v:'7',x:.895,y:.15,z:.14,rx:-16,ry:18,rz:16,vx:-.08,vy:-.17,vz:-.06,amp:.85,ph:2.1},
  {c:4,v:'eye',x:.105,y:.55,z:-.42,rx:8,ry:32,rz:22,vx:.06,vy:.13,vz:.05,amp:.7,ph:4},
  {c:2,v:'⇄',x:.91,y:.58,z:.6,rx:-10,ry:26,rz:-8,vx:-.09,vy:-.2,vz:.06,amp:1.05,ph:1.3},
  {c:4,v:'shield',x:.21,y:.9,z:.3,rx:18,ry:-12,rz:12,vx:.07,vy:.16,vz:-.05,amp:.9,ph:5.2},
  {c:1,v:'9',x:.81,y:.9,z:-.56,rx:-14,ry:-28,rz:-18,vx:-.06,vy:-.12,vz:.05,amp:.75,ph:3.3},
  {c:0,v:'comet',x:.37,y:.07,z:-.74,rx:10,ry:14,rz:24,vx:.05,vy:.1,vz:-.04,amp:.6,ph:.9},
  {c:4,v:'✦',x:.65,y:.08,z:.22,rx:-18,ry:-20,rz:-10,vx:-.07,vy:.15,vz:.06,amp:.85,ph:2.8},
  {c:2,v:'5',x:.97,y:.82,z:-.1,rx:14,ry:8,rz:18,vx:.08,vy:-.14,vz:-.05,amp:.7,ph:4.7},
  {c:3,v:'1',x:.03,y:.84,z:.04,rx:-8,ry:-30,rz:-16,vx:-.06,vy:.12,vz:.05,amp:.8,ph:1.8},
  {c:4,v:'ufo',x:.76,y:.34,z:-.78,rx:12,ry:22,rz:10,vx:.05,vy:-.11,vz:.04,amp:.6,ph:5.8},
  {c:0,v:'8',x:.25,y:.36,z:-.8,rx:-10,ry:-16,rz:-22,vx:-.05,vy:.11,vz:-.04,amp:.6,ph:3.9}
 ];
 const cards=deck.map(spec=>{
  const el=document.createElement('div');
  face(el,{c:spec.c,v:spec.v});
  el.classList.add('floatCard');
  el.style.zIndex=String(Math.round(100+spec.z*40));
  layer.append(el);
  return {...spec,el};
 });
 wall.replaceChildren(layer);
 let vw=innerWidth,vh=innerHeight;
 addEventListener('resize',()=>{vw=innerWidth;vh=innerHeight;if(reduce.matches)render(time)});
 const rad=Math.PI/180;
 function render(time){
  const base=Math.max(58,Math.min(150,Math.min(vw,vh)*.2));
  for(const card of cards){
   const bob=Math.min(1,Math.min(vw,vh)/720);
   const x=card.x*vw+Math.sin(time*(.19+card.vy*.22)+card.ph)*vw*.028*card.amp*bob
    +Math.sin(time*.11+card.ph*1.9)*vw*.012*card.amp*bob;
   const y=card.y*vh+Math.cos(time*(.23+card.vx*.25)+card.ph*1.3)*vh*.045*card.amp*bob
    +Math.sin(time*.13+card.ph*.7)*vh*.016*card.amp*bob;
   const rx=(card.rx+time*card.vx/rad)*rad+Math.sin(time*.37+card.ph)*14*rad;
   const ry=(card.ry+time*card.vy/rad)*rad+Math.cos(time*.29+card.ph*1.7)*20*rad;
   const rz=(card.rz+time*card.vz/rad)*rad+Math.sin(time*.24+card.ph*.6)*9*rad;
   const width=base*(1+card.z*.55);
   const blur=card.z>0?Math.pow(card.z,1.25)*8:0;
   const tone=card.z<0?1+card.z*.12:1;
   const light=tone*(.74+.12*Math.abs(Math.cos(ry)*Math.cos(rx)));
   card.el.style.setProperty('--w',width.toFixed(1)+'px');
   card.el.style.transform='translate3d('+(x-width/2).toFixed(1)+'px,'+(y-width/2*4/3).toFixed(1)+'px,0) rotateZ('+rz.toFixed(3)+'rad) rotateX('+rx.toFixed(3)+'rad) rotateY('+ry.toFixed(3)+'rad)';
   card.el.style.filter='blur('+blur.toFixed(2)+'px) brightness('+light.toFixed(3)+')';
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
