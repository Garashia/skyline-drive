const el=id=>document.getElementById(id);
let worldCanvas=el('world');
const hudCanvas=el('hud'),hud=hudCanvas.getContext('2d');
const menu=el('menu'),engine=new Engine(),car=new Car();
car.reset(journey.start);
let festivalOn=courseHash==='#hanabi'||preference('festival',true);
let quiet=preference('quiet',matchMedia('(prefers-reduced-motion: reduce)').matches);
function newShow(){
  car.festival=festivalOn?new Festival():null;
  if(car.festival)car.festival.reduced=quiet
}
newShow();
let rushOn=!!rushTrial||preference('rush',true);
function newRush(){car.rush=rushOn?new Rush():null}
newRush();
let traffic=new Traffic(car.z,festivalOn),world;
if(rushTrial){
  document.title='湾岸ラッシュ ｜ SKYLINE DRIVE';
  el('rushCourse').href='./';el('rushCourse').textContent='湾岸高速へ戻る ↗'
}else if(driftTrial){
  document.title='火花ドリフト ｜ SKYLINE DRIVE';
  el('driftCourse').href='./';el('driftCourse').textContent='湾岸高速へ ↗';
}else if(paradeCourse){
  el('festivalCourse').href='./';el('festivalCourse').textContent='湾岸高速へ戻る ↗';
  document.title='星浜花火祭 ｜ SKYLINE DRIVE';
}
window.addEventListener('hashchange',()=>{if(location.hash!==courseHash)location.reload()});
if(network){
  el('edit').href='./editor.html'+(rushTrial?'#rush':courseHash==='#spiral'?'#spiral':Routes.encode(network.data,network.first));
  el('edit').textContent='立体マップを編集 ↗';
  el('code').textContent='3D';
  el('mapTitle').textContent=rushTrial?'湾岸ラッシュ':driftTrial?'火花ドリフト':paradeCourse?'星浜花火祭':courseHash==='#spiral'?'環状線':'試走中';
}else if(journey.custom){
  el('edit').href='./b7.html'+Tracks.link(journey.data,journey.start);
  el('mapTitle').textContent='試走中';
  el('edit').textContent='編集に戻る ↗';
}

let w=0,h=0,ratio=1,timer=0,remain=0,last=0,paused=false,camera=0,mobile=false,started=false;
let toastTimer=0,frameTime=16.7,quality=1,lastQualityChange=-5,lastDraw=0;
if(journey.invalid||!network&&(courseHash.startsWith('#road=')||courseHash==='#spiral'))notify('マップを読み込めません。通常コースで開始します');
const held=new Set(),pointers=new Map(),swipes=new Map(),buttons=Array.from(document.querySelectorAll('[data-drive]'));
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
  changes.length=0;held.clear();pointers.clear();swipes.clear();for(let b of buttons)b.classList.remove('down')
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
  paused=true;release();engine.update(car,true);festivalHud();rushHud();
  el('bestDrift').textContent=car.corner.best>=1?'最長ドリフト　'+floor(car.corner.best)+' m':'';
  menu.showModal();menu.scrollTop=0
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
  newRush();newShow();if(traffic)traffic=new Traffic(car.z,festivalOn&&fromStart);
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
  car.curveAssist=!car.curveAssist;car.sampleZ=-1e6;
  if(car.rush)car.rush.last=-1e6;
  switchOption('curve',car.curveAssist,true);
  if(!paused)notify('カーブ減速 '+(car.curveAssist?'ON':'OFF'));
}
// The practice link opts in for this run only. Opening it does not
// change the saved controls on the expressway or the editor's trial roads.
car.guide=driftTrial||!!rushTrial||preference('guide',true);
switchOption('guide',car.guide,false);
function guideSwitch(){
  car.guide=!car.guide;car.sampleZ=-1e6;
  if(car.rush)car.rush.last=-1e6;
  switchOption('guide',car.guide,true);
  if(!paused)notify('カーブ補正 '+(car.guide?'ON':'OFF'))
}
el('guide').onclick=guideSwitch;
car.curveAssist=!!rushTrial||preference('curve',!!network);
let reliefOn=preference('relief',true);
switchOption('curve',car.curveAssist,false);switchOption('relief',reliefOn,false);
el('curve').onclick=curveSwitch;
el('relief').onclick=()=>{
  reliefOn=!reliefOn;switchOption('relief',reliefOn,true);
};
function rushHud(){
  const r=car.rush,hud=el('rushHud'),spin=el('spin'),hint=el('bend');
  const txt=(id,val)=>{const t=el(id);if(t.textContent!==val)t.textContent=val};
  spin.hidden=!r||!started||car.speed<8||car.reverse||car.terminal;
  hud.hidden=!r||r.phase==='wait';
  hint.hidden=!r||hud.hidden&&car.autoBrake>.005||!r.hint||car.reverse||car.speed<18||r.nextTurn>car.speed*1.23||!!car.corner.phase;
  if(paused)txt('eventScore',r?'達成 '+r.cleared+' / '+r.played+'　　吹き飛ばし '+r.hits+' 台':'');
  if(!r)return;
  if(!hint.hidden)txt('bend',r.hint>0?'右カーブ　❯❯':'❮❮　左カーブ');
  if(!spin.hidden){
    spin.setAttribute('data-phase',r.spinning?'spin':r.available?'ready':'cool');
    txt('spinText',r.spinning?'× 3':r.available?'SPIN':r.cool.toFixed(1)+' s')
  }
  if(hud.hidden)return;
  const notice=r.phase==='alert',done=r.phase==='result',frame=r.frame;
  const digits=r.id==='missile'?Math.floor(r.points*10)/10+' / 3 s':r.points+' / '+frame.target;
  const flag=r.success?'達成！':done?'終了':notice?'予告':digits;
  const color=r.success?aqua:frame.color;
  const fill=notice?1-r.left/2.15:r.points/frame.target;
  hud.setAttribute('style','--event:'+color);
  txt('eventTitle',frame.title);
  txt('eventCount',flag);
  txt('eventClock',done?digits:notice?'あと '+Math.ceil(r.left)+' s':r.left.toFixed(1)+' s');
  let goal=frame.goal;
  if(!notice&&r.id==='missile'&&r.lead>4)goal='全開で追いつけ！';
  if(!notice&&r.id==='storm'&&r.items.some(o=>o.gap<car.speed*.8))goal='今だ、スピン！';
  if(!notice&&(r.id==='tank'||r.id==='limo')&&r.available&&r.items.some(o=>o.gap>0&&o.gap<max(25,car.speed*.58)))goal=mobile?'SPIN で打ち上げ！':'X で打ち上げ！';
  txt('objective',r.success?(r.charge>0?'クリア加速！':'チャレンジ成功'):done?'次のチャンスを狙おう':goal);
  el('progress').setAttribute('style','transform:scaleX('+clamp(fill,0,1).toFixed(3)+')')
}
switchOption('rush',rushOn,false);
el('rush').onclick=()=>{
  rushOn=!rushOn;newRush();switchOption('rush',rushOn,true);draw(0)
};
el('choices').onclick=e=>{
  if(e.target.hash===courseHash){e.preventDefault();reset(true);rushOn=true;newRush();switchOption('rush',true,false)}
};
function spinAttack(){
  if(paused||!car.rush)return;
  if(!car.rush.attack(car)&&car.rush.available)notify('前進してからスピン！')
}
el('spin').onclick=spinAttack;
function festivalHud(){
  const show=car.festival;
  el('festivalHud').hidden=!show;
  if(!show)return;
  const txt=(id,value)=>{const t=el(id);if(t.textContent!==value)t.textContent=value};
  const state=show.boost>0?'burning':show.ready?'ready':'filling';
  const button=el('bloom');button.setAttribute('data-state',state);
  for(let j=0;j<3;j++)el('spark'+j).setAttribute('data-spark',String(show.rack[j]??-1));
  const caption=show.boost>0?show.boost.toFixed(1)+' s':show.ready?(mobile?'↑ 開花':'開花！'):'開花';
  txt('fireLabel',caption);
  el('burn').setAttribute('style','transform:scaleX('+(show.boost/max(.001,show.duration)).toFixed(3)+')');
  const combo=show.chain>0&&show.combo>1?'  ×'+show.combo:'';
  txt('sparkInfo',show.noteTime>0?show.note+combo:show.ready?(mobile?'アクセルを上にスライド':'アクセル ＋ Shift'):
    show.draft>.23?'スリップストリーム':show.counts[0]?'花火  '+show.counts[0]+' 発':'');
  if(paused)txt('score','打ち上げ '+show.counts[0]+' 発　開花 '+show.displays+' 回　最高 '+show.best+' 連鎖')
}
function setFestivalOptions(save=false){
  switchOption('festival',festivalOn,save);switchOption('quiet',quiet,save);
  el('howTo').hidden=!festivalOn;car.quiet=quiet;
  festivalHud()
}
setFestivalOptions();
el('festival').onclick=()=>{
  festivalOn=!festivalOn;newShow();setFestivalOptions(true);draw(0)
};
el('quiet').onclick=()=>{
  quiet=!quiet;if(car.festival)car.festival.reduced=quiet;
  setFestivalOptions(true);draw(0)
};
function bloomBoost(){
  if(!car.festival)return;
  if(!car.festival.request()){
    if(car.festival.boost<=0)notify('開花まであと'+(3-car.festival.rack.length)+'つ');
    return
  }
  if(car.reverse||car.u<=1||car.autoBrake>0)notify('前進中、減速していないときに使えます');
  else if(!down('gas')&&!down('bloom')&&!padConnected)notify('アクセル ＋ Shift')
}
const actions={KeyX:spinAttack,ShiftLeft:bloomBoost,ShiftRight:bloomBoost,KeyH:curveSwitch,KeyG:guideSwitch,KeyC:changeView,KeyE:shiftDirection,KeyR:()=>reset(),KeyM:toggleAudio,KeyF:fullscreen};
el('camera').onclick=changeView;el('audio').onclick=toggleAudio;
el('pause').onclick=pause;el('gear').onclick=shiftDirection;el('full').onclick=fullscreen;
el('recover').onclick=()=>reset();el('restart').onclick=()=>reset(true);
el('cars').onclick=()=>{
  traffic=traffic?null:new Traffic(car.z,festivalOn&&!started);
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
    b.setPointerCapture(e.pointerId);recordInput(e);pointers.set(e.pointerId,b.dataset.drive);b.classList.add('down');
    if(b.dataset.drive==='gas')swipes.set(e.pointerId,e.clientY);
    if(b.dataset.drive==='bloom')bloomBoost()
  });
  if(b.dataset.drive==='gas')b.addEventListener('pointermove',e=>{
    const origin=swipes.get(e.pointerId);
    if(origin!==undefined&&origin-e.clientY>32&&car.festival?.ready){
      swipes.delete(e.pointerId);bloomBoost()
    }
  });
  const lift=e=>{
    swipes.delete(e.pointerId);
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
  let gas=Number(down('gas')||down('bloom')&&(car.festival?.ready||car.festival?.boost>0)),brake=Number(down('brake')),turn=Number(down('right'))-Number(down('left'));
  if(navigator.getGamepads&&padConnected){
    const pad=navigator.getGamepads()[0];
    if(pad&&pad.mapping==='standard'){
      const a=pad.axes[0];
      if(!turn)turn=Math.sign(a)*max(0,(abs(a)-.09)/.91);
      gas=max(gas,pad.buttons[7].value);brake=max(brake,pad.buttons[6].value);
      if(pad.buttons[0]?.pressed&&!padTrigger)bloomBoost();
      padTrigger=!!pad.buttons[0]?.pressed;
      if(pad.buttons[2]?.pressed&&!padSpin)spinAttack();
      padSpin=!!pad.buttons[2]?.pressed;
    }
  }
  return {gas,brake,turn}
}
let padConnected=false,padTrigger=false,padSpin=false;
window.addEventListener('gamepadconnected',()=>{padConnected=true;notify('ゲームパッド　左スティック・RT・LT')});
function cornerHud(){
  const bend=car.corner,display=el('cornerHud'),boost=bend.exit>0;
  const practice=driftTrial&&car.guide&&!car.reverse&&car.distance<765;
  const exitSoon=practice&&!boost&&(car.nav.id===2&&network.edges[2].len-car.nav.s<20||bend.pending>0);
  const prompt=practice&&started&&car.distance<66&&!bend.phase;
  display.hidden=!el('rushHud').hidden||!(boost||bend.phase||prompt||exitSoon);
  if(display.hidden)return;
  const label=boost?'出口加速':prompt?'右を長押し':exitSoon?'右を離す':'DRIFT';
  const value=boost?bend.exit.toFixed(1)+' s':prompt?'→':floor(bend.pending?bend.best:bend.distance)+' m';
  if(el('cornerLabel').textContent!==label)el('cornerLabel').textContent=label;
  if(el('cornerValue').textContent!==value)el('cornerValue').textContent=value;
  display.setAttribute('data-mode',boost?'boost':prompt?'start':'slide');
  display.setAttribute('data-side',bend.side<0?'left':'right');
}
function draw(dt){
  world.relief=reliefOn;
  world.render(car,traffic,worldCanvas.width,worldCanvas.height,timer,dt,camera);
  drawHud(hud,w,h,{car,traffic,camera,cam:world.currentCamera,time:timer,mobile,started,paused});
  festivalHud();rushHud();cornerHud();
  const place=driftTrial&&car.distance<712?'右カーブ 180°':paradeCourse&&car.nav.id===0?'花火通り':network?levelInfo(car):districts[zoneIndex(car.z)][2];
  if(el('district').textContent!==place)el('district').textContent=place;
  el('gear').hidden=car.speed>.05;
  el('start').hidden=started||!driftTrial&&abs(car.steer)>.0001;
  const hint=car.reverse?'アクセルで後退':rushTrial?
    (mobile?'アクセルで発進':'発進')+'　180 km/h からスタート':driftTrial?
    (car.guide?(mobile?'アクセル＋右を長押し':'＋ 右キーを長押し'):'手動操舵')+'　140 km/h で進入':paradeCourse&&festivalOn?'アクセルを押し続けて打ち上げ':mobile?'アクセルを押して発進':'アクセルで発進';
  if(el('hintText').textContent!==hint)el('hintText').textContent=hint;
}
function advance(dt,input){
  if(!started&&input.gas>.001){
    if((driftTrial||rushTrial)&&!input.brake)car.rollingStart();
    started=true
  }
  // Fixed physics step decouples steering and braking from display refresh.
  remain+=dt;
  while(remain>=STEP){
    car.update(STEP,input);
    if(started&&car.rush)car.rush.update(STEP,car,traffic,input);
    if(started&&traffic)traffic.update(STEP,car);
    if(started&&car.festival)car.festival.update(STEP,car,traffic,input);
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
  if(started&&elapsed>.001&&elapsed<1.5){
    frameTime=mix(frameTime,min(150,elapsed*1000),.09);
    if(timer-lastQualityChange>(frameTime>50?.9:3)){
      const floorSize=frameTime>85?.43:min(quality,.58);
      const next=frameTime>25?max(floorSize,quality-(frameTime>50?.22:.13)):frameTime<17.8?min(1,quality+.07):quality;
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
