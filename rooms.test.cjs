const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')
const {Rooms,transition}=require('./rooms.cjs')
const server=require('./server.cjs')
function fixture(factory){
 const service=new Rooms(factory)
 // Scripted move scenarios use seat zero as their starting point.
 if(!factory){
  const deal=service.factory
  service.factory=r=>({...deal({...r,players:[...r.players]}),turn:0})
 }
 const keys=Array.from({length:5},()=>randomBytes(32).toString('hex'))
 const send=(i,action,extra={})=>service.handle({action,key:keys[i],name:'P'+i,request:randomBytes(16).toString('hex'),rev:r?.rev,settingsVersion:r?.settingsVersion||0,...extra})
 let r
 const first=send(0,'CREATE')
 r=service.rooms.get(first.code)
 const join=i=>send(i,'JOIN',{code:r.code})
 const ready=i=>send(i,'READY',{ready:true})
 const start=()=>{join(1);ready(0);ready(1);return send(0,'START')}
 const loaded=i=>send(i,'LOADED',{session:r.game.id})
 return {service,r,keys,send,join,ready,start,loaded,first}
}
test('01 create and retry',()=>{
 const {send,first}=fixture()
 assert.equal(first.state,'WAITING')
 assert.equal(send(0,'CREATE').id,first.id)
 assert.match(first.code,/^[A-F0-9]{6}$/)
})
test('02 join',()=>assert.equal(fixture().join(1).players.length,2))
test('new portrait atlas on join and profile changes',()=>{
 const {send,r}=fixture()
 send(1,'JOIN',{code:r.code,avatar:102})
 assert.equal(r.players[1].avatar,102)
 send(1,'PROFILE',{avatar:83})
 assert.equal(r.players[1].avatar,83)
 assert.throws(()=>send(1,'PROFILE',{avatar:103}),/аватарку/)
})
test('03 missing and invalid code',()=>{
 const {send,r}=fixture()
 for(const code of ['xyz',r.code==='ABC000'?'000000':'ABC000'])assert.throws(()=>send(1,'JOIN',{code}))
})
test('04 full',()=>{
 const {join}=fixture()
 join(1);join(2);join(3)
 assert.throws(()=>join(4),/места/)
})
test('05 duplicate',()=>{
 const {join}=fixture()
 assert.equal(join(1).me,join(1).me)
 assert.equal(join(1).players.length,2)
})
test('06 ready and settings',()=>{
 const {r,send,join,ready}=fixture()
 join(1);ready(1)
 assert.equal(r.players[1].ready,true)
 assert.throws(()=>send(1,'SETTINGS',{settings:r.settings}))
 assert.throws(()=>send(0,'SETTINGS',{settings:{...r.settings,max:1}}))
 send(0,'SETTINGS',{settings:{...r.settings,public:true}})
 assert.equal(send(1,'SYNC').players[1].ready,false)
 assert.equal(send(1,'LIST').rooms.length,1)
})
test('07 start permission',()=>{
 const {join,send}=fixture();join(1)
 assert.throws(()=>send(1,'START'),/ведущий/)
})
test('08 minimum',()=>assert.throws(()=>fixture().send(0,'START'),/Недостаточно/))
test('09 not ready',()=>{
 const {join,send}=fixture();join(1)
 assert.throws(()=>send(0,'START'),/готовы/)
})
test('10 start, hidden hands, move and replay',()=>{
 const {send,start,loaded,r}=fixture()
 start();assert.equal(loaded(0).state,'STARTING')
 const b=loaded(1),a=send(0,'SYNC')
 assert.equal(b.state,'IN_PROGRESS')
 assert.equal(a.game.start,b.game.start)
 assert.equal(a.game.id,b.game.id)
 assert.deepEqual(a.game.top,b.game.top)
 assert.equal(a.game.hands,undefined)
 assert.equal(r.game.deck.length,require('./dist/orbit.js').deck().length-2*8-1)
 assert.equal([...r.game.deck,...r.game.hands.flat()].filter(c=>c.v==='swap').length,2)
 const move={draw:true,move:0,session:a.game.id,request:'a'.repeat(32)}
 assert.throws(()=>send(1,'MOVE',move))
 send(0,'MOVE',move);send(0,'MOVE',move)
 assert.equal(r.game.hands[0].length,9)
 assert.equal(send(1,'SYNC').game.turn,1)
})
test('11 duplicate start and membership lock',()=>{
 const {start,send,loaded,ready,join}=fixture();start()
 assert.throws(()=>send(0,'START'));assert.throws(()=>ready(1))
 assert.throws(()=>join(2));loaded(0);loaded(1)
 assert.throws(()=>send(0,'START'))
})
test('12 disconnect during preparation',()=>{
 const {service,r,start}=fixture();start()
 r.players[0].seen-=11000
 service.tick()
 assert.equal(r.state,'WAITING')
 assert.equal(r.players[0].online,false)
})
test('13 reconnect preserves identity',()=>{
 const {service,r,join,send}=fixture();const p=join(1)
 r.players[1].seen-=12000;service.tick()
 assert.equal(send(1,'SYNC').me,p.me)
 assert.ok(r.players[1].online)
})
test('14 host leaves',()=>{
 const {join,send,r}=fixture();join(1);send(0,'LEAVE')
 assert.equal(r.players.length,1)
 assert.equal(send(1,'SYNC').players[0].host,true)
})
test('15 ownership on timeout',()=>{
 const {join,service,r}=fixture();const p=join(1)
 r.players[0].seen-=47000;service.tick()
 assert.equal(r.players[0].id,p.me)
})
test('16 close and cleanup',()=>{
 const {send,r,service}=fixture();send(0,'LEAVE')
 assert.equal(r.state,'CLOSED');assert.equal(service.rooms.size,0)
 assert.throws(()=>transition(r,'WAITING'))
})
test('17 HTTP concurrent start, loading and sync',async t=>{
 const app=server()
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
 t.after(()=>app.close())
 const keys=[0,1].map(()=>randomBytes(32).toString('hex'))
 async function call(i,action,extra={}){
  const res=await fetch('http://127.0.0.1:'+app.address().port+'/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Test'+i,key:keys[i],action,request:randomBytes(16).toString('hex'),...extra})})
  return res.json()
 }
 const {code}=await call(0,'CREATE')
 await call(1,'JOIN',{code})
 await Promise.all(keys.map((_,i)=>call(i,'READY',{ready:true,settingsVersion:0})))
 const {rev}=await call(0,'SYNC')
 const results=await Promise.all([call(0,'START',{rev}),call(0,'START',{rev})])
 assert.equal(results.filter(r=>r.error).length,1)
 const session=results.find(r=>r.game).game.id
 await Promise.all(keys.map((_,i)=>call(i,'LOADED',{session})))
 const [a,b]=await Promise.all([call(0,'SYNC'),call(1,'SYNC')])
 assert.equal(a.state,'IN_PROGRESS')
 assert.equal(a.game.start,b.game.start)
 assert.equal(a.rev,b.rev)
 assert.deepEqual(a.players,b.players)
 assert.deepEqual(a.game.counts,b.game.counts)
})
test('18 session creation fails',()=>{
 const result=fixture(()=>{throw Error()}).start()
 assert.equal(result.event,'GAME_START_FAILED')
 assert.equal(result.state,'WAITING')
})
test('19 loading timeout',()=>{
 const {r,start,service}=fixture();start();r.deadline=0;service.tick()
 assert.equal(r.state,'WAITING');assert.equal(r.game,null)
})
test('20 kick and resource error',()=>{
 const {r,join,send,ready}=fixture();const p=join(1)
 send(0,'KICK',{player:p.me})
 assert.ok(send(1,'SYNC').left)
 join(2);ready(0);ready(2);send(0,'START')
 send(2,'FAILED',{session:r.game.id})
 assert.equal(r.state,'WAITING')
})
test('21 four players complete match and rematch',()=>{
 const {send,join,ready,r,loaded}=fixture()
 for(let i=1;i<4;i++)join(i)
 for(let i=0;i<4;i++)ready(i)
 const session=send(0,'START').game.id
 for(let i=0;i<4;i++)loaded(i)
 for(let i=0;i<1000&&r.state==='IN_PROGRESS';i++){
  const g=send(r.game.turn,'SYNC').game
  const index=g.hand.findIndex(c=>c.legal)
  send(g.turn,'MOVE',{session,move:g.move,index,target:(g.turn+1)%4,color:i%4,draw:index<0})
  assert.equal(r.game.deck.length+r.game.pile.length+r.game.hands.reduce((s,h)=>s+h.length,0),129)
 }
 assert.equal(r.state,'FINISHED')
 send(0,'RESET')
 for(let i=0;i<4;i++)ready(i)
 assert.notEqual(send(0,'START').game.id,session)
})
test('22 lost connection pauses and resumes current match',()=>{
 const {service,r,start,send,loaded}=fixture()
 start();loaded(0);loaded(1)
 const d={session:r.game.id,move:0,draw:true}
 r.players[1].seen-=12000;service.tick()
 assert.throws(()=>send(0,'MOVE',d),/переподключения/)
 send(1,'SYNC');send(0,'MOVE',d)
 assert.equal(r.game.move,1)
})
test('23 private room, stale edits, classic mode and 5-card hands',()=>{
 const {send,ready,join,r}=fixture()
 assert.deepEqual(send(0,'LIST').rooms,[])
 const settings={...r.settings,mode:'classic',cards:8}
 const rev=r.rev
 join(1)
 assert.throws(()=>send(0,'SETTINGS',{settings,rev}))
 send(0,'SETTINGS',{settings})
 ready(0);ready(1)
 assert.deepEqual(send(0,'START').game.counts,[8,8])
})

const card=(v='5',c=2)=>({v,c})
function scenario(hands,color=0,dir=1){
 const {send,join,ready,r,loaded}=fixture()
 hands.slice(1).forEach((_,i)=>join(i+1))
 hands.forEach((_,i)=>ready(i))
 const session=send(0,'START').game.id
 hands.forEach((_,i)=>loaded(i))
 const g=r.game
 Object.assign(g,{hands,color,dir,pile:[card('1',color)]})
 return {g,send,play:()=>send(g.turn,'MOVE',{session,move:g.move,index:0,color:2}),sync:i=>send(i,'SYNC').game}
}
test('Phantom never draws for its sender, even on their last card',()=>{
 for(const size of [0,1,2,4]){
  const h=[[card('ufo',1),...Array.from({length:size},()=>card())],[card(),card()]]
  const {g,play}=scenario(h,1)
  const result=play()
  assert.deepEqual(h.map(a=>a.length),[size,4])
  assert.deepEqual(g.phantom,{target:1,count:2})
  assert.equal(result.state,size===0?'FINISHED':'IN_PROGRESS')
 }
})
test('Phantom chooses the smallest opposing hand, breaking ties in play order',()=>{
 for(const dir of [1,-1]){
  for(let player=0;player<4;player++){
   const next=(player+dir+4)%4
   const opposite=(player+2)%4
   const last=(player-dir+4)%4
   for(const tie of [false,true]){
    const h=Array.from({length:4},()=>[card(),card()])
    h[player]=[card('ufo',1),card()]
    h[next].push(card())
    if(!tie)h[opposite].push(card())
    const {g,play,sync}=scenario(h,1,dir)
    g.turn=player
    const target=tie?opposite:last
    const expected=h.map(a=>a.length)
    expected[player]--
    expected[target]+=2
    play()
    assert.deepEqual(g.hands.map(a=>a.length),expected)
    assert.deepEqual(sync(target).phantom,{target,count:2})
    assert.equal(g.turn,next)
    assert.equal(g.debt,0)
   }
  }
 }
})
test('comet ignores shields, protects red symbols and sender',()=>{
 const h=[[card('comet',0),card()],[card('shield',4)],[card('⇄',0)],[card('+4',4)]]
 scenario(h).play()
 assert.deepEqual(h.map(a=>a.length),[1,3,1,3])
})
test('eye private until discarded',()=>{
 const {play,sync}=scenario([[card('eye',4),card()],[card()],[card()]])
 play()
 assert.deepEqual(sync(0).revealed,[[],[card()],[card()]])
 assert.deepEqual(sync(2).revealed,[[],[],[]])
 assert.ok(!JSON.stringify(sync(1)).includes('viewers'))
 play()
 assert.deepEqual(sync(0).revealed[1],[])
})
test('stack 10 reflected to last attacker then countershield forces automatic draw',()=>{
 const plus=()=>card('+2',0),shield=()=>card('shield',4)
 const {play,g}=scenario([[plus(),shield(),card()],[plus(),shield(),card()],[card('+4',4),card()],[plus(),shield(),card()]])
 for(let i=0;i<4;i++)play()
 assert.equal(g.debt,10)
 play()
 assert.equal(g.turn,3)
 play()
 assert.equal(g.hands[0].length,11)
 assert.equal(g.debt,0)
 assert.equal(g.turn,1)
})
test('automatic draw when no counter',()=>{
 for(const n of [2,4]){
  const {play,g}=scenario([[card('+'+n,n===4?4:0),card()],[card('eye',4),card('⇄',0)]])
  play()
  assert.equal(g.hands[1].length,2+n)
  assert.equal(g.turn,0)
 }
})

test('legacy rooms start with eight cards without recreating the lobby',()=>{
 for(const cards of [5,7]){
  const {start,r}=fixture()
  r.settings.cards=cards
  const result=start()
  assert.deepEqual(result.game.counts,[8,8])
  assert.equal(result.settings.cards,8)
 }
})

test('UFO draw preserves next turn and allows immediate play',()=>{
 for(const dir of [1,-1]){
  const next=dir===1?1:2
  const {g,play}=scenario([[card('ufo',1),card(),card()],[card('3',1)],[card('4',1)]],1,dir)
  play()
  assert.equal(g.hands[next].length,3)
  assert.equal(g.turn,next)
  assert.equal(g.debt,0)
  play()
  assert.equal(g.hands[next].length,2)
  assert.equal(g.move,2)
 }
})

test('same room automatically deals once during the blast',()=>{
 const f=fixture()
 f.start();f.loaded(0);f.loaded(1)
 const {r,send}=f
 const finished=r.game.id,code=r.code
 r.game.hands[0]=[card('1',r.game.color)]
 send(0,'MOVE',{session:finished,index:0,move:0})
 assert.equal(send(0,'SYNC',{finished}).state,'IN_PROGRESS')
 const next=send(1,'SYNC',{finished})
 assert.equal(next.state,'IN_PROGRESS')
 assert.equal(next.code,code)
 assert.notEqual(next.game.id,finished)
 assert.deepEqual(next.game.counts,[8,8])
 assert.equal(send(0,'SYNC',{finished}).game.id,next.game.id)
})

test('winner can rename one opponent for one round only',()=>{
 const {r,start,loaded,send}=fixture()
 start();loaded(0);loaded(1)
 function finish(){
  const finished=r.game.id
  r.game.hands[0]=[card('1',r.game.color)]
  send(0,'MOVE',{session:finished,index:0,move:0})
  return send(0,'SYNC',{finished})
 }
 const next=finish()
 const data={session:next.game.id,player:r.players[1].id,name:'Марс'}
 assert.throws(()=>send(1,'RENAME',{...data,player:r.players[0].id}))
 assert.throws(()=>send(0,'RENAME',{...data,player:r.players[0].id}))
 assert.throws(()=>send(0,'RENAME',{...data,name:'P0'}))
 send(0,'RENAME',data)
 assert.equal(send(1,'SYNC').players[1].name,'Марс')
 assert.throws(()=>send(0,'RENAME',{...data,name:'Юпитер'}))
 assert.equal(finish().players[1].name,'P1')
 assert.throws(()=>send(0,'RENAME',data))
})

test('timed table draws once on timeout and advances the turn',()=>{
 const {service,r,send,start,loaded}=fixture()
 send(0,'SETTINGS',{settings:{...r.settings,timing:'on',view:'2d'}})
 start();loaded(0);loaded(1)
 assert.equal(r.settings.view,'2d')
 assert.ok(r.game.until>r.game.start)
 r.game.until=Date.now()-1
 service.tick();service.tick()
 assert.equal(r.game.move,1)
 assert.equal(r.game.turn,1)
 assert.equal(r.game.hands[0].length,9)
})

test('random opening seat is shared by all clients',()=>{
 const {service,r,start,loaded,send}=fixture()
 service.factory=new Rooms().factory
 start();loaded(0);loaded(1)
 const first=r.game.turn
 assert.ok([0,1].includes(first))
 for(const seat of [0,1])assert.equal(send(seat,'SYNC').game.turn,first)
 assert.throws(()=>send(1-first,'MOVE',{session:r.game.id,move:0,draw:true}))
 send(first,'MOVE',{session:r.game.id,move:0,draw:true})
 assert.equal(r.game.turn,1-first)
})

test('blind swap and target validation',()=>{
 const {g,send,sync}=scenario([[card('swap',4),card('6')],[card('3')],[card('1'),card('2')]])
 const move={session:g.id,index:0,color:3,move:0}
 for(const target of [0,-1,3,undefined])assert.throws(()=>send(0,'MOVE',{...move,target}))
 send(0,'MOVE',{...move,target:2})
 assert.deepEqual(sync(0).hand.map(c=>c.v),['1','2'])
 assert.deepEqual(sync(2).hand.map(c=>c.v),['6'])
 assert.equal(sync(1).swap,2)
 assert.equal(g.turn,1)
})
test('new deal without animation acknowledgement',()=>{
 const {g,send}=scenario([[card('swap',4)],[card()]])
 send(0,'MOVE',{session:g.id,index:0,color:2,move:0})
 g.restartAt=Date.now()-1
 const next=send(1,'SYNC')
 assert.notEqual(next.game.id,g.id)
 assert.deepEqual(next.game.counts,[8,8])
})

test('full public lobby remains listed during play and only the same seat can return',()=>{
 const {r,send,join,ready,loaded,service}=fixture()
 send(0,'SETTINGS',{settings:{...r.settings,max:2,public:true}})
 const guest=join(1)
 assert.equal(send(2,'LIST').rooms[0].state,'WAITING')
 ready(0);ready(1);send(0,'START');loaded(0);loaded(1)
 const before=send(1,'SYNC')
 r.players[1].seen-=120000;service.tick()
 const list=send(2,'LIST').rooms
 assert.deepEqual(list,[{code:r.code,name:'P0',n:2,max:2,state:'IN_PROGRESS'}])
 assert.throws(()=>send(2,'JOIN',{name:'P1',code:r.code}))
 const after=send(1,'SYNC')
 assert.equal(after.me,guest.me)
 assert.equal(after.game.id,before.game.id)
 assert.deepEqual(after.game.hand,before.game.hand)
 assert.ok(after.players.every(p=>p.online))
})

test('Jesus redistributes even when played last, clears sight and draws only the shortfall',()=>{
 for(const n of [2,3,4]){
  for(let extra=0;extra<n;extra++){
   const h=Array.from({length:n},()=>[card(),card()])
   h[0]=[card('jesus',4)]
   for(let i=0;i<extra;i++)h[1].push(card())
   h[1][0].viewers=[0]
   const {g,play,sync}=scenario(h)
   const total=2*(n-1)+extra, size=Math.ceil(total/n), before=g.deck.length
   play()
   const state=sync(0)
   assert.equal(state.redealt,true)
   assert.deepEqual(state.counts,Array(n).fill(size))
   assert.equal(g.deck.length,before-(n*size-total))
   assert.ok(state.revealed.every(h=>!h.length))
   assert.equal(state.top.v,'jesus')
   assert.equal(g.turn,1)
  }
 }
})
test('Chaos single copy and empty draw pile',()=>{
 const rules=require('./dist/orbit.js')
 assert.deepEqual(rules.extras().filter(c=>c.v==='jesus').map(c=>c.c),[3])
 const {g,play}=scenario([[card('jesus',3),card()],[card(),card()]],3)
 g.deck=[]
 play()
 assert.deepEqual(g.hands.map(h=>h.length),[2,2])
 assert.equal(g.pile.length,1)
})

test('snap halves each remaining hand and protects single cards',()=>{
 const rules=require('./dist/orbit.js')
 assert.deepEqual(rules.extras().filter(c=>c.v==='snap').map(c=>c.c),[2,2])
 const h=[4,5,1,2].map(n=>Array.from({length:n},()=>card()))
 h[0].unshift(card('snap',2))
 const {g,play,sync}=scenario(h,2)
 play()
 assert.deepEqual(g.hands.map(h=>h.length),[2,3,1,1])
 assert.equal(g.pile.at(-1).v,'snap')
 assert.equal(g.pile.length,7)
 assert.deepEqual(sync(2).snapped,[])
 assert.equal(sync(0).snapped.length,2)
})

test('no video cards in the deck',()=>assert.ok(!require('./dist/orbit.js').extras().some(c=>c.v==='tiktok')))

test('only the disconnected seat can resume its own lobby',()=>{
 const {service,r,keys,send,join}=fixture()
 send(0,'SETTINGS',{settings:{...r.settings,public:true}})
 const guest=join(1)
 const list=i=>send(2,'LIST',{seatKey:keys[i]}).resumeCode
 assert.equal(list(1),null)
 r.players[1].seen-=11000
 service.tick()
 assert.equal(list(2),null)
 assert.equal(list(0),null)
 assert.equal(list(1),r.code)
 assert.throws(()=>send(2,'SYNC',{resumeCode:r.code}))
 assert.throws(()=>send(1,'SYNC',{resumeCode:'000000'}))
 assert.equal(send(1,'SYNC',{resumeCode:r.code}).me,guest.me)
 assert.equal(list(1),null)
 send(1,'LEAVE')
 assert.equal(list(1),null)
})

test('shared circular order changes on rematch without changing host or hands',()=>{
 const {service,r,send,join,ready,loaded}=fixture()
 service.factory=new Rooms().factory
 for(let i=1;i<4;i++)join(i)
 for(let i=0;i<4;i++)ready(i)
 send(0,'START')
 for(let i=0;i<4;i++)loaded(i)
 const before=r.players.map(p=>p.id)
 const session=r.game.id
 r.game.turn=0
 r.game.hands[0]=[card('5',r.game.color)]
 send(0,'MOVE',{session,index:0,move:0})
 const next=send(0,'SYNC',{finished:session})
 assert.equal(next.players[0].id,before[0])
 assert.notDeepEqual(next.players.map(p=>p.id),before)
 for(let i=0;i<4;i++){
  const view=send(i,'SYNC')
  assert.deepEqual(view.players,next.players)
  const seat=view.players.findIndex(p=>p.id===view.me)
  assert.deepEqual(view.game.hand.map(c=>c.v),r.game.hands[seat].map(c=>c.v))
 }
})

test('timed multiplayer pauses once and resumes with the balance after the last reconnect',()=>{
 const {service,r,send,join,ready,loaded}=fixture()
 send(0,'SETTINGS',{settings:{...r.settings,timing:'on'}})
 join(1);join(2)
 for(let i=0;i<3;i++)ready(i)
 send(0,'START');loaded(0);loaded(1);loaded(2)
 const now=Date.now()
 r.game.until=now+17000
 r.players[1].seen=r.players[2].seen=now-11000
 service.tick(now)
 assert.equal(send(0,'SYNC').game.pausedMs,17000)
 service.tick(now+3000)
 assert.equal(send(1,'SYNC').game.pausedMs,17000)
 assert.equal(r.game.until,now+17000)
 assert.throws(()=>send(0,'MOVE',{session:r.game.id,move:0,draw:true}),/переподключения/)
 const resumed=send(2,'SYNC')
 assert.equal(resumed.game.pausedMs,undefined)
 assert.equal(resumed.game.until,r.players[2].seen+17000)
 const before=send(0,'SYNC')
 assert.equal(before.game.until,resumed.game.until)
 assert.equal(before.game.move,0)
 assert.ok(before.serverTime>=now)
})

test('online draw availability follows the discard pile across reloads',()=>{
 const {r,start,loaded,send}=fixture()
 start();loaded(0);loaded(1)
 const g=r.game
 g.deck=[]
 g.hands[0]=[card('1',g.color)]
 assert.equal(send(0,'SYNC').game.refill,false)
 const discarded=card('3',2)
 g.pile.unshift(discarded)
 assert.equal(send(0,'SYNC').game.refill,true)
 const after=send(0,'MOVE',{session:g.id,move:g.move,draw:true}).game
 assert.equal(after.refill,false)
 assert.equal(after.deck,0)
 assert.equal(after.counts[0],2)
 assert.equal(g.hands[0].at(-1),discarded)
})

test('private four-seat table resumes only the disconnected host and keeps the turn',()=>{
 const {service,r,keys,send,join,ready,loaded}=fixture()
 for(let i=1;i<4;i++)join(i)
 for(let i=0;i<4;i++)ready(i)
 send(0,'START')
 for(let i=0;i<4;i++)loaded(i)
 const before=send(0,'SYNC')
 const now=Date.now()
 r.players[0].seen=now-12000
 service.tick(now)
 const lobby=send(4,'LIST',{seatKey:keys[0]})
 assert.equal(lobby.resumeCode,r.code)
 assert.deepEqual(lobby.rooms,[])
 assert.equal(send(4,'LIST',{seatKey:keys[4]}).resumeCode,null)
 const paused=send(2,'SYNC')
 assert.equal(paused.players[0].reconnectUntil,now-12000+300000)
 assert.ok(paused.players[0].host&&!paused.players[0].online)
 assert.equal(paused.players[1].reconnectUntil,undefined)
 const after=send(0,'SYNC',{resumeCode:r.code})
 assert.equal(after.me,before.me)
 assert.deepEqual(after.game,before.game)
 assert.deepEqual(after.players,before.players)
 assert.throws(()=>send(0,'SYNC',{resumeCode:r.code}),/недоступно/)
})

test('expired host hands control to a connected player even after a delayed tick',()=>{
 const {service,r,send,join,ready,loaded}=fixture()
 for(let i=1;i<4;i++)join(i)
 for(let i=0;i<4;i++)ready(i)
 send(0,'START')
 for(let i=0;i<4;i++)loaded(i)
 const now=Date.now()
 r.players[0].seen=now-300001
 r.players[1].seen=now-11000
 service.tick(now)
 const next=send(2,'SYNC')
 assert.equal(next.state,'IN_PROGRESS')
 assert.equal(next.players.length,3)
 assert.equal(next.players[0].id,next.me)
 assert.ok(next.players[0].online&&next.players[0].host)
 assert.match(next.note,/не вернулся/)
 assert.match(send(0,'SYNC').reason,/истекло/)
 assert.throws(()=>send(2,'RESET'))
 assert.ok(send(1,'SYNC').players.every(p=>p.online))
 assert.equal(join(0).left,true)
 assert.equal(send(1,'MOVE',{draw:true,session:r.game.id,move:r.game.move}).state,'IN_PROGRESS')
})

function fourSeats(){
 const f=fixture()
 f.send(0,'SETTINGS',{settings:{...f.r.settings,timing:'on'}})
 for(let i=1;i<4;i++)f.join(i)
 for(let i=0;i<4;i++)f.ready(i)
 f.send(0,'START')
 for(let i=0;i<4;i++)f.loaded(i)
 return f
}

test('removing a seat preserves hands, circular direction, top, private sight and turn',()=>{
 for(const dir of [-1,1])for(const out of [0,1,2,3]){
  const {send,r}=fourSeats()
  const g=r.game
  g.dir=dir;g.turn=2;g.debt=4;g.locks=[1,3]
  g.hands[0][0].viewers=[1,2,3]
  g.hands[3][0].viewers=[0,1]
  const before=send(2,'SYNC')
  const hands=new Map(r.players.map((p,i)=>[p.id,g.hands[i]]))
  const indices=[0,1,2,3].filter(i=>i!==out)
  const actor=out===2?2+dir:2
  const oldDeck=g.deck.length,oldTime=g.until
  send(out,'LEAVE')
  const after=send(actor,'SYNC')
  assert.equal(after.state,'IN_PROGRESS')
  assert.equal(after.game.id,before.game.id)
  assert.equal(after.game.move,1)
  assert.equal(after.game.dir,dir)
  assert.equal(after.game.debt,out===2?0:4)
  assert.equal(after.players[g.turn].id,after.me)
  assert.deepEqual(after.game.top,before.game.top)
  assert.equal(g.deck.length,oldDeck+8)
  assert.ok(g.deck.every(c=>!c.viewers))
  if(out!==2)assert.equal(g.until,oldTime)
  assert.deepEqual(g.locks,[1,3].filter(i=>i!==out&&i!==actor).map(i=>indices.indexOf(i)))
  for(const [i,p] of r.players.entries()){
   assert.equal(hands.get(p.id),g.hands[i])
   const sight=send(indices[i],'SYNC').game.revealed
   if(out!==0)assert.equal(sight[indices.indexOf(0)].length,indices[i]===0?0:1)
   if(out!==3)assert.equal(sight[indices.indexOf(3)].length,indices[i]<2?1:0)
  }
  assert.throws(()=>send(actor,'MOVE',{draw:true,session:g.id,move:0}),/устарел/)
  assert.equal(send(actor,'MOVE',{draw:true,session:g.id,move:g.move}).game.move,2)
 }
})

test('temporary menu return is private, stale polls cannot reclaim it and leaving releases it',()=>{
 const {r,send,keys}=fourSeats()
 const before=send(1,'SYNC')
 const data={session:r.game.id}
 assert.ok(send(1,'AWAY',data).away)
 assert.ok(send(1,'SYNC').away)
 assert.ok(r.game.pausedMs>0)
 assert.equal(send(4,'LIST',{seatKey:keys[1]}).resumeCode,r.code)
 assert.equal(send(4,'LIST',{seatKey:keys[2]}).resumeCode,null)
 assert.throws(()=>send(4,'SYNC',{resumeCode:r.code}))
 assert.throws(()=>send(4,'JOIN',{name:before.players[1].name,code:r.code}))
 assert.throws(()=>send(2,'SYNC',{resumeCode:r.code}))
 const restored=send(1,'SYNC',{resumeCode:r.code})
 assert.equal(restored.me,before.me)
 assert.deepEqual(restored.game.hand,before.game.hand)
 assert.equal(restored.game.pausedMs,undefined)
 send(1,'LEAVE')
 assert.equal(send(4,'LIST',{seatKey:keys[1]}).resumeCode,null)
 assert.ok(send(1,'SYNC',{resumeCode:r.code}).left)
 assert.throws(()=>send(4,'JOIN',{code:r.code}))
})

test('expiry resumes the frozen clock, two keep playing, one remains in lobby',()=>{
 const {r,service,send}=fourSeats()
 const g=r.game
 g.until=Date.now()+24000
 send(3,'AWAY',{session:g.id})
 const budget=g.pausedMs
 const now=Date.now()
 r.players[3].seen=now-300001
 service.tick(now)
 assert.equal(g.until,now+budget)
 assert.equal(g.pausedMs,undefined)
 assert.equal(g.turn,0)
 send(0,'LEAVE')
 const duo=send(1,'SYNC')
 assert.equal(duo.state,'IN_PROGRESS')
 assert.equal(duo.game.id,g.id)
 assert.equal(duo.game.counts.length,2)
 assert.equal(duo.players[0].id,duo.me)
 send(1,'MOVE',{session:g.id,move:g.move,draw:true})
 send(1,'LEAVE')
 const last=send(2,'SYNC')
 assert.equal(last.state,'FINISHED')
 assert.equal(last.game,null)
 assert.equal(last.players.length,1)
 assert.equal(send(2,'RESET').state,'WAITING')
})

test('leaving during the victory screen still deals the next game to survivors',()=>{
 const {r,send}=fourSeats()
 const g=r.game
 g.hands[0]=[card('1',g.color)]
 send(0,'MOVE',{session:g.id,move:0,index:0})
 send(1,'LEAVE');send(3,'LEAVE')
 const next=send(0,'SYNC',{finished:g.id})
 assert.equal(next.state,'IN_PROGRESS')
 assert.notEqual(next.game.id,g.id)
 assert.deepEqual(next.game.counts,[8,8])
 assert.equal(next.game.canRename,true)
})

test('host and guest losing connectivity together can rejoin in either order',()=>{
 for(const [first,last] of [[0,2],[2,0]]){
  const {service,r,send,keys}=fourSeats()
  const g=r.game
  g.turn=first
  const original=keys.slice(0,4).map((_,i)=>send(i,'SYNC'))
  const now=Date.now()
  g.until=now+12000
  r.players[0].seen=now-11000
  r.players[2].seen=now-10300
  service.tick(now)
  assert.deepEqual(r.players.map(p=>p.online),[false,true,false,true])
  const paused=send(first,'SYNC',{resumeCode:r.code})
  assert.equal(paused.players[last].online,false)
  assert.equal(paused.players[0].host,true)
  assert.equal(paused.game.pausedMs,12000)
  assert.throws(()=>send(first,'MOVE',{session:g.id,move:g.move,draw:true}),/переподключения/)
  const later=now+48000
  for(const p of r.players)if(p.online)p.seen=later
  service.tick(later)
  assert.equal(g.pausedMs,12000)
  assert.equal(g.move,0)
  const resumed=send(last,'SYNC',{resumeCode:r.code})
  assert.ok(resumed.players.every(p=>p.online))
  assert.equal(resumed.game.pausedMs,undefined)
  assert.equal(resumed.game.until,r.players[last].seen+12000)
  for(const [i,before] of original.entries()){
   const after=send(i,'SYNC')
   assert.deepEqual(after.players,before.players)
   assert.deepEqual(after.game,{...before.game,until:resumed.game.until})
  }
  assert.equal(send(first,'MOVE',{session:g.id,move:0,draw:true}).game.move,1)
 }
})
