const $=id=>document.getElementById(id);
const board=$('board'),inspector=$('fields'),tools=[...document.querySelectorAll('[data-tool]')];
const storage='skyline.routes.v2',view={x:0,z:0,s:1,turn:-.46,flat:false,dy:0};
const {min,max,abs,hypot,round}=Math,limit=Routes.clamp;
let m,tool='pick',cursor,P,pending=false,toast,external=false,warning='',sample=false;
function loadDraft(){
  let data=spiralMap,id=-1;
  try{
    if(location.hash==='#spiral')external=true;
    else if(location.hash==='#rush'){data=rushMap;external=true}
    else if(location.hash==='#hanabi'){data=hanabiMap;external=true}
    else if(location.hash.startsWith('#road=')){
      ({data,id}=Routes.decode(location.hash));external=true
    }else if(location.hash.startsWith('#map=')){
      const legacy=Tracks.trip(bayMap,location.hash);
      if(legacy.invalid)throw Error();
      data=RouteDraft.convert(legacy.data);external=true
    }else{
      try{const json=localStorage.getItem(storage);if(json)data=JSON.parse(json)}
      catch{warning='端末の保存データを読み込めませんでした'}
    }
    m=new RouteDraft(data)
  }catch{m=new RouteDraft(spiralMap);warning='マップを読み込めません。見本を開きました'}
  sample=JSON.stringify(m.data)===JSON.stringify(spiralMap);
  if(Number.isInteger(id)&&m.net.edges[id])m.mark('edge',id);
  else if(sample)m.mark('edge',4);
  $('saved').textContent=external?'リンクから読込':sample?'見本コース':'下書きを復元';
}
function save(){
  try{
    localStorage.setItem(storage,JSON.stringify(m.data));
    $('saved').textContent='端末に保存済み';
    if(external){
      try{history.replaceState(null,'',location.pathname+location.search)}catch{}
      external=false
    }
  }catch{$('saved').textContent='保存不可 ・ JSON推奨';message('自動保存できません。ファイルから書き出してください',true)}
}
function message(text,bad=false){
  clearTimeout(toast);$('status').textContent=text;
  $('status').classList.toggle('error',bad);
  toast=setTimeout(()=>$('status').textContent='',bad?3900:2050)
}
function draw(){
  if(!pending){
    pending=true;requestAnimationFrame(()=>{pending=false;P=drawStudio(board,m,view,tool,cursor)})
  }
}
function frame(mode='all'){frameMap(board,m,view,mode);draw()}
function syncView(){
  $('iso').setAttribute('aria-pressed',String(!view.flat));
  $('flat').setAttribute('aria-pressed',String(view.flat));
  $('cw').disabled=$('ccw').disabled=view.flat
}
function setTool(name){
  tool=name;cursor=null;
  for(const b of tools)b.setAttribute('aria-pressed',String(tool===b.dataset.tool));
  const no=m.anchor+1;
  const desc={pick:'',extend:'地点 '+no+' から延長 ・ 空き地か接続先をタップ',join:'地点 '+no+' の接続先をタップ',
    helix:'螺旋を挿入する地点をタップ',fork:'分岐を作る地点をタップ',building:'ビルの位置をタップ',beacon:'展望塔の位置をタップ'};
  $('tip').textContent=desc[tool];$('tip').hidden=tool==='pick';
  board.classList.toggle('placing',tool!=='pick');draw()
}
function count(){
  return (m.net.length/1000).toFixed(2)+' km'
}
function stats(){
  const {errors,forks,merges,steep}=m.net;
  $('length').textContent=count();$('forks').textContent=forks+' / '+merges;
  $('grade').textContent=(steep*100).toFixed(1)+'%';
  $('check').classList.toggle('error',!!errors.length);
  $('feedback').textContent=errors.length?'⚠ '+errors[0].msg+' ›':count()+'　分岐 '+forks+' ・ 合流 '+merges+'　試走可';
  $('undo').disabled=!m.undo.length;$('redo').disabled=!m.redo.length;
  $('density').selectedIndex=m.data.sky;
}
function refresh(dirty=false){
  setTool(tool);stats();fields();if(dirty)save()
}
function run(op,mode=null){
  try{
    m.change(op);refresh(true);if(mode)frame(mode);return true
  }catch(error){message(error.message,true);refresh();return false}
}
function mark(kind,i,center=false){
  m.mark(kind,i);setTool('pick');fields();
  if(center)frame('selection')
}
function pickList(){
  const create=name=>document.createElement(name);
  const list=$('pick');list.replaceChildren();
  const add=(kind,title,items,describe)=>{
    if(!items.length)return;
    const group=create('optgroup');group.label=title;
    items.forEach((item,i)=>{
      const entry=create('option');entry.value=kind+'-'+i;entry.textContent=describe(item,i);
      group.append(entry)
    });
    list.append(group)
  };
  add('node','地点',m.net.nodes,(n,i)=>'地点 '+(i+1)+'　'+(i===m.data.start?'スタート　':n.out.length>1?'分岐　':n.ins.length>1?'合流　':'')+n.y+' m');
  add('edge','区間',m.net.edges,(e,i)=>(e.turns?'螺旋':'道路')+' '+(i+1)+'　'+(e.from+1)+' → '+(e.to+1)+'　'+round(e.len)+' m');
  add('prop','設備',m.data.props,(p,i)=>(p.type==='beacon'?'展望塔 ':'ビル ')+(i+1));
  list.value=m.pick.kind+'-'+m.pick.i
}
function fields(){
  pickList();inspector.replaceChildren();$('commands').replaceChildren();
  const {kind,i}=m.pick;
  const make=(tag,parent,cls,text)=>{
    let el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text)el.textContent=text;
    parent.append(el);return el
  };
  function field(title,value,unit,lo,hi,apply){
    const wrap=make('div',inspector);
    const row=make('label',wrap,'row',title);
    const area=make('span',row,'field');
    const input=make('input',area),slider=make('input',wrap);
    make('span',area,null,unit);
    input.type='number';slider.type='range';
    const val=()=>typeof value==='function'?value():value;
    for(const el of [input,slider]){
      el.min=lo;el.max=hi;el.step=1;el.value=val();
      el.setAttribute('aria-label',title+(el===slider?' スライダー':''))
    }
    if(hi===5000){
      slider.min=max(lo,val()-220);slider.max=min(hi,val()+220)
    }
    input.onchange=()=>{
      if(input.value===''||!Number.isFinite(Number(input.value))){input.value=val();return}
      run(()=>apply(limit(round(Number(input.value)),lo,hi)))
    };
    let old=null;
    slider.oninput=()=>{
      if(!old)old=m.capture();
      try{
        apply(+slider.value);m.refresh(true);
        input.value=slider.value;stats();draw()
      }catch(err){m.restore(old);old=null;refresh();message(err.message,true)}
    };
    function finish(){
      if(!old)return;
      try{m.finish(old);refresh(true)}
      catch(err){m.restore(old);message(err.message,true);refresh()}
      old=null
    }
    slider.onchange=finish;slider.onpointercancel=finish;slider.onblur=finish;
  }
  function choice(title,values,value,apply){
    const row=make('label',make('div',inspector,'wide'),'choice',title);
    const select=make('select',row);select.setAttribute('aria-label',title);
    for(const [key,text] of values)make('option',select,null,text).value=key;
    select.value=value;select.onchange=()=>run(()=>apply(select.value))
  }
  function command(text,fn,key){
    const el=make('button',$('commands'),null,text);
    el.onclick=fn;if(key)el.id=key
  }
  if(kind==='node'){
    const n=m.net.nodes[i];
    for(const [key,title,unit,lo,hi] of [['x','東西 X','m',-5000,5000],['z','南北 Z','m',-5000,5000],['y','高さ','m',-8,160],['a','向き','°',-180,180]]){
      field(title,n[key],unit,lo,hi,v=>m.setNode(i,{[key]:v}))
    }
    if(n.out.length){
      if(m.data.start!==i)command('始点に設定',()=>run(()=>m.data.start=i));
      command('ここから試走',()=>test(n.out[0]),'startHere')
    }
    if(n.out.length<2)command('分岐を作成',()=>insert('fork',i));
    command('螺旋を挿入',()=>insert('helix',i))
  }else if(kind==='edge'){
    const e=m.data.links[i],A=m.data.nodes[e.from],B=m.data.nodes[e.to];
    if(e.turns){
      field('半径',e.radius,'m',36,220,v=>e.radius=v);
      const pitch=(B.y-A.y)/e.turns;
      field('周回数',e.turns,'周',1,4,v=>{
        e.turns=v;B.y=limit(A.y+round(pitch*v),-8,160)
      });
      field('高低差',B.y-A.y,'m',-8-A.y,160-A.y,v=>B.y=A.y+v);
      choice('回転方向',[[1,'右回り'],[-1,'左回り']],e.hand,v=>e.hand=+v)
    }else{
      field('曲線の強さ',e.pull,'%',14,80,v=>e.pull=v);
      field('始点の向き',A.a,'°',-180,180,v=>m.setNode(e.from,{a:v}));
      field('終点の向き',B.a,'°',-180,180,v=>m.setNode(e.to,{a:v}));
      field('終点の高さ',B.y,'m',-8,160,v=>m.setNode(e.to,{y:v}));
      command('中間点を追加',()=>run(()=>m.split(i)))
    }
    command('始点 '+(e.from+1),()=>mark('node',e.from));
    command('終点 '+(e.to+1),()=>mark('node',e.to));
    command('ここから試走',()=>test(i),'startHere')
  }else{
    const item=m.data.props[i];
    choice('種類',[['beacon','展望塔'],['building','ビル']],item.type,v=>item.type=v);
    field('東西 X',item.x,'m',-5000,5000,v=>item.x=v);
    field('南北 Z',item.z,'m',-5000,5000,v=>item.z=v);
    field('高さ',item.height,'m',12,170,v=>item.height=v)
  }
}
function showIssue(){
  const problem=m.net.errors[0];
  if(!problem){message('形状チェックで問題は見つかりませんでした');return}
  const {id,point,prop,msg}=problem;
  if(id>=0)mark('edge',id,true);
  else if(point>=0)mark('node',point,true);
  else if(prop>=0)mark('prop',prop,true);
  message(msg,true)
}
function test(id=-1){
  if(m.net.errors.length){showIssue();return}
  location.href='./index.html'+Routes.encode(m.data,id)
}
function insert(type,i){
  setTool('pick');
  if(run(()=>type==='fork'?m.branch(i):m.spiral(i))){
    if(type==='helix')frame('selection');
    else frame();
    if(!m.net.errors.length)message(type==='fork'?'分岐を作成しました':'螺旋を挿入しました')
  }
}
function undo(redo=false){
  setTool('pick');m.history(redo);refresh(true);frame()
}
$('undo').onclick=()=>undo();$('redo').onclick=()=>undo(true);
$('density').onchange=()=>run(()=>m.data.sky=$('density').selectedIndex);
$('del').onclick=()=>{setTool('pick');run(()=>m.remove())};
$('pick').onchange=()=>{
  const [k,i]=$('pick').value.split('-');mark(k,+i,true)
};
$('check').onclick=showIssue;$('test').onclick=()=>test();
for(const b of tools)b.onclick=()=>setTool(tool===b.dataset.tool?'pick':b.dataset.tool);
function current(){
  const {width,height}=board.getBoundingClientRect();
  return projection(view,width,height)
}
function zoom(k,x,y){
  const p=current();x??=p.w/2;y??=p.h/2;
  const a=p.world(x,y);
  view.s=limit(view.s*k,.015,7);
  const b=current().world(x,y);
  view.x+=a.x-b.x;view.z+=a.z-b.z;draw()
}
$('zin').onclick=()=>zoom(1.37);$('zout').onclick=()=>zoom(1/1.37);
$('fit').onclick=()=>frame();$('center').onclick=()=>frame('selection');
$('flat').onclick=()=>{view.flat=true;view.turn=0;syncView();frame()};
$('iso').onclick=()=>{view.flat=false;view.turn=-.46;syncView();frame()};
$('ccw').onclick=()=>{view.turn-=Math.PI/8;draw()};
$('cw').onclick=()=>{view.turn+=Math.PI/8;draw()};
function hit(x,y,nodesOnly=false){
  const {xy}=current();
  const dist=([u,v])=>hypot(x-u,y-v);
  let best=19,item;
  for(const n of m.net.nodes){
    const d=dist(xy(n));
    if(d<=best&&!(tool==='join'&&n.i===m.anchor)){best=d;item={kind:'node',i:n.i}}
  }
  if(item||nodesOnly)return item;
  for(const [i,o] of m.data.props.entries()){
    const [u,v]=xy(o),t=xy(o,o.height)[1];
    const d=hypot(x-u,y-limit(y,t,v));
    if(d<best){best=d;item={kind:'prop',i}}
  }
  if(item)return item;
  best=max(11,8*view.s);
  for(const e of m.net.edges)for(const p of e.pts){
    const d=dist(xy(p));if(d<best){item={kind:'edge',i:e.id};best=d}
  }
  return item
}
function tap(x,y){
  const target=hit(x,y,tool!=='pick');
  if(tool==='pick'){
    if(target)mark(target.kind,target.i);
    return
  }
  if(tool==='fork'||tool==='helix'){
    if(target)insert(tool,target.i);else message('番号が付いた地点を選んでください');
    return
  }
  const pos=current().world(x,y,tool==='extend'?m.data.nodes[m.anchor].y:0);
  const X=limit(round(pos.x),-5000,5000),Z=limit(round(pos.z),-5000,5000);
  if(tool==='extend'||tool==='join'){
    if(m.net.nodes[m.anchor].out.length>1){message('ここにはすでに2本の出口があります',true);return}
    if(target){
      if(run(()=>m.connect(m.anchor,target.i)))setTool('pick')
    }else if(tool==='extend')run(()=>m.append(m.anchor,X,Z));
    else message('つなぐ先の地点を選んでください')
  }else{
    run(()=>{
      const index=m.data.props.push({x:X,z:Z,type:tool,height:tool==='beacon'?85:54})-1;
      m.mark('prop',index)
    });
    setTool('pick')
  }
}
const touches=new Map();
let drag=null,pinch=null;
function position(e){
  const rect=board.getBoundingClientRect();
  return [e.clientX-rect.left,e.clientY-rect.top]
}
function distance(){
  const [[x,y],[u,v]]=[...touches.values()];
  return {x:(x+u)/2,y:(y+v)/2,r:max(1,hypot(x-u,y-v))}
}
function pan(a,b){
  const proj=current(),u=proj.world(...a),v=proj.world(...b);
  view.x+=u.x-v.x;view.z+=u.z-v.z;draw()
}
board.onpointerdown=e=>{
  if(e.button!==0||touches.size>=2)return;
  board.setPointerCapture(e.pointerId);
  const [x,y]=position(e);touches.set(e.pointerId,[x,y]);
  if(touches.size===2){
    if(drag?.old){m.restore(drag.old);refresh()}
    drag=null;pinch=distance();return
  }
  const target=tool==='pick'&&hit(x,y);
  drag={x,y,last:[x,y],orig:current(),target,moved:false}
};
board.onpointermove=e=>{
  const [x,y]=position(e);
  if(!touches.has(e.pointerId)){
    if(e.pointerType!=='touch'&&(tool==='join'||tool==='extend')){cursor=[x,y];draw()}
    return
  }
  touches.set(e.pointerId,[x,y]);
  if(pinch&&touches.size===2){
    const now=distance();
    pan([pinch.x,pinch.y],[now.x,now.y]);zoom(now.r/pinch.r,now.x,now.y);pinch=now;return
  }
  if(!drag)return;
  if(!drag.moved&&hypot(x-drag.x,y-drag.y)<5)return;
  drag.moved=true;board.classList.add('grabbing');
  const t=drag.target;
  if(!t||t.kind==='edge')pan(drag.last,[x,y]);
  else{
    if(!drag.old){m.mark(t.kind,t.i);drag.old=m.capture()}
    const base=(t.kind==='node'?drag.old.data.nodes:drag.old.data.props)[t.i];
    const a=drag.orig.world(x,y),b=drag.orig.world(drag.x,drag.y);
    const pos={x:limit(round(base.x+a.x-b.x),-5000,5000),z:limit(round(base.z+a.z-b.z),-5000,5000)};
    try{
      if(t.kind==='node')m.setNode(t.i,pos);
      else Object.assign(m.data.props[t.i],pos);
      m.refresh(true);draw()
    }catch(err){m.restore(drag.old);drag=null;message(err.message,true);refresh();return}
  }
  drag.last=[x,y]
};
function lift(e){
  if(!touches.delete(e.pointerId))return;
  if(touches.size<2)pinch=null;
  board.classList.remove('grabbing');
  if(!drag)return;
  if(drag.old){
    if(e.type==='pointerup'){m.finish(drag.old);refresh(true)}
    else{m.restore(drag.old);refresh()}
  }else if(!drag.moved&&e.type==='pointerup')tap(...position(e));
  drag=null
}
board.onpointerup=board.onlostpointercapture=board.onpointercancel=lift;
board.onpointerleave=()=>{cursor=null;draw()};
board.addEventListener('wheel',e=>{
  e.preventDefault();zoom(Math.exp(-limit(e.deltaY,-165,165)*.0023),...position(e))
},{passive:false});
window.addEventListener('keydown',e=>{
  if($('filemenu').open||e.target.matches('input, select')||drag)return;
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
    e.preventDefault();undo(e.shiftKey||e.key.toLowerCase()==='y')
  }else if(e.key==='Escape')setTool('pick');
  else if(e.key==='Delete'&&!e.repeat)$('del').click()
});
$('files').onclick=()=>{
  $('saveInfo').textContent=count()+' ・ '+m.data.nodes.length+' 地点 ・ '+m.data.links.length+' 区間　'+$('saved').textContent;
  $('filemenu').showModal()
};
$('closeFiles').onclick=()=>$('filemenu').close();
function replace(data,demo=false){
  try{
    m.replace(data);
    if(demo)m.mark('edge',4);
    setTool('pick');refresh(true);
    view.flat=false;view.turn=-.46;syncView();frame(demo?'demo':'all');
    message('マップを読み込みました')
  }catch(e){message(e.message,true)}
  $('filemenu').close()
}
$('blank').onclick=()=>{
  const data=Routes.blank();
  data.nodes.push({x:0,z:180,y:0,a:0});data.links.push({from:0,to:1,pull:35});
  replace(data);mark('node',1);frame('new')
};
$('original').onclick=()=>replace(spiralMap,true);
$('rushSample').onclick=()=>replace(rushMap);
$('hanabi').onclick=()=>replace(hanabiMap);
$('bay').onclick=()=>replace(RouteDraft.convert(bayMap));
$('open').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const file=$('file').files[0];if(!file)return;
  try{
    if(file.size>120000)throw Error();
    const data=JSON.parse(await file.text());
    replace(data.version===2?data:RouteDraft.convert(data))
  }catch{$('filemenu').close();message('対応するマップのJSONを選んでください',true)}
  $('file').value=''
};
$('download').onclick=()=>{
  const a=document.createElement('a');
  const url=URL.createObjectURL(new Blob([JSON.stringify(m.data,null,2)],{type:'application/json'}));
  a.href=url;a.download='skyline-network.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);$('filemenu').close()
};
loadDraft();syncView();refresh();frame(sample?'demo':'all');
if(warning)message(warning,true);
let resizeTimer;
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(draw,80)});
