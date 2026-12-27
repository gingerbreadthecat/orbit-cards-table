const orbitRules={
 deck(){
  const values=['1','2','3','4','5','6','7','8','9','⊘','⇄']
  return [0,1,2,3].flatMap(c=>['0',...values,...values,'+2','+2'].map(v=>({c,v}))
   .concat([{c:4,v:'+4'},{c:4,v:'✦'}])).concat(this.extras())
 },
 legal(card,color,top,debt,stack){
  if(debt>0)return this.counter(debt,top,card.v,stack)
  return card.c===4||card.c===color||card.v===top
 },
 extras(){
  return [[1,'ufo',4],[0,'comet',4],[4,'eye',4],[4,'shield',4],[4,'swap',2],[3,'jesus',1],[2,'snap',2]].flatMap(([c,v,n])=>Array.from({length:n},()=>({c,v})))
 },
 snap(hands,pile,pick){
  return hands.map(hand=>{
   const indices=hand.map((_,i)=>i)
   const removed=[]
   for(let n=Math.floor(hand.length/2);n>0;n--){
    const i=pick(hand.length)
    removed.push(indices.splice(i,1)[0])
    const [card]=hand.splice(i,1)
    delete card.viewers
    pile.unshift(card)
   }
   return removed
  })
 },
 redeal(hands,deck,pile,shuffle){
  const pool=hands.flat()
  const n=hands.length
  while(pool.length%n){
   if(!deck.length)deck.push(...shuffle(pile.splice(0,pile.length-1)))
   if(!deck.length)break
   pool.push(deck.pop())
  }
  for(const card of pool)delete card.viewers
  shuffle(pool)
  // If every available card is in play, return the indivisible remainder.
  deck.push(...pool.splice(pool.length-pool.length%n))
  const size=pool.length/n
  for(const hand of hands)hand.splice(0,hand.length,...pool.splice(0,size))
 },
 swap(hands,a,b){
  for(const i of [a,b])for(const card of hands[i])delete card.viewers
  ;[hands[a],hands[b]]=[hands[b],hands[a]]
 },
 targets(hands,player,dir,value){
  const n=hands.length
  const others=Array.from({length:n-1},(_,i)=>(player+dir*(i+1)+n)%n)
  if(value==='comet')return others.filter(i=>!hands[i].some(c=>c.c===0))
  if(value!=='ufo'||!others.length)return []
  // Opponents are in turn order, so keep the first one on ties.
  const target=others.reduce((best,i)=>hands[i].length<hands[best].length?i:best)
  return [target]
 },
 reveal(hands,player,pick){
  hands.forEach((h,i)=>{
   if(i===player||!h.length)return
   const c=h[pick(h.length)]
   c.viewers??=[]
   if(!c.viewers.includes(player))c.viewers.push(player)
  })
 },
 visible(hand,i){return hand.filter(c=>c?.viewers?.includes(i)).map(({c,v})=>({c,v}))},
 counter(debt,top,v,stack){
  return v==='shield'||(stack&&top!=='shield'&&['+2','+4'].includes(v))
 }
}
if(typeof module!=='undefined')module.exports=orbitRules
