import {Application,Sprite,Texture,Rectangle} from 'pixi.js'
export async function start(mount:HTMLElement){
 const img=new Image()
 img.src='wall-atlas.png'
 await img.decode()
 const app=new Application()
 await app.init({width:innerWidth,height:innerHeight,resolution:Math.min(devicePixelRatio,2),autoDensity:true,autoStart:false,backgroundAlpha:0,preference:'webgl'})
 const source=Texture.from(img).source
 const textures=Array.from({length:20},(_,i)=>new Texture({source,frame:new Rectangle(i%5*180,Math.floor(i/5)*240,180,240)}))
 const pool:Sprite[]=[]
 mount.append(app.canvas)
 app.canvas.addEventListener('webglcontextlost',()=>{app.canvas.remove();mount.firstElementChild?.removeAttribute('hidden')})
 return (x:number,y:number,w:number,h:number)=>{
 if(!app.canvas.isConnected)return
 if(app.screen.width!==innerWidth||app.screen.height!==innerHeight)app.renderer.resize(innerWidth,innerHeight)
 let n=0
 for(let j=Math.floor(y/h)-1;j<=Math.floor((y+innerHeight)/h);j++)
 for(let i=Math.floor(x/w)-2;i<=Math.floor((x+innerWidth)/w);i++){
 let hash=Math.imul(i,374761393)^Math.imul(j,668265263)
 hash=Math.imul(hash^(hash>>>13),1274126177)
 const texture=textures[((hash^(hash>>>16))>>>0)%textures.length]
 const sprite=pool[n]??(pool[n]=app.stage.addChild(new Sprite(texture)))
 sprite.visible=true;sprite.texture=texture;sprite.width=w-4;sprite.height=h-4
 sprite.position.set((i+(j&1)*.5)*w-x,j*h-y);n++
 }
 for(;n<pool.length;n++)pool[n].visible=false
 app.render()
 }
}
