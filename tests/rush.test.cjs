'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=require('./helpers.cjs')+fs.readFileSync(__dirname+'/../src/stunts.js','utf8');
function make(hash='#rush-missile',traffic=false){
  const api=new Function('location',src+';return {Car,Rush,Festival,Traffic,STEP,spinTime,spinAngle,incidents,network,eventPoint,forecast,stuntPoses}')({hash});
  const p=new api.Car(),r=p.rush=new api.Rush(()=>.31);
  p.guide=p.curveAssist=true;
  p.rollingStart();
  const t=traffic?new api.Traffic(p.z,true):null;
  if(t)p.festival=new api.Festival();
  const step=(turn=0,gas=1,brake=0)=>{
    const keys={gas,turn,brake};
    p.update(api.STEP,keys);r.update(api.STEP,p,t,keys);
    if(t)t.update(api.STEP,p);
    if(p.festival)p.festival.update(api.STEP,p,t,keys)
  };
  return {...api,p,r,t,step}
}
test('a course link sets the opener, each shuffle deals the entire bag and avoids adjacent repeats',()=>{
  const {r,incidents,network}=make('#rush-limo'),size=Object.keys(incidents).length;
  assert.equal(network.errors.length,0);assert.ok(network.length>9639&&network.length<9641);
  const draws=Array.from({length:size*12},()=>{r.predict();return r.id});
  assert.equal(draws[0],'limo');
  for(let i=0;i<draws.length;i+=size)assert.equal(new Set(draws.slice(i,i+size)).size,size);
  assert.ok(draws.every((x,i)=>x!==draws[i-1]))
});
test('forward-only spin decreases in angular speed across exactly three turns and leaves driving yaw alone',()=>{
  const {p,r,spinTime,spinAngle,step}=make('#rush-tank');
  const base=make('#rush-tank');
  const samples=Array.from({length:13},(_,i)=>spinAngle(i*spinTime/12));
  const delta=samples.slice(1).map((a,i)=>a-samples[i]);
  assert.equal(samples[12],6*Math.PI);
  assert.ok(delta.every((v,i)=>v>0&&(i===0||v<delta[i-1])));
  assert.ok(r.attack(p));assert.ok(!r.attack(p));
  for(let i=0;i<240;i++){step();base.step();assert.equal(p.yaw,base.p.yaw);assert.equal(p.z,base.p.z)}
  assert.ok(!r.spinning&&!r.available);assert.equal(r.yaw,0);
  for(let i=0;i<220;i++)step();assert.ok(r.available);
  p.reset(0);assert.equal(r.attack(p),false);p.changeGear();p.u=-18;
  assert.equal(r.attack(p),false)
});
test('stopped car and a car backing up do not start new incidents',()=>{
  const {p,step,r}=make('#rush');p.reset(0);
  for(let i=0;i<400;i++)step(1,0);
  assert.equal(p.speed,0);assert.equal(p.yaw,0);
  p.changeGear();for(let i=0;i<300;i++)step(0);
  assert.equal(r.phase,'wait');assert.equal(r.played,0)
});
test('missiles only credit the side-by-side period, get ahead when lifting, then return on full throttle',()=>{
  const {step,r,p,stuntPoses}=make();
  for(let i=0;i<480;i++)step();
  assert.equal(r.id,'missile');assert.ok(r.points<.1);
  const pair=stuntPoses(p);
  assert.equal(pair.length,2);assert.ok(pair[0].pose[0]<p.x&&pair[1].pose[0]>p.x);
  const before=r.points;
  for(let i=0;i<95;i++)step(0,0);
  assert.equal(r.points,before);assert.ok(r.lead>8);
  for(let i=0;i<540;i++)step();
  assert.equal(r.lead,0);assert.ok(r.success);assert.equal(r.cleared,1);
  for(let i=0;i<310;i++)step();
  assert.equal(r.phase,'result');assert.equal(stuntPoses(p).length,0)
});
test('all first encounters can be cleared with ordinary inputs and have distinct mechanical effects',()=>{
  for(const id of Object.keys(make().incidents)){
    const {p,r,step}=make('#rush-'+id,true);
    let high=0,sawFlight=false,warning=false,burst=false,duration=0;
    for(let i=0;i<13*120;i++){
      if(['tank','limo','storm'].includes(id)&&r.items.some(o=>o.gap>0&&o.gap<32))r.attack(p);
      step();
      high=Math.max(high,p.speed*3.6);warning||=r.phase==='alert';
      if(r.phase==='live')duration++;
      sawFlight||=r.flights.some(f=>f.id===id&&r.flying(f)[1]>6);
      burst||=r.fx.bursts.length>0;
      assert.ok(p.rpm<8001&&Number.isFinite(p.yaw));
    }
    assert.ok(warning&&burst);assert.equal(r.cleared,1,id);assert.equal(r.points,r.frame.target);
    assert.ok(Math.abs(duration-120*r.frame.time)<2);assert.equal(r.phase,'result');
    if(id==='missile')assert.ok(high>530&&high<555);
    if(id==='storm')assert.equal(r.strikes,0);
    if(id==='tank'||id==='limo'){assert.ok(sawFlight);assert.ok(r.hits>=2)}
  }
});
test('untimed storm hits slow the driver, and distant gates do not award points',()=>{
  const {p,r,step}=make('#rush-storm');
  let zap=false;
  for(let i=0;i<13*120;i++){
    const v=p.speed;step();if(p.speed<v*.84)zap=true
  }
  assert.ok(zap);assert.equal(r.cleared,0);assert.ok(r.strikes>=2);
  const absent=make('#rush-gate');
  absent.r.predict();absent.r.begin();
  absent.r.items=[{id:'gate',gap:.1,pace:0,age:0,lane:3.76}];
  absent.r.objects(1/120,absent.p);assert.equal(absent.r.points,0);
  assert.equal(absent.r.items.length,0)
});
test('fork preview never jumps to a branch, and a spin cannot hit another deck',()=>{
  const {p,r,eventPoint,network}=make('#spiral');
  p.place(0,network.edges[0].len-4);
  assert.equal(eventPoint(p,10),null);
  p.place(4,220);p.u=39;
  assert.ok(Math.abs(eventPoint(p,10).y-p.nav.y)<1);
  const victim={x:p.x,z:p.z,y:p.nav.y+10,yaw:p.yaw};
  const same={...victim,y:p.nav.y};
  const traffic={cars:[victim,same],pending:[]};
  r.attack(p);r.strikeTraffic(p,traffic);
  assert.deepEqual(traffic.cars,[victim]);assert.equal(r.fx.flights.length,1);
  assert.equal(p.u,39);assert.equal(traffic.pending.length,1)
});
test('late entry recovers on the two-turn helix and opposing curve without snapping to a new deck',()=>{
  for(const [id,u] of [[4,39],[7,55],[7,63]]){
    const {p,step,network}=make('#spiral');
    p.place(id,0);p.u=u;p.gear=3;
    const direction=Math.sign(p.nav.k),next=network.nodes[network.edges[id].to].out[0];
    for(let i=0;i<120*40&&p.nav.id===id;i++){
      step(i<58?0:direction);
      assert.equal(p.contact,0);assert.ok(Math.abs(p.nav.d)<5.72)
    }
    assert.equal(p.nav.id,next)
  }
});
test('two continuous high-speed laps clear bends and settle on the 3.6 km straight',()=>{
  const {p,r,t,step,network}=make('#rush-storm',true);
  let laps=0,prev=0,maxD=0;
  for(let i=0;i<240*120&&laps<2;i++){
    if(r.items.some(o=>o.gap>0&&o.gap<41))r.attack(p);
    const k=p.nav.k;step(Math.abs(k)>.00075?Math.sign(k):0);
    maxD=Math.max(maxD,Math.abs(p.nav.d));
    if(p.nav.id===0&&prev===network.edges.length-1)laps++;
    prev=p.nav.id;
    assert.ok(t.cars.length+t.pending.length<=32);
    assert.equal(p.contact,0)
  }
  assert.equal(laps,2);assert.ok(maxD<5.5);assert.ok(r.played>=12)
});
