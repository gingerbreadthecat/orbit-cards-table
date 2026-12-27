(()=>{
const skyCanvas=document.createElement('canvas');
skyCanvas.width=1920;
skyCanvas.height=1080;
let g=skyCanvas.getContext('2d');

function gradient(x,y,r,colors){
 const grad=g.createRadialGradient(x,y,0,x,y,r);
 colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
 return grad;
}
function disc(x,y,r,fill){
 g.fillStyle=fill;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
}
g.fillStyle=gradient(980,540,1100,['#23355b','#211c48','#090c21']);g.fillRect(0,0,1920,1080);
const noise=new Float32Array(65536).map(()=>Math.random());
function n(x,y){
 let a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
 u=u*u*(3-2*u);v=v*v*(3-2*v);
 const k=(a+b*256)&65535;
 return (noise[k]*(1-u)+noise[(k+1)&65535]*u)*(1-v)+(noise[(k+256)&65535]*(1-u)+noise[(k+257)&65535]*u)*v;
}
const octaveWeights=Array.from({length:7},(_,i)=>Math.pow(1<<i,.78));
function cloud(x,y){
 let z=0;
 for(let i=0;i<octaveWeights.length;i++){
  const scale=1<<i;
  z+=n(x*scale,y*scale)/octaveWeights[i];
 }
 return z;
}
const sky=g.getImageData(0,0,1920,1080);
const pixels=sky.data;
const horizon=Float64Array.from({length:1920},(_,x)=>185+Math.sin(x/370)*167);
const violet=Float64Array.from({length:1920},(_,x)=>Math.exp(-(((x/1920-.68)/.25)**2)));
for(let y=0;y<1080;y++)for(let x=0;x<1920;x++){
 const k=(y*1920+x)*4;
 const h=horizon[x]+95*(n(x/170,y/130)-.5);
 const dust=cloud(x/290,y/190);
 const light=Math.exp(-(((y-h)/245)**2))*Math.pow(dust,2)*.57;
 pixels[k]+=light*(10+100*violet[x]);
 pixels[k+1]+=light*(56-29*violet[x]);
 pixels[k+2]+=light*148;
}
g.putImageData(sky,0,0);
for(let i=0;i<1900;i++){
 const x=Math.random()*1920,y=Math.random()*1080,r=Math.random()**10*2+.45;
 disc(x,y,r,'#ecf6ffba');
 if(i%65===0){
 disc(x,y,23,gradient(x,y,23,['#ffffffad','#79afff42','#739aff00']));
 g.fillStyle='#fff9';g.fillRect(x-8,y-.6,16,1.2);g.fillRect(x-.6,y-9,1.2,18);
 }
}
function planet(x,y,r,type,angle,ring=false){
 g.save();g.translate(x,y);g.rotate(angle);
 const hot=type==='amber'||type==='mars';
 const tint=hot?'#ff965b':'#70caff';
 disc(0,0,r*1.35,gradient(0,0,r*1.35,[tint,tint,tint+'00']));
 function rings(front){
  g.save();g.scale(1,.24);
  for(let i=0;i<240;i++){
   const d=1.19+i*.0037;
   if(d>1.61&&d<1.67||d>1.91&&d<1.93)continue;
   g.beginPath();g.arc(0,0,d*r,front?0:Math.PI,front?Math.PI:2*Math.PI);
   g.strokeStyle=hot?'#ffdbab':'#b7eaff';g.globalAlpha=(.16+.62*n(i/6,3))*(front?1:.75);
   g.lineWidth=r*.004;g.stroke();
  }
  g.restore();
 }
 if(ring)rings(false);
 const c=document.createElement('canvas');c.width=c.height=2*r;
 const ctx=c.getContext('2d'),img=ctx.createImageData(2*r,2*r);
 const shadowColor=[10,9,36],rimColor=hot?[255,185,110]:[111,210,255];
 for(let j=0;j<2*r;j++)for(let i=0;i<2*r;i++){
  const u=(i-r)/r,v=(j-r)/r,q=1-u*u-v*v;
  if(q<0)continue;
  const z=Math.sqrt(q),k=(j*2*r+i)*4;
  const a=Math.atan2(u,z),b=Math.asin(v);
  const f=cloud(a*3+12,b*3+22);
  const bands=cloud(a*.9+9,b*17+f*.79);
  const sun=Math.max(0,(-.69*u-.59*v+.32*z));
  const rim=Math.pow(1-z,3)*(.32+sun);
  let rgb;
  if(type==='amber')rgb=[255,75+bands*77,38+bands*62];
  if(type==='ice')rgb=[33+bands*53,110+bands*72,250];
  if(type==='ocean')rgb=f>1.18?[49,161,142]:[15,65,161];
  if(type==='mercury')rgb=[132*f,126*f,120*f];
  if(type==='venus')rgb=[235,145+42*bands,70+50*bands];
  if(type==='jupiter')rgb=[160+55*bands,85+80*bands,56+73*bands];
  if(type==='uranus')rgb=[105+15*bands,204,217];
  if(type==='mars')rgb=[160+55*f,47+48*f,24+35*f];
  
  const fog=type==='ocean'?Math.max(0,cloud(a*6+5,b*10+f)-1.21)*350:0;
  for(let m=0;m<3;m++)img.data[k+m]=shadowColor[m]+(rgb[m]+fog)*sun+rim*rimColor[m];
  img.data[k+3]=255;
 }
 ctx.putImageData(img,0,0);g.drawImage(c,-r,-r);
 if(ring)rings(true);
 g.restore();
}
const field=document.getElementById('space');
const view=field.getContext('2d');
const random=Math.random;

const phase=random()*6.28;
const flip=random()<.5;
// JPL J2000: semimajor axis (AU), eccentricity, inclination, mean longitude,
// longitude of perihelion, ascending node (degrees), mean radius (km).
const bodies=[
 ['mercury',.387099,.205636,7.005,252.25,77.458,48.331,2440],
 ['venus',.723336,.006777,3.395,181.979,131.602,76.68,6052],
 ['ocean',1,.016711,0,100.465,102.938,0,6371],
 ['mars',1.52371,.093394,1.85,-4.553,-23.944,49.56,3390],
 ['jupiter',5.202887,.048386,1.304,34.396,14.728,100.474,69911],
 ['amber',9.536676,.053862,2.486,49.954,92.599,113.662,58232],
 ['uranus',19.189165,.047257,.773,313.238,170.954,74.017,25362],
 ['ice',30.069923,.00859,1.77,-55.12,44.965,131.784,24622]
];
const au=149597870.7;
const rad=Math.PI/180;
const epoch=(Date.now()/86400000-10957.5)/365.25;
function position([type,a,e,inc,L,peri,node],years){
 const mean=(L-peri)*rad+tau*years/Math.pow(a,1.5);
 let E=mean;
 for(let i=0;i<5;i++)E-=(E-e*Math.sin(E)-mean)/(1-e*Math.cos(E));
 const angle=Math.atan2(Math.sqrt(1-e*e)*Math.sin(E),Math.cos(E)-e)+(peri-node)*rad;
 const r=a*(1-e*Math.cos(E));
 const x=r*Math.cos(angle),y=r*Math.sin(angle);
 const n=node*rad;
 return [x*Math.cos(n)-y*Math.cos(inc*rad)*Math.sin(n),
  x*Math.sin(n)+y*Math.cos(inc*rad)*Math.cos(n),y*Math.sin(inc*rad)];
}
const firstPlanet=Math.floor(random()*bodies.length);
const flightSeconds=32;
const textureRadius=160;
const sprites=bodies.map(([type])=>{
 const sprite=document.createElement('canvas');
 sprite.width=sprite.height=type==='amber'?720:460;
 g=sprite.getContext('2d');
 planet(sprite.width/2,sprite.height/2,textureRadius,type,-.38,type==='amber');
 return sprite;
});
function drawPlanet(index,angle,near,w,h,roll){
 const sprite=sprites[index];
 const x=w*(.5+(.29+.14*near)*Math.cos(angle));
 const y=h*(.5+(.31+.11*near)*Math.sin(angle));
 const radius=Math.min(w,h)*(.004+.135*near);
 view.save();
 view.translate(x,y);
 view.rotate(roll+t*(.007+.001*index));
 view.globalAlpha=Math.min(1,near*80);
 const width=radius*sprite.width/textureRadius;
 view.drawImage(sprite,-width/2,-width/2,width,width);
 view.restore();
 return {x,y};
}
const stars=Array.from({length:670},()=>({
 x:random(),y:random(),depth:random(),phase:random()*6.28
}));
function resize(){
 const ratio=Math.min(1.5,devicePixelRatio,1920/innerWidth);
 field.width=innerWidth*ratio;
 field.height=innerHeight*ratio;
 view.setTransform(ratio,0,0,ratio,0,0);
}
resize();
window.addEventListener('resize',resize);
function station(){
 view.fillStyle='#ced3e3';
 view.fillRect(-34,-1,68,2);
 view.fillRect(-3,-8,6,16);
 view.fillRect(-10,-3,20,6);
 for(const x of [-32,-22,14,24]){
  view.fillStyle='#cc9559';
  view.fillRect(x,-16,8,32);
  view.fillStyle='#404d95';
  for(let y=-15;y<16;y+=4)view.fillRect(x+1,y,6,3);
 }
}
function flyby(t,w,h){
 const cycle=Math.floor(t/18);
 const u=t/18-cycle;
 view.save();
 view.translate((w+160)*u-80,h*(.12+.14*Math.sin(u*2)+.48*(cycle%2)));
 view.rotate(-.29);
 view.globalAlpha*=.72;
 if(cycle%3===0)station();
 else if(cycle%3===1){
  for(let i=0;i<9;i++){
   view.save();
   view.translate(i*17-70,25*Math.sin(i*14));
   view.rotate(t*.6+i);
   view.fillStyle=i%2?'#808399':'#ada8ac';
   view.fillRect(-4,-2,5+i%4,3);
   view.restore();
  }
 }else{
  drawComet(view,q=>[(q-u)*w,Math.sin(q*7)*h*.036,Math.max(1.7,Math.min(w,h)*.006)],u,.19);
 }
 view.restore();
}
let last=performance.now();
let t=0;
const direction=flip?-1:1;
const tau=Math.PI*2;
// Bake the distant spiral arms and gas clouds into the sky once.
g=skyCanvas.getContext('2d');
for(const [x,y,r,tilt] of [[660,363,124,-.52],[1190,628,93,.35],[1040,280,63,-.25],[790,786,85,.72]]){
 g.save();
 g.translate(x,y);
 g.rotate(tilt);
 g.globalCompositeOperation='lighter';
 for(let i=0;i<36;i++){
  const a=i*2.4,d=r*(.45+random()*1.25);
  const px=d*Math.cos(a),py=d*Math.sin(a);
  disc(px,py,r*.9,gradient(px,py,r*.9,[i%2?'#663cbd17':'#1766bd18','#00000000']));
 }
 g.scale(1,.42);
 disc(0,0,r,gradient(0,0,r,['#ffe3bdad','#9584ed45','#00000000']));
 for(let i=0;i<2300;i++){
  const d=random(),a=i%2*Math.PI+7*d+random()*.7;
  g.fillStyle=i%3?'#90bfff70':'#fff3df99';
  g.fillRect(Math.cos(a)*d*r+random()*6-3,Math.sin(a)*d*r+random()*7-3,1.3,1.3);
 }
 g.restore();
}
for(let i=0;i<6400;i++){
 g.fillStyle=i%3?'#c9e6ff85':'#ffedd599';
 g.fillRect(random()*1920,random()*1080,1.2,1.2);
}
function distantEvents(time,w,h){
 const unit=Math.min(w,h);
 const cycle=Math.floor(time/7);
 const u=time%7/2.7;
 if(u<1){
  view.save();
  view.globalAlpha=.77*Math.sin(Math.PI*u);
  const reverse=cycle%2;
  const lane=.09+.44*(.5+.5*Math.sin(cycle*14+phase));
  const point=q=>{
   const f=.07+q*.79+q*q*.13;
   return [w*(reverse?1-f:f),h*(lane+.26*f-.084*Math.sin(f*3)),unit*(.0028+.003*f)+.6];
  };
  drawComet(view,point,u,.26);
  view.restore();
 }
 const pass=(time+3)%30;
 if(pass>13)return;
 const f=pass/13;
 view.save();
 view.translate((w+120)*f-60,h*(.18+.075*Math.sin(f*9+phase)));
 view.scale(unit/650,unit/650);
 view.rotate(.16*Math.sin(time*2));
 function oval(y,rx,ry,color){
  view.fillStyle=color;
  view.beginPath();view.ellipse(0,y,rx,ry,0,0,tau);view.fill();
 }
 view.shadowColor='#67ffdf';view.shadowBlur=9;
 oval(-4,9,7,'#78efdf');
 oval(0,21,5,'#8693c1');
 oval(2,18,4,'#303458');
 for(let i=-2;i<=2;i++){
  view.fillStyle=Math.sin(time*6+i)>0?'#abfff1':'#48adc5';
  view.fillRect(i*6,1,3,2);
 }
 view.restore();
}
const still=matchMedia('(prefers-reduced-motion: reduce)');
const match=document.getElementById('board');
let frozen=false;
addEventListener('resize',()=>{frozen=false});
function draw(now){
 requestAnimationFrame(draw);
 if(match?.hidden||document.hidden){last=now;frozen=false;return}
 if(still.matches&&frozen){last=now;return}
 frozen=still.matches;
 t+=Math.max(0,Math.min(now-last,50))*.001;
 last=now;
 const w=innerWidth,h=innerHeight,unit=Math.min(w,h);
 const pitch=.25*Math.sin(t*.034+phase);
 const yaw=.32*Math.cos(t*.029+phase*2);
 const roll=direction*t*.007+.08*Math.sin(t*.019+phase);
 const diagonal=Math.hypot(w,h);
 view.save();
 view.translate(w/2,h/2);
 view.rotate(roll);
 const size=diagonal*1.14;
 const skyWidth=size*skyCanvas.width/skyCanvas.height;
 view.drawImage(skyCanvas,-skyWidth*(.5+yaw*.16),-size*(.5+pitch*.18),skyWidth,size);
 for(const star of stars){
  const depth=star.depth+.25;
  const x=(star.x-.5+yaw*depth*.15)*diagonal*1.2;
  const y=(star.y-.5+pitch*depth*.15)*diagonal*1.2;
  const pulse=.5+.5*Math.sin(t*(.7+star.depth)+star.phase);
  view.globalAlpha=.3+.65*pulse;
  view.fillStyle=star.phase<1?'#ffe7ba':star.phase>4?'#bce3ff':'#fff';
  const size=.68+star.depth;
  view.fillRect(x,y,size,size);
  if(star.depth>.951){
   const ray=2+pulse*3;
   view.globalAlpha*=.54*pulse;
   view.fillRect(x-ray,y,ray*2,1);view.fillRect(x,y-ray,1,ray*2);
  }
 }
 view.restore();
 distantEvents(t,w,h);
 const years=epoch+t/86400;
 const leg=Math.floor(t/flightSeconds);
 const progress=t/flightSeconds-leg;
 const current=(firstPlanet+leg)%bodies.length;
 const next=(current+1)%bodies.length;
 const angle=phase+roll+t*.012+leg*direction*2.35;
 // Ease apparent angular size at both ends of each flyby.
 const blend=.5-.5*Math.cos(Math.PI*progress);
 const departure=(1-blend)**2;
 const arrival=blend**2;
 const from=drawPlanet(current,angle,departure,w,h,roll);
 const to=drawPlanet(next,angle+direction*2.35,arrival,w,h,roll);
 const positions=bodies.map(body=>position(body,years));
 const start=positions[current];
 const finish=positions[next];
 const origin=start.map((value,i)=>value+(finish[i]-value)*blend);
 const bearing=Math.atan2(origin[1],origin[0])+yaw*.3;
 const focal=unit*.86;
 const distance=(bodies[current][7]*(1-blend)+bodies[next][7]*blend)*7/au;
 const cx=from.x+(to.x-from.x)*blend;
 const cy=from.y+(to.y-from.y)*blend;
 const lights=[];
 for(let i=0;i<bodies.length;i++){
  if(i===current||i===next)continue;
  lights.push([positions[i],bodies[i][7]]);
 }
 const lunarAngle=phase+t*.003;
 const lunarOffset=[Math.cos(lunarAngle),Math.sin(lunarAngle),.09*Math.sin(lunarAngle)];
 lights.push([positions[2].map((v,i)=>v+384400/au*lunarOffset[i]),1737]);
 view.save();
 view.translate(cx,cy);
 view.rotate(roll);
 for(const [point,size] of lights){
  const dx=point[0]-origin[0],dy=point[1]-origin[1];
  const depth=distance-dx*Math.cos(bearing)-dy*Math.sin(bearing);
  if(depth<=0)continue;
  const px=focal*(dy*Math.cos(bearing)-dx*Math.sin(bearing))/depth;
  const py=focal*(point[2]-origin[2]+pitch*(depth-distance))/depth;
  const apparent=focal*size/au/depth;
  view.fillStyle='#ffefd7';
  view.beginPath();
  view.arc(px,py,Math.max(1.1,apparent),0,tau);
  view.fill();
 }
 view.restore();
 const earthNear=current===2?departure:next===2?arrival:0;
 if(Math.floor((t+4)/18)%3!==0)flyby(t+4,w,h);
 else if(earthNear>0){
  view.globalAlpha=earthNear;
  flyby(t+4,w,h);
  view.globalAlpha=1;
 }
}
requestAnimationFrame(draw);
})();