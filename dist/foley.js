// Seconds in the mono 24 kHz Sound recording bank. Each cut fades to zero.
const foley=(()=>{
 const cues={"tap0":[0,0.19],
  "tap1":[0.23,0.19],
  "tap2":[0.46,0.19],
  "tap3":[0.69,0.19],
  "slip0":[0.92,0.3],
  "slip1":[1.26,0.32],
  "slip2":[1.62,0.34],
  "slip3":[2,0.26],
  "fan":[2.3,1.52],
  "click":[3.86,0.124],
  "oak":[4.024,0.39],
  "clasp":[4.454,0.29],
  "links":[4.784,0.87],
  "bell":[5.694,1.837],
  "wind":[7.571,3.7],
  "boom":[11.311,3.625],
  "key0":[15,.15],"key1":[15.15,.15],"key2":[15.3,.15]};
 let buffer,loading;
 function load(engine,bus){
  const limiter=engine.createDynamicsCompressor();
  limiter.threshold.value=-14;
  limiter.knee.value=9;
  limiter.ratio.value=5;
  limiter.attack.value=.004;
  limiter.release.value=.16;
  bus.connect(limiter).connect(engine.destination);
  loading=fetch('orbit-foley.wav').then(r=>{
   if(!r.ok)throw Error('Sound bank '+r.status);
   return r.arrayBuffer();
  }).then(data=>engine.decodeAudioData(data)).then(data=>buffer=data)
   .catch(err=>console.warn('Orbit audio:',err.message));
 }
 function play(id,level,rate=1,delay=0,pan=0,limit=Infinity){
  if(!context||muted||document.hidden||context.state==='closed')return;
  // Touch browsers can deliver the first click before AudioContext.resume() settles.
  const waking=context.state!=='running';
  if(waking&&navigator.userActivation&&!navigator.userActivation.isActive)return;
  if(waking||!buffer){
   const when=performance.now();
   const ready=waking?Promise.all([loading,context.resume()]):loading;
   ready?.then(()=>{
    const remaining=delay-(performance.now()-when)/1000;
    if(buffer&&context.state==='running'&&remaining>-.1)play(id,level,rate,Math.max(0,remaining),pan,limit);
   }).catch(()=>{});
   return;
  }
  const [offset,length]=cues[id];
  const start=context.currentTime+delay;
  const duration=Math.min(length/rate,limit);
  duckMusic(duration,delay);
  const clip=context.createBufferSource(),gain=context.createGain();
  clip.buffer=buffer;
  clip.playbackRate.value=rate;
  gain.gain.setValueAtTime(level,start);
  gain.gain.setValueAtTime(level,start+duration*.68);
  gain.gain.linearRampToValueAtTime(0,start+duration);
  clip.connect(gain);
  if(pan&&context.createStereoPanner){
   const stereo=context.createStereoPanner();
   stereo.pan.value=Math.min(.65,Math.max(-.65,pan));
   gain.connect(stereo).connect(master);
  }else gain.connect(master);
  clip.start(start,offset,length);
  clip.stop(start+duration);
 }
 const prev={};
 function variant(kind){
  prev[kind]=((prev[kind]??0)+1+Math.floor(Math.random()*3))%4;
  return kind+prev[kind];
 }
 function slide(draw,pan=0,deal=false){
  play(variant('slip'),deal?.078:draw?.14:.12,(deal?1.64:1.26)+Math.random()*.21,0,pan);
 }
 // Two short paper strokes cross the stereo field before the card settles.
 function flip(open,seconds){
  const pan=open ? .34 : -.34;
  play('slip1',.165,open?1.19:1.28,0,-pan);
  play('slip3',.125,open?1.44:1.31,seconds*.37,pan);
  play(variant('tap'),.095,open?1.12:.96,seconds*.77,pan*.5);
 }
 function land(pan=0,light=false){
  play(variant('tap'),light?.105:.235,.91+Math.random()*.17,0,pan);
  if(!light)play('oak',.085,.76,.01,pan);
 }
 function shuffle(){
  play('fan',.135,1.42,0,0,.92);
  for(let i=0;i<5;i++)play(variant('slip'),.063,1.78+i*.06,i*.059,(i%2-.5)*.54);
 }
 let lastKey=0;
 function typing(count,erase=false){
  // Separate pasted letters slightly instead of stacking their transients.
  for(let i=0;i<count;i++){
   lastKey=(lastKey+1+Math.floor(Math.random()*2))%3;
   play('key'+lastKey,erase?.075:.097,(erase?.82:.97)+Math.random()*.08,i*.031);
  }
 }
 return {load,play,slide,flip,land,shuffle,typing};
})();

function rustle(draw){foley.slide(draw)}
function uiSound(kind='click'){
 foley.play('click',.087,kind==='close'?.68:.88);
 foley.play('oak',.094,kind==='open'?1.26:kind==='close'?.84:1.06);
}
const lockTime=.36;
function releaseSound(){
 foley.play('clasp',.14,1.13);
 foley.play('links',.09,1.28,.08);
 foley.play('oak',.115,.84,.48);
}
function effect(value){
 const hit=foley.play;
 if(/^\d$/.test(value)){
  // A quiet change in the wooden body of the impact for each rank.
  hit('oak',.08,.88+Number(value)*.052,.035);
  return;
 }
 switch(value){
  case '⇄':
   hit('fan',.13,1.85,0,-.52,.38);
   hit('slip1',.115,1.25,.19,.52);
   break;
  case '⊘':
   hit('links',.10,1.47,0,0,.44);
   hit('clasp',.17,.84,lockTime);
   break;
  case '+2':case '+4':
   for(let i=0;i<Number(value);i++)hit('tap'+i,.115,1+i*.09,.07+i*.082,(i%2-.5)*.6);
   if(value==='+4')hit('wind',.095,2.4,0,0,.88);
   break;
  case '✦':hit('bell',.14,1.17);hit('fan',.09,1.7);break;
  case 'snap':hit('click',.19,.86,.27);hit('fan',.15,1.18,.34);break;
  case 'jesus':hit('wind',.125,1.9);hit('fan',.14,.86,.18);break;
  case 'swap':hit('slip0',.18,.98,.12,-.55);hit('slip2',.16,1.06,.36,.55);break;
  case 'ufo':hit('wind',.12,1.68);hit('bell',.105,1.31,.13,.25);break;
  case 'comet':hit('wind',.105,2.65);hit('boom',.105,1.75,.34,0,1.07);break;
  case 'shield':hit('bell',.18,.84);hit('clasp',.096,.76,.09);break;
  case 'eye':hit('bell',.125,1.38);hit('slip3',.089,.95,.26);break;
  case 'win':hit('bell',.205,1.03);break;
  case 'penalty':hit('oak',.17,.71);break;
 }
}
