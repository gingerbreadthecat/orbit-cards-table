const {sql}=require('drizzle-orm')
const {deflateRawSync,inflateRawSync}=require('node:zlib')
const {Rooms,seatTimeout}=require('./rooms.cjs')

function encode(state,r){
 const data={closed:Object.fromEntries(state.closed)}
 if(!r)return data
 const players=r.players.map(p=>({key:p.key,online:p.online,seen:p.seen,requests:[...p.requests]}))
 const body=JSON.stringify({...r,players:r.players.map(({requests,seen,...rest})=>rest)})
 const packed=deflateRawSync(body,{level:1}).toString('base64')
 const deadline=r.state==='STARTING'?r.deadline:
  r.state==='FINISHED'?0:
  r.settings.timing==='on'&&players.every(p=>p.online)?r.game?.until:undefined
 const listing=r.settings.public?state.handle({action:'LIST'}).rooms.find(x=>x.code===r.code):undefined
 return {...data,packed,players,rev:r.rev,timeout:seatTimeout(r),deadline,listing}
}

function decode(row,key,request){
 const state=new Rooms()
 if(row.closed)state.closed.set(key,row.closed)
 if(row.packed){
  const r=JSON.parse(inflateRawSync(Buffer.from(row.packed,'base64')))
  state.rooms.set(r.code,r)
  for(const p of r.players){
   p.seen=row.seen[p.key]
   p.requests=new Set(row.duplicate&&key===p.key?[request]:[])
   state.members.set(p.key,{p,r})
  }
 }
 return state
}

function roomsStore(db,ns='live'){
 async function query(stmt){
  return (await db.execute(stmt)).rows
 }
 async function list(input){
  const seat=typeof input.seatKey==='string'?input.seatKey:null
  const ms=Date.now()
  const rows=await query(sql`select r.code,r.listing,
    bool_or(s.token=${seat} and not s.online) as resume,
    bool_or(s.seen+case when s.online then 9000 else s.timeout_ms end < ${ms})
     or (r.deadline>0 and r.deadline<=${ms}) as due
    from orbit_rooms r join orbit_seats s using(space,code)
    where r.space=${ns} and r.expires>now() and
     ((r.listing is not null and ${!input.seatOnly}) or r.code=(select code from orbit_seats where space=${ns} and token=${seat}))
    group by r.space,r.code`)
  const rooms=[]
  let resumeCode=null
  for(const row of rows){
   if(row.due){
    const fresh=await execute(input,row.code)
    rooms.push(...fresh.rooms)
    resumeCode??=fresh.resumeCode
   }else{
    if(row.listing)rooms.push(row.listing)
    if(row.resume)resumeCode=row.code
   }
  }
  return {rooms:input.seatOnly?[]:rooms,resumeCode}
 }
 async function execute(input,tickCode){
  if(input.action==='LIST'&&!tickCode)return list(input)
  const key=!tickCode&&typeof input.key==='string'?input.key:null
  const target=tickCode??(input.action==='JOIN'&&typeof input.code==='string'?input.code:null)
  const request=typeof input.request==='string'?input.request:null
  const known=input.action==='SYNC'&&input.compact===true&&input.resumeCode===undefined&&
   Number.isSafeInteger(input.rev)?input.rev:null
  for(let attempt=0;attempt<10;attempt++){
   if(attempt)await new Promise(resolve=>setTimeout(resolve,5+Math.random()*25))
   const ms=Date.now()
   const [{v}]=await query(sql`select orbit_read(${ns},${key},${target},${known},${request},${ms}) v`)
   if(v==='retry')continue
   if(v==='ok')return {unchanged:true,serverTime:Date.now(),rev:known}
   const row=JSON.parse(v)
   const state=decode(row,key,request)
   const old=state.rooms.values().next().value
   const before=old?.rev
   state.tick()
   const member=state.members.get(key)
   const seen=member?.p.seen
   let result
   if(input.action==='SYNC'&&!member&&!row.closed&&/^[a-f0-9]{64}$/.test(key)&&!state.closed.has(key)){
    result={left:true,reason:'Срок подключения истёк. Войдите в комнату заново.'}
   }else result=state.handle(input)
   if(row.closed)return result
   if(member&&input.action==='SYNC'&&member.p.seen-seen<2000)member.p.seen=seen
   const r=state.rooms.values().next().value
   if(!old&&!r)return result
   if(r&&before===r.rev&&seen===member?.p.seen&&!member?.p.requests.size)return result
   if(row.duplicate&&member)member.p.requests.clear()
   const data=encode(state,r)
   const [{ok}]=await query(sql`select orbit_save(${ns},${old?.code??r.code},${row.version??null},
      ${JSON.stringify(data)}::jsonb,${Date.now()}) ok`)
   if(ok)return result
  }
  throw Error('Room contention')
 }
 return input=>execute(input)
}
module.exports={roomsStore,encode}
