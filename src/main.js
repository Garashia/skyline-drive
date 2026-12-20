const el=id=>document.getElementById(id);
let worldCanvas=el('world');
const hudCanvas=el('hud'),hud=hudCanvas.getContext('2d');
const menu=el('menu'),engine=new Engine(),car=new Car();
car.reset(journey.start);
let traffic=new Traffic(car.z),world;
if(network){
  el('edit').href='./editor.html'+(courseHash==='#spiral'?'#spiral':Routes.encode(network.data,network.first));
  el('edit').textContent='立体マップを編集 ↗';
  el('code').textContent='3D';
  el('mapTitle').textContent=courseHash==='#spiral'?'環状線':'試走中';
}else if(journey.custom){
  el('edit').href='./b7.html'+Tracks.link(journey.data,journey.start);
  el('mapTitle').textContent='試走中';
  el('edit').textContent='編集に戻る ↗';
}

let w=0,h=0,ratio=1,timer=0,remain=0,last=0,paused=false,camera=0,mobile=false,started=false;
let toastTimer=0,frameTime=16.7,quality=1,lastQualityChange=-5,lastDraw=0;
if(journey.invalid||!network&&(courseHash.startsWith('#road=')||courseHash==='#spiral'))notify('マップを読み込めません。通常コースで開始します');
const held=new Set(),pointers=new Map(),buttons=Array.from(document.querySelectorAll('[data-drive]'));
const driveKeys={ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',Space:'brake',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
const down=key=>[...held].some(code=>driveKeys[code]===key)||[...pointers.values()].includes(key);
// Preserve short corrections even if both edges fall between two frames.
const changes=[];
function recordInput(event){
  if(last&&!paused&&Number.isFinite(event.timeStamp)){
    changes.push({until:event.timeStamp,input:sampleInput()})
  }
}
function release(){
  changes.length=0;held.clear();pointers.clear();for(let b of buttons)b.classList.remove('down')
}
function resize(){
  w=window.innerWidth;h=window.innerHeight;
  mobile=matchMedia('(pointer: coarse)').matches||w<=670||navigator.maxTouchPoints>1;
  document.body.classList.toggle('mobile',mobile);
  const dpr=window.devicePixelRatio||1;
  ratio=min(dpr,2,2600/max(w,h));
  hudCanvas.width=Math.round(w*ratio);hudCanvas.height=Math.round(h*ratio);
  hud.setTransform(ratio,0,0,ratio,0,0);sizeScene();
  if(paused&&world)draw(0);
}
function sizeScene(){
  const maxPixels=mobile?1450000:2600000;
  const size=min(window.devicePixelRatio||1,sqrt(maxPixels/(w*h)),1.8)*quality;
  worldCanvas.width=max(2,Math.round(w*size));worldCanvas.height=max(2,Math.round(h*size));
}
function notify(s){
  el('toast').textContent=s;el('toast').classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el('toast').classList.remove('show'),1550)
}
function pause(){
  if(paused)return;
  paused=true;release();engine.update(car,true);menu.showModal()
}
function togglePause(){if(paused)menu.close();else pause()}
menu.addEventListener('close',()=>{
  paused=false;last=0;remain=0;
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
});
function changeView(){camera=(camera+1)%3;notify(['追従視点','運転席視点','バンパー視点'][camera])}
function toggleAudio(){
  engine.enabled=!engine.enabled;
  if(engine.enabled)engine.unlock();
  el('audio').setAttribute('aria-pressed',String(engine.enabled));
  notify(engine.enabled?'サウンド ON':'サウンド OFF');engine.update(car,paused)
}
function shiftDirection(){
  if(!car.changeGear()){notify('停車すると切り替えられます');return}
  notify(car.reverse?'R　後退・後方視点':'D　前進');
  el('gear').textContent=car.reverse?'R ⇄ D':'D ⇄ R';
}
function reset(fromStart=false){
  release();car.reset(fromStart?journey.start:car.z,fromStart);
  if(traffic)traffic=new Traffic(car.z);
  if(fromStart){car.distance=0;timer=0;started=false}
  world.look=car.yaw;remain=0;
  el('gear').textContent='D ⇄ R';el('start').hidden=started;
  if(paused)menu.close();notify(fromStart?'スタート地点':'中央車線に復帰')
}
async function fullscreen(){
  try{
    if(!document.fullscreenElement)await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  }catch{notify('全画面表示を利用できません')}
}
if(!document.fullscreenEnabled)el('full').hidden=true;
function preference(key,fallback){
  try{const value=localStorage.getItem('skyline.'+key);return value===null?fallback:value==='1'}catch{return fallback}
}
function switchOption(key,enabled,save){
  const button=el(key);
  button.setAttribute('aria-pressed',String(enabled));
  button.querySelector('b').textContent=enabled?'ON':'OFF';
  if(save)try{localStorage.setItem('skyline.'+key,enabled?'1':'0')}catch{}
}
function curveSwitch(){
  car.curveAssist=!car.curveAssist;
  switchOption('curve',car.curveAssist,true);
  if(!paused)notify('カーブ減速 '+(car.curveAssist?'ON':'OFF'));
}
car.curveAssist=preference('curve',!!network);
let reliefOn=preference('relief',true);
switchOption('curve',car.curveAssist,false);switchOption('relief',reliefOn,false);
el('curve').onclick=curveSwitch;
el('relief').onclick=()=>{
  reliefOn=!reliefOn;switchOption('relief',reliefOn,true);
};
const actions={KeyH:curveSwitch,KeyC:changeView,KeyE:shiftDirection,KeyR:()=>reset(),KeyM:toggleAudio,KeyF:fullscreen};
el('camera').onclick=changeView;el('audio').onclick=toggleAudio;
el('pause').onclick=pause;el('gear').onclick=shiftDirection;el('full').onclick=fullscreen;
el('recover').onclick=()=>reset();el('restart').onclick=()=>reset(true);
el('cars').onclick=()=>{
  traffic=traffic?null:new Traffic(car.z);
  el('cars').setAttribute('aria-pressed',String(!!traffic));
  el('cars').querySelector('b').textContent=traffic?'ON':'OFF'
};
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
  if(e.code==='KeyP'||e.code==='Escape'){
    e.preventDefault();if(!e.repeat)togglePause();return
  }
  if(paused)return;
  if(e.code==='Space'&&e.target.matches?.('button:focus-visible'))return;
  if(driveKeys[e.code]){
    e.preventDefault();if(!e.repeat)engine.unlock();
    if(!held.has(e.code)){recordInput(e);held.add(e.code)}
  }else if(actions[e.code]&&!e.repeat){e.preventDefault();actions[e.code]()}
});
window.addEventListener('keyup',e=>{
  if(held.has(e.code)){recordInput(e);held.delete(e.code)}
});
for(const b of buttons){
  b.addEventListener('pointerdown',e=>{
    if(paused||e.button!==0)return;
    e.preventDefault();engine.unlock();
    b.setPointerCapture(e.pointerId);recordInput(e);pointers.set(e.pointerId,b.dataset.drive);b.classList.add('down')
  });
  const lift=e=>{
    if(pointers.has(e.pointerId)){recordInput(e);pointers.delete(e.pointerId)}
    if(!down(b.dataset.drive))b.classList.remove('down')
  };
  for(let event of ['pointercancel','lostpointercapture','pointerup'])b.addEventListener(event,lift);
  b.oncontextmenu=e=>e.preventDefault()
}
function hidePage(){
  release();last=0;if(started&&!paused)pause();engine.update(car,true)
}
window.addEventListener('blur',hidePage);
document.addEventListener('visibilitychange',()=>{if(document.hidden)hidePage()});
window.addEventListener('resize',resize);
el('retry').onclick=()=>location.reload();
function sampleInput(){
  let gas=Number(down('gas')),brake=Number(down('brake')),turn=Number(down('right'))-Number(down('left'));
  if(navigator.getGamepads&&padConnected){
    const pad=navigator.getGamepads()[0];
    if(pad&&pad.mapping==='standard'){
      const a=pad.axes[0];
      if(!turn)turn=Math.sign(a)*max(0,(abs(a)-.09)/.91);
      gas=max(gas,pad.buttons[7].value);brake=max(brake,pad.buttons[6].value);
    }
  }
  return {gas,brake,turn}
}
let padConnected=false;
window.addEventListener('gamepadconnected',()=>{padConnected=true;notify('ゲームパッド　左スティック・RT・LT')});
function draw(dt){
  world.relief=reliefOn;
  world.render(car,traffic,worldCanvas.width,worldCanvas.height,timer,dt,camera);
  drawHud(hud,w,h,{car,traffic,camera,time:timer,mobile,started,paused});
  const place=network?levelInfo(car):districts[zoneIndex(car.z)][2];
  if(el('district').textContent!==place)el('district').textContent=place;
  el('gear').hidden=car.speed>.05;
  el('start').hidden=started||abs(car.steer)>.0001;
  const hint=car.reverse?'アクセルで後退':mobile?'アクセルを押して発進':'アクセルで発進';
  if(el('hintText').textContent!==hint)el('hintText').textContent=hint;
}
function advance(dt,input){
  if(input.gas>.001)started=true;
  // Fixed physics step decouples steering and braking from display refresh.
  remain+=dt;
  while(remain>=STEP){
    car.update(STEP,input);
    if(started&&traffic)traffic.update(STEP,car);
    timer+=STEP;remain-=STEP;
  }
}
function frame(now){
  if(paused||document.hidden){last=0;requestAnimationFrame(frame);return}
  const elapsed=last?(now-last)/1000:STEP;
  const dt=clamp(elapsed,0,.25);last=now;
  const input=sampleInput();
  let cursor=now-dt*1000;
  for(const change of changes){
    const end=clamp(change.until,cursor,now);
    if(end>cursor)advance((end-cursor)*.001,change.input);
    cursor=end;
  }
  advance(changes.length?(now-cursor)*.001:dt,input);changes.length=0;
  if(started&&elapsed>.001&&elapsed<.6){
    frameTime=mix(frameTime,min(150,elapsed*1000),.09);
    if(timer-lastQualityChange>(frameTime>50?.9:3)){
      const next=frameTime>25?max(.58,quality-(frameTime>50?.22:.13)):frameTime<17.8?min(1,quality+.07):quality;
      if(next!==quality){lastQualityChange=timer;quality=next;sizeScene()}
    }
  }
  if(started||input.turn||car.stick||now-lastDraw>75){
    draw(dt);lastDraw=now;
  }
  engine.update(car,!started&&!input.turn);
  requestAnimationFrame(frame)
}
function problem(message){
  if(message)el('failure').textContent=message;
  paused=true;engine.update(car,true);el('fallback').hidden=false
}
worldCanvas.addEventListener('webglcontextlost',e=>{e.preventDefault();problem('描画が中断されました。再読み込みして再開してください。')});
try{
  resize();
  const gl=worldCanvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance',depth:true});
  if(gl){
    try{world=new World(new GPU(gl))}
    catch(error){
      console.warn('WebGL initialization failed, using Canvas 2D.',error);
      const fresh=worldCanvas.cloneNode(false);
      worldCanvas.replaceWith(fresh);worldCanvas=fresh;
    }
  }
  if(!world)world=new CanvasWorld(worldCanvas.getContext('2d',{alpha:false}));
  draw(0);requestAnimationFrame(frame)
}catch(err){
  console.error(err);problem('走行画面を開始できませんでした。ブラウザを更新して再読み込みしてください。')
}
