const colors=['Красный','Синий','Зелёный','Жёлтый'];
const names={snap:'Щелчок',jesus:'Хаос',swap:'Обмен',ufo:'Фантом',comet:'Красный череп',shield:'Щит',eye:'Глаз','⊘':'Пропуск','⇄':'Разворот','✦':'Смена цвета'};
const colorOrder=[0,3,1,2,4];
const valueOrder=['0','1','2','3','4','5','6','7','8','9','⇄','⊘','comet','ufo','+2','✦','eye','shield','swap','jesus','snap','+4'];
function compareCards(a,b){
 return colorOrder.indexOf(a.c)-colorOrder.indexOf(b.c)
  || valueOrder.indexOf(a.v)-valueOrder.indexOf(b.v);
}
function face(el,card){
 el.className='card c'+card.c;
 el.dataset.value=card.v;
 const oval=document.createElement('span');
 oval.className='faceOval';
 const symbol=document.createElement('b');
 if(Object.hasOwn(orbitArt,card.v)){
  el.classList.add('cosmic');
  el.style.setProperty('--icon',orbitArt[card.v]);
 }else if(card.v==='+4'){
  for(const color of [3,0,1,2]){
   const mini=document.createElement('span');
   mini.className='c'+color;
   symbol.append(mini);
  }
 }else if(card.v!=='+2' && card.v!=='✦'){
  symbol.textContent=card.v;
 }
 el.replaceChildren(oval,symbol);
 el.setAttribute('aria-label',(names[card.v]||card.v)+' · '+(colors[card.c]||'Чёрная'));
}
const sightFaces=[0,1,2,3].flatMap(c=>Array.from(['0','1','2','3','4','5','6','7','8','9','+2','⊘','⇄'],v=>c+v)).concat(['0comet','1ufo','4shield','4eye','4✦','4+4'])
const sightAtlas=new Image()
if(document.getElementById('players'))sightAtlas.src='sight-atlas.png'
function drawSeen(ctx,points,card,full){
 const index=sightFaces.indexOf(card.c+String(card.v))
 if(index<0&&!['swap','jesus','snap'].includes(card.v))return
 const path=new Path2D()
 for(const [x,y] of points)path.lineTo(x,y)
 path.closePath()
 const paint=()=>{
  ctx.save()
  ctx.clip(path)
  ctx.fillStyle=['#e40009','#0038da','#00970b','#ffd300','#000'][card.c]
  ctx.fill(path)
  const [a,b,c,d]=points[0][0]<points[1][0]?points:[points[1],points[0],points[3],points[2]]
  const sx=index%10*180,sy=Math.floor(index/10)*240
  ctx.transform((b[0]-a[0])/60,(b[1]-a[1])/60,(d[0]-a[0])/90,(d[1]-a[1])/90,a[0],a[1])
  if(card.v==='snap'){
   if(card.c===2&&greenSnapImage.naturalWidth)ctx.drawImage(greenSnapImage,0,0,60,90)
   else if(snapImage.naturalWidth)ctx.drawImage(snapImage,0,full?15:0,full?60:24,full?60:24)
  }else if(card.v==='jesus'){
   const art=card.c===3?yellowChaosImage:card.c===2?greenChaosImage:jesusImage
   if(art.naturalWidth)ctx.drawImage(art,0,0,60,90)
  }else if(card.v==='swap'){
   if(swapImage.naturalWidth)ctx.drawImage(swapImage,full?1:0,full?16:0,full?58:22,full?58:22)
  }else if(full)ctx.drawImage(sightAtlas,sx+7,sy+7,166,226,0,0,60,90)
  else ctx.drawImage(sightAtlas,sx+7,sy+7,String(card.v).startsWith('+')?83:52,58,4,2,52,21)
  ctx.restore()
  ctx.stroke(path)
 }
 if(sightAtlas.naturalWidth)paint()
 else sightAtlas.addEventListener('load',paint,{once:true})
}
function opponentFan(place,count,known=[]){
 const upper=place==='north';
 const flat=document.body.classList.contains('flat-table');
 const fan=document.createElement('div');
 fan.className='fan';
 fan.dataset.count=count;
 fan.setAttribute('aria-hidden','true');
 const canvas=document.createElement('canvas');
 const width=upper?390:244;
 const height=upper?156:266;
 canvas.width=width*3;
 canvas.height=height*3;
 fan.append(canvas);
 const ctx=canvas.getContext('2d');
 ctx.scale(3,3);
 ctx.lineWidth=2.6;
 ctx.strokeStyle='#fff9e9';
 ctx.lineJoin='round';
 const rows=Math.ceil(count/12);
 fan.outline=[];
 const gap=Math.min(21,40/Math.max(1,rows-1));
 function point(t,depth,shift){
  if(flat){
   if(upper)return [195+t*180,33+88*depth+shift]
   return [122+(depth-.5)*88+shift,133+122*t]
  }
  if(upper)return [195+ t*(189-14*depth),4+22*(1-t*t)+87*depth+shift];
  const x=125+79*t+21*(1-t*t)-depth*(17+14*t);
  return [place==='west'?width-x:x,97+68*t-18*t*t+depth*(84+10*t)+shift];
 }
 let center;
 for(let row=rows-1;row>=0;row--){
  const size=Math.min(12,count-row*12);
  const shift=flat?(row-(rows-1)/2)*Math.min(gap,54/Math.max(1,rows-1)):row*gap;
  const edge=flat?66/(upper?180:122):(upper?.36:.56);
  const step=flat?(upper?.123:.115):(2-edge)/11;
  let left=-(edge+step*(size-1))/2;
  for(let i=0;i<size;i++){
   const right=left+(i===size-1?edge:step);
   fan.outline.push({left,right,point,row});
   const corners=[point(left,0,shift),point(right,0,shift+1.5),point(right,1,shift+1.5),point(left,1,shift)];
   ctx.beginPath();
   for(const [x,y] of corners)ctx.lineTo(x,y);
   ctx.closePath();
   ctx.fillStyle='#291952';
   ctx.fill();
   ctx.stroke();
   center=point((left+right)/2,.5,shift);
   const radius=Math.min(13,Math.hypot(corners[1][0]-corners[0][0],corners[1][1]-corners[0][1])*.25);
   const seen=known[row*12+size-1-i]
   if(seen)drawSeen(ctx,corners,seen,i===size-1)
   else if(radius>1.5){
    ctx.save();
    ctx.clip();
    ctx.translate(...center);
    ctx.rotate(-.48);
    ctx.fillStyle='#ff9e26';
    ctx.beginPath();
    ctx.arc(0,0,radius,0,Math.PI*2);
    ctx.fill();
    ctx.strokeStyle='#ffd348';
    ctx.lineWidth=radius*.16;
    ctx.beginPath();
    ctx.ellipse(0,0,radius*1.52,radius*.32,0,0,Math.PI*2);
    ctx.stroke();
    ctx.restore();
   }
   left=right;
  }
 }
 if(center){
  const anchor=document.createElement('div');
  anchor.className='fanSlot';
  anchor.style.left=center[0]/width*100+'%';
  anchor.style.top=center[1]/height*100+'%';
  anchor.append(document.createElement('i'));
  fan.append(anchor);
 }
 return fan;
}

function fitHand(){
 const hand=byId('hand');
 const cards=Array.from(hand.querySelectorAll(':scope > .card'));
 const size=cards.length;
 if(!size)return;
 const available=hand.clientWidth;
 cards[0].style.removeProperty('width');
 const natural=cards[0].offsetWidth;
 const minStep=Math.max(16,natural*.39);
 const capacity=1+Math.floor((available-natural)/minStep);
 const rows=Math.ceil(size/capacity);
 const availableHeight=hand.clientHeight;
 const height=Math.min(natural*4/3,availableHeight*1.1/(1+(rows-1)*.5));
 const width=height*.75;
 const centered=Math.max(0,(availableHeight-height)/2);
 const base=rows===1?centered:0;
 const fan=!document.body.classList.contains('flat-table')&&rows===1&&size<=7;
 cards.forEach((button,i)=>{
  const row=Math.floor(i/capacity);
  const length=Math.min(capacity,size-row*capacity);
  const step=Math.min(width,(available-width)/Math.max(1,length-1));
  const offset=i%capacity-(length-1)/2;
  button.style.left=(available-width)/2+offset*step+'px';
  button.style.bottom=base+(rows-1-row)*height*.5+'px';
  button.style.width=width+'px';
  button.style.height=height+'px';
  button.style.setProperty('--arc',fan?(offset/size)**2*30+'%':'0%');
  button.style.rotate=fan?offset*14/size+'deg':'0deg';
 });
}

const quadrants='<path fill="#f32" d="M12 12H50V50H12z"/><path fill="#16f" d="M50 12H88V50H50z"/><path fill="#ffd600" d="M12 50H50V90H12z"/><path fill="#0c4" d="M50 50H88V90H50z"/><path d="M50 10V90M10 50H90" stroke-width="3"/>';
const swapArrow='<path d="M17 25Q39 0 66 13L67 4L85 24L59 29L62 22Q43 13 24 30Z"/>'
function swapFan(x,paint){
 return '<g transform="translate('+x+' 50)" fill="'+paint+'" stroke-width="2.6">'+[-18,0,15].map((a,i)=>'<rect transform="translate('+(i-1)*8+' 0) rotate('+a+')" x="-12" y="-17" width="24" height="34" rx="3"/>').join('')+'<g stroke="gold" fill="gold"><circle cx="8" cy="0" r="4"/><ellipse cx="8" cy="0" rx="9" ry="2" transform="rotate(-22 8 0)" fill="none" stroke-width="1.5"/></g></g>'
}
const orbitArt={};
for(const [v,body] of Object.entries({
 snap:`<defs>
 <linearGradient id="metal" x2="0.35" y2="1"><stop stop-color="#fff5a3"/><stop offset=".45" stop-color="#ffbf29"/><stop offset="1" stop-color="#e66908"/></linearGradient>
 <linearGradient id="ink" x2="1" y2=".6"><stop stop-color="#ac88ff"/><stop offset="1" stop-color="#452397"/></linearGradient></defs>
 <g stroke-width="3.6" fill="url(#metal)">
 <path d="M22 76L14 56Q12 50 16 42L30 15Q34 8 40 12Q44 15 40 23L32 41L52 22Q59 17 63 22Q67 27 61 33L50 44L66 42Q80 41 82 56L76 73L65 86Z"/>
 <path fill="url(#ink)" d="M31 49L52 36L73 46L75 65L62 82L33 75Z"/>
 <path d="M61 49L75 44Q84 43 84 51Q84 56 77 59L66 63Q57 61 61 49Z"/>
 <path d="M64 63L77 58Q86 58 83 67L71 76Q62 78 61 70Z"/>
 <path d="M46 41L58 35Q67 31 71 38Q75 45 67 49L55 55Q45 57 43 50Z"/>
 <path d="M22 70Q12 58 21 49L47 28Q54 22 59 28Q63 34 56 41L43 54Q48 62 42 71"/>
 <path d="M23 27L35 33M32 41L41 51M55 39L61 49M70 48L74 57M71 62L75 69" fill="none" stroke-width="2.6"/>
 <path d="M18 72L67 79L63 97L14 89Z" fill="url(#ink)"/>
 <path d="M18 70L68 77L66 84L16 77Z"/>
 <path fill="#23eeff" d="M42 70L50 81L38 91L30 79Z"/>
 <path d="M16 46L31 17M25 51L42 37" stroke="#fff5bd" stroke-width="3"/>
 <path fill="#ffda20" d="M71 2L74 14L88 8L81 20L96 26L80 29L83 42L71 32L59 41L62 28L49 22L63 19Z" stroke-width="3"/>
 <path d="M71 13L74 21L83 24L73 25L69 32L68 24L60 22L69 20Z" stroke="none"/>
 <path stroke="#59eaff" d="M52 11L47 4M88 37L95 42M90 15L96 12M9 33L4 29"/>
 </g>`,
 swap:'<g stroke-width="3"><g fill="cyan">'+swapArrow+'</g><g transform="rotate(180 50 50)" fill="gold">'+swapArrow+'</g></g>'+swapFan(25,'#0064fe')+swapFan(75,'#fe1234'),
 ufo:'<path fill="#36efff" d="M40 62L30 90Q50 96 70 90L60 62Z"/><ellipse cx="50" cy="51" rx="46" ry="19"/><path fill="#00eaff" d="M22 39A28 28 0 0 1 78 39Q50 47 22 39Z"/><path d="M33 29L41 22" stroke="white"/><g fill="gold" stroke-width="3"><circle cx="21" cy="50" r="5"/><circle cx="50" cy="55" r="5"/><circle cx="79" cy="50" r="5"/></g>',
 comet:'<path fill="orange" d="M9 62Q14 39 38 29L33 41Q50 19 95 5Q68 35 65 44L81 38Q60 79 38 87Z"/><path fill="yellow" stroke="none" d="M24 64L69 25L47 59L64 51L40 78Z"/><circle fill="#ccc" cx="30" cy="69" r="24"/><g fill="#555" stroke="none"><circle cx="38" cy="62" r="7"/><circle cx="23" cy="78" r="5"/></g>',
 shield:'<path d="M50 4Q68 14 92 18Q94 76 50 96Q6 76 8 18Q32 14 50 4Z"/><clipPath id="s"><path d="M50 14L82 25Q82 66 50 85Q18 66 18 25Z"/></clipPath><g clip-path="url(#s)">'+quadrants+'</g>',
 eye:'<path d="M3 50Q50 -11 97 50Q50 111 3 50Z"/><clipPath id="s"><circle cx="50" cy="50" r="27"/></clipPath><g clip-path="url(#s)">'+quadrants+'</g><circle cx="50" cy="50" r="27" fill="none"/><circle fill="black" cx="50" cy="50" r="11"/><circle stroke="none" cx="55" cy="44" r="5"/>'
})){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="white" stroke="#101020" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">'+body+'</svg>';
 orbitArt[v]='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
}
const blueGhostImage=new Image()
blueGhostImage.src='blue-ghost.png'
orbitArt.ufo='url("blue-ghost.png")'
const redSkullImage=new Image()
redSkullImage.src='red-skull.png'
orbitArt.comet='url("red-skull.png")'
const jesusImage=new Image()
jesusImage.src='chaos.png'
const greenChaosImage=new Image()
greenChaosImage.src='chaos-green.png'
const yellowChaosImage=new Image()
yellowChaosImage.src='chaos-yellow.png'
orbitArt.jesus='url("chaos.png")'
const snapImage=new Image()
snapImage.src=orbitArt.snap.slice(5,-2)
const greenSnapImage=new Image()
greenSnapImage.src='snap-green.png'
const swapImage=new Image()
swapImage.src=orbitArt.swap.slice(5,-2)
async function orbitImpact(el,v){
 const r=el.getBoundingClientRect(),icon=document.createElement('div')
 Object.assign(icon.style,{position:'fixed',left:r.left+r.width/2+'px',top:r.top+r.height/2+'px',translate:'-50% -50%',width:r.width+'px',aspectRatio:'1',pointerEvents:'none',zIndex:110,background:(v==='snap'&&el.classList.contains('c2')?'url(snap-green.png)':v==='jesus'&&el.classList.contains('c3')?'url(chaos-yellow.png)':v==='jesus'&&el.classList.contains('c2')?'url(chaos-green.png)':orbitArt[v])+' center/contain no-repeat',filter:'drop-shadow(0 0 12px '+({ufo:'cyan',snap:'violet',jesus:'gold',swap:'cyan',eye:'violet',shield:'aqua',comet:'orange'})[v]+')'})
 document.body.append(icon)
 const paths={
  ufo:['scale(.5)','translate(-65%,-85%) rotate(-12deg)','translate(65%,-105%) rotate(12deg)','translateY(-240%) scale(.2)'],
  comet:['translate(170%,-170%) scale(.3)','translate(75%,-75%)','scale(1.3)','scale(2.6)'],
  snap:['rotate(-25deg) scale(.5)','rotate(-14deg) scale(1.7)','rotate(12deg) scale(2)','rotate(16deg) scale(2.4)'],
  jesus:['scale(.4)','scale(1.45) rotate(-8deg)','scale(1.55) rotate(8deg)','scale(.8)'],
  swap:['scale(.5)','scale(1.3) rotate(45deg)','scale(1.6) rotate(165deg)','scale(2) rotate(180deg)'],
  shield:['scale(.3)','scale(1.7)','scale(1.2) rotateY(180deg)','scale(2) rotateY(360deg)'],
  eye:['scaleY(.04)','scale(1.8)','scale(1.8,.12)','scale(2)']
 }
 try{await icon.animate(paths[v].map((transform,i)=>({transform,opacity:[.5,1,1,0][i]})),{duration:850,easing:'ease-in-out'}).finished}finally{icon.remove()}
}
