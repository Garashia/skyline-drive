'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=name=>fs.readFileSync(__dirname+'/../src/'+name+'.js','utf8');
const code=[require('./helpers.cjs'),...['scene','fireworks','sparks','hud','canvas'].map(read)].join('\n');
function sim(hash='#drift',guide=true){
  const api=new Function('location',code+';return {Car,Traffic,Festival,road,network,STEP,angle,Routes,cameraPose,drawSlide,skyProject,rearPoint}')({hash});
  const p=new api.Car(),show=p.festival=new api.Festival();
  p.guide=guide;p.curveAssist=true;
  const step=(turn=1,gas=1,brake=0,t=null)=>{
    const keys={turn,gas,brake};
    p.update(api.STEP,keys);if(t)t.update(api.STEP,p);
    show.update(api.STEP,p,t,keys)
  };
  return {...api,p,show,step}
}
test('assist cannot rotate at rest, launch in reverse or trigger on a straight',()=>{
  const {p,step}=sim();
  for(let i=0;i<240;i++)step(1,0);
  assert.ok(p.steer>.5);assert.equal(p.yaw,0);assert.equal(p.speed,0);
  assert.equal(p.changeGear(),true);p.rollingStart();assert.equal(p.speed,0);
  for(let i=0;i<140;i++)step();
  assert.ok(p.yaw<0&&p.u<0);assert.equal(p.corner.active,false);
  p.reset(0);p.place(0,100);p.u=32;
  for(let i=0;i<80;i++)step(i<13?1:0);
  assert.equal(p.corner.heat,0);assert.equal(p.corner.traces.length,0);
  assert.ok(p.nav.d>0&&p.nav.d<.65)
});
test('neutral steering supplies only a fraction of the bend and never locks onto it',()=>{
  const travel=[];
  for(const enabled of [false,true]){
    const {p,step,road}=sim('',enabled);
    p.reset(1150);p.u=35;
    const a=p.yaw;
    for(let i=0;i<108;i++)step(0);
    travel.push([p.yaw-a,Math.abs(road.offset(p.x,p.z)),road.dir(p.z)-a]);
    assert.equal(p.corner.active,false);assert.equal(p.corner.best,0)
  }
  assert.ok(Math.abs(travel[0][0])<1e-10);
  assert.ok(travel[1][0]>.01&&travel[1][0]<.5*travel[1][2]);
  assert.ok(travel[1][1]<travel[0][1]);
});
test('140 km/h rolling entry, 180 degree powered slide, violet charge and throttle-on exit',()=>{
  for(const delay of [0,.8])for(const lead of [-12,18]){
    const {p,step,network,show,Traffic}=sim(),t=new Traffic(p.z,true);
    p.rollingStart();assert.equal(p.u,140/3.6);
    let angle=0,power=0,slip=0,bright=0,exit=0;
    for(let j=0;j<2250;j++){
      const {id,s}=p.nav;
      const hold=id<2||id===2&&s<network.edges[2].len-lead||id===3&&s< -lead;
      step(hold&&j/120>=delay?1:0,1,0,t);
      const c=p.corner;
      assert.ok(p.speed>36&&Math.abs(p.nav.d)<3.5);
      assert.equal(p.impact,0);
      assert.ok(c.traces.length<=30);
      if(c.traces.length>2)bright++;
      angle+=p.r/120;power=Math.max(power,Math.abs(c.force));
      slip=Math.max(slip,Math.abs(Math.atan2(p.v,p.u)));
      exit=Math.max(exit,c.exit)
    }
    assert.equal(p.nav.id,3);assert.ok(Math.abs(angle-Math.PI)<.03);
    assert.ok(power>10&&slip>.22&&slip<.33&&bright>1600);
    assert.ok(show.counts[2]>=5&&show.rack.includes(2));
    assert.ok(p.corner.best>610);assert.ok(exit>.75&&p.speed*3.6>180);
    assert.equal(p.corner.traces.length,0);assert.equal(p.corner.exit,0)
  }
});
test('two stacked turns at 100 km/h stay on their own deck and reach the exit',()=>{
  const {p,step,network}=sim('#spiral');
  p.place(4,0);p.u=28;p.gear=2;
  let lastS=0,lastY=0;
  for(let i=0;i<3900&&p.nav.id===4;i++){
    step();
    if(p.nav.id===4){
      assert.ok(p.nav.s>=lastS&&p.nav.s-lastS<.35);
      assert.ok(p.nav.y>=lastY-.0001);
      lastS=p.nav.s;lastY=p.nav.y
    }
    assert.ok(Math.abs(p.nav.d)<1.8&&p.speed*3.6>95&&p.impact===0)
  }
  assert.ok(lastS>network.edges[4].len-1);
  assert.equal(p.nav.id,5);assert.ok(lastY>31.9&&p.corner.best>790)
});
test('driver chooses the fork, with no road steering through the shared opening',()=>{
  for(const right of [false,true]){
    const {p,step}=sim('#spiral');
    for(let i=0;i<1700&&p.distance<222;i++){
      const turn=right&&p.distance>128?1:0;
      if(p.nav.id===0&&p.nav.s>140)assert.equal(p.corner.roadSample(p,p.speed),null);
      if([1,3].includes(p.nav.id)&&p.nav.s<21)assert.equal(p.corner.roadSample(p,p.speed),null);
      step(turn);assert.equal(p.contact,0)
    }
    assert.equal(p.nav.id,right?3:1);
    if(!right)assert.ok(Math.abs(p.nav.d)<.01&&p.corner.heat===0);
    else assert.ok(p.corner.heat>.5)
  }
});
test('the B7 left and right bends take a throttle-on slide, and taps stay flicker free',()=>{
  for(const [start,side] of [[836,-1],[1120,1]]){
    const {p,step,road}=sim('');
    p.reset(start);p.u=40;p.gear=3;
    for(let i=0;i<390;i++){
      step(side);assert.equal(p.contact,0);
      assert.ok(Math.abs(road.offset(p.x,p.z))<2)
    }
    assert.ok(p.corner.slide*side>.06&&p.corner.distance>95);
    assert.ok(p.speed*3.6>135);
    p.reset(start);p.u=40;
    for(let i=0;i<65;i++)step(i<14?side:0);
    assert.equal(p.corner.best,0);assert.equal(p.corner.traces.length,0)
  }
});
test('braking, countering, guardrails and switching off do not give an exit boost',()=>{
  for(const action of ['brake','counter','wall','off']){
    const {p,step}=sim();p.rollingStart();
    for(let i=0;i<395;i++)step();
    assert.ok(p.corner.distance>50);
    if(action==='wall')p.bump(5);
    if(action==='off')p.guide=false;
    for(let i=0;i<132;i++){
      step(action==='counter'?-1:0,1,action==='brake'?1:0);
      assert.equal(p.corner.exit,0);
      assert.ok(Number.isFinite(p.speed+p.yaw+p.r))
    }
    assert.equal(p.corner.traces.length,0);p.reset(0);
    assert.equal(p.corner.best,0);assert.equal(p.corner.pending,0)
  }
});
test('slide plume follows the rear wheels in both cameras, and quiet mode reduces particle work',()=>{
  const {p,step,drawSlide,cameraPose,skyProject,rearPoint}=sim();
  p.rollingStart();
  const state={look:p.yaw,lastZ:p.z};
  for(let i=0;i<515;i++){step();cameraPose(state,p,1280,720,0,1/120,0)}
  const trace=p.corner.traces.at(-1);
  for(const [w,h] of [[360,810],[1280,720]])for(const software of [true,false]){
    const totals=[];
    for(const quiet of [false,true]){
      p.quiet=quiet;
      const cam=cameraPose({...state,c:software},p,w,h,0,1/60,0);
      for(const side of [-1,1]){
        const [x,y,,d]=skyProject(cam,w,h)(...rearPoint(trace,side));
        assert.ok(x>2&&x<w&&y>h*.44&&y<h&&d>3);
      }
      let strokes=0;
      const graphics=new Proxy({}, {get:(_,key)=>(...args)=>{
        if(key==='stroke')strokes++;
        if(key==='createRadialGradient')return {addColorStop(){}};
        assert.ok(args.every(Number.isFinite))
      }});
      drawSlide(graphics,w,h,p,cam,0);totals.push(strokes)
    }
    assert.ok(totals[0]>80&&totals[1]>0&&totals[1]<totals[0]*.3)
  }
});
