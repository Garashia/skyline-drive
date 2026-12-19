'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=fs.readFileSync(__dirname+'/../src/vehicle.js','utf8');
const {Car,Traffic,road,STEP,HALF,angle}=new Function(src+'\nreturn {Car,Traffic,road,STEP,HALF,angle}')();
function run(c,seconds,turn=0,gas=0,brake=0){
  for(let i=0;i<Math.round(seconds/STEP);i++)c.update(STEP,{turn,gas,brake});
}
test('stationary steering changes the wheels only, even on a slope',()=>{
  for(const z of [0,310,720,-545]){
    const p=new Car();p.reset(z);
    const start={x:p.x,z:p.z,yaw:p.yaw};
    for(const sign of [1,-1]){
      run(p,3,sign);
      assert.ok(sign*p.steer>.5);
      assert.equal(p.x,start.x);assert.equal(p.z,start.z);
      assert.ok(Math.abs(p.yaw-start.yaw)<1e-10);
      assert.equal(p.speed,0);
    }
    run(p,1);assert.equal(p.steer,0);
  }
});
test('ramp-up, self-centering and braking to a sustained stop',()=>{
  const p=new Car();run(p,.05,1);
  assert.ok(p.steer>0&&p.steer<.1);run(p,.65);
  assert.equal(p.steer,0);run(p,2,0,1);assert.ok(p.u>10);
  assert.equal(p.changeGear(),false);run(p,3,0,0,1);
  const z=p.z;run(p,5,1,0,1);
  assert.equal(p.speed,0);assert.equal(p.z,z);assert.equal(p.reverse,false);
});
test('low-speed turn is tighter than a high-speed lane change',()=>{
  const values=[];
  for(const s of [10,100]){
    const p=new Car();p.u=s/3.6;run(p,.5,1);
    values.push(p);assert.ok(p.yaw>0&&p.x>0);
  }
  assert.ok(values[0].steer>values[1].steer*10);
  assert.ok(values[0].yaw>values[1].yaw*2);
  assert.ok(values[1].z>13&&values[1].yaw<.06);
});
test('reverse changes the sign of yaw rate',()=>{
  const f=new Car(),r=new Car();
  assert.ok(r.changeGear());run(f,1.3,1,.35);run(r,1.3,1,.35);
  assert.ok(f.yaw>0&&f.z>0&&r.yaw<0&&r.z<0);
  // The tail swings opposite to the nose in reverse. Check the rear axle.
  assert.ok(r.x-1.48*Math.sin(r.yaw)>0&&f.x>0);
});
test('kinematic turn follows the front wheel and wheelbase',()=>{
  const p=new Car();p.u=2;
  for(let i=0;i<90;i++){
    run(p,STEP,-.68);assert.ok(Math.abs(p.r-p.u*Math.tan(p.steer)/2.72)<1e-8)
  }
});
test('releasing steering stops yaw, without snapping to the road direction',()=>{
  const p=new Car();p.u=17;run(p,.32,1);run(p,.89);
  assert.ok(Math.abs(p.r)<.001&&p.steer===0);
  assert.ok(Math.abs(angle(p.yaw-road.dir(p.z)))>.008)
});
test('slower traffic and the guardrail limit motion on contact',()=>{
  const p=new Car(),t=new Traffic();
  p.u=34;t.cars=[{lane:0,x:0,z:4.38,speed:12,base:12}];
  run(p,STEP);t.update(STEP,p);assert.ok(p.u<=12&&p.impact>0);
  p.reset(0);p.x=HALF;p.u=10;p.yaw=.29;
  p.update(STEP,{turn:0,gas:0,brake:0});
  assert.ok(road.offset(p.x,p.z)<HALF-.95&&p.impact>0);
});
test('long drive keeps car inside barriers, traffic finite and near the driver',()=>{
  const p=new Car(),t=new Traffic();let bumps=0;
  for(let i=0;i<120*360;i++){
    p.update(STEP,{turn:Math.sin(i/170)*.39,gas:1,brake:0});t.update(STEP,p);
    if(p.impact>.4)bumps++;
    assert.ok(Math.abs(road.offset(p.x,p.z))<=HALF-.86);
    assert.ok(Math.abs(p.yaw)<=Math.PI&&Number.isFinite(p.speed));
    if(i%120===0){
      assert.equal(t.cars.length,27);assert.ok(t.cars.every(c=>Number.isFinite(c.x)&&Math.abs(c.z-p.z)<1130));
    }
  }
  assert.ok(p.distance>5000&&bumps>0)
});
