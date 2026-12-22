const query=new URLSearchParams(location.search);
const online=!!document.getElementById('board');
const test=online||query.get('test')==='1';
let count=!online&&test?1+([1,2,3].find(n=>n===Number(query.get('bots')))??3):[2,3,4].find(n=>n===Number(query.get('players'))) ?? 2;
const soloTimed=!online&&test&&query.get('timing')==='on'
if(!online&&test){
 document.body.classList.toggle('flat-table',query.get('view')==='2d')
 document.getElementById('clock').hidden=!soloTimed
}
let remaining=45000,lastTick=performance.now(),running=false
const byId=id=>document.getElementById(id);
if(!online&&test){
 const lobbyLink=byId('returnLobby');
 const roomKey=sessionStorage.orbitRoom;
 if(roomKey){
  const keepSeat=()=>fetch('/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'SYNC',key:roomKey}),signal:AbortSignal.timeout(3000)}).catch(()=>{});
  keepSeat();setInterval(keepSeat,3000);
 }
 lobbyLink?.addEventListener('click',()=>{
  if(sessionStorage.orbitRoom)return;
  const code=localStorage.orbitLastSeat;
  if(!/^\d{6}$/.test(code||''))return;
  const [key,expires]=(localStorage.getItem('orbit.seat.'+code)||'').split(':');
  if(Number(expires)>Date.now()&&/^[a-f0-9]{64}$/.test(key))sessionStorage.orbitRoom=key;
 });
}
function shuffle(cards){
 for(let i=cards.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [cards[i],cards[j]]=[cards[j],cards[i]];
 }
 return cards;
}
function newDeck(){return shuffle(colors.flatMap((_,c)=>['0',...Array.from({length:2},()=>['1','2','3','4','5','6','7','8','9','+2','⊘','⇄']).flat()].map(v=>({c,v})).concat([{c:4,v:'✦'},{c:4,v:'+4'}])).concat(orbitRules.extras()))}
let deck=newDeck();
// Красный, жёлтый, синий, зелёный, чёрный.
const hands=Array.from({length:count},()=>deck.splice(0,8).sort(compareCards));
const pile=deck.splice(deck.findIndex(card=>/^\d$/.test(card.v)),1);
let color=pile[0].c,turn=test?Math.floor(Math.random()*count):0,direction=1,passes=0;
function add(parent,text,action,className='',disabled=false){
 const el=document.createElement(action?'button':'span');
 el.textContent=text;el.className=className;
 if(action){el.onclick=action;el.disabled=disabled}
 byId(parent).append(el);
 return el;
}
function legal(card){
 if(online)return card.legal;
 // While stacking, the chosen color never restricts a +2.
 if(debt>0)return orbitRules.counter(debt,pile.at(-1).v,card.v,query.get('mode')!=='classic');
 return card.c===4||card.c===color||card.v===pile.at(-1).v;
}
function rollDeck(){
 return Math.floor(Math.random()*3);
}
let deckPose=rollDeck();
function paintDeck(stack){
 stack.dataset.pose=deckPose;
 stack.replaceChildren();
 const layers=Math.ceil(deck.length/2);
 for(let i=0;i<layers;i++){
  const layer=document.createElement('i');
  const top=i===layers-1;
  layer.className=top?'back lid':'edge';
  const height=top?deck.length-1:i*2;
  layer.style.bottom=height*.64+'%';
  stack.append(layer);
 }

}
async function refill(){
 if(online||deck.length||pile.length<2)return;
 deck=shuffle(pile.splice(0,pile.length-1));
 deckPose=rollDeck();
 showPile();
 const stack=document.querySelector('.deck');
 paintDeck(stack);
 return animateRefill(stack);
}
async function animateRefill(stack){
 byId('status').textContent='Перемешиваем карты';
 const from=document.querySelector('.topCard').getBoundingClientRect();
 const to=stack.getBoundingClientRect();
 const dx=from.left+from.width/2-to.left-to.width/2;
 const dy=from.top+from.height/2-to.top-to.height/2;
 rustle(true);
 await stack.animate([
  {translate:dx+'px '+dy+'px',rotate:'-16deg',opacity:0},
  {translate:dx*.55+'px '+(dy*.55-24)+'px',rotate:'18deg',opacity:1},
  {translate:'0px 0px',rotate:'0deg'}
 ],{duration:720,easing:'ease-in-out'}).finished;
}

function ahead(n){return (turn+n*direction+count*2)%count}
let started=Date.now();
const matchTime=document.createElement('time')
matchTime.id='matchTime'
matchTime.title='Время партии'
byId('clock').before(matchTime)
function tick(){
 const elapsed=Math.max(0,Math.floor((Date.now()-started)/1000))
 matchTime.textContent=[Math.floor(elapsed/60),elapsed%60].map(n=>String(n).padStart(2,'0')).join(':')
 if(!online&&!soloTimed)byId('clock').hidden=true
 if(soloTimed){
  const now=performance.now()
  if(running&&!byId('menu').open&&!document.hidden&&!document.querySelector('.dealStage'))remaining-=now-lastTick
  lastTick=now
  byId('clock').textContent='⏱ 00:'+String(Math.max(0,Math.ceil(remaining/1000))).padStart(2,'0')
  if(running&&remaining<=0){
   byId('hand').style.opacity=''
   byId('actions').replaceChildren()
   const i=hands[turn].findIndex(legal)
   if(!deck.length&&pile.length===1&&i>=0)resolve(i,color)
   else draw()
  }
  return
 }
 const until=online&&window.turnEnd?.()
 const seconds=until?Math.min(45,Math.max(0,Math.ceil((until-Date.now())/1000))):Math.floor((Date.now()-started)/1000);
 byId('clock').textContent='⏱ '+[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
tick();
const timer=setInterval(tick,soloTimed?100:1000);
byId('settings').onclick=()=>{
 byId('preferences').open=false;
 byId('menu').showModal();
};
byId('restart').onclick=newRound;
function botTurn(){
 return test && turn!==0;
}
let prize={};
const prizeButton=document.createElement('button');
prizeButton.id='nicknamePrize';
prizeButton.hidden=true;
const nicknameDialog=document.createElement('dialog');
nicknameDialog.innerHTML='<form><strong>Ник на одну партию</strong><select aria-label="Соперник"></select><input required maxlength="20" placeholder="Новый ник" aria-label="Новый ник"><small>Буквы, цифры, пробел, точка, дефис и _</small><button>Применить</button><button type="button">Отмена</button></form>';
(byId('board')||document.body).append(prizeButton,nicknameDialog);
const nicknameForm=nicknameDialog.querySelector('form');
const [opponent,nick,submitNick,cancelNick]=nicknameForm.elements;
cancelNick.onclick=()=>nicknameDialog.close();
function showPrize(r){
 const can=online?r?.game?.canRename:prize.owner===(test?0:turn)&&!prize.alias&&!hideSight;
 const alias=online?r?.game?.alias:prize.alias;
 const mine=alias&&alias.id===(online?r.me:(test?0:turn));
 prizeButton.hidden=!can&&!mine;
 prizeButton.disabled=!can;
 prizeButton.textContent=mine?'Вы: '+alias.name:'🏆 Дать ник';
 if(!can)nicknameDialog.close();
}
prizeButton.onclick=()=>{
 const r=online?displayed:null;
 const players=online?r.players.map(p=>({id:p.id,name:p.name})):hands.map((_,id)=>({id,name:playerName(id)}));
 const self=online?r.me:prize.owner;
 opponent.replaceChildren(...players.filter(p=>p.id!==self).map(p=>new Option(p.name,p.id)));
 nick.value='';
 nick.setCustomValidity('');
 nick.oninput=()=>nick.setCustomValidity('');
 nicknameForm.onsubmit=async e=>{
  e.preventDefault();
  const name=nick.value.trim();
  if(!online&&(prize.alias||prize.owner!==(test?0:turn)))return;
  if(!/^[\p{L}\p{N} _.-]{1,20}$/u.test(name)||players.some(p=>p.name.toLowerCase()===name.toLowerCase())){
   nick.setCustomValidity('Введите другой ник');nick.reportValidity();return;
  }
  if(online){
   if(net.busy)return;
   submitNick.disabled=true;
   try{await net.send('RENAME',{session:r.game.id,player:opponent.value,name})}finally{submitNick.disabled=false}
   if(net.state?.game?.canRename)return;
  }else{
   prize.alias={id:Number(opponent.value),name};
   showPrize();
   seats();
   saveRound('',false);
  }
  nicknameDialog.close();
 };
 nicknameDialog.showModal();
};
function playerName(player){
 if(!online&&prize.alias?.id===player)return prize.alias.name;
 if(online)return roomNames[player];
 if(!test)return 'Игрок '+(player+1);
 return player===0?'Вы':'Бот '+player;
}
function botMove(){
 if(!botTurn())return;
 if(byId('menu').open){
  byId('menu').addEventListener('close',botMove,{once:true});
  return;
 }
 const hand=hands[turn];
 const candidates=hand.filter(legal);
 if(!candidates.length)return draw();
 const card=candidates.find(item=>item.c!==4)||candidates[0];
 const frequencies=colors.map((_,c)=>hand.filter(item=>item.c===c).length);
 const nextColor=card.c===4?frequencies.indexOf(Math.max(...frequencies)):card.c;
 return resolve(hand.indexOf(card),nextColor);
}
const chainedPlayers=new Set();

function addChains(target,animateLock){
 const box=target.getBoundingClientRect();
 const cards=[...target.querySelectorAll(':scope > .card')];
 const fan=target.outline;
 if(!box.width||(!fan&&!cards.length))return;
 const canvas=document.createElement('canvas');
 canvas.className='cardChains';
 canvas.setAttribute('aria-hidden','true');
 canvas.width=Math.ceil(box.width*3);
 canvas.height=Math.ceil(box.height*3);
 const ctx=canvas.getContext('2d');
 ctx.scale(3,3);
 const radius=Math.min(box.height*.052,box.width*.023,8);
 let surface;
 if(fan){
  const upper=target.closest('.north');

  const first=fan[0],last=fan.at(-1);
  surface=(u,v)=>{
   const t=first.left+(fan.filter(f=>f.row===0).at(-1).right-first.left)*u;
   const lower=fan.find(f=>f.row===last.row&&t>=f.left&&t<=f.right)||first;
   const [x,y]=first.point(t,0,0);
   const [bx,by]=lower.point(t,1,1);
   const px=x+(bx-x)*v;
   return [px*box.width/(upper?390:244),(y+(by-y)*v)*box.height/(upper?156:266)];
  };
 }else{
  const quads=cards.map(card=>{
   const rect=card.getBoundingClientRect();
   const angle=parseFloat(card.style.rotate)*Math.PI/180;
   return {x:rect.left+rect.width/2-box.left,y:rect.top+rect.height/2-box.top,
    w:card.offsetWidth,h:card.offsetHeight,s:Math.sin(angle),c:Math.cos(angle)};
  });
  const left=Math.min(...quads.map(q=>q.x-q.w/2));
  const right=Math.max(...quads.map(q=>q.x+q.w/2));
  surface=(u,v)=>{
   const x=left+(right-left)*u;
   const first=quads[0],last=quads.at(-1);
   const oneRow=Math.abs(first.y-last.y)<first.h*.35;
   const top=Math.min(...quads.map(q=>q.y))-first.h/2;
   const bottom=Math.max(...quads.map(q=>q.y))+first.h/2;
   const edge=u<.5?first:last;
   const taper=Math.pow(2*u-1,4);
   const arc=oneRow?(bottom-top-first.h)*Math.pow(2*u-1,2):0;
   const y=top+arc+(oneRow?first.h:bottom-top)*v;
   return [x-edge.s*(v-.5)*edge.h*taper,y];
  };
 }
 const links=[];
 function link(x,y,angle,size,index){
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(0,0,size*1.1,size*(index%2?.38:.73),0,0,Math.PI*2);
  ctx.strokeStyle='#151825';
  ctx.lineWidth=size*.67;
  ctx.stroke();
  ctx.strokeStyle=index%2?'#929fb0':'#e3ebf2';
  ctx.lineWidth=size*.34;
  ctx.stroke();
  ctx.restore();
 }
 for(const sign of [-1,1]){
  const points=[];
  let distance=0;
  for(let i=0;i<=120;i++){
   const u=i/120;
   const bend=Math.pow(Math.abs(2*u-1),12);
   const v=.5+sign*(u-.5)*(.72-.09*bend)+.035*Math.sin(Math.PI*u);
   const [x,y]=surface(.009+.982*u,v);
   const prev=points.at(-1);
   if(prev)distance+=Math.hypot(x-prev.x,y-prev.y);
   points.push({x,y,distance});
  }
  const n=Math.max(4,Math.round(distance/(radius*1.65)));
  for(let i=0;i<=n;i++){
   const d=distance*i/n;
   const k=points.findIndex(p=>p.distance>=d-.001);
   const a=points[Math.max(0,k-1)],b=points[Math.max(1,k)];
   const f=(d-a.distance)/(b.distance-a.distance||1);
   const size=radius*Math.min(1,.52+Math.min(i,n-i)*.32);
   const args=[a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f,Math.atan2(b.y-a.y,b.x-a.x),size,i];
   links.push(args);
   link(...args);
  }
 }
 const [x,y]=surface(.5,.535);
 ctx.font=Math.max(14,radius*4.4)+'px "Segoe UI Emoji"';
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.fillText('🔒',x,y);
 canvas.release=()=>{
  const rect=canvas.getBoundingClientRect();
  canvas.className='fallingChains';
  const drop=Math.min(rect.height*.55,innerHeight*.11);
  const extra=Math.ceil(drop+radius*5);
  canvas.height+=extra*3;
  ctx.scale(3,3);
  ctx.font=Math.max(14,radius*4.4)+'px "Segoe UI Emoji"';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  Object.assign(canvas.style,{position:'fixed',left:rect.left+'px',top:rect.top+'px',
   width:rect.width+'px',height:(rect.height+extra)+'px',zIndex:90,pointerEvents:'none'});
  document.body.append(canvas);
  releaseSound();
  return new Promise(resolve=>{
   const start=performance.now();
   function frame(now){
    const elapsed=Math.max(0,now-start);
    ctx.clearRect(0,0,rect.width,rect.height+extra);
    ctx.globalAlpha=Math.min(1,Math.max(0,(710-elapsed)/200));
    for(const [lx,ly,angle,size,index] of links){
     const delay=Math.abs(lx-x)/rect.width*180;
     const t=Math.min(1,Math.max(0,(elapsed-150-delay)/325));
     const side=lx<x?-1:1;
     const fall=t*t*(drop+Math.max(0,y-ly)*.72);
     link(lx+side*size*2*t,ly+fall,angle+side*t*(index%2?.6:1),size,index);
    }
    const t=Math.min(1,Math.max(0,(elapsed-130)/330));
    ctx.fillText('🔓',x,y+drop*t*t);
    if(elapsed<710)requestAnimationFrame(frame);
    else{canvas.remove();resolve()}
   }
   frame(start);
  });
 };
 target.append(canvas);
 if(animateLock)canvas.animate([{opacity:0},{opacity:1}],{duration:lockTime*1000});
}
function showChains(lockingPlayer){
 document.querySelectorAll('.cardChains').forEach(el=>el.remove());
 const local=test?0:turn;
 if(chainedPlayers.has(local))addChains(byId('hand'),local===lockingPlayer);
 document.querySelectorAll('[data-player]').forEach(seat=>{
  if(chainedPlayers.has(Number(seat.dataset.player)))addChains(seat.querySelector('.fan'),Number(seat.dataset.player)===lockingPlayer);
 });
}
let revealed=[],hideSight=false;
function setPortrait(el,index){
 el.dataset.avatar=index
 if(typeof index==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(index)){
  el.style.setProperty('background','center/cover no-repeat url("'+index+'")','important')
  return
 }
 el.style.removeProperty('background')
 if(Number.isInteger(index)&&index>=67&&index<83){
  const slot=index-67
  const position=(slot%4)*100/3+'% '+Math.floor(slot/4)*100/3+'%'
  el.style.setProperty('background','url(alien-crew-v4.png) '+position+'/400% 400% no-repeat,linear-gradient(110deg,#7435c6,#210e47) center/cover no-repeat','important')
  return
 }
 if(Number.isInteger(index)&&index>=51&&index<67){
  const slot=index-51
  const position=(slot%4)*100/3+'% '+Math.floor(slot/4)*100/3+'%'
  el.style.setProperty('background','url(alien-crew-v3.png) '+position+'/400% 400% no-repeat,linear-gradient(110deg,#7435c6,#210e47) center/cover no-repeat','important')
  return
 }
 if(Number.isInteger(index)&&index>=32&&index<51){
  const slot=index-32
  const position=(slot%5)*25+'% '+Math.floor(slot/5)*100/3+'%'
  const background='url(alien-crew-v2.png) '+position+'/500% 400% no-repeat,linear-gradient(110deg,#7435c6,#210e47) center/cover no-repeat'
  el.style.setProperty('background',background,'important')
  return
 }
 if(Number.isInteger(index)&&index>=20&&index<32){
  const slot=index-20
  const position=(slot%4)*100/3+'% '+Math.floor(slot/4)*50+'%'
  el.style.setProperty('background','url(cosmic-crew.png) '+position+'/400% 300% no-repeat,linear-gradient(110deg,#7435c6,#210e47) center/cover no-repeat','important')
  return
 }
 el.style.setProperty('--crew-pos',(index%5)*25+'% '+Math.floor(index/5)*100/3+'%')
 el.style.setProperty('--crew-crop-pos',((index%5*1.08+0.04)/4.4*100)+'% '+((Math.floor(index/5)*1.08+0.04)/3.32*100)+'%')
 el.style.setProperty('background','url(crew.png) var(--crew-crop-pos)/540% 432% no-repeat,linear-gradient(110deg,#7435c6,#210e47) center/cover no-repeat','important')
}
const ownBadge=document.createElement('div');
ownBadge.id='ownBadge';
ownBadge.innerHTML='<div class="portrait"></div><span></span>';
byId('hand').after(ownBadge);
function seats(){
 const ownName=online?roomNames[0]:test?(sessionStorage.playerName||localStorage.getItem('orbitNickname')||'Вы'):playerName(turn);
 ownBadge.lastElementChild.textContent=ownName||'Вы';
 const ownAvatar=online?roomAvatars[0]:test?(localStorage.getItem('orbitAvatar')?.startsWith('data:image/jpeg;base64,')?localStorage.getItem('orbitAvatar'):Number(localStorage.getItem('orbitAvatar'))):turn;
 setPortrait(ownBadge.firstElementChild,ownAvatar??0);
 ownBadge.classList.toggle('active',!test||turn===0);
 const players=byId('players');
 while(players.childElementCount>count-1)players.lastElementChild.remove();
 const places={2:['me','north'],3:['me','west','east'],4:['me','west','north','east'],5:['me','west','north','north','east']};
 places[count].forEach((place,offset)=>{
  if(offset===0)return;
  const player=test?offset:(turn+offset)%count;
  const seat=players.children[offset-1]||document.createElement('div');
  seat.className='seat '+place+(player===turn?' active':'');
  if(count===5&&place==='north')seat.classList.add(offset===2?'upperLeft':'upperRight');
  seat.dataset.player=player;
  if(!seat.firstChild)seat.innerHTML='<div></div><span></span>';
  const portrait=seat.firstElementChild;
  portrait.className='portrait p'+player;
  const avatar=online?(roomAvatars[player]??player):player;
  if(portrait.dataset.avatar!==String(avatar))setPortrait(portrait,avatar);
  seat.querySelector('span').textContent=playerName(player)+' · '+hands[player].length;
  seat.querySelector('.fan')?.remove();
  const known=online?revealed[player]:orbitRules.visible(hands[player],test?0:turn);
  seat.append(opponentFan(place,hands[player].length,hideSight?[]:known));
  if(!seat.parentNode)players.append(seat);
 });
 showChains();
}

const angles=new WeakMap([[pile[0],-16]]);
function nextAngle(){
 const choices=[-16,0,16].filter(angle=>angle!==angles.get(pile.at(-1)));
 return choices[Math.floor(Math.random()*choices.length)];
}
const discardColors=new WeakMap();
async function colorBurst(el){
 const rect=el.getBoundingClientRect();
 const radius=el.offsetWidth;
 const paint=getComputedStyle(el).getPropertyValue('--paint').trim();
 const burst=document.createElement('div');
 burst.className='colorBurst';
 burst.setAttribute('aria-hidden','true');
 Object.assign(burst.style,{
  left:rect.left+rect.width/2+'px',
  top:rect.top+rect.height/2+'px',
  width:radius+'px',
  height:radius+'px',
  color:paint
 });
 document.body.append(burst);
 const ring=document.createElement('i');
 burst.append(ring);
 ring.animate([
  {transform:'scale(.25)',opacity:1},
  {transform:'scale(2.6)',opacity:0}
 ],{duration:480,easing:'ease-out',fill:'forwards'});
 for(let i=0;i<20;i++){
  const spark=document.createElement('b');
  burst.append(spark);
  const rotation='rotate('+i*18+'deg)';
  const distance=radius*(1.15+Math.random()*.7);
  spark.animate([
   {transform:rotation+' translateX(0)',opacity:1},
   {transform:rotation+' translateX('+distance+'px) scale(.15)',opacity:0}
  ],{duration:360+Math.random()*180,easing:'ease-out',fill:'forwards'});
 }
 try{
  el.querySelector('.faceOval').animate([
   {backgroundColor:'white',borderColor:'white'},
   {backgroundColor:'black',borderColor:'black',offset:.28},
   {backgroundColor:'black',borderColor:'black'}
  ],{duration:550,easing:'ease-out'});
  await el.animate([
   {backgroundColor:'#000',borderColor:'white',scale:1},
   {backgroundColor:paint,borderColor:'black',scale:1.16,filter:'brightness(1.9)',offset:.28},
   {backgroundColor:paint,scale:1,filter:'brightness(1)'}
  ],{duration:550,easing:'ease-out'}).finished;
 }finally{
  burst.remove();
 }
}
function showPile(){
 const table=byId('table');
 table.querySelectorAll('.card').forEach(el=>el.remove());
 for(const card of pile.slice(-4)){
  const el=add('table','');
  face(el,discardColors.has(card)?{...card,c:discardColors.get(card)}:card);
  el.style.setProperty('--tilt',angles.get(card)+'deg');
  if(discardColors.has(card))el.classList.add('chosenWild');
  if(card===pile.at(-1))el.classList.add('topCard');
  else el.setAttribute('aria-hidden','true');
 }
}
async function fly(source,target,drawing=false,angle=0,card=null){
 if(document.body.classList.contains("flat-table"))angle=0;
 rustle(drawing);
 const from=source.getBoundingClientRect();
 const to=target.getBoundingClientRect();
 const ghost=document.createElement('div');
 ghost.className=drawing?'flight back':'flight flipping';
 ghost.setAttribute('aria-hidden','true');
 const width=source.offsetWidth;
 const height=source.offsetHeight;
 Object.assign(ghost.style,{left:from.left+(from.width-width)/2+'px',top:from.top+(from.height-height)/2+'px',width:width+'px',height:height+'px',rotate:'0deg',translate:'none'});
 const dx=to.left+to.width/2-from.left-from.width/2;
 const dy=to.top+to.height/2-from.top-from.height/2;
 ghost.style.fontSize=width*.56+'px';
 document.body.append(ghost);
 const dropped=source.hasAttribute('data-dropped');
 const duration=drawing?450:dropped?160:350;
 if(!drawing){
  source.style.visibility='hidden';
  const pivot=document.createElement('div');
  const back=document.createElement('div');
  back.className='back';
  const front=document.createElement('div');
  face(front,card);
  pivot.append(back,front);
  ghost.append(pivot);
  if(dropped)pivot.style.transform='rotateY(180deg)';
  else pivot.animate([
   {transform:'rotateY(0deg)',offset:0},
   {transform:'rotateY(0deg)',offset:.28,easing:'ease-in-out'},
   {transform:'rotateY(180deg)',offset:.94},
   {transform:'rotateY(180deg)'}
  ],{duration,fill:'forwards'});
 }
 const targetWidth=target===byId('hand')
  ? target.firstElementChild?.offsetWidth || parseFloat(getComputedStyle(document.body).fontSize)*4
  : target.offsetWidth;
 const scale=targetWidth/width;
 const startAngle=drawing?parseFloat(getComputedStyle(source).getPropertyValue('--angle')):0;
 await ghost.animate([
  {transform:'translate(0px,0px) scale(1) rotate('+startAngle+'deg)'},
  {transform:'translate('+dx/2+'px,'+(dy/2-(dropped?0:innerHeight*.07))+'px) scale('+(1+scale)/2+') rotate('+(dropped?angle/2:8)+'deg)'},
  {transform:'translate('+dx+'px,'+dy+'px) scale('+scale+') rotate('+angle+'deg)'}
 ],{duration,easing:'ease-in-out',fill:'forwards'}).finished;
 ghost.remove();
}
async function drawTo(player,n){
 const destination=()=>player===(test?0:turn)?byId('hand'):document.querySelector('#players .p'+player).parentElement.querySelector('.fanSlot i') || document.querySelector('#players .p'+player);
 let total=0;
 while(total<n){
  await refill();
  if(online&&!deck.length)await refillOnline();
  if(!deck.length)break;
  const stack=document.querySelector('.deck');
  const lid=stack.querySelector('.lid');
  hands[player].push(deck.pop());
  hands[player].sort(compareCards);
  total++;
  byId('status').textContent=playerName(player)+' · добор '+total+' / '+n;
  const flight=fly(lid,destination(),true);
  paintDeck(stack);
  await flight;
  await refill();
  seats();
 }
 return total;
}
window.addEventListener('resize',()=>{fitHand();showChains()});

let debt=0;
const penalty=card=>card.v==='+2'||card.v==='+4';
let context;
let master;
const soundtrack=new Audio('in-your-arms.mp3');
soundtrack.loop=true;
let musicStarted=false;
let muted=false;
const volumeControls=[byId('sound'),byId('effects'),byId('music')];
function effectsVolume(){return byId('sound').valueAsNumber*byId('effects').valueAsNumber/10000;}
function applyVolume(){
 const overall=byId('sound').valueAsNumber/100;
 const effects=effectsVolume();
 muted=effects===0;
 turnCue.volume=effects;
 if(master)master.gain.setTargetAtTime(effects,context.currentTime,.015);
 soundtrack.volume=overall*byId('music').valueAsNumber/100;
 if(document.hidden||!soundtrack.volume)soundtrack.pause();
 else if(musicStarted&&soundtrack.paused)soundtrack.play().catch(()=>{});
 for(const input of volumeControls)byId(input.id+'Level').value=input.value+'%';
}
const turnCue=new Audio('turn.wav?v=2');
turnCue.preload='auto';
function signalTurn(){
 if(botTurn()||muted||!hands[turn].some(legal))return;
 if(online&&(net.state?.state!=='IN_PROGRESS'||net.state.game.id!==displayed.game.id||
  net.state.game.move!==displayed.game.move||net.state.game.turn!==net.state.players.findIndex(p=>p.id===net.state.me)))return;
 turnCue.volume=effectsVolume();
 turnCue.currentTime=0;
 turnCue.play().catch(()=>{});
}
function enableEffects(){
 musicStarted=true;
 const Engine=window.AudioContext||window.webkitAudioContext;
 if(Engine&&byId('sound').valueAsNumber){
  if(!context){
   context=new Engine();
   master=context.createGain();
   master.gain.value=effectsVolume();
   master.connect(context.destination);
  }
  if(context.state==='suspended')context.resume().catch(()=>{});
 }
 applyVolume();
}
for(const input of volumeControls){
 const key='orbitVolume.'+input.id;
 try{
  const saved=localStorage.getItem(key);
  if(saved!==null)input.value=saved;
  else if((input.id==='sound'&&sessionStorage.getItem('orbitMuted')==='1')||(input.id==='music'&&localStorage.getItem('orbitMusic')==='off'))input.value=0;
 }catch{}
 input.oninput=()=>{
  try{localStorage.setItem(key,input.value)}catch{}
  enableEffects();
 };
}
applyVolume();
document.addEventListener('visibilitychange',applyVolume);
window.addEventListener('storage',e=>{
 const input=volumeControls.find(input=>e.key==='orbitVolume.'+input.id);
 if(input&&e.newValue!==null){input.value=e.newValue;applyVolume()}
});
if(document.querySelector('nav.launch')&&window.AudioContext&&byId('sound').valueAsNumber){
 try{
  context=new AudioContext()
  master=context.createGain()
  master.gain.value=effectsVolume()
  master.connect(context.destination)
 }catch{context=null}
}
document.addEventListener('pointerdown',enableEffects);
document.addEventListener('keydown',enableEffects);
function envelope(delay,duration,level,attack){
 const start=context.currentTime+delay;
 const gain=context.createGain();
 gain.gain.setValueAtTime(0,start);
 gain.gain.linearRampToValueAtTime(level,start+attack);
 gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
 gain.connect(master);
 return gain;
}
function paper(delay,duration,frequency,level,attack){
 const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate);
 const samples=buffer.getChannelData(0);
 for(let i=0;i<samples.length;i++){
  samples[i]=(Math.random()*2-1)*(.78+.22*Math.sin(i*280/context.sampleRate));
 }
 const noise=context.createBufferSource();
 noise.buffer=buffer;
 const filter=context.createBiquadFilter();
 filter.type='bandpass';
 filter.frequency.value=frequency*(.9+Math.random()*.2);
 filter.Q.value=.75;
 noise.connect(filter).connect(envelope(delay,duration,level,attack));
 noise.start(context.currentTime+delay);
}
function rustle(draw){
 if(!context||muted)return;
 if(draw){
  paper(0,.15,2400,.075,.015);
  paper(.055,.09,1400,.045,.006);
 }else{
  paper(0,.11,1900,.055,.012);
  paper(.065,.065,550,.085,.003);
 }
}
function softTone(frequency,delay,duration,volume){
 const start=context.currentTime+delay;
 const tone=context.createOscillator();
 tone.type='sine';
 tone.frequency.setValueAtTime(frequency,start);
 tone.frequency.exponentialRampToValueAtTime(frequency*.985,start+duration);
 tone.connect(envelope(delay,duration,volume,.012));
 tone.start(start);
 tone.stop(start+duration);
}
function uiSound(kind='click'){
 if(!context||muted)return;
 paper(0,.035,kind==='open'?1300:950,.035,.002);
 softTone(kind==='close'?380:520,0,.065,.018);
 if(kind==='open'||kind==='on')softTone(660,.07,.1,.012);
}
document.addEventListener('click',event=>{
 const control=event.target.closest('button, summary, a');
 if(!control||control.disabled||control.id==='sound'||control.closest('#hand')||control.classList.contains('deck'))return;
 uiSound(control.id==='settings'?'open':control.closest('form[method="dialog"]')?'close':'click');
});
function note(from,to,delay,duration,volume=.095){
 const start=context.currentTime+delay;
 const oscillator=context.createOscillator();
 oscillator.type='triangle';
 oscillator.frequency.setValueAtTime(from,start);
 oscillator.frequency.exponentialRampToValueAtTime(to,start+duration);
 oscillator.connect(envelope(delay,duration,volume,.009));
 oscillator.start(start);
 oscillator.stop(start+duration);
}
const lockTime=.36;
function chainSound(){
 // Uneven impacts as the last few links pull tight.
 for(const delay of [0,.048,.087,.15,.198,.267]){
  const pitch=1250+Math.random()*490;
  paper(delay,.052,3400,.088,.001);
  softTone(pitch,delay,.095,.018);
  softTone(pitch*1.63,delay,.068,.011);
 }
 paper(lockTime,.085,1050,.24,.001);
 softTone(285,lockTime,.115,.065);
 paper(lockTime+.032,.045,2450,.14,.001);
 softTone(1680,lockTime+.032,.14,.016);
}
function releaseSound(){
 if(!context||muted)return;
 // Spring latch, then a soft rush as the two halves drop.
 paper(0,.045,1450,.19,.001);
 note(310,595,.012,.084,.057);
 paper(.092,.075,740,.19,.001);
 softTone(865,.093,.23,.031);
 softTone(1840,.093,.13,.009);
 paper(.15,.32,630,.085,.12);
 // The lock lands at 460 ms, followed by progressively lighter links.
 note(168,71,.46,.17,.082);
 for(const [delay,hz,gain] of [[.46,410,1],[.495,725,.69],[.551,567,.52],[.614,840,.33],[.658,645,.19]]){
  paper(delay,.072,hz*1.7,.135*gain,.001);
  softTone(hz,delay,.21,.035*gain);
  softTone(hz*2.37,delay,.16,.012*gain);
 }
}
function effect(value){
 if(!context||muted)return;
 if(orbitArt[value]){
  const tones={snap:[[1300,220],[360,75]],jesus:[[392,587],[587,784]],swap:[[400,800],[800,400]],ufo:[[340,850],[850,310]],comet:[[640,90],[130,42]],shield:[[240,480],[480,720]],eye:[[520,660],[780,990]]};
  tones[value].forEach(([a,b],i)=>note(a,b,i*.19,.32,.068));
  if(value==='comet')paper(0,.52,580,.1,.06);
  return;
 }
 switch(value){
  case '⇄':
   paper(0,.13,1600,.055,.015);
   paper(.11,.13,1100,.05,.015);
   break;
  case '⊘':
   chainSound();
   break;
  case '+2':
   paper(0,.05,1100,.055,.003);
   paper(.11,.05,1300,.055,.003);
   break;
  case '+4':
   paper(0,.15,2800,.36,.003);
   paper(0,.57,380,.55,.009);
   note(145,48,0,.62,.16);
   [294,370,440,587].forEach((hz,i)=>note(hz,hz*1.1,i*.095,.29));
   break;
  case '✦':
   paper(0,.28,1500,.32,.003);
   note(210,66,0,.33,.15);
   [523,659,784,1047].forEach((hz,i)=>note(hz,hz,i*.06,.49,.07));
   break;
  case 'win':
   [523,659,784,1047].forEach((hz,i)=>softTone(hz,i*.13,.5,.025));
   break;
  case 'penalty':
   softTone(220,0,.22,.025);
   break;
 }
}
async function specialImpact(card,value){
 const rect=card.getBoundingClientRect();
 const burst=document.createElement('div');
 burst.className='specialImpact';
 burst.dataset.effect=value;
 burst.setAttribute('aria-hidden','true');
 burst.style.left=rect.left+rect.width/2+'px';
 burst.style.top=rect.top+rect.height/2+'px';
 burst.style.width=rect.width+'px';
 burst.textContent={'+2':'+2','⇄':'↶','⊘':'⊘'}[value];
 document.body.append(burst);
 const frames=value==='⇄'
  ? [{transform:'rotate(100deg) scale(.5)',opacity:0},{transform:'rotate(0) scale(1.2)',opacity:1,offset:.55},{transform:'rotate(-65deg) scale(1.45)',opacity:0}]
  : [{transform:'translateY(12%) scale(.55)',opacity:0},{transform:'translateY(-42%) scale(1.16)',opacity:1,offset:.42},{transform:'translateY(-82%) scale(1.3)',opacity:0}];
 try{
  await burst.animate(frames,{duration:620,easing:'ease-out'}).finished;
 }finally{
  burst.remove();
 }
}
function lock(){
 running=false;remaining=45000;
 for(const id of ['table','hand','actions'])byId(id).inert=true;
}
const orbit=add('table','',null,'orbit');
orbit.setAttribute('aria-hidden','true');
const rotor=document.createElement('span');
orbit.append(rotor);
const spin=rotor.animate(
 [{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],
 {duration:18000,iterations:Infinity,easing:'linear'}
);
function reverseDirection(){
 direction*=-1;
 orbit.classList.toggle('reverse',direction===-1);
 spin.updatePlaybackRate(direction);
}
const roundKey='orbit.round.v3:'+location.pathname+':'+count+':'+test+location.search;
const gameViewKey=roundKey+':view';
let pendingChoice=null;
function captureGameView(){
 const picked=byId('hand').querySelector('.picked');
 const view={menu:byId('menu').open,preferences:byId('preferences').open,remaining,selected:picked?Array.from(byId('hand').children).indexOf(picked):-1,choice:pendingChoice,prize:nicknameDialog.open};
 if(view.prize){view.opponent=opponent.value;view.nickname=nick.value}
 return view;
}
function restoreGameView(view,restoreTurn=true){
 if(!view)return;
 if(restoreTurn){
  if(Number.isFinite(view.remaining))remaining=view.remaining;
  if(view.choice&&hands[turn]?.[view.choice.index]&&legal(hands[turn][view.choice.index])&&!botTurn())play(view.choice.index,view.choice.target);
  else if(view.selected>=0){const card=byId('hand').children[view.selected];if(card&&!card.disabled)card.classList.add('picked')}
  if(view.prize&&!prizeButton.hidden&&!prizeButton.disabled){prizeButton.click();opponent.value=view.opponent;nick.value=view.nickname||''}
 }
 byId('preferences').open=!!view.preferences;
 if(view.menu&&!byId('menu').open)byId('menu').showModal();
}
if(!online)window.addEventListener('pagehide',()=>{try{sessionStorage.setItem(gameViewKey,JSON.stringify(captureGameView()))}catch{}});
function clearRound(){
 try{sessionStorage.removeItem(roundKey)}catch{}
}
function newRound(){
 clearRound();
 location.reload();
}
function saveRound(message,hidden){
 const state={
  prize,hands,deck,pile,color,turn,direction,passes,debt,deckPose,started,message,hidden,
  chains:[...chainedPlayers],
  tilts:pile.map(card=>angles.get(card)),
  choices:pile.map(card=>discardColors.get(card))
 };
 try{sessionStorage.setItem(roundKey,JSON.stringify(state))}catch{}
}
function restoreRound(){
 if(performance.getEntriesByType('navigation')[0]?.type!=='reload')return;
 let state;
 try{state=JSON.parse(sessionStorage.getItem(roundKey))}catch{return}
 if(!state||state.hands?.length!==count||!state.pile?.length)return;
 hands.splice(0,count,...state.hands);
 prize=state.prize||{};
 deck=state.deck;
 pile.splice(0,pile.length,...state.pile);
 ({color,turn,direction,passes,debt,deckPose,started}=state);
 state.chains.forEach(player=>chainedPlayers.add(player));
 pile.forEach((card,i)=>{
  angles.set(card,state.tilts[i]);
  if(state.choices[i]!=null)discardColors.set(card,state.choices[i]);
 });
 orbit.classList.toggle('reverse',direction===-1);
 spin.updatePlaybackRate(direction);
 tick();
 return state;
}
let turnTimer;
function autoDraw(){
 if(document.querySelector('.dealStage'))return;
 if(online){
  if(!displayed||displayed.state!=='IN_PROGRESS'||net.state?.game?.id!==displayed.game.id||
     net.state.game.move!==displayed.game.move)return;
  if(net.busy||!net.online||pendingFrames||net.state.players.some(p=>!p.online)){
   turnTimer=setTimeout(autoDraw,500);
   return;
  }
 }
 if(byId('menu').open){turnTimer=setTimeout(autoDraw,500);return}
 if(!botTurn()&&!hands[turn].some(legal))draw();
}
function render(message='',hidden=false){
 pendingChoice=null;
 clearTimeout(turnTimer);
 running=soloTimed&&!hidden;lastTick=performance.now();
 hideSight=hidden;
 if(!online)showPrize();
 if(!online)saveRound(message,hidden);
 for(const id of ['table','actions','hand']){
  const region=byId(id);
  for(const child of Array.from(region.children)){
   if(child!==orbit)child.remove();
  }
  byId(id).inert=false;
 }
 seats();
 const top=pile.at(-1);
 const canPlay=hands[online?0:turn].some(legal);
 const hint=online?(turn===0?'Ваш ход':('Ходит '+playerName(turn)))+(debt?' · +'+debt:'')+(!turn&&!canPlay?' · Автодобор':''):botTurn()?'Ходит '+playerName(turn)+(debt?' · +'+debt:''):debt?'Штраф +'+debt+(canPlay&&!hidden?(pile.at(-1).v==='+4'?' · +2, +4, щит или добор':' · Переведите или возьмите'):''):!hidden&&!canPlay?'Автодобор':'';
 byId('status').textContent=[message,top.c===4?colors[color]:'',hint].filter(Boolean).join(' · ');
 
 showPile();
 const stack=add('table','',draw,'deck',hidden||botTurn()||(!deck.length&&pile.length===1&&canPlay));
 stack.setAttribute('aria-label',debt?'Взять '+debt:'Взять карту');
 paintDeck(stack);
 if(!botTurn()&&!canPlay){
  stack.disabled=true;
  turnTimer=setTimeout(autoDraw,600);
  if(hidden)return;
 }
 if(hidden){
  add('actions','Открыть руку · '+playerName(turn),()=>{render(message);signalTurn()});
  return;
 }
 hands[test?0:turn].forEach((card,i)=>face(add('hand','',e=>confirmCard(e.currentTarget,i),'',botTurn()||!legal(card)),card));
 if(botTurn()){
  lock();
  if(!online)turnTimer=setTimeout(botMove,950);
 }
 fitHand();
 showChains();
}
async function advance(steps,message=''){
 const next=ahead(steps);
 if(chainedPlayers.delete(next)){
  const target=next===(test?0:turn)?byId('hand'):document.querySelector('[data-player="'+next+'"]');
  const chains=target?.querySelector('.cardChains');
  if(chains)await chains.release();
 }
 turn=next;
 if(!online&&debt&&!hands[turn].some(legal)){
  if(!test){
   hideSight=true;
   byId('hand').replaceChildren();
   seats();
  }
  return draw();
 }
 render(message,!test);
 if(test)signalTurn();
}
async function draw(){
 if(online)return sendMove({draw:true});
 lock();
 const n=debt||1;
 const taken=await drawTo(turn,n);
 debt=0;
 passes=taken?0:passes+1;
 if(passes===count)return end('Ничья');
 return advance(1,playerName(turn)+' · добор '+taken);
}
const handArea=byId('hand');
function submitHandCard(el){
 if(!el||el.disabled||handArea.inert||el.parentElement!==handArea||botTurn()||(online&&(turn!==0||net.busy||pendingFrames)))return;
 const index=Array.from(handArea.children).indexOf(el);
 if(!hands[turn][index]||!legal(hands[turn][index]))return;
 handArea.querySelector('.picked')?.classList.remove('picked');
 play(index);
 return true;
}
handArea.addEventListener('pointerdown',e=>{
 const el=e.target.closest('.card:enabled');
 if(!el||!e.isPrimary||e.button!==0||handArea.inert)return;
 const x=e.clientX,y=e.clientY;
 el.setPointerCapture(e.pointerId);
 const stop=new AbortController();
 const opts={signal:stop.signal};
 let dragging=false,base;
 function move(ev){
  const dx=ev.clientX-x,dy=ev.clientY-y;
  if(!dragging){
   if(Math.hypot(dx,dy)<7)return;
   dragging=true;
   base=getComputedStyle(el).translate.split(' ')[1]||'0px';
   el.style.transition='none';
   el.style.zIndex='200';
  }
  el.style.translate=dx+'px calc('+base+' + '+dy+'px)';
 }
 function end(ev){
  if(ev.pointerId!==e.pointerId)return;
  stop.abort();
  if(!dragging)return;
  el.addEventListener('click',event=>event.stopImmediatePropagation(),{capture:true,once:true,signal:stopClick()});
  const rect=document.querySelector('#table .topCard')?.getBoundingClientRect();
  if(ev.type==='pointerup'&&rect&&ev.clientX>=rect.left&&ev.clientX<=rect.right&&ev.clientY>=rect.top&&ev.clientY<=rect.bottom){
   move(ev);
   el.dataset.dropped='';
   if(submitHandCard(el))return;
   delete el.dataset.dropped;
  }
  getComputedStyle(el).translate;
  el.style.transition='translate 280ms cubic-bezier(.2,.8,.25,1)';
  el.style.translate='';
  el.style.zIndex='';
  el.addEventListener('transitionend',()=>{if(el.style.transition!=='none')el.style.transition=''},{once:true});
 }
 el.addEventListener('pointermove',move,opts);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,end,opts);
});
function stopClick(){
 const controller=new AbortController();
 setTimeout(()=>controller.abort(),150);
 return controller.signal;
}
byId('table').addEventListener('click',e=>{
 if(e.target.closest('.topCard'))submitHandCard(handArea.querySelector('.picked'));
});
function confirmCard(el,i){
 if(el.classList.contains('picked')){
  el.classList.remove('picked');
  return play(i);
 }
 byId('hand').querySelector('.picked')?.classList.remove('picked');
 el.classList.add('picked');
 uiSound();
}
function play(i,restoredTarget=null){
 const card=hands[turn][i];
 if(!legal(card))return;
 if(card.c!==4)return resolve(i,card.c);
 pendingChoice={index:i,target:restoredTarget};
 byId('hand').inert=true;
 byId('hand').style.opacity='.12';
 byId('table').inert=true;
 const cancel=()=>{byId('hand').style.opacity='';render()};
 function chooseColor(target){
  pendingChoice={index:i,target:target??null};
  byId('actions').replaceChildren();
  colors.forEach((name,c)=>add('actions',name,()=>resolve(i,c,null,target),'c'+c));
  add('actions','Отмена',cancel);
 }
 if(card.v!=='swap'||hands[turn].length===1||restoredTarget!==null)return chooseColor(restoredTarget===null?undefined:restoredTarget);
 byId('status').textContent='С кем обменяться картами?';
 for(let j=0;j<count;j++)if(j!==turn)add('actions',playerName(j),()=>chooseColor(j));
 add('actions','Отмена',()=>{byId('hand').style.opacity='';render()});
}
async function resolve(i,c,played=null,target=null,newHand=null){
 pendingChoice=null;
 if(!played&&hands[turn][i].v==='swap'&&hands[turn].length>1){
  if(target===null)target=(turn+1+Math.floor(Math.random()*(count-1)))%count;
  if(online)target=displayed.players.findIndex((_,j)=>localIndex(displayed,j)===target);
 }
 if(online&&!played)return sendMove({index:hands[0][i].index,color:c,target});
 lock();
 byId('hand').style.opacity='';
 byId('actions').replaceChildren();
 const player=turn;
 const card=played||hands[player][i];
 byId('status').textContent=online?'Ходит '+playerName(player):botTurn()?'Ходит '+playerName(turn):'Ходит '+playerName(player);
 const discard=document.querySelector('#table .topCard');
 const angle=nextAngle();
 let source=byId('hand').children[i];
 if(botTurn()){
  source=document.querySelector('#players .p'+player).parentElement.querySelector('.fanSlot i');
}
 await fly(source,discard,false,angle,card);
 hands[player].splice(i,1);
 delete card.viewers;
 angles.set(card,angle);
 if(card.c===4)discardColors.set(card,c);
 pile.push(card);
 color=c;
 passes=0;
 showPile();
 effect(card.v);
 const landed=document.querySelector('#table .topCard');
 if(card.v==='⊘'){
  chainedPlayers.add(ahead(1));
  showChains(ahead(1));
 }
 if(Object.hasOwn(orbitArt,card.v))await Promise.all([orbitImpact(landed,card.v),card.c===4?colorBurst(landed):null]);
 else if(card.c===4)await colorBurst(landed);
 else if(['+2','⇄','⊘'].includes(card.v))await specialImpact(landed,card.v);
 seats();
 if(card.v==='snap'){
  const lost=online?newHand:orbitRules.snap(hands,pile,n=>Math.floor(Math.random()*n))[test?0:player];
  await animateSnap(lost).catch(console.error);
 }
 if(card.v==='swap'&&hands[player].length&&target!=null){
  await animateSwap(player,target).catch(console.error);
  if(!online)orbitRules.swap(hands,player,target);
 }
 if(card.v==='jesus'){
  if(!online){
   orbitRules.redeal(hands,deck,pile,shuffle);
   hands.forEach(h=>h.sort(compareCards));
   newHand=hands[test?0:player];
  }
  await animateRedeal(newHand).catch(console.error);
 }
 let steps=1;
 if(online)return;
 if(card.v==='⇄'){reverseDirection();if(count===2)steps=2}
 if(card.v==='⊘')steps=2;


 if(card.v==='eye')orbitRules.reveal(hands,player,n=>Math.floor(Math.random()*n));
 if(card.v==='shield'&&debt&&pile.at(-2)?.v!=='shield')steps=-1;
 let notice=playerName(player)+' · '+(names[card.v]||card.v)+(card.c===4?'':' · '+colors[card.c]);
 for(const target of orbitRules.targets(hands,player,direction,card.v)){
  const taken=await drawTo(target,2);
  if(card.v==='ufo'&&target===ahead(1)&&taken)notice='НЛО +'+taken+' · Ходит '+playerName(target);
 }
 if(penalty(card))debt+=Number(card.v);
 if(!hands[player].length){
  return end(test&&player===0?'Вы победили!':'Победа · '+playerName(player));
 }
 await refill();
 return advance(steps,notice);
}
function end(message){
 running=false;
 clearTimeout(turnTimer);
 clearRound();
 nicknameDialog.close();prizeButton.hidden=true;
 spin.cancel();

 effect(message==='Ничья'?'penalty':'win');
 byId('status').textContent=message;
 if(message==='Ничья'){
  byId('actions').inert=false;
  add('actions','Новая партия',newRound);
  return;
 }
 byId('settings').disabled=true;
 if(byId('menu').open)byId('menu').close();
 finishRound(async()=>{
  await collectCards().catch(console.error);
  orbit.style.visibility="";
  prize={owner:turn};
  deck=newDeck();
  for(let i=0;i<count;i++)hands[i]=deck.splice(0,8).sort(compareCards);
  pile.splice(0,pile.length,...deck.splice(deck.findIndex(c=>/^\d$/.test(c.v)),1));
  angles.set(pile[0],-16);
  color=pile[0].c;
  turn=Math.floor(Math.random()*count);passes=debt=0;
  direction=1;
  chainedPlayers.clear();
  deckPose=rollDeck();
  orbit.classList.remove('reverse');
  spin.playbackRate=1;
  spin.play();
  remaining=45000;started=Date.now();
  byId('settings').disabled=false;
  render();
  openingDeal();
 });
}
const approachSeconds=4;
const blastSeconds=3;

function meteorAudio(){
 if(!context||muted)return;
 const start=context.currentTime;
 const hit=start+approachSeconds;
 const noise=context.createBuffer(1,context.sampleRate,context.sampleRate);
 const samples=noise.getChannelData(0);
 for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
 function rush(low,high,volume){
  const source=context.createBufferSource();
  source.buffer=noise;
  source.loop=true;
  const filter=context.createBiquadFilter();
  filter.type='lowpass';
  filter.frequency.setValueAtTime(low,start);
  filter.frequency.exponentialRampToValueAtTime(high,hit);
  const gain=context.createGain();
  gain.gain.setValueAtTime(0,start);
  gain.gain.linearRampToValueAtTime(volume*.14,start+2);
  gain.gain.exponentialRampToValueAtTime(volume,hit);
  gain.gain.linearRampToValueAtTime(0,hit+.055);
  source.connect(filter).connect(gain).connect(master);
  source.start(start);
  source.stop(hit+.06);
 }
 rush(120,520,.62);
 rush(320,2200,.19);
 const wind=context.createOscillator();
 const swell=context.createGain();
 wind.frequency.setValueAtTime(48,start);
 wind.frequency.exponentialRampToValueAtTime(124,hit);
 swell.gain.setValueAtTime(0,start);
 swell.gain.linearRampToValueAtTime(.016,start+3);
 swell.gain.exponentialRampToValueAtTime(.11,hit);
 swell.gain.linearRampToValueAtTime(0,hit+.04);
 wind.connect(swell).connect(master);
 wind.start(start);
 wind.stop(hit+.05);
 const boom=context.createOscillator();
 boom.frequency.setValueAtTime(158,hit);
 boom.frequency.exponentialRampToValueAtTime(58,hit+.19);
 boom.frequency.exponentialRampToValueAtTime(32,hit+2.6);
 boom.connect(envelope(approachSeconds,blastSeconds,.34,.009));
 boom.start(hit);
 boom.stop(hit+blastSeconds);
 paper(approachSeconds,.44,1450,.42,.004);
 paper(approachSeconds,2.4,410,1.05,.014);
 paper(approachSeconds+.17,2.81,170,1.18,.16);
 for(let i=0;i<12;i++){
  paper(approachSeconds+.08+i*.115,.24,690+Math.random()*1400,.14/(1+i*.25),.003);
 }
}
function finishRound(onComplete){
 let completed=false;
 function complete(){
  if(completed)return;
  completed=true;
  clearTimeout(fallback);
  layer.remove();
  onComplete();
 }
 const fallback=setTimeout(complete,(approachSeconds+blastSeconds)*1000+350);
 const layer=document.createElement('canvas');
 layer.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:101';
 document.body.append(layer);
 const ctx=layer.getContext('2d');
 const card=document.querySelector('.topCard');
 const rear=document.querySelector('.north .fan');
 const side=Math.random()<.5?-1:1;
 const particles=Array.from({length:360},()=>({
  a:Math.random()*Math.PI*2,v:.22+Math.random()*.96,
  life:.45+Math.random()*.55,seed:Math.random(),size:1+Math.random()*3
 }));
 function glow(x,y,r,colors){
  const grad=ctx.createRadialGradient(x,y,0,x,y,r);
  colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
  ctx.fillStyle=grad;
  ctx.fillRect(x-r,y-r,2*r,2*r);
 }
 const flame=['#fffcd9','#ffa327bb','#ff440044','#fc320000'];
 function flight(t,x,y,unit){
  const back=rear?.getBoundingClientRect();
  const dx=side*((back?.width||unit*.24)*.54);
  const dy=(back?back.top+back.height*.4:innerHeight*.09)-y;
  // Perspective projection: distance decreases, apparent speed increases.
  function point(u){
   const z=1-.86*u;
   const f=.14*u/z;
   return [dx*(1-f)+side*unit*.12*Math.sin(Math.PI*f),dy*(1-f),unit*.009/z];
  }
  const [px,py,r]=point(t);
  ctx.globalCompositeOperation='lighter';
  for(let i=70;i>=0;i--){
   const u=t-i*.0024;
   if(u<0)continue;
   const [tx,ty,tr]=point(u);
   ctx.globalAlpha=.105*(1-i/71);
   glow(tx,ty,tr*(2.5+i*.02),flame);
  }
  for(const p of particles.slice(0,125)){
   const age=(p.seed+t*3.1)%1;
   if(t<age*.2)continue;
   const [tx,ty,tr]=point(t-age*.2);
   ctx.globalAlpha=(1-age)*.86;
   ctx.fillStyle=p.seed>.45?'#ffe993':'#ff7935';
   ctx.fillRect(tx+Math.cos(p.a)*tr*age*3,ty+Math.sin(p.a)*tr*age*2,p.size*r*.045+1,1+age*tr*.19);
  }
  ctx.globalAlpha=1;
  glow(px,py,r*3.6,flame);
  ctx.globalCompositeOperation='source-over';
  ctx.save();
  ctx.translate(px,py);
  ctx.rotate(t*6.4);
  ctx.beginPath();
  for(let i=0;i<32;i++){
   const a=i*Math.PI/16,d=r*(.8+.22*particles[i].seed);
   ctx.lineTo(d*Math.cos(a),d*Math.sin(a));
  }
  ctx.closePath();
  ctx.strokeStyle='#ffea85';ctx.lineWidth=r*.16;ctx.stroke();
  ctx.clip();
  glow(-.22*r,-.32*r,r*1.9,['#d07949','#522831','#160f1d']);
  for(const p of particles.slice(0,80)){
   const ox=Math.cos(p.a)*p.v*r,oy=Math.sin(p.a)*p.v*r;
   ctx.fillStyle=p.seed>.82?'#ff8b25':'#180e2288';
   ctx.beginPath();ctx.ellipse(ox,oy,p.size*r*.052,p.size*r*.035,p.a,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
 }
 function blast(t,unit){
  const reach=Math.hypot(innerWidth,innerHeight)*.69;
  const front=reach*(1-Math.exp(-5*t));
  const fade=(1-t)**1.4;
  ctx.globalAlpha=fade;
  glow(0,0,front*1.35+unit*.12,['#fffce6','#ffb433','#ff471497','#ff260000']);
  ctx.strokeStyle='#fff4bf';ctx.lineWidth=unit*.012*(1-t);
  ctx.globalAlpha=Math.exp(-4*t);
  ctx.beginPath();ctx.arc(0,0,front*1.16,0,Math.PI*2);ctx.stroke();
  for(const p of particles.slice(0,64)){
   const d=front*p.v*.63;
   const x=d*Math.cos(p.a),y=d*Math.sin(p.a);
   ctx.globalAlpha=fade*.72;
   glow(x,y,unit*(.07+p.seed*.19)*(.35+Math.sqrt(t)),
    t<p.life*.5?flame:['#844335aa','#34233188','#20142500']);
  }
  ctx.globalCompositeOperation='lighter';
  for(const p of particles){
   const d=reach*p.v*Math.log1p(9*t);
   ctx.globalAlpha=Math.max(0,1-t/p.life);
   ctx.strokeStyle=p.seed>.5?'#ffb44a':'#ffe6ad';
   ctx.lineWidth=p.size*(1-t);
   ctx.beginPath();
   for(const k of [1-.14/(1+8*t),1])ctx.lineTo(Math.cos(p.a)*d*k,Math.sin(p.a)*d*k);
   ctx.stroke();
  }
  ctx.globalAlpha=fade;
  glow(0,0,unit*(.16+1.6*Math.exp(-10*t)),['#fffbe5','#ffbd5c66','#ff520000']);
  ctx.globalCompositeOperation='source-over';
 }
 let hit=false;
 meteorAudio();
 const start=performance.now();
 function frame(now){
  const elapsed=(now-start)/1000;
  if(completed||elapsed>=approachSeconds+blastSeconds)return complete();
  requestAnimationFrame(frame);
  if(layer.width!==innerWidth||layer.height!==innerHeight){
   layer.width=innerWidth;layer.height=innerHeight;
  }
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,innerWidth,innerHeight);
  ctx.globalAlpha=1;
  const rect=card.getBoundingClientRect();
  const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
  ctx.translate(x,y);
  const unit=Math.min(innerWidth,innerHeight);
  if(elapsed<approachSeconds){
   flight(elapsed/approachSeconds,x,y,unit);
   return;
  }
  if(!hit){
   hit=true;
   document.querySelectorAll('#table .card,.orbit').forEach(el=>el.style.visibility='hidden');
   document.querySelector('main').animate([{transform:'translate(0)'},{transform:'translate(5px,-4px)'},{transform:'translate(-4px,3px)'},{transform:'translate(2px,1px)'},{transform:'translate(0)'}],{duration:320});
  }
  blast((elapsed-approachSeconds)/blastSeconds,unit);
 }
 requestAnimationFrame(frame);
}

async function collectCards(){
 lock();
 clearTimeout(turnTimer);
 byId('status').textContent='Собираем карты';
 const stage=document.createElement('div');
 stage.className='dealStage';
 const pack=document.createElement('div');
 pack.className='dealPack';
 stage.append(pack);
 document.body.append(stage);
 const dest=pack.getBoundingClientRect();
 const flights=[];
 function gather(source,n){
  if(!source||!n)return;
  const r=source.getBoundingClientRect();
  const x=r.left+r.width/2-dest.left-dest.width/2;
  const y=r.top+r.height/2-dest.top-dest.height/2;
  const fan=source.classList.contains('fan');
  const side=fan&&source.closest('.west,.east');
  for(let i=0;i<n;i++){
   const card=document.createElement('div');
   card.className='back';
   card.style.bottom=Math.min(11,flights.length)*2+'%';
   pack.append(card);
   const spread=n===1?0:i/(n-1)-.5;
   flights.push(card.animate([
    {transform:'translate('+(x+(fan&&!side?spread*r.width*.65:0))+'px,'+(y+(side?spread*r.height*.52:0))+'px) rotate('+(side?90:0)+'deg)'},
    {transform:'translate('+x*.48+'px,'+(y*.48-24)+'px) rotate(14deg)'},
    {transform:'none'}
   ],{duration:480,delay:Math.min(i*36,340),fill:'both',easing:'ease-in-out'}).finished);
  }
  source.style.visibility='hidden';
 }
 try{
  gather(document.querySelector('#table .deck'),5);
  gather(document.querySelector('#table .topCard'),4);
  for(const seat of document.querySelectorAll('#players .seat'))gather(seat.querySelector('.fan'),hands[+seat.dataset.player].length);
  for(const el of byId('hand').querySelectorAll('.card'))if(el.style.visibility!=='hidden')gather(el,1);
  rustle(true);
  await Promise.all(flights);
 }finally{stage.remove()}
}

function updateSeat(seat,n){
 const player=Number(seat.dataset.player);
 seat.querySelector('span').textContent=playerName(player)+' · '+n;
 const place=['north','west','east'].find(name=>seat.classList.contains(name));
 seat.querySelector('.fan').replaceWith(opponentFan(place,n));
}

async function animateSnap(lost){
 const dust=document.createElement('canvas');
 dust.className='dealStage snapDust';
 dust.style.zIndex=11;
 dust.width=innerWidth;dust.height=innerHeight;
 document.body.append(dust);
 const ctx=dust.getContext('2d'),particles=[],animations=[];
 const top=document.querySelector('#table .topCard').getBoundingClientRect();
 const cx=top.left+top.width/2,cy=top.top+top.height/2;
 function dissolve(el,rect,side=false){
  const delay=Math.min(215,Math.hypot(rect.left+rect.width/2-cx,rect.top+rect.height/2-cy)*350/innerHeight);
  const clip=side?'inset(0 0 50% 0)':'inset(0 50% 0 0)';
  animations.push(el.animate([{clipPath:'inset(0)',filter:'brightness(1)'},{clipPath:'inset(0)',filter:'brightness(2)',offset:.15},{clipPath:clip,opacity:.8,offset:.55},{clipPath:side?'inset(0 0 100% 0)':'inset(0 100% 0 0)',opacity:0}],{delay,duration:540,fill:'forwards'}));
  for(let i=0;i<64;i++){
   const x=Math.random(),y=Math.random();
   particles.push({x:rect.left+x*rect.width,y:rect.top+y*rect.height,t:delay+65+(1-(side?y:x))*380,
    dx:(Math.random()-.5)*95,dy:25+Math.random()*78,size:1+Math.random()*3,color:['#e4baff','#ffd863','#fff','#ac6aff'][i%4]});
  }
 }
 try{
  byId('status').textContent='Щелчок';
  const cards=[...byId('hand').querySelectorAll('.card')].filter(el=>el.style.visibility!=='hidden');
  for(const i of lost)dissolve(cards[i],cards[i].getBoundingClientRect());
  for(const seat of document.querySelectorAll('#players .seat')){
   const fan=seat.querySelector('.fan'),n=+fan.dataset.count;
   if(n<2)continue;
   const side=!seat.classList.contains('north');
   const r=fan.getBoundingClientRect();
   const rest=opponentFan(side?(seat.classList.contains('west')?'west':'east'):'north',Math.ceil(n/2));
   seat.insertBefore(rest,fan);
   animations.push(rest.animate([{opacity:0},{opacity:1}],{delay:350,duration:320,fill:'both'}));
   dissolve(fan,r,side);
  }
  rustle(false);
  const start=performance.now();
  await new Promise(done=>{
   function frame(now){
    const t=now-start;
    ctx.clearRect(0,0,dust.width,dust.height);
    if(t<440){
     ctx.globalAlpha=1-t/440;ctx.strokeStyle='#e7b6ff';ctx.lineWidth=5;
     ctx.beginPath();ctx.arc(cx,cy,Math.max(0,t/440)*Math.hypot(innerWidth,innerHeight)*.63,0,Math.PI*2);ctx.stroke();
    }
    for(const p of particles){
     const u=(t-p.t)/510;
     if(u<0||u>1)continue;
     ctx.globalAlpha=1-u;ctx.fillStyle=p.color;
     ctx.fillRect(p.x+p.dx*u,p.y-p.dy*u*u,p.size,p.size);
    }
    if(t<1170)requestAnimationFrame(frame);else done();
   }
   requestAnimationFrame(frame);
  });
 }finally{
  dust.remove();
  for(const animation of animations)animation.cancel();
  for(const seat of document.querySelectorAll('#players .seat'))seat.querySelectorAll('.fan')[1]?.remove();
 }
}

async function animateSwap(a,b){
 const self=test?0:turn;
 const hand=byId('hand');
 const stage=document.createElement('div');
 stage.className='dealStage swapStage';
 stage.style.zIndex='10';
 document.body.append(stage);
 const width=parseFloat(getComputedStyle(document.querySelector('#table .topCard')).width);
 function seat(i){
  const node=i===self?hand:document.querySelector('#players [data-player="'+i+'"] .fan');
  const r=node.getBoundingClientRect();
  const side=!!node.closest('.west,.east');
  const own=i===self;
  const cards=own?[...node.querySelectorAll('.card')].filter(el=>el.style.visibility!=='hidden'):[];
  return {node,own,cards,x:r.left+r.width/2,y:r.top+r.height/2,
   vertical:side,angle:side?(document.body.classList.contains('flat-table')?90:node.closest('.west')?-32:32):0,
   span:own?r.width:side?r.height*.52:r.width*.58,n:hands[i].length};
 }
 const flights=[];
 function launch(from,to){
  const dx=to.x-from.x,dy=to.y-from.y;
  const distance=Math.max(1,Math.hypot(dx,dy));
  const bend=Math.min(distance*.24,width*1.6);
  for(let i=0;i<from.n;i++){
   const el=document.createElement('div');
   el.className='back dealtCard';
   Object.assign(el.style,{left:'0',top:'0',width:width+'px',height:width*4/3+'px'});
   stage.append(el);
   const start=from.cards[i]?.getBoundingClientRect();
   const pos=i-(from.n-1)/2;
   function point(seat){
    const shift=pos*Math.min(width*(seat.own?1.35:.24),seat.span/from.n);
    return [seat.x+(seat.vertical?0:shift),seat.y+(seat.vertical?shift:0)];
   }
   const [x,y]=start?[start.left+start.width/2,start.top+start.height/2]:point(from);
   const [u,v]=point(to);
   const frames=Array.from({length:21},(_,j)=>{
    const t=j/20,arc=4*t*(1-t);
    const px=x+(u-x)*t-dy/distance*bend*arc;
    const py=y+(v-y)*t+dx/distance*bend*arc;
    const angle=from.angle*(1-t)+to.angle*t+arc*(16+pos/from.n*20);
    const size=(start?from.cards[i].offsetWidth/width:.83)*(1-t)+(to.own?1.35:.83)*t;
    return {transform:'translate3d('+(px-width/2)+'px,'+(py-width*2/3)+'px,0) rotate('+angle+'deg) scale('+size+')'};
   });
   flights.push(el.animate(frames,{duration:760,delay:Math.min(190,i*28),fill:'both',easing:'cubic-bezier(.42,0,.25,1)'}).finished);
  }
 }
 const hidden=[];
 try{
  const first=seat(a),second=seat(b);
  byId('status').textContent=playerName(a)+' ⇄ '+playerName(b);
  launch(first,second);
  launch(second,first);
  for(const {node} of [first,second]){
   hidden.push([node,node.style.visibility]);
   node.style.visibility='hidden';
  }
  rustle(true);
  await Promise.all(flights);
  rustle(false);
 }finally{
  stage.remove();
  for(const [node,visibility] of hidden)node.style.visibility=visibility;
 }
}

async function animateRedeal(newHand){
 const hand=byId('hand'),status=byId('status');
 const opponents=[...document.querySelectorAll('#players .seat')];
 const stage=document.createElement('div'),pack=document.createElement('div');
 stage.className='dealStage redeal';
 pack.className='dealPack';
 stage.append(pack);
 document.body.append(stage);
 const center=pack.getBoundingClientRect();
 const layers=[],incoming=[];
 const total=newHand.length*count;
 function offset(rect){
  return [rect.left+rect.width/2-center.left-center.width/2,rect.top+rect.height/2-center.top-center.height/2];
 }
 function gather(rect,angle,scale,delay){
  const [x,y]=offset(rect);
  const el=document.createElement('div');
  el.className='back';
  el.style.bottom=Math.min(10,layers.length)*1.1+'%';
  pack.append(el);
  layers.push(el);
  incoming.push(el.animate([
   {transform:'translate('+x+'px,'+y+'px) rotate('+angle+'deg) scale('+scale+')'},
   {transform:'translate('+x*.52+'px,'+(y*.52-center.height*.32)+'px) rotate(-18deg)'},
   {transform:'none'}
  ],{duration:480,delay,fill:'backwards',easing:'cubic-bezier(.4,0,.2,1)'}).finished);
 }
 try{
  status.textContent='Собираем карты';
  const own=[...hand.querySelectorAll('.card')].filter(el=>el.style.visibility!=='hidden');
  own.forEach((el,i)=>gather(el.getBoundingClientRect(),parseFloat(el.style.rotate)||0,el.offsetWidth/center.width,Math.min(300,i*36)));
  for(const seat of opponents){
   const fan=seat.querySelector('.fan'),r=fan.getBoundingClientRect();
   const side=!seat.classList.contains('north');
   const n=Number(fan.dataset.count);
   for(let i=0;i<n;i++){
    const t=(i-(n-1)/2)/Math.max(n,1);
    gather({left:r.left+(side?0:t*r.width*.65),top:r.top+(side?t*r.height*.52:0),width:r.width,height:r.height},side?90:0,.8,Math.min(300,i*36));
   }
   updateSeat(seat,0);
  }
  hand.replaceChildren();
  const deckRect=document.querySelector('#table .deck').getBoundingClientRect();
  while(layers.length<total)gather(deckRect,0,1,320+35*(total-layers.length));
  rustle(true);
  await Promise.all(incoming);
  status.textContent='Перемешиваем карты';
  for(let pass=0;pass<3;pass++){
   rustle(true);
   await Promise.all(layers.map((el,i)=>{
    const side=(i+pass)%2?1:-1;
    return el.animate([{transform:'none'},
     {transform:'translate('+side*76+'%,-20%) rotate('+side*13+'deg)'},
     {transform:'none'}],{duration:310,delay:Math.min(i*6,110),easing:'ease-in-out'}).finished;
   }));
  }
  status.textContent='Раздаём карты';
  const cards=newHand.map(c=>{
   const el=add('hand','',()=>{});
   face(el,c);
   el.style.visibility='hidden';
   return el;
  });
  fitHand();
  const outgoing=[];
  const interval=Math.min(100,1900/total);
  for(let i=0;i<total;i++){
   const index=i%count,round=Math.floor(i/count);
   const seat=opponents[index-1],dest=seat?seat.querySelector('.fan'):cards[round];
   const [x,y]=offset(dest.getBoundingClientRect());
   const angle=seat?(seat.classList.contains('north')?0:90):parseFloat(dest.style.rotate)||0;
   const scale=seat?.8:dest.offsetWidth/center.width;
   const el=layers.pop();
   const dy=y+parseFloat(el.style.bottom)*center.height/100;
   if(i%Math.max(1,Math.ceil(85/interval))===0)rustle(true);
   outgoing.push(el.animate([{transform:'none'},
    {transform:'translate('+x*.5+'px,'+(dy*.5-center.height*.25)+'px) rotate(15deg)'},
    {transform:'translate('+x+'px,'+dy+'px) rotate('+angle+'deg) scale('+scale+')'}
   ],{duration:320,easing:'ease-in-out'}).finished.then(()=>{
    el.remove();
    if(seat)updateSeat(seat,round+1);
    else dest.style.visibility='';
   }));
   await new Promise(done=>setTimeout(done,interval));
  }
  await Promise.all(outgoing);
 }finally{stage.remove()}
}

async function openingDeal(){
 clearTimeout(turnTimer);
 lock();
 const table=byId('table');
 const hand=byId('hand');
 const stack=table.querySelector('.deck');

 const status=byId('status');
 const opponents=[...document.querySelectorAll('.seat')];
 const cards=[...hand.children];
 const stage=document.createElement('div');
 stage.className='dealStage';
 document.body.append(stage);
 const pack=document.createElement('div');
 pack.className='dealPack';
 stage.append(pack);
 for(let i=0;i<12;i++){
  const layer=document.createElement('div');
  layer.className='back';
  layer.style.bottom=i*2+'%';
  pack.append(layer);
 }
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function dealOne(index,round){
  const seat=opponents[index-1];
  const target=index===0?cards[round]:seat.querySelector('.fan');
  const from=pack.lastElementChild.getBoundingClientRect();
  const to=target.getBoundingClientRect();
  const card=document.createElement('div');
  card.className='back dealtCard';
  Object.assign(card.style,{left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px'});
  stage.append(card);
  const x=to.left+to.width/2-from.left-from.width/2;
  const y=to.top+to.height/2-from.top-from.height/2;
  const scale=index===0?target.offsetWidth/from.width:.78;
  rustle(true);
  await card.animate([
   {transform:'translate(0,0) rotate(0deg) scale(1)'},
   {transform:'translate('+x*.5+'px,'+(y*.5-innerHeight*.04)+'px) rotate(12deg) scale(1.05)'},
   {transform:'translate('+x+'px,'+y+'px) rotate(0deg) scale('+scale+')'}
  ],{duration:340,easing:'ease-in-out'}).finished;
  card.remove();
  if(seat)updateSeat(seat,round+1);
  else target.style.visibility='';
 }
 try{
  table.style.visibility='hidden';
  status.textContent='Перемешиваем карты';
  cards.forEach(card=>card.style.visibility='hidden');
  opponents.forEach(seat=>updateSeat(seat,0));
  for(let pass=0;pass<3;pass++){
   rustle(true);
   const shuffles=[...pack.children].map((layer,i)=>{
    const side=(i+pass)%2?1:-1;
    return layer.animate([
     {transform:'none'},
     {transform:'translate('+side*68+'%,-12%) rotate('+side*11+'deg)'},
     {transform:'none'}
    ],{duration:340,delay:i*8,easing:'ease-in-out'}).finished;
   });
   await Promise.all(shuffles);
  }
  status.textContent='Раздаём карты';
  const flights=[];
  for(let round=0;round<cards.length;round++){
   for(let player=0;player<count;player++){
    flights.push(dealOne(player,round));
    await wait(115);
   }
  }
  await Promise.all(flights);
  status.textContent='';
  const from=pack.getBoundingClientRect();
  const to=stack.getBoundingClientRect();
  const x=to.left+to.width/2-from.left-from.width/2;
  const y=to.top+to.height/2-from.top-from.height/2;
  const angle=getComputedStyle(stack).getPropertyValue('--angle');
  rustle(false);
  await pack.animate([{transform:'none'},{transform:'translate('+x+'px,'+y+'px) rotate('+angle+')'}],
   {duration:620,easing:'ease-in-out',fill:'forwards'}).finished;

 }finally{
  stage.remove();
  table.style.visibility='';
  if(!online)started=Date.now();
  tick();
  render();
  if(!online)signalTurn();
  table.querySelector('.topCard').animate([{opacity:0},{opacity:1}],{duration:240});
 }
}
if(!online){
const restoredRound=restoreRound();
render(restoredRound?.message,restoredRound?.hidden);
if(restoredRound){try{restoreGameView(JSON.parse(sessionStorage.getItem(gameViewKey)))}catch{}}
else openingDeal();
}
