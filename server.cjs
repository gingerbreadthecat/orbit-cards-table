const http=require('node:http')
const fs=require('node:fs')
const path=require('node:path')
const {Rooms}=require('./rooms.cjs')
const types={mp4:'video/mp4',jpg:'image/jpeg',webp:'image/webp',html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',png:'image/png',svg:'image/svg+xml',mp3:'audio/mpeg',wav:'audio/wav',ttf:'font/ttf',otf:'font/otf',woff:'font/woff',woff2:'font/woff2'}
function server(rooms=new Rooms()){
 const app=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.method==='POST'&&req.url==='/room'){
   res.setHeader('Content-Type','application/json; charset=utf-8')
   try{
    if(req.headers['content-type']!=='application/json')throw Error('Ожидается JSON')
    let raw=''
    req.setEncoding('utf8')
    for await(const part of req){
     raw+=part
     if(raw.length>32768)throw Error('Запрос слишком большой')
    }
    res.end(JSON.stringify(rooms.handle(JSON.parse(raw))))
   }catch(e){
    res.statusCode=400
    res.end(JSON.stringify({error:e instanceof SyntaxError?'Ошибка JSON':e.message}))
   }
   return
  }
  const file=decodeURIComponent(req.url.split('?')[0].slice(1))||'index.html'
  const type=types[path.extname(file).slice(1).toLowerCase()]
  const root=path.join(__dirname,'dist')
  const target=path.resolve(root,file)
  if(!type||req.method!=='GET'||!target.startsWith(root+path.sep))return res.writeHead(404).end()
  fs.readFile(target,(err,data)=>{
   if(err)return res.writeHead(404).end()
   res.writeHead(200,{'Content-Type':type})
   res.end(data)
  })
 })
 const timer=setInterval(()=>rooms.tick(),1000)
 app.on('close',()=>clearInterval(timer))
 app.requestTimeout=10000
 return app
}
if(require.main===module)server().listen(Number(process.env.PORT||8787),process.env.ROOM_HOST||'127.0.0.1')
module.exports=server