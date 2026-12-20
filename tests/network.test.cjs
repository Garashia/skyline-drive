'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=file=>fs.readFileSync(__dirname+'/../'+file,'utf8');
const code=require('./helpers.cjs')+'\n'+read('src/route-draft.js');
const load=hash=>new Function('location',code+';return {Car,Traffic,network,Routes,RouteDraft,bayMap,spiralMap}')({hash});
const {Car,Traffic,network,Routes,RouteDraft,bayMap,spiralMap}=load('#spiral');

test('both published pages embed the same validated demo and road solver',()=>{
  assert.deepEqual(network.errors,[]);
  assert.deepEqual(network.nodes[1].out,[1,3]);
  assert.equal(network.forks,1);assert.equal(network.merges,1);
  for(const path of ['editor.html','index.html']){
    const html=read(path);
    assert.ok(html.includes(read('src/network.js').trim()));
    assert.ok(html.includes('const spiralMap='+JSON.stringify(network.data)+';'))
  }
  assert.ok(read('b7.html').includes(read('src/editor.js').trim()))
});
test('make a Y junction, add a spiral on one branch, move both ports and undo',()=>{
  const m=new RouteDraft(Routes.blank());
  m.change(()=>m.append(0,0,180));
  m.change(()=>m.branch(1));
  m.change(()=>m.spiral(3));
  assert.equal(m.net.nodes[1].out.length,2);
  assert.deepEqual(m.net.errors,[]);
  const snapshot=m.capture();
  m.change(()=>m.setNode(3,{x:125,a:18}));
  assert.equal(m.data.nodes[4].x,125);assert.equal(m.data.nodes[4].a,18);
  assert.equal(m.data.nodes[4].y,32);assert.equal(m.data.nodes[3].y,0);
  m.history();assert.deepEqual(m.capture(),snapshot);
  m.change(()=>m.remove());assert.equal(m.data.nodes.length,4);
  m.history();assert.deepEqual(m.capture(),snapshot);m.history(true);
  assert.equal(m.data.links.length,3);
  assert.throws(()=>m.change(()=>m.connect(2,2)));
  assert.throws(()=>m.change(()=>m.branch(1)))
});
test('extend and rejoin both arms, split a link and restore legacy map data',()=>{
  const m=new RouteDraft(Routes.blank());
  m.change(()=>m.append(0,0,180));
  m.change(()=>m.branch(1));
  m.change(()=>m.append(2,0,600,0));m.change(()=>m.connect(3,4));
  m.change(()=>m.split(0));
  assert.deepEqual(m.net.errors,[]);
  assert.equal(m.net.merges,1);
  assert.equal(m.net.forks,1);
  assert.deepEqual(Routes.decode(Routes.encode(m.data,3)),{data:m.data,id:3});
  assert.equal(Routes.load('#road=corrupt',spiralMap),null);
  m.replace(RouteDraft.convert(bayMap));
  assert.equal(m.net.nodes.length,31);assert.deepEqual(m.net.errors,[]);
  assert.throws(()=>m.change(()=>m.setNode(0,{x:Infinity})))
});
test('right and left helices work uphill and downhill, with one through four turns',()=>{
  for(const hand of [-1,1])for(const delta of [16,-16])for(let turns=1;turns<=4;turns++){
    const m=new RouteDraft(Routes.blank());
    m.change(()=>m.setNode(0,{y:80,a:-53}));m.change(()=>m.spiral(0));
    m.change(()=>{
      Object.assign(m.data.links[0],{hand,turns});
      m.setNode(1,{y:80+turns*delta})
    });
    const e=m.net.edges[0];assert.deepEqual(m.net.errors,[]);
    assert.ok(Math.abs(e.len-Math.PI*136*turns)<.3);
    assert.ok(Math.abs(Routes.at(e,e.len*.5).y-(80+turns*delta*.5))<.01);
    assert.equal(Math.sign(e.pts[3].k),hand);
    assert.equal(Routes.load(Routes.encode(m.data,0),spiralMap).first,0)
  }
  for(let turns=1;turns<=4;turns++){
    const d=Routes.parse(spiralMap);
    d.links[4].turns=turns;d.nodes[5].y=turns*16;
    assert.deepEqual(Routes.compile(d).errors,[])
  }
});
test('reject insufficient clearance, overlapping buildings and non-physical slopes',()=>{
  const d=Routes.parse(spiralMap);
  d.nodes[5].y=8;
  assert.ok(Routes.compile(d).errors.some(e=>e.msg.includes('高低差')));
  assert.equal(Routes.load(Routes.encode(d),spiralMap),null);
  d.nodes[5].y=142;d.props[0].x=0;
  const {errors}=Routes.compile(d);
  assert.ok(errors.some(e=>e.msg.includes('勾配')));
  assert.ok(errors.some(e=>e.prop===0));
  assert.throws(()=>Routes.parse({...d,links:[{from:1,to:123}]}))
});
test('3D crossing needs vertical separation and is not an implicit connection',()=>{
  const d=Routes.blank();
  d.nodes=[{x:0,z:-120,y:0,a:0},{x:0,z:120,y:0,a:0},
    {x:-120,z:0,y:0,a:90},{x:120,z:0,y:0,a:90}];
  d.links=[{from:0,to:1},{from:2,to:3}];
  assert.ok(Routes.compile(d).errors.some(e=>e.msg.includes('重なり')));
  d.nodes[2].y=d.nodes[3].y=16;
  const net=Routes.compile(d);assert.deepEqual(net.errors,[]);
  for(const e of net.edges){
    const f=Routes.locate(net,Routes.at(e,116),0,0);assert.equal(f.id,e.id);assert.equal(f.y,16*e.id)
  }
});
test('reverse across a merge and two stacked turns without changing decks',()=>{
  const p=new Car();p.place(7,6);
  for(const id of [7,6,5,4,3,0]){
    const e=network.edges[id];
    for(let s=id===7?6:e.len-.2;s>.1;s-=.49){
      const f=Routes.at(e,s);p.x=f.x;p.z=f.z;p.yaw=f.a;p.resolveWall(1/120);
      if(s<e.len-5)assert.equal(p.nav.id,id);
      assert.ok(Math.abs(f.y-p.nav.y)<.01)
    }
  }
});
test('an open road has a physical end and can be backed out of',()=>{
  const d=Routes.blank();d.nodes.push({x:0,z:72,y:0,a:0});d.links.push({from:0,to:1});
  const {Car}=load(Routes.encode(d));
  const p=new Car();
  for(let i=0;i<960;i++)p.update(1/120,{gas:1,turn:0,brake:0});
  assert.ok(p.terminal);assert.equal(p.u,0);assert.equal(p.z,72);assert.ok(p.changeGear());
  for(let i=0;i<195;i++)p.update(1/120,{gas:1,turn:0,brake:0});
  assert.ok(p.z<71);assert.equal(p.terminal,false)
});
test('traffic follows the decks and stopped steering never rotates the test car',()=>{
  const p=new Car(),t=new Traffic();
  p.place(4,462);const yaw=p.yaw;
  for(let i=0;i<1600;i++){
    p.update(1/120,{turn:1,gas:0,brake:0});t.update(1/120,p)
  }
  assert.ok(Math.abs(p.yaw-yaw)<1e-8);assert.ok(Math.abs(p.nav.s-462)<1e-5);
  p.reset(0,false);assert.equal(p.nav.id,4);
  assert.ok(t.cars.every(c=>Number.isFinite(c.y+c.yaw+c.x+c.z)&&c.s<=network.edges[c.id].len))
});
// A test-only driver sends ordinary inputs to the unmodified physics loop.
function lap(route){
 const p=new Car();p.curveAssist=true;const reached=[0];
 let tick=0,peak=0,lat=0,impacts=0;
 for(;tick<42400;tick++){
  const {nav}=p;
  let id=nav.id,edge=network.edges[id];
  if(id!==reached.at(-1)){
    reached.push(id);
    if(id===0)break;
  }
  const ahead=6+p.speed*.35;
  let s=nav.s+ahead;
  while(s>edge.len){
    s-=edge.len;
    const to=route[route.indexOf(edge.id)+1]??0;
    edge=network.edges[to]
  }
  const q=Routes.at(edge,s);
  const offset=(q.x-p.x)*Math.cos(p.yaw)-(q.z-p.z)*Math.sin(p.yaw);
  const curv=2*offset/ahead**2;
  const wheel=Math.atan(2.72*8.25/(p.u*p.u+34.2))+.0245*Math.min(1,Math.max(0,(p.u-8)/28.5));
  const turn=curv*(2.72+.0016*p.u*p.u)/wheel;
  const delta=Math.sign(turn)*Math.min(1,Math.pow(Math.abs(turn),.8));
  p.update(1/120,{turn:delta,gas:p.speed>18?0:.68,brake:0});
  peak=Math.max(peak,p.nav.y);lat=Math.max(lat,Math.abs(p.nav.d));
  if(p.impact>.06)impacts++;
 }
 assert.ok(tick<42400);assert.ok(lat<2.4);assert.equal(impacts,0);
 assert.ok(reached.includes(4)===route.includes(4));
 assert.ok(Math.abs(peak-(route.includes(4)?32:7))<.01);
 assert.equal(reached.at(-1),0)
}
test('steering inputs complete both routes without guardrail impacts',()=>{
  lap([0,1,2,7,8,9,10,11]);
  lap([0,3,4,5,6,7,8,9,10,11])
});
