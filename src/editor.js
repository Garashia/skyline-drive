const el=id=>document.getElementById(id);
const {round,abs,min,max,hypot}=Math;
const {types,wrap,clamp}=Tracks;
const board=el('board'),strip=el('strip'),filemenu=el('filemenu');
const tools=Array.from(document.querySelectorAll('[data-kind]'));
const storageKey='skyline.b7.editor.v1';
const entry=Tracks.trip(bayMap,location.hash);
let initial=entry.data,cached=null;
try{
  cached=JSON.parse(localStorage.getItem(storageKey));
  if(cached&&!entry.custom)initial=Tracks.parse(cached.data)
}catch{cached=null}
const model=new MapDraft(initial);
const view={x:0,z:0,s:1};
let marks=[],lots=[],tool='pick',fields=[],noticeTimer,pending=null,active=new Map(),drag=null,raf=0;
let saved=false,remembered=false;
const zones=[],stage=()=>board.getBoundingClientRect();
const homeScale=()=>clamp(min(stage().width/262,stage().height/437),.7,3.3);
function message(text,error=false){
  el('status').textContent=text;el('status').classList.toggle('error',error);
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>el('status').textContent='',3100)
}
function save(){
  try{
    localStorage.setItem(storageKey,JSON.stringify({data:model.data,focus:model.focus,view}));
    saved=true
  }catch{saved=false}
  if(saved&&location.hash.startsWith('#map=')){
    try{window.history.replaceState(null,'',location.pathname+location.search)}catch{}
  }
  el('saved').textContent=saved?'端末に保存済み':'一時編集中'
}
function paint(){
  raf=0;
  marks=drawPlan(board,model,view,lots);
  drawStrip(strip,model,view,stage().height/view.s);
  const region=Tracks.zone(view.z);
  zones.forEach((btn,i)=>btn.setAttribute('aria-pressed',i===region?'true':'false'));
  el('land').value=String(model.data.areas[region]);
  el('districtName').textContent=Tracks.districts[region][0]+'の景観'
}
function queue(){if(!raf)raf=requestAnimationFrame(paint)}
function center(offset=0){
  const p=model.current;view.x=p.x;view.z=p.z+offset;
  queue()
}
function home(){
  view.s=homeScale();
  view.x=model.road.x(83);view.z=stage().height/view.s*.36;
  queue()
}
function refreshLots(){lots=Tracks.parcels(model.data,model.road)}
function departure(){return Tracks.approachStart(model.road,model.current)}
function sync(){
  const p=model.current,stats=model.stats;
  el('km').textContent=(stats.distance/1000).toFixed(2)+' km';
  el('radius').textContent=stats.radius<100000?round(stats.radius)+' m':'直線';
  el('total').textContent=model.data.items.length+' 件';
  el('station').textContent='Z  '+p.z+' m';
  const point=p.type==='point';
  const name=point?'道路点 '+String(model.focus.index+1).padStart(2,'0'):types[p.type].name;
  el('what').textContent=name+'　'+p.z+' m';
  el('what').style.color=pinColors[p.type];
  el('del').hidden=point;
  el('undo').disabled=model.past.length===0;el('redo').disabled=model.future.length===0;
  el('check').classList.toggle('error',!!stats.issue);
  el('feedback').textContent=stats.issue?stats.issue.z+' m　'+stats.issue.message:
    '配置チェック済み　'+(stats.distance/1000).toFixed(2)+' km';
  el('from').textContent='試走の開始地点　'+departure()+' m';
  el('test').title=departure()+' mから試走する';
  fields.forEach(({key,input,range})=>{
    if(input!==document.activeElement)input.value=String(p[key]);
    if(range)range.value=String(p[key])
  });
  queue()
}
function changed(force=false){
  if(force)inspector();
  refreshLots();save();sync()
}
function finish(){
  if(pending){
    const before=pending;pending=null;
    if(model.commit(before))changed();
  }
}
function options(list,items){
  items.forEach((name,i)=>{
    const opt=document.createElement('option');opt.value=String(i);opt.textContent=name;list.append(opt)
  })
}
function inspector(){
  fields=[];const panel=el('fields');panel.replaceChildren();
  const p=model.current,kind=types[p.type];
  function field(key,name,lo,hi,choices=null){
    const box=document.createElement('div'),row=document.createElement('label');
    row.className='row';row.textContent=name;box.append(row);
    const unit=document.createElement('span');unit.className='field';row.append(unit);
    const input=document.createElement(choices?'select':'input');unit.append(input);
    input.setAttribute('aria-label',name);
    let range;
    if(choices)options(input,choices);
    else{
      input.type='number';input.min=lo;input.max=hi;input.step=1;
      unit.append('m');
      range=document.createElement('input');range.type='range';range.min=lo;range.max=hi;range.step=1;
      range.setAttribute('aria-label',name+'のスライダー');box.append(range);
      range.oninput=()=>{
        if(!pending)pending=model.snapshot();
        model.edit({[key]:Number(range.value)},true);
        if(key==='z')center();
        sync()
      };
      range.onchange=finish;range.onblur=finish
    }
    input.onchange=()=>{
      finish();
      if(input.value!==''&&Number.isFinite(Number(input.value))){
        model.edit({[key]:Number(input.value)});
        if(key==='z'||key==='x'||key==='d')center();
        changed()
      }
      input.value=String(model.current[key])
    };
    input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
    fields.push({key,input,range});panel.append(box)
  }
  if(!kind){
    field('x','東西位置',-210,210);field('v','道路の高さ',-10,18)
  }else{
    field('z','位置',0,4499);
    if(kind.size)field('d','左右位置',-140,140);
    if(p.type==='sign')field('v','行き先',0,4,Tracks.districts.map(d=>d[0]));
    else field('v','高さ',kind.low,kind.high)
  }
}
function select(kind,index,move=true){
  finish();model.select(kind,index);inspector();sync();
  if(move)center()
}
function setTool(type){
  tool=type;
  tools.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===tool)));
  board.classList.toggle('placing',type!=='pick');
  el('tip').textContent=type==='pick'?'水色の点を左右にドラッグ　背景で地図を移動':
    types[type].name+'を置く'+(types[type].size?'場所':'道路の位置')+'をタップ'
}
tools.forEach(b=>b.onclick=()=>setTool(tool===b.dataset.kind?'pick':b.dataset.kind));
function jump(z){
  view.z=wrap(z);view.x=model.road.x(view.z);queue()
}
Tracks.districts.forEach((zone,i)=>{
  const btn=document.createElement('button');btn.textContent=zone[0];
  btn.onclick=()=>{select('point',i*6);view.s=homeScale();jump(i*900+140)};
  zones.push(btn);el('zones').append(btn)
});
options(el('land'),Tracks.terrain);
el('land').onchange=e=>{finish();model.area(Tracks.zone(view.z),Number(e.target.value));changed()};
function history(redo){
  finish();if(!model.history(redo))return;
  setTool('pick');changed(true);center();message(redo?'やり直しました':'元に戻しました')
}
el('undo').onclick=()=>history(false);el('redo').onclick=()=>history(true);
el('del').onclick=()=>{
  if(model.focus.kind!=='item')return;
  finish();model.remove();changed(true);message('設備を削除しました')
};
function cycle(dir){
  const locations=[...model.data.points.map((_,index)=>({kind:'point',index,z:index*150})),
    ...model.data.items.map((p,index)=>({kind:'item',index,z:p.z}))].sort((a,b)=>a.z-b.z);
  const i=locations.findIndex(a=>a.kind===model.focus.kind&&a.index===model.focus.index);
  const next=locations[wrap(i+dir,locations.length)];
  select(next.kind,next.index)
}
el('prev').onclick=()=>cycle(-1);el('next').onclick=()=>cycle(1);
el('center').onclick=()=>center();
function zoom(s,dx=0,dy=0){
  s=clamp(s,.35,6.5);
  view.x+=dx*(1/view.s-1/s);view.z-=dy*(1/view.s-1/s);view.s=s;queue()
}
el('zin').onclick=()=>zoom(view.s*1.32);el('zout').onclick=()=>zoom(view.s/1.32);
board.addEventListener('wheel',e=>{
  e.preventDefault();const r=stage();
  zoom(view.s*Math.exp(-e.deltaY*.0014),e.clientX-r.left-r.width*.5,e.clientY-r.top-r.height*.5)
},{passive:false});
function pos(e){
  const r=stage(),x=e.clientX-r.left,y=e.clientY-r.top;
  return {x,y,u:view.x+(x-r.width/2)/view.s,z:view.z-(y-r.height/2)/view.s}
}
function pinch(){
  const [a,b]=active.values();
  return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,len:max(1,hypot(a.x-b.x,a.y-b.y))}
}
board.addEventListener('pointerdown',e=>{
  if(e.button!==0||active.size>=2)return;
  finish();board.setPointerCapture(e.pointerId);
  const pt=pos(e);active.set(e.pointerId,pt);
  board.classList.add('grabbing');
  if(active.size===2){
    if(drag?.mark){model.restore(drag.before);refreshLots();sync()}
    drag={pinch:pinch()};return
  }
  let mark=null,best=e.pointerType==='mouse'?17:25;
  if(tool==='pick'){
    for(const a of marks){
      const dist=hypot(pt.x-a.x,pt.y-a.y);
      if(dist<best){mark=a;best=dist}
    }
    if(mark)select(mark.kind,mark.index,false)
  }
  drag={pt,mark,before:model.snapshot(),moved:false}
});
board.addEventListener('pointermove',e=>{
  if(!active.has(e.pointerId)||!drag)return;
  const pt=pos(e);active.set(e.pointerId,pt);
  if(active.size===2){
    const now=pinch(),old=drag.pinch,r=stage();
    zoom(view.s*now.len/old.len,old.x-r.width/2,old.y-r.height/2);
    view.x=clamp(view.x-(now.x-old.x)/view.s,-475,475);view.z+=(now.y-old.y)/view.s;
    drag.pinch=now;queue();return
  }
  if(drag.pinch)return;
  const {mark,before}=drag;
  const dx=pt.x-drag.pt.x,dy=pt.y-drag.pt.y;
  if(!drag.moved&&hypot(dx,dy)<4)return;
  drag.moved=true;
  if(mark){
    if(mark.kind==='point')model.edit({x:before.data.points[mark.index][0]+dx/view.s},true);
    else{
      const p=before.data.items[mark.index],z=wrap(round(p.z-dy/view.s));
      const d=types[p.type].size?model.road.offset(model.road.at(p.z,p.d)+dx/view.s,z):0;
      model.edit({z,d},true)
    }
    sync()
  }else{
    view.x=clamp(view.x-dx/view.s,-475,475);view.z+=dy/view.s;
    drag.pt=pt;queue()
  }
});
function lift(e){
  if(!active.has(e.pointerId))return;
  active.delete(e.pointerId);
  if(active.size)return;
  if(drag&&!drag.pinch){
    if(e.type==='pointercancel'&&drag.mark){
      model.restore(drag.before);refreshLots();sync()
    }else if(drag.mark&&drag.moved){
      if(model.commit(drag.before))changed()
    }else if(!drag.moved&&tool!=='pick'&&e.type==='pointerup'){
      const {z,u}=pos(e),kind=types[tool];
      const d=kind.size?model.road.offset(u,z):0;
      try{
        model.add(tool,z,d);setTool('pick');changed(true);
        message(model.stats.issue?.message||'設備を配置しました',!!model.stats.issue)
      }catch(err){message(err.message,true)}
    }
  }
  board.classList.remove('grabbing');drag=null;
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])board.addEventListener(event,lift);
function scrub(e){
  const r=strip.getBoundingClientRect();
  jump(clamp((e.clientX-r.left)/r.width*4500,0,4499))
}
strip.onpointerdown=e=>{strip.setPointerCapture(e.pointerId);scrub(e)};
strip.onpointermove=e=>{if(strip.hasPointerCapture(e.pointerId))scrub(e)};
strip.onpointerup=e=>{
  const z=min(29,round(view.z/150));
  select('point',wrap(z,30),false)
};
function locateIssue(){
  const err=model.stats.issue;
  if(!err){center();return}
  select(err.index<0?'point':'item',err.index<0?wrap(round(err.z/150),30):err.index);
  view.z=err.z;view.x=model.road.x(view.z);message(err.message,true)
}
el('check').onclick=locateIssue;
el('test').onclick=()=>{
  finish();
  if(model.stats.issue){locateIssue();return}
  save();location.href='./index.html'+Tracks.link(model.data,departure())
};
el('files').onclick=()=>{
  finish();
  el('saveInfo').textContent=(saved?'この端末に下書きを保存しました。':'マップはJSONで保存できます。')+
    '編集しても公開中の通常コースは変わりません。';
  filemenu.showModal()
};
el('closeFiles').onclick=()=>filemenu.close();
function replace(data,notice){
  model.replace(data);filemenu.close();setTool('pick');changed(true);home();message(notice)
}
el('original').onclick=()=>replace(bayMap,'公開コースを読み込みました');
el('blank').onclick=()=>replace(Tracks.blank(),'直線の道路を用意しました');
el('open').onclick=()=>el('file').click();
el('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  try{
    if(f.size>80000)throw Error('80 KB以下のJSONを選んでください');
    replace(Tracks.parse(JSON.parse(await f.text())),'マップを読み込みました')
  }catch(err){filemenu.close();message(err instanceof SyntaxError?'JSONを確認してください':err.message,true)}
  e.target.value=''
};
el('download').onclick=()=>{
  filemenu.close();if(model.stats.issue){locateIssue();return}
  const url=URL.createObjectURL(new Blob([model.output()],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='bay.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000)
};
window.addEventListener('keydown',e=>{
  if(filemenu.open||e.target.matches('input,select')||active.size)return;
  if(e.key==='Escape')setTool('pick');
  if(e.key==='Delete')el('del').click();
  if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
    e.preventDefault();history(e.shiftKey||e.code==='KeyY')
  }
});
if(cached?.focus&&JSON.stringify(cached.data)===JSON.stringify(model.data)){
  const {kind,index}=cached.focus;
  if(Number.isInteger(index)&&index>=0&&(kind==='point'?index<30:kind==='item'&&index<model.data.items.length)){
    model.select(kind,index);
    if(cached.view&&['x','z','s'].every(k=>Number.isFinite(cached.view[k]))&&
       abs(cached.view.x)<1000&&abs(cached.view.z)<1e7&&cached.view.s>=.35&&cached.view.s<=6.5){
      Object.assign(view,cached.view);remembered=true
    }
  }
  saved=true
}
if(!remembered)home();
if(entry.custom&&!remembered){select('point',wrap(round(entry.start/150),30));jump(entry.start+80)}
el('saved').textContent=saved?'端末に保存済み':entry.custom?'試走マップ':'公開コース';
setTool('pick');inspector();refreshLots();sync();
if(entry.invalid)message('試走リンクを読み込めませんでした',true);
window.addEventListener('resize',queue);
if(typeof ResizeObserver!=='undefined')new ResizeObserver(queue).observe(board);
