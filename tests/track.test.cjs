'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=name=>fs.readFileSync(__dirname+'/../'+name,'utf8');
const src=require('./helpers.cjs')+'\n'+read('src/draft.js');
const {Tracks,MapDraft,road,journey,bayMap}=new Function(src+';return {Tracks,MapDraft,road,journey,bayMap}')();
test('both pages include the validated layout exported from the editor',()=>{
  const data=Tracks.parse(JSON.parse(read('maps/bay.json')));
  assert.deepEqual(data,bayMap);
  for(const name of ['editor.html','index.html']){
    const html=read(name);
    assert.ok(html.includes('const bayMap='+JSON.stringify(data)+';'));
    assert.ok(html.includes(read('src/track.js').trim()));
    assert.doesNotThrow(()=>new Function(html.split('<script>')[1].split('</script>')[0]));
  }
});
test('all road handles interpolate with continuous direction and curvature at the repeat seam',()=>{
  for(let i=0;i<30;i++){
    const [x,y]=bayMap.points[i],z=i*150;
    assert.equal(road.x(z),x);assert.equal(road.y(z),y);
    for(const key of ['x','y','slope','grade','curvature']){
      assert.ok(Math.abs(road[key](z-1e-6)-road[key](z+1e-6))<.00001);
      assert.ok(Math.abs(road[key](z+4500)-road[key](z-4500))<1e-8)
    }
  }
  assert.equal(Tracks.inspect(bayMap).issue,null);
});
test('editing, drag grouping, deletion, replacing and undo/redo keep independent snapshots',()=>{
  const draft=new MapDraft(bayMap);
  const before=draft.snapshot();
  for(let i=0;i<8;i++)draft.edit({x:i},true);
  draft.commit(before);assert.equal(draft.road.x(0),7);
  draft.history();assert.deepEqual(draft.data,bayMap);
  draft.history(true);assert.equal(draft.road.x(0),7);
  draft.select('item',0);draft.remove();draft.history();
  assert.equal(draft.current.type,'beacon');
  draft.edit({v:85,d:-67});assert.equal(draft.current.v,85);
  assert.equal(draft.history(true),false);
  draft.replace(Tracks.blank());assert.equal(draft.data.items.length,0);
  draft.history();assert.equal(draft.current.d,-67);
  assert.deepEqual(bayMap,JSON.parse(read('maps/bay.json')))
});
test('roadside footprints, spans, grades and curves are checked across seams',()=>{
  const m=new MapDraft();
  m.add('beacon',80,9);assert.ok(m.stats.issue);assert.throws(()=>m.output());
  m.edit({d:-35,z:8});assert.equal(m.stats.issue,null);
  m.add('building',4494,-35);assert.ok(m.stats.issue);
  m.remove();m.add('bridge',2000);m.add('sign',2040);
  assert.ok(m.stats.issue);m.remove();assert.equal(m.stats.issue,null);
  m.point(4,200,0);assert.ok(m.stats.issue);
  m.point(4,0,18);assert.ok(m.stats.issue);
  m.point(4,0,0);assert.equal(m.stats.issue,null);
  assert.equal(Tracks.visible(m.data.items,4400,4510)[0].z,4508);
});
test('test drives round-trip every tool, landscape and start station in a fragment',()=>{
  const m=new MapDraft();m.point(2,31,5);m.area(2,4);
  Object.keys(Tracks.types).forEach((type,i)=>m.add(type,250+i*500,48));
  const map=JSON.parse(m.output());
  const route=Tracks.trip(bayMap,Tracks.link(map,1430));
  assert.deepEqual(map,route.data);assert.equal(route.start,1430);
  assert.equal(route.road.x(300),31);assert.equal(route.road.y(300),5);
  assert.ok(route.lots.every(b=>Tracks.zone(b.z)!==2));
  assert.ok(route.custom);assert.equal(journey.start,0);
});
test('invalid maps and links cannot replace the default road',()=>{
  for(const data of [null,{},[],{...bayMap,points:[]},{...bayMap,areas:[0,1,7,3,4]},
    {...bayMap,items:[{type:'unknown'}]},{...bayMap,items:[{type:['sign'],z:17,d:0,v:0}]},
    {...bayMap,items:[{type:'beacon',z:100,d:-49,v:Infinity}]}]){
    assert.throws(()=>Tracks.parse(data))
  }
  const m=new MapDraft();m.add('building',1400,0);
  for(const hash of ['#map=garbage',Tracks.link(m.data)]){
    const game=Tracks.trip(bayMap,hash);
    assert.equal(game.invalid,true);assert.deepEqual(game.data,bayMap)
  }
});
test('every generated facade clears the roadway, hand-placed lots and other facades',()=>{
  for(const [i,b] of journey.lots.entries()){
    for(let z=b.z-b.d/2;z<=b.z+b.d/2;z++)
      assert.ok(Math.abs(b.x-road.x(z))-b.w/2>8*road.scale(z));
    for(const p of bayMap.items){
      const r=Tracks.types[p.type].size;
      if(!r)continue;
      assert.ok(Tracks.gap(b.z,p.z)>b.d/2+r||Math.abs(b.x-road.at(p.z,p.d))>b.w/2+r);
    }
    for(const c of journey.lots.slice(0,i))
      assert.ok(Tracks.gap(b.z,c.z)>(b.d+c.d)/2||Math.abs(b.x-c.x)>(b.w+c.w)/2)
  }
});
test('the two observation towers appear ahead within the portrait test-drive view',()=>{
  const towers=bayMap.items.filter(p=>p.type==='beacon');
  assert.equal(towers.length,2);
  for(const p of towers){
    const z=Tracks.approachStart(road,p);
    assert.ok(z>=0&&z<p.z);
    const bearing=Math.atan2(road.at(p.z,p.d)-road.x(z),p.z-z);
    assert.ok(Math.abs(bearing-road.dir(z))<.27);
  }
});
test('the WebGL tower plinth spans from below sea level to all six feet',()=>{
  const {beacon}=new Function(src+'\n'+read('src/graphics.js')+';'+read('src/city.js')+';return {beacon}')();
  for(const p of bayMap.items.filter(item=>item.type==='beacon')){
    const boxes=[],feet=[];
    const m={box:(x,y,z,w,h,d)=>boxes.push({x,y,z,w,h,d}),quad(){},
      beam:(a,b,w)=>{if(w===.72&&a[1]===-2)feet.push(a)}};
    beacon(m,{halo(){}},p.z,road.at(p.z,p.d),p.v);
    const [foundation,deck]=boxes;
    assert.ok(foundation.y-foundation.h/2<=-21);
    assert.ok(foundation.y+foundation.h/2>=deck.y-deck.h/2);
    assert.equal(feet.length,6);
    for(const [x,y,z] of feet){
      assert.ok(Math.abs(x-deck.x)<deck.w/2&&Math.abs(z-deck.z)<deck.d/2);
      assert.ok(Math.abs(y-(deck.y+deck.h/2))<.01)
    }
  }
});
