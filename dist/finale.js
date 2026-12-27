// The same tapered plasma trail is used by distant comets and the final dive.
function drawComet(ctx,point,t,tail,hot=false){
 const tau=Math.PI*2;
 const [x,y,r]=point(t);
 ctx.save();
 const alpha=ctx.globalAlpha;
 ctx.globalCompositeOperation='lighter';
 const tint=hot?'255,155,62':'83,194,255';
 const bloom=ctx.createRadialGradient(x,y,0,x,y,r*3.6);
 bloom.addColorStop(0,'rgba('+tint+',.96)');
 bloom.addColorStop(.31,'rgba('+tint+',.48)');
 bloom.addColorStop(1,'rgba('+tint+',0)');
 ctx.fillStyle=bloom;ctx.fillRect(x-4*r,y-4*r,8*r,8*r);
 // Build strips along the curved path, widening normal to its tangent.
 const path=[];
 for(let i=0;i<=36;i++){
  const u=i/36,at=t-tail*u;
  const [a,b,size]=point(at),[c,d]=point(at-.001);
  const h=Math.hypot(a-c,b-d)||1;
  path.push({a,b,size,u,nx:(b-d)/h,ny:(c-a)/h});
 }
 const end=path.at(-1);
 for(let strand=0;strand<9;strand++){
  const gradient=ctx.createLinearGradient(x,y,end.a,end.b);
  gradient.addColorStop(0,strand<2?'#fffbd9':'rgba('+tint+',.92)');
  gradient.addColorStop(.32,'rgba('+tint+',.51)');
  gradient.addColorStop(1,'rgba('+tint+',0)');
  ctx.globalAlpha=alpha*(strand===0?.22:strand===1?.83:.44);
  ctx.fillStyle=gradient;
  ctx.beginPath();
  for(const sign of [-1,1]){
   for(let j=0;j<path.length;j++){
    const {a,b,size,u,nx,ny}=path[sign<0?j:36-j];
    const spread=strand<2?0:(strand-5)*.24+u*.44*Math.sin(strand+u*7-t*18);
    const offset=size*(spread+sign*(strand===0?1.58:strand===1?.49:.097)*(1-u*.97))*(.45+.55*Math.min(1,u*7));
    ctx.lineTo(a+nx*offset,b+ny*offset);
   }
  }
  ctx.fill();
 }
 ctx.fillStyle='#fffded';
 for(let i=0;i<(hot?88:18);i++){
  const f=(t*4+i*.618)%1;
  const {a,b,nx,ny,size}=path[Math.floor(f*36)];
  const d=size*Math.sin(i*42)*(1+f*3.7);
  ctx.globalAlpha=alpha*(1-f);
  ctx.beginPath();ctx.arc(a+d*nx,b+d*ny,Math.max(.5,size*.048),0,tau);ctx.fill();
 }
 ctx.translate(x,y);
 ctx.globalAlpha=alpha;
 ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fill();
 if(hot){
  ctx.globalCompositeOperation='source-over';
  ctx.rotate(t*5.2);
  ctx.scale(r,r);
  ctx.beginPath();
  for(let i=0;i<17;i++){
   const a=tau*i/17,d=.88+.102*Math.cos(23*i);
   ctx.lineTo(d*Math.cos(a),d*Math.sin(a));
  }
  ctx.closePath();ctx.clip();
  const rock=ctx.createRadialGradient(-.36,-.28,.01,0,0,1.05);
  rock.addColorStop(0,'#a55b40');rock.addColorStop(.7,'#351b2a');rock.addColorStop(1,'#ff912a');
  ctx.fillStyle=rock;ctx.fillRect(-1,-1,2,2);
  for(let i=0;i<55;i++){
   const a=i*2.4,d=Math.sqrt(i/55);
   ctx.fillStyle=i%6?'#1f112955':'#ffb451';
   ctx.beginPath();ctx.ellipse(d*Math.cos(a),d*Math.sin(a),.045+.054*Math.sin(i)**2,.048,a,0,tau);ctx.fill();
  }
 }
 ctx.restore();
}

function finishRound(onComplete){
 const reduced=motion.reduce.matches;
 const approach=reduced?0:2350,blast=reduced?1250:2590;
 const stage=document.createElement('div');
 stage.className='orbitFinale';
 stage.setAttribute('aria-hidden','true');
 const canvas=document.createElement('canvas'),title=document.createElement('strong');
 title.textContent=byId('status').textContent;
 stage.append(canvas,title);document.body.append(stage);
 const g=canvas.getContext('2d'),card=document.querySelector('#table .topCard');
 const side=Math.random()<.5?1:-1,tau=Math.PI*2;
 const dust=Array.from({length:270},(_,i)=>({
  a:i*2.39996,speed:.24+Math.random()*.91,life:.42+Math.random()*.58,
  size:Math.random(),color:['#ffd397','#fffceb','#ff9860','#91eaff','#c99fff'][i%5]
 }));
 let hit=false,done=false,frameId;
 function close(){
  if(done)return;
  done=true;
  clearTimeout(timer);cancelAnimationFrame(frameId);
  stage.remove();onComplete();
 }
 const timer=setTimeout(close,approach+blast+250);
 const start=performance.now();
 if(!reduced){
  foley.play('wind',.139,.66,0,side*.4,2.52);
  foley.play('wind',.156,1.14,1.51,-side*.1,1.27);
 }
 function burst(t,unit,reach){
  const front=1-(1-t)**5,fade=(1-t)**2;
  g.globalCompositeOperation='lighter';
  const size=unit*(.34+.5*front);
  const fire=g.createRadialGradient(0,0,0,0,0,size);
  fire.addColorStop(0,'#fffada');fire.addColorStop(.24,'#ffba52');fire.addColorStop(.6,'#f5514455');fire.addColorStop(1,'#9127ff00');
  g.globalAlpha=fade*fade;g.fillStyle=fire;g.fillRect(-size,-size,size*2,size*2);
  g.save();g.rotate(-.16);
  for(let i=0;i<3;i++){
   g.lineWidth=(1+i)*unit*.003*fade;
   g.strokeStyle=['#fffcd7','#ffab5c','#83dfff'][i];
   g.globalAlpha=fade;
   g.beginPath();g.ellipse(0,0,reach*front*(1-i*.11),reach*front*(i===0?.25:.84-i*.09),0,0,tau);g.stroke();
  }
  g.restore();
  g.lineCap='round';
  for(const p of dust){
   if(t>=p.life)continue;
   const q=t/p.life,d=reach*p.speed*(1-(1-q)**3);
   const x=d*Math.cos(p.a),y=d*Math.sin(p.a)+q*q*unit*.22;
   g.globalAlpha=(1-q)**1.4;
   g.lineWidth=1+p.size*unit*.004;
   g.strokeStyle=p.color;
   const streak=.18*(1-q)**7+.008;
   g.beginPath();g.moveTo(x,y);g.lineTo(x*(1-streak),y*(1-streak)-q*3);g.stroke();
  }
  g.globalCompositeOperation='source-over';
 }
 function frame(now){
  const ms=Math.max(0,now-start);
  if(ms>=approach+blast||done)return close();
  const w=innerWidth,h=innerHeight,unit=Math.min(w,h),ratio=Math.min(devicePixelRatio,1.65,2000/Math.max(w,h));
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
   canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  const rect=card.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
  g.setTransform(ratio,0,0,ratio,0,0);
  g.globalAlpha=1;
  g.clearRect(0,0,w,h);
  const u=Math.min(1,ms/(approach||1)),t=Math.max(0,(ms-approach)/blast);
  g.fillStyle='rgba(6,5,24,'+(.58*u*Math.min(1,(1-t)*5))+')';
  g.fillRect(0,0,w,h);
  g.translate(x,y);
  if(ms<approach){
   const point=v=>{
    const f=Math.exp((v-1)*3.35);
    return [side*(w*.42*(1-f)-unit*.21*Math.sin(Math.PI*f)),(.045*h-y)*(1-f)+unit*.115*Math.sin(tau*f),unit*(.004+.069*f)];
   };
   g.globalAlpha=Math.min(1,u*7);
   drawComet(g,point,u,.26,true);
   g.strokeStyle='#ffdd98';g.lineWidth=1.6;g.globalAlpha=u*.9;
   for(let i=0;i<3;i++){
    const a=tau*i/3+u*3;
    g.beginPath();g.arc(0,0,unit*(.1+.22*(1-u)),a,a+1.06);g.stroke();
   }
  }else{
   if(!hit){
    hit=true;
    foley.play('boom',reduced?.115:.208,1.04,0,0,blast/1000);
    foley.play('bell',.14,1.29,.43);
    document.querySelectorAll('#table .card,.orbit').forEach(el=>el.style.visibility='hidden');
    title.animate(reduced?[{opacity:0},{opacity:1}]:[
     {opacity:0,transform:'translateY(14px) scale(.77)'},
     {opacity:1,transform:'translateY(0) scale(1.055)',offset:.28},
     {opacity:1,transform:'scale(1)',offset:.44},
     {opacity:1,transform:'scale(1)',offset:.86},{opacity:0,transform:'scale(1.04)'}
    ],{duration:reduced?235:blast-210,delay:reduced?0:210,fill:'both',easing:'ease-out'});
   }
   if(!reduced)burst(t,unit,Math.hypot(w,h)*.69);
  }
  frameId=requestAnimationFrame(frame);
 }
 frameId=requestAnimationFrame(frame);
}
