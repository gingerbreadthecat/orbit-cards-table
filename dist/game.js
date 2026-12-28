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
function newDeck(){return shuffle(orbitRules.deck())}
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
 return orbitRules.legal(card,color,pile.at(-1).v,debt,query.get('mode')!=='classic');
}
function rollDeck(){
 return Math.floor(Math.random()*3);
}
let deckPose=rollDeck();
let onlineRefill=false;
// Decorative layers never expose the draw order. Only played cards get faces.
function floatPile(draw){
 const table=byId('table');
 const kind=draw?'drawDepth':'discardDepth';
 table.querySelector('.'+kind)?.remove();
 if(motion.reduce.matches)return;
 const cards=draw?deck:pile;
 const size=Math.min(7,cards.length-3);
 if(size<=0)return;
 const group=document.createElement('div');
 group.className='pileDepth '+kind;
 group.setAttribute('aria-hidden','true');
 table.prepend(group);
 for(let i=0;i<size;i++){
  const el=document.createElement('div');
  if(draw)el.className='back';
  else face(el,cards[cards.length-3-size+i]);
  group.append(el);
  const frames=[];
  const depth=i/6,side=draw?1:-1;
  for(let j=0;j<=32;j++){
   const a=j*Math.PI/16+i*2.4+(draw?1.7:0);
   const x=side*(17+(42-14*depth)*Math.cos(a));
   const y=25-13*depth+(20-6*depth)*Math.sin(a);
   const z=.61+.22*depth+.05*Math.cos(a);
   const tilt=side*(12+34*Math.sin(a+.6));
   frames.push({transform:'translate('+x+'%,'+y+'%) perspective(480px) scale('+z+') rotateZ('+tilt+'deg) rotateY('+(28*Math.sin(a+.8))+'deg) rotateX('+(28+16*Math.cos(a))+'deg)'});
  }
  // Keep the phase continuous across board re-renders.
  const drift=el.animate(frames,{duration:6800+i*190,iterations:Infinity});
  drift.startTime=0;
 }
}
async function gatherDepth(){
 const moves=[];
 for(const el of document.querySelectorAll('#table .pileDepth>*')){
  const transform=getComputedStyle(el).transform;
  for(const a of el.getAnimations())a.cancel();
  if(!motion.reduce.matches)moves.push(el.animate([{transform,opacity:1},{transform:'none',opacity:0}],
   {duration:320,fill:'forwards',easing:'ease-in'}).finished.catch(()=>{}));
 }
 await Promise.all(moves);
}
function paintDeck(stack,refillAvailable=false){
 floatPile(true);
 stack.dataset.pose=deckPose;
 stack.replaceChildren();
 // Keep a visible draw target when the next draw will recycle the discards.
 const size=deck.length||(refillAvailable?1:0);
 const layers=Math.min(3,size);
 for(let i=0;i<layers;i++){
  const layer=document.createElement('i');
  layer.className=i===layers-1?'back lid':'back underCard';
  layer.style.setProperty('--tilt',i===layers-1?'0deg':i?'16deg':'-16deg');
  stack.append(layer);
 }

}
async function refill(){
 if(online||deck.length||pile.length<2)return;
 await gatherDepth();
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
 foley.shuffle();
 await stack.animate(motion.reduce.matches?[{opacity:0},{opacity:1}]:motion.path(-dx,-dy,1,0,-18,dx*.14).map(frame=>({
  transform:'translate(-50%,-50%) translate('+dx+'px,'+dy+'px) '+frame.transform
 })),{duration:motion.reduce.matches?100:640}).finished;
 motion.settle(stack);
 floatPile(true);
}

function ahead(n){return (turn+n*direction+count*2)%count}
let started=Date.now(),clockRefresh;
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
  const counting=running&&!byId('menu').open&&!document.hidden&&!document.querySelector('.dealStage')
  if(counting)remaining-=now-lastTick
  lastTick=now
  byId('clock').textContent='⏱ 00:'+String(Math.max(0,Math.ceil(remaining/1000))).padStart(2,'0')
  if(counting&&remaining<=0){
   byId('hand').style.opacity=''
   byId('actions').replaceChildren()
   const i=hands[turn].findIndex(legal)
   if(!deck.length&&pile.length===1&&i>=0){
    const c=hands[turn][i].c
    resolve(i,c===4?color:c)
   }
   else draw()
  }
  return
 }
 const until=online&&window.turnEnd?.()
 const left=until?Math.max(0,until-Date.now()):0
 if(online){
  // Redraw at the shared deadline's second boundaries, independent of page load time.
  clearTimeout(clockRefresh)
  const disconnected=window.turnEnd&&!net.online
  const delay=left>0&&!disconnected&&net.state?.game?.pausedMs==null?1+(left-1)%1000:1000
  clockRefresh=setTimeout(tick,delay+2)
  if(disconnected){
   byId('clock').textContent='⏱ —:—'
   return
  }
 }
 const seconds=until?Math.min(45,Math.ceil(left/1000)):elapsed;
 byId('clock').textContent='⏱ '+[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
tick();
if(!online)setInterval(tick,soloTimed?100:1000);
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
nicknameDialog.id='prizePicker';
nicknameDialog.setAttribute('aria-labelledby','prizeTitle');
nicknameDialog.innerHTML=`<form>
 <h2 id="prizeTitle">Ник на одну партию</h2>
 <p id="chooseOpponent">Выберите соперника</p>
 <div id="targets" role="group" aria-labelledby="chooseOpponent"></div>
 <input disabled required autocomplete="off" maxlength="20" placeholder="Новый ник" aria-label="Новый ник">
 <div class="foot"><button type="button" class="cancel">Отмена</button><button type="submit" class="apply" disabled>Применить</button></div>
</form>`;
(byId('board')||document.body).append(prizeButton,nicknameDialog);
const nicknameForm=nicknameDialog.querySelector('form');
const [nick,cancelNick,submitNick]=nicknameForm.elements;
const targets=nicknameForm.querySelector('#targets');
let selectedOpponent=null;
function updateNick(){
 nick.setCustomValidity('');
 submitNick.disabled=selectedOpponent===null||!nick.value.trim();
}
function chooseOpponent(id,value=''){
 const match=Array.from(targets.children).find(button=>button.value===id);
 selectedOpponent=match?match.value:null;
 for(const button of targets.children)button.setAttribute('aria-pressed',String(button===match));
 nick.disabled=!match;
 nick.value=match?value:'';
 updateNick();
 if(match)nick.focus();
}
nick.oninput=updateNick;
if(online)nick.maxLength=12;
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
 const players=online?r.players.map((p,i)=>({...p,avatar:p.avatar??localIndex(r,i)}))
  :hands.map((_,id)=>({id,name:playerName(id),avatar:id}));
 const self=online?r.me:prize.owner;
 targets.replaceChildren(...players.filter(p=>p.id!==self).map(p=>{
  const button=document.createElement('button');
  button.type='button';
  button.value=String(p.id);
  button.innerHTML='<i aria-hidden="true"></i><bdi></bdi><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6.5 12.5L10.5 16.5L18 8" stroke="#291423" stroke-width="2.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  setPortrait(button.firstChild,p.avatar);
  button.querySelector('bdi').textContent=p.name;
  button.onclick=()=>chooseOpponent(button.value,selectedOpponent===button.value?nick.value:'');
  return button;
 }));
 chooseOpponent(null);
 nicknameForm.onsubmit=async e=>{
  e.preventDefault();
  if(selectedOpponent===null||submitNick.disabled)return;
  const name=nick.value.trim();
  if(!online&&(prize.alias||prize.owner!==(test?0:turn)))return;
  if(!/^[\p{L}\p{N} _.-]+$/u.test(name)||[...name].length>nick.maxLength||players.some(p=>p.name.toLowerCase()===name.toLowerCase())){
   nick.setCustomValidity('Введите другой ник');nick.reportValidity();return;
  }
  if(online){
   if(net.busy)return;
   submitNick.disabled=true;
   try{await net.send('RENAME',{session:r.game.id,player:selectedOpponent,name})}finally{submitNick.disabled=false}
   if(net.state?.game?.canRename)return;
  }else{
   prize.alias={id:Number(selectedOpponent),name};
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
  if(motion.reduce.matches){canvas.remove();releaseSound();return}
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
 if(animateLock&&!motion.reduce.matches)canvas.animate([
  {clipPath:'inset(0 49% 0 49%)',scale:'1.1',opacity:.25},
  {clipPath:'inset(0)',scale:'.96',opacity:1,offset:.81},
  {clipPath:'inset(0)',scale:'1'}
 ],{duration:lockTime*1000,easing:'ease-out'});
}
function showChains(lockingPlayer){
 document.querySelectorAll('.cardChains').forEach(el=>el.remove());
 const local=test?0:turn;
 if(chainedPlayers.has(local))addChains(byId('hand'),local===lockingPlayer);
 document.querySelectorAll('#players [data-player]').forEach(seat=>{
  if(chainedPlayers.has(Number(seat.dataset.player)))addChains(seat.querySelector('.fan'),Number(seat.dataset.player)===lockingPlayer);
 });
}
let revealed=[],hideSight=false;
const portraitAtlases=[
 {first:20,last:32,file:'cosmic-crew.png',columns:4,rows:3},
 {first:32,last:51,file:'alien-crew-v2.png',columns:5,rows:4},
 {first:51,last:67,file:'alien-crew-v3.png',columns:4,rows:4},
 {first:67,last:83,file:'alien-crew-v4.png',columns:4,rows:4},
 {first:83,last:103,file:'cosmic-portraits.webp',columns:5,rows:4}
];
const portraitGradient='linear-gradient(110deg,#7435c6,#210e47) center/cover no-repeat';
function setPortrait(el,index){
 el.dataset.avatar=index
 if(typeof index==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(index)){
  el.style.setProperty('background','center/cover no-repeat url("'+index+'")','important')
  return
 }
 el.style.removeProperty('background')
 const atlas=Number.isInteger(index)&&portraitAtlases.find(a=>index>=a.first&&index<a.last);
 if(atlas){
  const {first,file,columns,rows}=atlas;
  const slot=index-first;
  const x=(slot%columns)*100/(columns-1);
  const y=Math.floor(slot/columns)*100/(rows-1);
  const background='url('+file+') '+x+'% '+y+'%/'+columns*100+'% '+rows*100+'% no-repeat,'+portraitGradient;
  el.style.setProperty('background',background,'important');
  return;
 }
 el.style.setProperty('--crew-pos',(index%5)*25+'% '+Math.floor(index/5)*100/3+'%')
 el.style.setProperty('--crew-crop-pos',((index%5*1.08+0.04)/4.4*100)+'% '+((Math.floor(index/5)*1.08+0.04)/3.32*100)+'%')
 el.style.setProperty('background','url(crew.png) var(--crew-crop-pos)/540% 432% no-repeat,'+portraitGradient,'important')
}
const ownBadge=document.createElement('div');
ownBadge.id='ownBadge';
ownBadge.innerHTML='<div class="portrait"></div><span></span>';
byId('hand').after(ownBadge);
const nameSizer=new ResizeObserver(entries=>{
 for(const {target,contentRect} of entries){
  const name=target.querySelector('bdi');
  if(name&&name.offsetWidth)name.style.scale=Math.min(1,contentRect.width/name.offsetWidth)+' 1';
 }
});
function setCardCount(badge,n){
 const counter=badge.querySelector('b');
 counter.textContent=n;
 counter.setAttribute('aria-label','Карт на руках: '+n);
}
function seatLabel(seat,player,n,text=playerName(player)){
 const label=seat.querySelector('span');
 const count=document.createElement('b');
 const name=document.createElement('bdi');
 name.textContent=text;
 if(online)name.dataset.seatName=player;
 label.replaceChildren(name,count);
 setCardCount(seat,n);
 nameSizer.unobserve(label);
 nameSizer.observe(label);
}
function seats(){
 const ownName=online?roomNames[0]:test?(sessionStorage.playerName||localStorage.getItem('orbitNickname')||'Вы'):playerName(turn);
 const self=test?0:turn;
 seatLabel(ownBadge,self,hands[self].length,ownName||'Вы');
 const ownAvatar=online?roomAvatars[0]:test?(localStorage.getItem('orbitAvatar')?.startsWith('data:image/jpeg;base64,')?localStorage.getItem('orbitAvatar'):Number(localStorage.getItem('orbitAvatar'))):turn;
 setPortrait(ownBadge.firstElementChild,ownAvatar??0);
 ownBadge.dataset.player=self;
 ownBadge.classList.toggle('active',!test||turn===0);
 const players=byId('players');
 while(players.childElementCount>count-1){
  nameSizer.unobserve(players.lastElementChild.querySelector('span'));
  players.lastElementChild.remove();
 }
 const places={2:['me','north'],3:['me','west','east'],4:['me','west','north','east']};
 places[count].forEach((place,offset)=>{
  if(offset===0)return;
  const player=test?offset:(turn+offset)%count;
  const seat=players.children[offset-1]||document.createElement('div');
  seat.className='seat '+place+(player===turn?' active':'');
  seat.dataset.player=player;
  if(!seat.firstChild)seat.innerHTML='<div class="identity"><div></div><span></span></div>';
  const portrait=seat.firstElementChild.firstElementChild;
  portrait.className='portrait p'+player;
  const avatar=online?(roomAvatars[player]??player):player;
  if(portrait.dataset.avatar!==String(avatar))setPortrait(portrait,avatar);
  seatLabel(seat,player,hands[player].length);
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
const colorBurst=motion.colorBurst;
function showPile(){
 const table=byId('table');
 table.querySelectorAll(':scope > .card').forEach(el=>el.remove());
 floatPile(false);
 for(const card of pile.slice(-3)){
  const el=add('table','');
  face(el,discardColors.has(card)?{...card,c:discardColors.get(card)}:card);
  el.style.setProperty('--tilt',angles.get(card)+'deg');
  if(discardColors.has(card))el.classList.add('chosenWild');
  if(card===pile.at(-1))el.classList.add('topCard');
  else el.setAttribute('aria-hidden','true');
 }
}
async function drawTo(player,n,received=[]){
 const own=player===(test?0:turn);
 const hand=byId('hand');
 let total=0;
 while(total<n){
  await refill();
  if(online&&!deck.length)await refillOnline();
  if(!deck.length)break;
  const stack=document.querySelector('.deck'),lid=stack.querySelector('.lid');
  const next=deck.pop()||received[total];
  hands[player].push(next);
  hands[player].sort(compareCards);
  total++;
  byId('status').textContent=playerName(player)+' · добор '+total+' / '+n;
  const seat=document.querySelector('#players .p'+player)?.closest('.seat');
  let dest=own?hand:seat.querySelector('.fanSlot i')||seat.querySelector('.portrait');
  // Never infer an opponent's face from a deck entry or uncover a pass-and-play hand.
  const show=own&&test&&!!next;
  if(show){
   const slot=hands[player].indexOf(next);
   dest=document.createElement('button');
   dest.disabled=true;
   face(dest,next);
   dest.style.visibility='hidden';
   motion.reflow(()=>hand.insertBefore(dest,hand.querySelectorAll(':scope > .card')[slot]||hand.querySelector('.cardChains')));
  }
  const flight=motion.fly(lid,dest,true,parseFloat(dest.style.rotate)||0,show?next:null,n>=3);
  paintDeck(stack);
  await flight;
  if(show)dest.style.visibility='';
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
const soundtrack=new Audio('impulse.mp3');
let musicBus,musicDuck;
let releaseAt=0;
// The mastered track is -18 LUFS. At 80/100/75 the music plays near -33 LUFS,
// just below the reference sequence of game sounds (-31.4 LUFS).
const musicTrim=.30;
function duckMusic(duration,delay=0){
 if(!musicDuck||muted||soundtrack.paused||document.hidden)return;
 const now=context.currentTime;
 // A burst of cards should hold a single dip, never multiply dips together.
 releaseAt=Math.max(releaseAt,now+delay+Math.min(.95,duration)+.045);
 const level=musicDuck.gain;
 level.cancelScheduledValues(now);
 level.setTargetAtTime(.62,now,.023);
 level.setTargetAtTime(1,releaseAt,.16);
}
soundtrack.loop=true;
let muted=false;
const volumeControls=[byId('sound'),byId('effects'),byId('music')];
function effectsVolume(){return byId('sound').valueAsNumber*byId('effects').valueAsNumber/10000;}
function applyVolume(){
 const overall=byId('sound').valueAsNumber/100;
 const effects=effectsVolume();
 muted=effects===0;
 window.syncFlightVolume?.();
 if(master)master.gain.setTargetAtTime(document.hidden?0:effects,context.currentTime,.015);
 const music=document.hidden?0:overall*byId('music').valueAsNumber/100*musicTrim;
 if(musicBus)musicBus.gain.setTargetAtTime(music,context.currentTime,.018);
 else soundtrack.volume=music;
 if(!music)soundtrack.pause();
 else if(soundtrack.paused)soundtrack.play().catch(()=>{});
 for(const input of volumeControls){
  byId(input.id+'Level').value=input.value+'%';
  input.style.setProperty('--level',input.value+'%');
 }
}
function signalTurn(){
 if(botTurn()||muted||!hands[turn].some(legal))return;
 if(online&&(!net.online||!displayed||net.state?.state!=='IN_PROGRESS'||
  displayed.players.some(p=>!p.online)||net.state.players.some(p=>!p.online)||net.state.game.id!==displayed.game.id||
  net.state.game.move!==displayed.game.move||net.state.game.turn!==net.state.players.findIndex(p=>p.id===net.state.me)))return;
 foley.play('bell',.162,.94,0,0,1.08);
}
function enableEffects(){
 const Engine=window.AudioContext||window.webkitAudioContext;
 if(Engine&&!document.hidden&&byId('sound').valueAsNumber){
  if(!context){
   context=new Engine();
   master=context.createGain();
   master.gain.value=effectsVolume();
   foley.load(context,master);
   // Web Audio keeps the music trim effective on mobile Safari as well.
   if(context.createMediaElementSource){
    musicBus=context.createGain();
    musicBus.gain.value=0;
    musicDuck=context.createGain();
    context.createMediaElementSource(soundtrack).connect(musicBus).connect(musicDuck).connect(context.destination);
    soundtrack.volume=1;
   }
  }
  if(context.state==='suspended'||context.state==='interrupted')context.resume().catch(()=>{});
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
enableEffects();
window.addEventListener('pageshow',enableEffects);
document.addEventListener('visibilitychange',()=>{
 // A suspended background tab may deliver no timer ticks for several minutes.
 lastTick=performance.now();
 enableEffects();
});
window.addEventListener('storage',e=>{
 const input=volumeControls.find(input=>e.key==='orbitVolume.'+input.id);
 if(input&&e.newValue!==null){input.value=e.newValue;enableEffects()}
});
document.addEventListener('pointerdown',enableEffects);
document.addEventListener('pointerup',enableEffects);
document.addEventListener('keydown',enableEffects);
// Count committed characters after the field has filtered its input. This also
// covers mobile keyboards, paste and text replacement without keydown events.
const edits=new WeakMap();
const textFields='input[type="text"],input:not([type]),textarea';
function rememberEdit(field){
 edits.set(field,{value:field.value,start:field.selectionStart,end:field.selectionEnd});
}
document.addEventListener('beforeinput',e=>{
 const field=e.target;
 if(field.matches(textFields)&&!e.isComposing)rememberEdit(field);
});
function soundEdit(field,erase){
 const before=edits.get(field);
 edits.delete(field);
 if(!before||before.value===field.value)return;
 if(erase)return foley.typing(1,true);
 const end=field.value.length-(before.value.length-before.end);
 if(end>before.start)foley.typing([...field.value.slice(before.start,end)].length);
}
document.addEventListener('input',e=>{
 if(!e.isComposing)soundEdit(e.target,e.inputType?.startsWith('delete'));
});
document.addEventListener('compositionstart',e=>{
 if(e.target.matches(textFields))rememberEdit(e.target);
});
document.addEventListener('compositionend',e=>soundEdit(e.target,false));
document.addEventListener('click',event=>{
 const control=event.target.closest('button, summary, a');
 if(!control||control.disabled||control.id==='sound'||control.closest('#hand')||control.classList.contains('deck'))return;
 if(control.id==='openRooms'||control.id==='closeRooms')return; // handled by the flip
 uiSound(control.id==='settings'||control.id==='panelSettings'?'open':control.closest('form[method="dialog"]')?'close':'click');
});
function lock(){
 // The timer and the no-legal-card delay can expire during the same flight.
 clearTimeout(turnTimer);
 running=false;remaining=45000;
 for(const id of ['table','hand','actions'])byId(id).inert=true;
}
const orbit=add('table','',null,'orbit');
orbit.setAttribute('aria-hidden','true');
const rotor=document.createElement('span');
orbit.append(rotor);
const spinPeriod=12000;
const spin=rotor.animate(
 [{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],
 {duration:spinPeriod,iterations:Infinity,easing:'linear'}
);
function syncOrbitDirection(){
 const reverse=direction===-1;
 orbit.classList.toggle('reverse',reverse);
 const mode=reverse?'reverse':'normal';
 if(spin.effect.getTiming().direction===mode)return;
 // Keep the timeline moving forward even in reverse. Mirror the phase so
 // the arrows keep their angle and can resume after any length of play.
 const phase=(spin.currentTime??0)%spinPeriod;
 spin.effect.updateTiming({direction:mode});
 spin.currentTime=(spinPeriod-phase)%spinPeriod;
}
function reverseDirection(){
 direction*=-1;
 syncOrbitDirection();
}
const roundKey='orbit.round.v3:'+location.pathname+':'+count+':'+test+location.search;
const gameViewKey=roundKey+':view';
let pendingChoice=null;
function captureGameView(){
 const picked=byId('hand').querySelector('.picked');
 const view={menu:byId('menu').open,preferences:byId('preferences').open,remaining,selected:picked?Array.from(byId('hand').children).indexOf(picked):-1,choice:pendingChoice,prize:nicknameDialog.open};
 if(view.prize){view.opponent=selectedOpponent;view.nickname=nick.value}
 return view;
}
function restoreGameView(view,restoreTurn=true){
 if(!view)return;
 if(restoreTurn){
  if(Number.isFinite(view.remaining))remaining=view.remaining;
  if(view.choice&&hands[turn]?.[view.choice.index]&&legal(hands[turn][view.choice.index])&&!botTurn())play(view.choice.index,view.choice.target);
  else if(view.selected>=0){const card=byId('hand').children[view.selected];if(card&&!card.disabled)card.classList.add('picked')}
  if(view.prize&&!prizeButton.hidden&&!prizeButton.disabled){prizeButton.click();chooseOpponent(view.opponent,view.nickname)}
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
 syncOrbitDirection();
 tick();
 return state;
}
let turnTimer;
function autoDraw(){
 if(byId('table').inert||document.querySelector('.dealStage'))return;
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
 const status=byId('status');
 const prefix=[message,top.c===4?colors[color]:''].filter(Boolean).join(' · ');
 if(online){
  status.textContent=prefix?prefix+' · ':'';
  if(turn===0)status.append('Ваш ход');
  else{
   const name=document.createElement('span');
   name.dataset.seatName=turn;
   name.textContent=playerName(turn);
   status.append('Ходит ',name);
  }
  if(debt)status.append(' · +'+debt);
  if(!turn&&!canPlay)status.append(' · Автодобор');
 }else{
  const hint=botTurn()?'Ходит '+playerName(turn)+(debt?' · +'+debt:''):debt?'Штраф +'+debt+(canPlay&&!hidden?(pile.at(-1).v==='+4'?' · +2, +4, щит или добор':' · Переведите или возьмите'):''):!hidden&&!canPlay?'Автодобор':'';
  status.textContent=[prefix,hint].filter(Boolean).join(' · ');
 }
 showPile();
 const recycle=!deck.length&&(online?onlineRefill:pile.length>1);
 const stack=add('table','',draw,'deck',hidden||botTurn()||(!deck.length&&!recycle&&canPlay));
 stack.setAttribute('aria-label',(recycle?'Перемешать сброс и взять ':'Взять ')+(debt||'карту'));
 paintDeck(stack,recycle);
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
 motion.turnChange(turn);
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
 motion.settle(el.querySelector('b'),el.classList.contains('cosmic'));
 foley.slide(false,0,true);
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
  byId('hand').style.opacity='';
  byId('status').textContent='';
  const symbols=['M12 2L22 12L12 22L2 12Z','M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18','M12 2L22 21H2Z','M3 3H21V21H3Z','M6 6L18 18M6 18L18 6'];
  [...colors,'Отмена'].forEach((name,c)=>{
   const button=add('actions','',c===4?cancel:()=>resolve(i,c,null,target),c===4?'cancelColor':'c'+c);
   button.classList.add('colorKey');
   button.title=name;
   button.setAttribute('aria-label',name);
   button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+symbols[c]+'"/></svg>';
  });
 }
 if(card.v!=='swap'||hands[turn].length===1||restoredTarget!==null)return chooseColor(restoredTarget===null?undefined:restoredTarget);
 byId('status').textContent='С кем обменяться картами?';
 for(let j=0;j<count;j++)if(j!==turn)add('actions',playerName(j),()=>chooseColor(j)).dataset.seatName=j;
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
 byId('status').textContent=player===0&&test?'Ваш ход':'Ходит '+playerName(player);
 const discard=document.querySelector('#table .topCard');
 const angle=nextAngle();
 let source=byId('hand').children[i];
 if(botTurn()){
  source=document.querySelector('#players .p'+player).closest('.seat').querySelector('.fanSlot i');
}
 // fly reads the source geometry synchronously. The opponent's visible
 // hand is a canvas, so hiding its invisible flight anchor is insufficient.
 const flight=motion.fly(source,discard,false,angle,card);
 const remainingCards=hands[player].length-1;
 if(botTurn()){
  const seat=source.closest('.seat');
  setCardCount(seat,remainingCards);
  if(!remainingCards)seat.querySelector('.fan').style.visibility='hidden';
 }else setCardCount(ownBadge,remainingCards);
 await flight;
 if(!botTurn())motion.reflow(()=>source.remove());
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
 seats();
 await motion.impact(landed,card.v,card.c===4);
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
  if(card.v==='ufo'&&taken)notice='Фантом · '+playerName(target)+' +'+taken;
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
  syncOrbitDirection();
  spin.play();
  remaining=45000;started=Date.now();
  byId('settings').disabled=false;
  render();
  openingDeal();
 });
}
async function collectCards(){
 if(motion.reduce.matches)return;
 lock();
 clearTimeout(turnTimer);
 byId('status').textContent='Собираем карты';
 await gatherDepth();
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
   const sx=x+(fan&&!side?spread*r.width*.65:0),sy=y+(side?spread*r.height*.52:0);
   const frames=motion.path(-sx,-sy,1,0,side?90:0,sy*.18,'deal');
   flights.push(card.animate(frames.map(f=>({transform:'translate('+sx+'px,'+sy+'px) '+f.transform})),
    {duration:532,delay:Math.min(i*29,330),fill:'both'}).finished);
  }
  source.style.visibility='hidden';
 }
 try{
  gather(document.querySelector('#table .deck'),5);
  for(const el of document.querySelectorAll('#table > .card'))gather(el,1);
  for(const seat of document.querySelectorAll('#players .seat'))gather(seat.querySelector('.fan'),hands[+seat.dataset.player].length);
  for(const el of byId('hand').querySelectorAll('.card'))if(el.style.visibility!=='hidden')gather(el,1);
  foley.shuffle();
  await Promise.all(flights);
  foley.land();
 }finally{stage.remove()}
}

function updateSeat(seat,n){
 const player=Number(seat.dataset.player);
 seatLabel(seat,player,n);
 const place=['north','west','east'].find(name=>seat.classList.contains(name));
 seat.querySelector('.fan').replaceWith(opponentFan(place,n));
}

async function animateSnap(lost){
 if(motion.reduce.matches)return;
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
    dx:(Math.random()-.5)*65,dy:25+Math.random()*78,size:1+Math.random()*3,color:['#e4baff','#ffd863','#fff','#ac6aff'][i%4]});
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
     const arc=Math.sin(u*Math.PI);
     const x=p.x+(cx-p.x)*u*u+p.dx*arc,y=p.y+(cy-p.y)*u*u-p.dy*arc;
     ctx.beginPath();ctx.arc(x,y,p.size*(1-u*.68),0,Math.PI*2);ctx.fill();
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
 if(motion.reduce.matches)return;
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
  const bend=Math.min(distance*.32,width*1.96);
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
    const t=j/20,arc=Math.sin(Math.PI*t);
    const px=x+(u-x)*t-dy/distance*bend*arc;
    const py=y+(v-y)*t+dx/distance*bend*arc;
    const angle=from.angle*(1-t)+to.angle*t+arc*(16+pos/from.n*20);
    const size=(start?from.cards[i].offsetWidth/width:.83)*(1-t)+(to.own?1.35:.83)*t;
    return {transform:'translate3d('+(px-width/2)+'px,'+(py-width*2/3)+'px,0) rotate('+angle+'deg) rotateY('+(arc*54)+'deg) scale('+(size*(1+.18*arc))+')'};
   });
   flights.push(el.animate(frames,{duration:825,delay:Math.min(222,i*35),fill:'both',easing:'cubic-bezier(.42,0,.25,1)'}).finished);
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
  foley.play('fan',.135,1.35);
  await Promise.all(flights);
  foley.land();
 }finally{
  stage.remove();
  for(const [node,visibility] of hidden)node.style.visibility=visibility;
 }
}

async function animateRedeal(newHand){
 if(motion.reduce.matches)return;
 await gatherDepth();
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
  const frames=motion.path(-x,-y,1,0,angle,y*.15,'deal',scale);
  incoming.push(el.animate(frames.map(f=>({transform:'translate('+x+'px,'+y+'px) '+f.transform})),
    {duration:508,delay,fill:'backwards'}).finished);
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
  setCardCount(ownBadge,0);
  hand.replaceChildren();
  const deckRect=document.querySelector('#table .deck').getBoundingClientRect();
  while(layers.length<total)gather(deckRect,0,1,320+35*(total-layers.length));
  rustle(true);
  await Promise.all(incoming);
  status.textContent='Перемешиваем карты';
  foley.shuffle();
  for(let pass=0;pass<2;pass++)await Promise.all(layers.map((el,i)=>motion.riffle(el,i,pass)));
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
   outgoing.push(el.animate(motion.path(x,dy,scale,angle,0,-dy*.11,'deal'),{duration:371}).finished.then(()=>{
    el.remove();
    if(seat)updateSeat(seat,round+1);
    else {dest.style.visibility='';setCardCount(ownBadge,round+1)}
   }));
   await new Promise(done=>setTimeout(done,interval));
  }
  await Promise.all(outgoing);
 }finally{stage.remove()}
}

async function openingDeal(){
 if(motion.reduce.matches){if(!online)signalTurn();return}
 clearTimeout(turnTimer);
 lock();
 const table=byId('table');
 const hand=byId('hand');
 const stack=table.querySelector('.deck');

 const status=byId('status');
 const opponents=[...document.querySelectorAll('.seat')];
 const cards=[...hand.querySelectorAll(':scope > .card')];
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
  const angle=seat?(seat.classList.contains('north')?0:seat.classList.contains('west')?-32:32):parseFloat(target.style.rotate)||0;
  foley.slide(true,x/innerWidth,true);
  await card.animate(motion.path(x,y,scale,angle,0,-y*.12,'deal'),{duration:366}).finished;
  foley.land(x/innerWidth,true);
  card.remove();
  if(seat)updateSeat(seat,round+1);
  else {target.style.visibility='';setCardCount(ownBadge,round+1)}
 }
 try{
  table.style.visibility='hidden';
  status.textContent='Перемешиваем карты';
  cards.forEach(card=>card.style.visibility='hidden');
  setCardCount(ownBadge,0);
  opponents.forEach(seat=>updateSeat(seat,0));
  foley.shuffle();
  for(let pass=0;pass<2;pass++)await Promise.all([...pack.children].map((el,i)=>motion.riffle(el,i,pass)));
  status.textContent='Раздаём карты';
  const flights=[];
  for(let round=0;round<cards.length;round++){
   for(let player=0;player<count;player++){
    flights.push(dealOne(player,round));
    await wait(96);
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
  await pack.animate(motion.path(x,y,1,parseFloat(angle)||0,0,-y*.09,'deal'),
   {duration:472,fill:'forwards'}).finished;
  foley.land(x/innerWidth);
 }finally{
  stage.remove();
  table.style.visibility='';
  if(!online)started=Date.now();
  tick();
  render();
  if(!online)signalTurn();
  const first=table.querySelector('.topCard');
  first.animate([{opacity:0,rotate:'-19deg',scale:'.62'},{opacity:1,rotate:'3deg',scale:'1.08',offset:.7},{rotate:'0deg',scale:'1'}],{duration:346});
  motion.impact(first,first.dataset.value,false);
 }
}
if(!online){
const restoredRound=restoreRound();
render(restoredRound?.message,restoredRound?.hidden);
if(restoredRound){try{restoreGameView(JSON.parse(sessionStorage.getItem(gameViewKey)))}catch{}}
else openingDeal();
}
