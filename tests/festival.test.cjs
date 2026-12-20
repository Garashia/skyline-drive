'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=file=>fs.readFileSync(__dirname+'/../'+file,'utf8');
const src=require('./helpers.cjs')+'\n'+read('src/scene.js')+'\n'+read('src/fireworks.js')+'\n'+read('src/sound.js');
const simulate=hash=>new Function('location',src+';return {Car,Traffic,Festival,network,Routes,STEP,flightPose,flightCenter,cameraPose,skyProject,shellStars,Engine}')({hash});
const input={gas:1,brake:0,turn:0};
function setup(hash='#hanabi'){
  const engine=simulate(hash);
  const p=new engine.Car(),t=new engine.Traffic(p.z,true),show=p.festival=new engine.Festival();
  const frame=(keys=input,cars=t)=>{
    p.update(engine.STEP,keys);if(cars)cars.update(engine.STEP,p);show.update(engine.STEP,p,cars,keys)
  };
  return {...engine,p,t,show,frame}
}
test('the fireworks course is a validated editable map available from all game builds',()=>{
  const {network,Routes}=simulate('#hanabi');
  assert.deepEqual(network.errors,[]);
  assert.equal(network.edges[0].len,1320);
  const trial=simulate(Routes.encode(network.data));
  assert.deepEqual(trial.network.data,network.data);
  for(const path of ['index.html','editor.html'])assert.ok(read(path).includes('const hanabiMap='+JSON.stringify(network.data)+';'))
});
test('full throttle launches traffic on B7, the festival circuit and the spiral course',()=>{
  for(const hash of ['','#hanabi','#spiral']){
    const {frame,p,t,show,flightPose,flightCenter,shellStars}=setup(hash);
    let speed=0;
    const total=t.cars.length;
    for(let i=0;i<2400&&!show.flights.length;i++){speed=p.u;frame()}
    assert.equal(show.flights.length,1);
    assert.equal(t.cars.length,total-1);assert.equal(t.pending.length,1);
    assert.ok(p.u>speed*.93);
    const f=show.flights[0],first=flightPose(f,0),top=flightPose(f,f.duration);
    assert.ok(top[4]<first[4]-2*Math.PI&&Math.abs(top[5])>Math.PI);
    assert.ok(flightCenter(f,f.duration)[1]-f.y>3);
    for(let i=0;i<150;i++)frame();
    assert.equal(show.counts[0],1);assert.equal(show.flights.length,0);
    assert.equal(show.bursts.length,1);
    const burst=show.bursts[0];assert.equal(burst.kind,0);
    assert.ok(shellStars(burst).length>=100);
    assert.deepEqual([burst.x,burst.y,burst.z],flightCenter(f,f.duration));
    for(let i=0;i<445;i++)frame({turn:0,gas:0,brake:1});
    assert.equal(show.bursts.length,0);
    assert.equal(t.cars.length+t.pending.length,total);
    assert.ok(t.cars.every(c=>!c.gone&&Number.isFinite(c.speed+c.x+c.z)))
  }
});
test('three stored colours replay in order, last shell is larger and brake cancels the boost',()=>{
  const {frame,p,show}=setup();
  for(const color of [2,0,1])show.collect(color);
  p.u=22;p.gas=1;assert.ok(show.request());
  frame(input,null);assert.equal(show.boost,3.6);assert.equal(show.rack.length,0);
  assert.equal(show.request(),false);
  for(let i=0;i<100;i++)frame(input,null);
  assert.deepEqual(show.bursts.map(b=>b.kind),[2,0,1]);assert.ok(show.bursts[2].large);
  assert.equal(p.yaw,0);assert.equal(p.steer,0);
  frame({...input,brake:1},null);
  assert.equal(show.boost,0);
  assert.equal(show.best,3)
});
test('the straight awards draft, a clean overtake and two launches with no steering needed',()=>{
  const {frame,p,t,show}=setup();
  let peak=0;const initialCount=t.cars.length;
  for(let i=0;i<1500;i++){frame();peak=Math.max(peak,show.draft)}
  assert.ok(peak>.55);
  assert.deepEqual(show.counts,[2,1,0]);assert.deepEqual(show.rack,[0,0,1]);assert.equal(p.yaw,0);
  assert.equal(t.cars.length+t.pending.length,initialCount);
  const control=setup();
  control.p.u=p.u;control.p.gas=p.gas;control.p.gear=p.gear;
  show.request();
  for(let i=0;i<144;i++){frame(input,null);control.frame(input,null)}
  assert.ok(p.u>control.p.u+5);assert.equal(show.duration,2.8);
  assert.equal(p.yaw,0);assert.ok(show.boost>1)
});
test('a clean corner earns violet, guardrail contact and steering at rest earn nothing',()=>{
  const {p,show,STEP}=setup('#spiral');
  for(let i=0;i<200;i++){p.update(STEP,{gas:0,turn:1,brake:0});show.update(STEP,p,null,input)}
  assert.deepEqual(show.rack,[]);assert.equal(p.yaw,0);
  p.reset(0);p.place(4,12);p.u=15;p.r=15/68;p.contact=.3;
  for(let i=0;i<300;i++)show.update(STEP,p,null,input);
  assert.deepEqual(show.rack,[]);p.contact=0;
  for(let i=0;i<300;i++)show.update(STEP,p,null,input);
  assert.deepEqual(show.rack,[2])
});
test('no charge or launch from a different deck, a rear tap at rest or reversing',()=>{
  const {p,t,show,STEP}=setup('#spiral');
  const c=t.cars.find(c=>c.id===4);c.lane=0;c.s=26;t.graphPlace(c);
  p.place(4,26+68*2*Math.PI);p.u=23;
  t.cars=[c];t.update(STEP,p);show.update(STEP,p,t,input);
  assert.equal(show.flights.length,0);assert.equal(show.draft,0);
  p.u=0;assert.equal(t.launch(c,p,-3,0,10,0),false);
  p.reverse=true;p.u=-10;assert.equal(t.launch(c,p,2,0,10,0),false);
  assert.equal(show.flights.length,0)
});
test('launch and burst stay on screen at phone and landscape aspect ratios in both projections',()=>{
  const {p,frame,show,flightCenter,cameraPose,skyProject}=setup();
  for(let i=0;i<790;i++){
    frame();
    const f=show.flights[0],b=show.bursts[0];
    if(!f&&!b)continue;
    for(const [w,h] of [[360,810],[1280,720]])for(const software of [true,false]){
      const cam=cameraPose({look:0,lastZ:p.z,c:software},p,w,h,i/120,1/120,0);
      const xyz=f?flightCenter(f):[b.x,b.y,b.z+b.speed*(1-Math.exp(-.45*b.age))/.45];
      const [x,y,q,d]=skyProject(cam,w,h)(...xyz);
      assert.ok(d>5&&x>0&&x<w&&y>0&&y<h&&q>0)
    }
  }
});
test('queued sounds are discarded while muted and motion reduction does not change driving',()=>{
  const normal=setup(),quiet=setup();
  quiet.show.reduced=true;
  const engine=new quiet.Engine();engine.enabled=false;
  for(let i=0;i<890;i++){
    normal.frame();quiet.frame();engine.update(quiet.p,false)
  }
  assert.equal(quiet.show.events.length,0);
  assert.equal(quiet.p.u,normal.p.u);assert.equal(quiet.p.z,normal.p.z);
  assert.deepEqual(quiet.show.counts,normal.show.counts)
});
