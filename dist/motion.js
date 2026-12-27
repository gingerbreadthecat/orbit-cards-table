// All path coordinates are screen pixels. Only the travelling copy is transformed.
const motion=(()=>{
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const tau=2*Math.PI;
 const clamp=x=>Math.min(1,Math.max(0,x));
 const ease=t=>1-(1-t)**3;
 const center=el=>{
  const r=el.getBoundingClientRect();
  return [r.left+r.width/2,r.top+r.height/2];
 };
 function path(dx,dy,scale=1,angle=0,startAngle=0,bend=0,mode='play',initial=1){
  const high=mode==='art',deal=mode==='deal';
  const rise=Math.min(innerHeight*(high?.135:deal?.044:.082),Math.hypot(dx,dy)*.26);
  const frames=[];
  for(let i=0;i<=24;i++){
   const t=i/24,u=t*t*(3-2*t),lift=4*u*(1-u);
   const x=dx*u+bend*lift;
   const y=dy*u-rise*lift;
   const roll=startAngle+(angle-startAngle)*u+lift*(bend<0?-1:1)*(high?19:deal?11:7);
   const size=(initial+(scale-initial)*u)*(1+lift*(high?.32:deal?.07:.155));
   frames.push({transform:'perspective(850px) translate3d('+x+'px,'+y+'px,0) rotate('+roll+'deg) rotateX('+lift*(high?-21:12)+'deg) scale('+size+')'});
  }
  return frames;
 }
 function settle(el,heavy=false){
  if(!el||reduce.matches)return;
  el.animate([{scale:'1.045 .96'},{scale:heavy?'.94 1.07':'.98 1.023',offset:.35},{scale:'1'}],{duration:heavy?285:178,easing:'ease-out'});
 }
 function riffle(el,i,pass){
  const side=(i+pass)%2?1:-1;
  return el.animate([
   {transform:'none'},
   {transform:'translate('+side*76+'%,-13%) rotate('+side*14+'deg)',offset:.38},
   {transform:'translate('+side*39+'%,-32%) rotate('+side*-8+'deg)',offset:.63},
   {transform:'translate(0,4%) scale(1.025,.97)',offset:.9},
   {transform:'none'}
  ],{duration:reduce.matches?45:362,delay:reduce.matches?0:Math.min(i*8,115),easing:'cubic-bezier(.36,0,.32,1)'}).finished;
 }
 function reflow(edit){
  const cards=[...byId('hand').querySelectorAll(':scope > .card')];
  const before=cards.map(center);
  edit();
  fitHand();
  if(reduce.matches)return;
  const after=cards.map(center);
  cards.forEach((card,i)=>{
   if(!card.isConnected)return;
   const dx=before[i][0]-after[i][0],dy=before[i][1]-after[i][1];
   if(Math.hypot(dx,dy)>1)card.animate([{translate:dx+'px '+dy+'px'},{translate:'0px 0px'}],{duration:224,easing:'cubic-bezier(.2,.72,.28,1)'});
  });
 }
 let previousSeat;
 function turnChange(player){
  if(reduce.matches||previousSeat===player)return;
  const seat=document.querySelector('.seat.active,#ownBadge.active');
  const label=seat?.querySelector('.portrait');
  const target=label?.offsetWidth?label:seat?.querySelector('span');
  if(!target)return;
  const before=previousSeat;
  previousSeat=player;
  if(before!==undefined){
   const origin=document.querySelector('[data-player="'+before+'"] .portrait');
   if(origin&&origin!==target&&origin.getBoundingClientRect().width){
    const [x,y]=center(origin),[tx,ty]=center(target);
    const dx=tx-x,dy=ty-y;
    const indicator=document.createElement('i');
    indicator.className='turnSpark';
    indicator.setAttribute('aria-hidden','true');
    Object.assign(indicator.style,{left:x+'px',top:y+'px'});
    document.body.append(indicator);
    const frames=Array.from({length:19},(_,i)=>{
     const t=i/18,u=t*t*(3-2*t),arc=Math.sin(Math.PI*u);
     const px=dx*u-dy*.14*arc,py=dy*u+dx*.14*arc;
     const a=Math.atan2(dy,dx)+.42*Math.cos(Math.PI*u);
     return {transform:'translate('+px+'px,'+py+'px) rotate('+a+'rad) scaleX('+(1+arc)+')',opacity:Math.min(1,arc*2)};
    });
    indicator.animate(frames,{duration:620}).finished.finally(()=>indicator.remove());
   }
  }
  target.animate([{scale:'.88'},{scale:'1.13',offset:.47},{scale:'1'}],{duration:445,easing:'ease-out'});
  target.animate([{boxShadow:'0 0 0 0 #fff8ac'},{boxShadow:'0 0 0 14px #ffe47000'}],{duration:610,easing:'ease-out'});
  byId('status').animate([{opacity:0,translate:'0 5px'},{opacity:1,translate:'0 0'}],{duration:245});
  const hand=byId('hand');
  for(const [i,el] of [...hand.querySelectorAll('.card:enabled')].entries()){
   el.animate([{boxShadow:'0 0 0 2px #fff586'},{boxShadow:'0 0 15px 3px #ffe981,0 0 0 2px ivory'},{boxShadow:'0 0 0 2px #fff586'}],{duration:430,delay:Math.min(i*42,210)});
  }
 }
 async function fly(source,target,drawing=false,angle=0,card=null,fast=false){
  const flat=document.body.classList.contains('flat-table');
  const own=source.closest('#hand');
  const dropped=source.hasAttribute('data-dropped');
  const art=!!orbitArt[card?.v];
  const [x,y]=center(source),[tx,ty]=center(target);
  const w=source.offsetWidth||target.offsetWidth||60;
  const toHand=target===byId('hand');
  const endWidth=(toHand?target.querySelector('.card')?.offsetWidth:target.offsetWidth)||w;
  const startAngle=parseFloat(drawing?getComputedStyle(source).getPropertyValue('--angle'):source.style.rotate)||0;
  if(flat&&!drawing)angle=0;
  if(reduce.matches){
   if(!drawing)source.style.visibility='hidden';
   foley.slide(drawing,x/innerWidth-.5);
   foley.land(tx/innerWidth-.5,drawing);
   return;
  }
  const duration=dropped?178:fast?282:drawing?425:art?532:396;
  const ghost=document.createElement('div');
  ghost.className=card?'flight flipping':'flight back';
  ghost.setAttribute('aria-hidden','true');
  Object.assign(ghost.style,{left:x-w/2+'px',top:y-w*2/3+'px',width:w+'px',height:w*4/3+'px',fontSize:w*.56+'px'});
  if(!drawing)source.style.visibility='hidden';
  if(card){
   const pivot=document.createElement('div'),back=document.createElement('div'),front=document.createElement('div');
   back.className='back';
   face(front,card);
   pivot.append(back,front);
   ghost.append(pivot);
   pivot.style.transform='rotateY(180deg)';
   if(!reduce.matches&&!own){
    pivot.animate([{transform:'rotateY(0)'},{transform:'rotateY(0)',offset:.16},
     {transform:'rotateY(191deg)',offset:.82},{transform:'rotateY(180deg)'}],{duration,easing:'ease-in-out'});
   }
  }
  document.body.append(ghost);
  const side=(tx-x<0?-1:1);
  const bend=side*Math.min(w*(art?.74:.39),Math.hypot(tx-x,ty-y)*.17);
  foley.slide(drawing,x/innerWidth-.5);
  const frames=path(tx-x,ty-y,endWidth/w,angle,startAngle,bend,art&&!drawing?'art':'play');
  try{
   await ghost.animate(frames,{duration,fill:'forwards'}).finished;
   foley.land(tx/innerWidth-.5,drawing);
   if(drawing)settle(target.closest('.fan')||target);
  }finally{ghost.remove()}
 }
 // A local canvas keeps the cost of each effect proportional to card size.
 function field(el,kind,ms,paint,draw){
  if(reduce.matches)return Promise.resolve();
  const layer=document.createElement('canvas');
  const [x,y]=center(el),width=Math.max(32,el.offsetWidth);
  const radius=width*3,ratio=Math.min(devicePixelRatio,2,1100/(2*radius));
  layer.width=layer.height=Math.ceil(radius*2*ratio);
  layer.className=kind;
  layer.setAttribute('aria-hidden','true');
  layer.style.cssText='position:fixed;pointer-events:none;translate:-50% -50%;z-index:98;left:'+x+'px;top:'+y+'px;width:'+radius*2+'px;height:'+radius*2+'px';
  const g=layer.getContext('2d');
  if(!g)return Promise.resolve();
  document.body.append(layer);
  const birth=performance.now();
  return new Promise((resolve,reject)=>{
   function tick(now){
    const t=clamp((now-birth)/ms);
    if(t>=1||!el.isConnected||document.hidden){resolve();return}
    const s=layer.width/6;
    g.setTransform(s,0,0,s,layer.width/2,layer.height/2);
    g.clearRect(-3,-3,6,6);
    g.save();
    g.lineCap='round';
    g.lineWidth=.024;
    g.strokeStyle=g.fillStyle=paint;
    g.shadowColor=paint;
    g.shadowBlur=s*.082;
    try{draw(g,t,ease(t),Math.sin(Math.PI*t))}catch(e){reject(e);return}
    g.restore();
    requestAnimationFrame(tick);
   }
   tick(birth);
  }).finally(()=>layer.remove());
 }
 function ring(g,r,from=0,length=tau){
  g.beginPath();g.arc(0,0,r,from,from+length);g.stroke();
 }
 function mote(g,x,y,r){
  g.beginPath();g.arc(x,y,r,0,tau);g.fill();
 }
 function spray(g,t,n,radius){
  for(let i=0;i<n;i++){
   const a=tau*i/n+.25*t,d=.36+radius*ease(t)*(.66+.34*Math.sin(i*31)**2);
   g.save();g.rotate(a);
   g.globalAlpha=(1-t)**1.4;
   if(i%3===0)g.fillStyle='white';
   g.beginPath();g.ellipse(d,0,.025+.127*(1-t),.019,0,0,tau);g.fill();
   g.restore();
  }
 }
 const inks=['#ff765c','#5ec8ff','#56fca5','#ffe462','#ecd6ff'];
 const ink=el=>inks.find((_,i)=>el.classList.contains('c'+i))||inks[4];
 function digit(el,v){
  if(reduce.matches)return Promise.resolve();
  const n=Number(v);
  el.querySelector('b').animate([{scale:'.74',rotate:'-9deg'},{scale:'1.26',rotate:'3deg',offset:.39},{scale:'1',rotate:'0deg'}],{duration:320,easing:'ease-out'});
  return field(el,'rankPulse',380,ink(el),(g,t,u,p)=>{
   g.globalAlpha=p*.86;
   g.rotate((n%2?1:-1)*t*.96);
   const radius=.56+.72*u;
   // A zero leaves a closed halo. Other ranks form a constellation of their own.
   if(n===0){ring(g,radius);ring(g,radius*.85);return}
   for(let i=0;i<n;i++){
    g.rotate(tau/n);
    ring(g,radius,.06,Math.min(1.15,tau*.7/n));
    g.fillStyle='white';mote(g,radius,0,.066*p);
   }
  });
 }
 function colorBurst(el){
  const paint=ink(el);
  if(!reduce.matches)el.querySelector('.faceOval')?.animate([{scale:'.28',opacity:.25},{scale:'1.16',opacity:1},{scale:'1'}],{duration:420});
  return field(el,'colorBurst',515,paint,(g,t,u,p)=>{
   g.globalAlpha=p;
   g.lineWidth=.15*(1-t)+.014;
   for(let i=0;i<4;i++){
    g.strokeStyle=t<.44?inks[i]:paint;
    ring(g,.26+1.18*u,i*tau/4+u*2,1.42);
   }
   spray(g,t,16,1.65);
  });
 }
 function action(el,v){
  if(v==='⇄'&&!reduce.matches)document.querySelector('.orbit').animate([{rotate:'0deg'},{rotate:'18deg',offset:.2},{rotate:'-180deg'}],{duration:570,easing:'ease-in-out'});
  return field(el,'actionPulse',590,ink(el),(g,t,u,p)=>{
   g.globalAlpha=p;
   if(v==='⇄'){
    g.rotate(-u*Math.PI);
    for(let i=0;i<2;i++){
     g.rotate(Math.PI);g.lineWidth=.065;
     ring(g,1.04,-1.92,1.92);
     g.beginPath();g.moveTo(.88,-.08);g.lineTo(1.04,.16);g.lineTo(1.2,-.08);g.stroke();
    }
   }else if(v==='⊘'){
    g.rotate(-.8);g.lineWidth=.085;
    ring(g,.7+p*.32);
    g.strokeStyle='white';g.beginPath();g.moveTo(-p,0);g.lineTo(p,0);g.stroke();
   }else{
    const n=Number(v);
    for(let i=0;i<n;i++){
     const a=(i-(n-1)/2)*.4;
     g.save();g.rotate(a*u);g.translate(0,-.17-u*1.35);
     g.fillStyle=v==='+4'?inks[i]:ink(el);
     g.strokeStyle='white';g.beginPath();g.roundRect(-.136,-.2,.27,.39,.04);g.fill();g.stroke();
     g.restore();
    }
    g.font='900 .56px Arial';g.textAlign='center';g.fillStyle='white';
    g.lineWidth=.09;g.strokeStyle='#16122f';
    g.strokeText(v,0,-.93*u);g.fillText(v,0,-.93*u);
   }
  });
 }
 const accents={eye:'#dc98ff',shield:'#71fff5',swap:'#83dfff',comet:'#ff8147',ufo:'#47dfff',snap:'#dc88ff',jesus:'#ffe782'};
 const poses={
  eye:['scale(.55,.06)','scale(1.38,1.08)','scale(1.38,.18)','scale(1.22)','scale(.7)'],
  shield:['scale(.4) rotateY(-82deg)','scale(1.25) rotateY(12deg)','scale(1.08)','scale(1.13)','scale(.78)'],
  swap:['scale(.52)','scale(1.23) rotate(25deg)','scale(1.19) rotate(106deg)','scale(1.17) rotate(180deg)','scale(.65) rotate(180deg)'],
  comet:['translate(132%,-145%) scale(.25)','translate(63%,-65%) scale(.76)','scale(1.33)','scale(1.06)','scale(1.4)'],
  ufo:['scale(.54)','translate(-36%,-46%) rotate(-12deg)','translate(12%,-79%)','translate(40%,-56%) rotate(9deg)','translate(0,-132%) scale(.26)'],
  snap:['rotate(-25deg) scale(.5)','rotate(-24deg) scale(1.22)','rotate(9deg) scale(1.37)','rotate(3deg) scale(1.11)','scale(.84)'],
  jesus:['scale(.4) rotate(-35deg)','scale(1.12) rotate(8deg)','scale(1.24) rotate(-9deg)','scale(1.05) rotate(6deg)','scale(.52) rotate(40deg)']
 };
 async function art(el,v){
  if(reduce.matches)return;
  const [x,y]=center(el),color=accents[v];
  const icon=document.createElement('div');
  icon.className='orbitEmblem';
  icon.setAttribute('aria-hidden','true');
  const sprite=v==='snap'&&el.classList.contains('c2')?'url(snap-green.png)':v==='jesus'&&el.classList.contains('c3')?'url(chaos-yellow.png)':v==='jesus'&&el.classList.contains('c2')?'url(chaos-green.png)':orbitArt[v];
  Object.assign(icon.style,{left:x+'px',top:y+'px',width:el.offsetWidth*1.21+'px',backgroundImage:sprite,color});
  document.body.append(icon);
  const duration=800;
  const frames=poses[v].map((transform,i)=>({transform,opacity:[0,1,1,1,0][i],offset:[0,.24,.46,.74,1][i]}));
  const anim=icon.animate(frames,{duration,easing:'linear'});
  try{
   await Promise.all([anim.finished,field(el,'orbitAura',duration,color,(g,t,u,p)=>{
    g.globalAlpha=p;
    switch(v){
     case 'eye':
      g.scale(1,.26+.49*p);
      for(let i=0;i<3;i++)ring(g,.65+((t+i/3)%1)*1.32);
      g.rotate(tau*t);g.lineWidth=.065;ring(g,1.58,0,.53);
      break;
     case 'shield':
      g.rotate(-.32*(1-u));g.lineWidth=.034;
      for(let i=0;i<6;i++){
       g.rotate(tau/6);
       const r=.55+.65*u;
       g.beginPath();g.moveTo(r,-.53*r);g.lineTo(r,.53*r);g.stroke();
       mote(g,r,.565*r,.047*p);
      }
      g.strokeStyle='white';ring(g,1.37,5*t,1.35);break;
     case 'swap':
      g.rotate(Math.PI*u);g.scale(1,.67);
      for(let i=0;i<2;i++){
       g.rotate(Math.PI);g.fillStyle=g.strokeStyle=i?'#ffcd55':color;
       ring(g,1.55,-2.16,2.16);mote(g,1.55,0,.1);
      }
      break;
     case 'ufo':{
      const beam=g.createLinearGradient(0,-.72,0,1.25);
      beam.addColorStop(0,'#52faffbc');beam.addColorStop(1,'#23bbff00');
      g.fillStyle=beam;
      g.beginPath();g.moveTo(0,-.84);g.lineTo(-1.03,1.21);g.lineTo(1.03,1.21);g.fill();
      g.scale(1,.25);ring(g,1.16+.2*p);g.fillStyle='#beffff';
      for(let i=0;i<18;i++)mote(g,.61*Math.sin(i*9),4-((i*.31+t*2)%1)*6,.033);
      break;
     }
     case 'snap':case 'comet':{
      const q=clamp((t-(v==='snap'?.34:.44))/.56);
      if(q>0){ring(g,.42+1.78*ease(q));spray(g,q,33,2.33)}
      else if(v==='comet'){
       g.rotate(-.81);g.lineWidth=.1;
       g.beginPath();g.moveTo(2.4-5*t,0);g.lineTo(2.76,0);g.stroke();
      }else ring(g,1.12-t*2);
      break;
     }
     case 'jesus':
      for(let i=0;i<52;i++){
       const q=(i/52+t*.63)%1;
       const a=q*9.5-t*6+(i%3)*tau/3,r=.31+q*1.67;
       g.globalAlpha=p*Math.sin(q*Math.PI);
       g.fillStyle=inks[i%4];
       g.save();g.rotate(a);g.translate(r,0);g.rotate(q*5);
       if(i%3===0){
        g.fillRect(-.078,-.107,.156,.214);
        g.lineWidth=.014;g.strokeStyle='white';g.strokeRect(-.078,-.107,.156,.214);
       }else mote(g,0,0,.026+.027*q);
       g.restore();
      }
    }
   })]);
  }finally{icon.remove()}
 }
 async function impact(el,v,wild){
  settle(el,!!orbitArt[v]);
  if(!reduce.matches){
   const arrows=document.querySelector('.orbit');
   if(arrows&&v!=='⇄')arrows.animate([
    {opacity:1},{opacity:.22,offset:.21},{opacity:.24,offset:.74},{opacity:1}
   ],{duration:orbitArt[v]?800:wild?520:/^\d$/.test(v)?375:562});
  }
  const tasks=[];
  if(wild)tasks.push(colorBurst(el));
  if(orbitArt[v])tasks.push(art(el,v));
  else if(/^\d$/.test(v))tasks.push(digit(el,v));
  else if(v!=='✦')tasks.push(action(el,v));
  await Promise.all(tasks);
 }
 return {reduce,path,settle,riffle,reflow,turnChange,fly,colorBurst,impact};
})();
