const rules=require('./dist/orbit.js')
const {randomUUID,randomInt,randomBytes}=require('node:crypto')
function check(condition,message){
 if(!condition)throw Object.assign(Error(message),{name:'RoomError'})
}
function validAvatar(value){
 if(Number.isInteger(value))return value>=0&&value<103
 return typeof value==='string'&&value.length<=24000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
}
const transitions={WAITING:['STARTING'],STARTING:['WAITING','IN_PROGRESS'],IN_PROGRESS:['FINISHED'],FINISHED:['WAITING','IN_PROGRESS']}
function transition(room,state){
 check(state==='CLOSED'||transitions[room.state]?.includes(state),'Переход недоступен')
 room.state=state
}
function validate(s,n){
 check(s&&Number.isInteger(s.min)&&Number.isInteger(s.max)&&s.min>=2&&s.min<=s.max&&s.max<=4&&n<=s.max,'Допустимо от 2 до 4 участников')
 check(typeof s.public==='boolean'&&['classic','stack'].includes(s.mode),'Проверьте параметры партии')
 return {view:s.view==="2d"?"2d":"3d",timing:s.timing==="on"?"on":"off",min:s.min,max:s.max,public:s.public,mode:s.mode,cards:8}
}
function seatTimeout(r){
 return r.game&&['IN_PROGRESS','FINISHED'].includes(r.state)?300000:45000
}
function startReason(r){
 if(r.state!=='WAITING')return 'Комната уже запущена'
 if(r.players.length<r.settings.min)return 'Недостаточно игроков'
 if(r.players.some(p=>!p.online))return 'Ожидаем переподключения'
 if(r.players.some(p=>!p.ready))return 'Не все готовы'
 return ''
}
function shuffle(a){
 for(let i=a.length-1;i>0;i--){
  const j=randomInt(i+1)
  ;[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
function deal(r){
 // A circular order has one fixed anchor. Each client rotates it to face its own seat.
 const guests=r.players.slice(1)
 if(guests.length>1){
  do{shuffle(guests)}while(r.game&&guests.every((p,i)=>p===r.players[i+1]))
  r.players.splice(1,guests.length,...guests)
 }
 const deck=shuffle(rules.deck())
 const hands=r.players.map(()=>deck.splice(0,r.settings.cards))
 const pile=deck.splice(deck.findIndex(card=>/^\d$/.test(card.v)),1)
 return {id:randomUUID(),hands,pile,deck,color:pile[0].c,turn:randomInt(hands.length),dir:1,debt:0,passes:0,move:0,locks:[]}
}
function legal(g,c,settings){
 return rules.legal(c,g.color,g.pile.at(-1).v,g.debt,settings.mode==='stack')
}
function drawCards(g,hand,amount){
 let taken=0
 while(taken<amount){
  if(!g.deck.length)g.deck=shuffle(g.pile.splice(0,g.pile.length-1))
  if(!g.deck.length)break
  hand.push(g.deck.pop())
  taken++
 }
 return taken
}
function play(r,p,data){
 const g=r.game
 check(r.state==='IN_PROGRESS'&&data.session===g.id&&data.move===g.move,'Ход устарел')
 check(r.players.every(o=>o.online),'Ожидаем переподключения')
 check(r.players[g.turn]===p,'Ход другого игрока')
 const hand=g.hands[g.turn],n=r.players.length
 let steps=1,swap=null,redealt=false,snapped=null,phantom=null
 if(data.draw===true){
  const taken=drawCards(g,hand,g.debt||1)
  check(taken||!hand.some(c=>legal(g,c,r.settings)),'Колода пуста, сыграйте карту')
  g.passes=taken?0:g.passes+1
  g.debt=0
 }else{
  const c=hand[data.index]
  check(Number.isInteger(data.index)&&c&&legal(g,c,r.settings),'Карта недоступна')
  if(c.c===4)check([0,1,2,3].includes(data.color),'Выберите цвет')
  if(c.v==='swap'&&hand.length>1){
   check(Number.isInteger(data.target)&&data.target>=0&&data.target<n&&data.target!==g.turn,'Выберите соперника')
   swap=data.target
  }
  g.color=c.c===4?data.color:c.c
  delete c.viewers
  g.pile.push(hand.splice(data.index,1)[0])
  if(c.v==='snap')snapped=rules.snap(g.hands,g.pile,randomInt)
  if(c.v==='jesus'){
   rules.redeal(g.hands,g.deck,g.pile,shuffle)
   redealt=true
  }
  if(swap!==null)rules.swap(g.hands,g.turn,swap)
  if(c.v==='eye')rules.reveal(g.hands,g.turn,randomInt)
  for(const target of rules.targets(g.hands,g.turn,g.dir,c.v)){
   const taken=drawCards(g,g.hands[target],2)
   if(c.v==='ufo')phantom={target,count:taken}
  }
  if(c.v==='shield'&&g.debt&&g.pile.at(-2)?.v!=='shield')steps=-1
  g.passes=0
  if(c.v==='⇄'){g.dir*=-1;if(n===2)steps=2}
  if(c.v==='⊘'){steps=2;g.locks.push((g.turn+g.dir+n)%n)}
  if(['+2','+4'].includes(c.v))g.debt+=Number(c.v)
 }
 g.phantom=phantom
 g.snapped=snapped
 g.redealt=redealt
 g.swap=swap
 g.move++
 if(!hand.length||g.passes===n){
  transition(r,'FINISHED')
  g.restartAt=Date.now()+8500
  g.winner=hand.length?null:p.id
  r.result=hand.length?'Ничья':'Победа · '+(g.alias?.id===p.id?g.alias.name:p.name)
 }
 if(r.settings.timing==="on")g.until=Date.now()+45000
 g.turn=(g.turn+steps*g.dir+n)%n
 if(r.state==='IN_PROGRESS'&&g.debt&&!g.hands[g.turn].some(c=>legal(g,c,r.settings))){
  drawCards(g,g.hands[g.turn],g.debt)
  g.debt=0
  g.locks=g.locks.filter(i=>i!==g.turn)
  g.turn=(g.turn+g.dir+n)%n
 }
 g.locks=g.locks.filter(i=>i!==g.turn)
}
function resumeClock(r,now){
 const g=r.game
 if(r.state==='IN_PROGRESS'&&g.pausedMs!=null&&r.players.every(o=>o.online)){
  g.until=now+g.pausedMs
  delete g.pausedMs
 }
}
// Indices in the game refer to the circular seating order, including private
// eye reveals. Rebuild them by identity after a departure or host rotation.
function continueGame(r,previous,leaver,now){
 const g=r.game
 const index=previous.map(p=>r.players.indexOf(p))
 const oldHands=g.hands
 const returned=oldHands[previous.indexOf(leaver)]
 for(const card of returned)delete card.viewers
 g.deck.unshift(...shuffle(returned))
 g.hands=r.players.map(p=>oldHands[previous.indexOf(p)])
 const remap=slots=>slots.map(i=>index[i]).filter(i=>i>=0)
 for(const hand of g.hands)for(const card of hand){
  if(card.viewers)card.viewers=remap(card.viewers)
 }
 if(previous[g.turn]===leaver){
  g.turn=(g.turn+g.dir+previous.length)%previous.length
  g.debt=0
  if(r.settings.timing==='on'){
   g.until=now+45000
   if(g.pausedMs!=null)g.pausedMs=45000
  }
 }
 g.turn=index[g.turn]
 g.locks=remap(g.locks).filter(i=>i!==g.turn)
 g.passes=0
 g.phantom=g.swap=g.snapped=null
 g.redealt=false
 if(g.alias?.id===leaver.id){g.alias=null;g.renameBy=null}
 if(g.renameBy===leaver.id)g.renameBy=null
 if(g.winner===leaver.id)g.winner=null
 // Invalidate queued moves (especially swaps that still target old indices).
 g.move++
 resumeClock(r,now)
}
class Rooms{
 constructor(factory=deal){
  this.rooms=new Map()
  this.members=new Map()
  this.closed=new Map()
  this.factory=factory
 }
 emit(r,event,note=''){
  r.rev++
  r.event=event
  r.note=note
  r.updated=Date.now()
  console.info(new Date().toISOString(),r.id,event,r.rev)
 }
 reset(r){
  transition(r,'WAITING')
  r.game=null
  r.settingsVersion=r.rev+1
  r.result=''
  for(const p of r.players){p.ready=false;p.loaded=false}
 }
 remove(r,p,cause='leave',now=Date.now()){
  const kick=cause==='kick',expired=cause==='timeout'
  const note=p.name+(expired?' не вернулся в игру':kick?' исключён':' вышел')
  const host=p===r.players[0]
  const previous=r.players.slice()
  r.players.splice(r.players.indexOf(p),1)
  this.members.delete(p.key)
  this.closed.set(p.key,{time:now,reason:expired?'Время на возврат истекло. Войдите в лобби заново.':kick?'Вас исключили из комнаты':'Вы покинули комнату'})
  if(!r.players.length){
   transition(r,'CLOSED')
   this.rooms.delete(r.code)
   this.emit(r,'ROOM_CLOSED')
   return
  }
  if(host){
   const next=r.players.find(o=>o.online)
   if(next)r.players.push(...r.players.splice(0,r.players.indexOf(next)))
   this.emit(r,'HOST_CHANGED')
  }
  if(r.game&&r.players.length>=2&&['IN_PROGRESS','FINISHED'].includes(r.state)){
   continueGame(r,previous,p,now)
  }else if(r.state==='FINISHED'&&r.game){
   this.reset(r)
  }else if(r.state==='IN_PROGRESS'){
   transition(r,'FINISHED')
   r.result='Партия остановлена · '+note
   r.game=null
  }else if(r.state==='STARTING'){
   this.reset(r)
   this.emit(r,'GAME_START_FAILED','Участник вышел')
  }
  this.emit(r,kick?'PLAYER_KICKED':'PLAYER_LEFT',note+(host?' · Ведущий: '+r.players[0].name:''))
 }
 tick(now=Date.now()){
  for(const [key,item] of this.closed)if(now-item.time>3600000)this.closed.delete(key)
  for(const r of this.rooms.values()){
   const timeout=seatTimeout(r)
   // Resolve all missing heartbeats before selecting a successor to a timed-out host.
   for(const p of r.players){
    if(p.online&&now-p.seen>9000){
     p.online=false
     if(r.state==='STARTING'){
      this.reset(r)
      this.emit(r,'GAME_START_FAILED','Загрузка прервана')
     }
     this.emit(r,'PLAYER_DISCONNECTED',p.name+' потерял связь')
    }
   }
   for(const p of [...r.players])if(now-p.seen>timeout)this.remove(r,p,'timeout',now)
   if(r.state==='IN_PROGRESS'&&r.settings.timing==='on'&&r.game?.until){
    const g=r.game
    if(r.players.some(p=>!p.online)){
     // Freeze once. Repeated polls must neither reset the budget nor write a new deadline.
     g.pausedMs??=Math.max(0,g.until-now)
    }
    else if(now>=g.until){
     const index=g.hands[g.turn].findIndex(c=>legal(g,c,r.settings))
     const draw=!!(g.deck.length||g.pile.length>1||index<0)
     play(r,r.players[g.turn],{session:g.id,move:g.move,draw,index,target:(g.turn+1)%g.hands.length,color:g.color})
     this.emit(r,r.state==='FINISHED'?'GAME_FINISHED':'MOVE')
    }
   }
   if(r.state==='STARTING'&&now>=r.deadline){
    this.reset(r)
    this.emit(r,'GAME_START_FAILED','Истекло время загрузки')
   }
  }
 }
 snapshot(r,p){
  const g=r.game,i=r.players.indexOf(p)
  const players=r.players.map(({id,avatar, name,ready,online,loaded,joined,seen},index)=>({id,avatar:avatar??index,name:g?.alias?.id===id?g.alias.name:name,ready,online,loaded,joined,reconnectUntil:online?undefined:seen+seatTimeout(r),host:index===0}))
  const game=g&&{pausedMs:g.pausedMs,canRename:r.state==="IN_PROGRESS"&&g.renameBy===p.id&&!g.alias,alias:g.alias,id:g.id,start:g.start,until:g.until,move:g.move,turn:g.turn,color:g.color,top:g.pile.at(-1),dir:g.dir,debt:g.debt,locks:g.locks,
   phantom:g.phantom,snapped:g.snapped?.[i],redealt:g.redealt,swap:g.swap,counts:g.hands.map(h=>h.length),deck:g.deck.length,refill:!g.deck.length&&g.pile.length>1,revealed:g.hands.map(h=>rules.visible(h,i)),hand:g.hands[i].map(c=>({c:c.c,v:c.v,legal:legal(g,c,r.settings)}))}
  return {serverTime:Date.now(),id:r.id,created:r.created,code:r.code,state:r.state,rev:r.rev,me:p.id,settingsVersion:r.settingsVersion||0,settings:r.settings,players,game,event:r.event,note:r.note,result:r.result,reason:startReason(r)}
 }
 handle(d){
  check(d&&typeof d.action==='string','Некорректный запрос')
  const {key,action}=d
  if(action==='LIST'){
   const seat=this.members.get(d.seatKey)
   const resumeCode=seat&&!seat.p.online?seat.r.code:null
   return {resumeCode,rooms:[...this.rooms.values()]
   .filter(r=>r.settings.public)
   .map(r=>({code:r.code,name:r.players[0].name,n:r.players.length,max:r.settings.max,state:r.state}))}
  }
  check(typeof key==='string'&&/^[a-f0-9]{64}$/.test(key),'Нет идентификатора')
  if(this.closed.has(key)){
   if(action==='LEAVE')return {left:true}
   return {left:true,reason:this.closed.get(key).reason}
  }
  let {r,p}=this.members.get(key)||{}
  if(!p){
   check(['CREATE','JOIN'].includes(action),'Комната недоступна')
   check(typeof d.name==='string'&&/^[\p{L}\p{N} _.-]{1,12}$/u.test(d.name)&&d.name.trim(),'Введите имя от 1 до 12 символов')
   if(action==='CREATE'){
    let code
    do{code=String(randomInt(100000,1000000))}while(this.rooms.has(code))
    r={id:randomUUID(),created:Date.now(),code,state:'WAITING',players:[],rev:0,settings:{min:2,max:4,mode:'stack',public:false,cards:8}}
    this.rooms.set(code,r)
   }else{
    check(typeof d.code==='string'&&/^[0-9]{6}$/.test(d.code),'Неверный код')
    r=this.rooms.get(d.code)
    check(r,'Комната не найдена')
    check(r.state==='WAITING','Партия уже началась')
    check(r.players.length<r.settings.max,'Все места заняты')
    check(!r.players.some(o=>o.name.toLowerCase()===d.name.trim().toLowerCase()),'Имя занято')
   }
   p={key,id:randomUUID(),avatar:validAvatar(d.avatar)?d.avatar:r.players.length,name:d.name.trim(),online:true,ready:false,loaded:false,joined:Date.now(),seen:Date.now(),requests:new Set()}
   r.players.push(p)
   this.members.set(key,{r,p})
   this.emit(r,action==='CREATE'?'ROOM_CREATED':'PLAYER_JOINED',p.name+' в комнате')
   return this.snapshot(r,p)
  }
  if(action==='SYNC'&&d.resumeCode!==undefined){
   check(d.resumeCode===r.code&&!p.online,'Место для возврата недоступно')
   delete p.away
  }
  // An in-flight poll must not undo an intentional trip to the menu.
  if(p.away&&action!=='LEAVE')return {away:true,code:r.code}
  p.seen=Date.now()
  if(!p.online){
   p.online=true
   resumeClock(r,p.seen)
   this.emit(r,'PLAYER_RECONNECTED',p.name+' снова на связи')
  }
  if(action==='SYNC'&&r.state==='FINISHED'&&r.game&&(d.finished===r.game.id||Date.now()>=r.game.restartAt)){
   if(r.players.every(o=>o.online)){
    r.settings=validate(r.settings,r.players.length)
    const next=this.factory(r)
    next.renameBy=r.game.winner
    next.start=Date.now();if(r.settings.timing==="on")next.until=next.start+55000
    r.game=next
    r.result=''
    transition(r,'IN_PROGRESS')
    this.emit(r,'GAME_STARTED')
   }
  }
  const snapshot=()=>this.snapshot(r,p)
  if(['SYNC','CREATE','JOIN'].includes(action)){
   if(action==='JOIN')check(d.code===r.code,'Сначала выйдите из текущей комнаты')
   return snapshot()
  }
  check(typeof d.request==='string'&&/^[a-f0-9]{32}$/.test(d.request),'Неверный запрос')
  if(p.requests.has(d.request))return snapshot()
  if(action==='LEAVE'){this.remove(r,p);return {left:true}}
  if(action==='AWAY'){
   check(r.game&&r.game.id===d.session&&r.state!=='STARTING','Партия уже завершилась')
   p.online=false
   p.away=true
   if(r.state==='IN_PROGRESS'&&r.game.until)r.game.pausedMs??=Math.max(0,r.game.until-p.seen)
   this.emit(r,'PLAYER_DISCONNECTED',p.name+' в главном меню')
   p.requests.add(d.request)
   return {away:true,code:r.code}
  }
  if(['SETTINGS','START','KICK','RESET'].includes(action))check(p===r.players[0],'Только ведущий')
  if(['SETTINGS','START','KICK','READY'].includes(action))check(r.state==='WAITING','Ожидайте окончания партии')
  if(['SETTINGS','START','KICK','RESET'].includes(action))check(d.rev===r.rev,'Состав или настройки изменились')
  switch(action){
   case 'PROFILE':{
    check(r.state==='WAITING','Партия уже началась')
    const name=typeof d.name==='string'?d.name.trim():''
    check(/^[\p{L}\p{N} _.-]{1,12}$/u.test(name),'Введите ник от 1 до 12 символов')
    check(!r.players.some(o=>o!==p&&o.name.toLowerCase()===name.toLowerCase()),'Имя занято')
    check(validAvatar(d.avatar),'Выберите аватарку')
    p.name=name
    p.avatar=d.avatar
    this.emit(r,'PROFILE_UPDATED')
    break
   }
   case 'RENAME':{
    const g=r.game
    check(r.state==='IN_PROGRESS'&&g.id===d.session&&g.renameBy===p.id&&!g.alias,'Переименование недоступно')
    const name=typeof d.name==='string'?d.name.trim():''
    check(r.players.some(o=>o.id===d.player&&o!==p),'Выберите соперника')
    check(/^[\p{L}\p{N} _.-]{1,12}$/u.test(name),'Недопустимый ник')
    check(!r.players.some(o=>o.name.toLowerCase()===name.toLowerCase()),'Имя занято')
    g.alias={id:d.player,name}
    this.emit(r,'PLAYER_RENAMED')
    break
   }
   case 'SETTINGS':
    r.settings=validate(d.settings,r.players.length)
    r.settingsVersion=r.rev+1
    for(const o of r.players)o.ready=false
    this.emit(r,'ROOM_UPDATED','Настройки изменились · подтвердите готовность')
    break
   case 'READY':
    check(typeof d.ready==='boolean'&&d.settingsVersion===(r.settingsVersion||0),'Обновите готовность')
    p.ready=d.ready
    this.emit(r,'PLAYER_READY_CHANGED')
    break
   case 'KICK':{
    const target=r.players.find(o=>o.id===d.player)
    check(target&&target!==p,'Участник недоступен')
    this.remove(r,target,'kick')
    break
   }
   case 'START':
    check(!startReason(r),startReason(r))
    r.settings=validate(r.settings,r.players.length)
    transition(r,'STARTING')
    try{r.game=this.factory(r)}catch{
     this.reset(r)
     this.emit(r,'GAME_START_FAILED','Не удалось создать партию')
     break
    }
    r.deadline=Date.now()+20000
    this.emit(r,'GAME_STARTING')
    break
   case 'LOADED':
   case 'FAILED':
    check(r.state==='STARTING'&&r.game.id===d.session,'Загрузка завершена')
    if(action==='FAILED'){
     this.reset(r)
     this.emit(r,'GAME_START_FAILED','Не загрузились ресурсы у '+p.name)
    }else if(!p.loaded){
     p.loaded=true
     if(r.players.every(o=>o.online&&o.loaded)){
      r.game.start=Date.now();if(r.settings.timing==="on")r.game.until=r.game.start+55000
      transition(r,'IN_PROGRESS')
      this.emit(r,'GAME_STARTED')
     }else this.emit(r,'ROOM_UPDATED')
    }
    break
   case 'MOVE':
    play(r,p,d)
    this.emit(r,r.state==='FINISHED'?'GAME_FINISHED':'MOVE')
    break
   case 'RESET':
    check(r.state==='FINISHED','Игра не завершена')
    this.reset(r)
    this.emit(r,'ROOM_UPDATED')
    break
   default:check(false,'Неизвестная команда')
  }
  p.requests.add(d.request)
  if(p.requests.size>256)p.requests.delete(p.requests.values().next().value)
  return snapshot()
 }
}
module.exports={Rooms,seatTimeout,deal,validate,transition,legal}
