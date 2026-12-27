const {run}=require('../shared.cjs')
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 if(process.env.ROOM_STORAGE==='paused')return res.status(503).json({error:'Временная ошибка подключения'})
 if(req.method!=='POST')return res.status(405).end()
 const data=req.body
 if(!req.headers['content-type']?.match(/^application\/json(?:;|$)/i)||!data||typeof data.action!=='string'||Buffer.byteLength(JSON.stringify(data))>32768)
  return res.status(400).json({error:'Некорректный запрос'})
 try{
  res.json(await run(data))
 }catch(e){
  if(e.name==='RoomError'){
   console.warn('Room rejected',/^[A-Z_]{1,16}$/.test(data.action)?data.action:'unknown',e.message)
   return res.status(400).json({error:e.message})
  }
  console.error('Room storage unavailable',e.name)
  res.status(503).json({error:'Временная ошибка подключения'})
 }
}
