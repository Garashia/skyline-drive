// The inverse is defined on a horizontal editing plane. Height stays fixed
// while dragging. The orthographic view exaggerates height to separate decks.
function projection(view,w,h){
  const {sin,cos}=Math,a=sin(view.turn),b=cos(view.turn),s=view.s;
  const k=view.flat?1:.55,vertical=view.flat?0:1.65;
  function xy(p,y=p.y||0){
    const u=p.x-view.x,v=p.z-view.z;
    return [w/2+s*(b*u+a*v),h/2+view.dy+s*(k*(a*u-b*v)-vertical*y)]
  }
  function world(x,y,height=0){
    const u=(x-w/2)/s,v=((y-h/2-view.dy)/s+height*vertical)/k;
    return {x:view.x+b*u+a*v,z:view.z+a*u-b*v}
  }
  return {xy,world,a,b,k,vertical,s,w,h}
}
function frameMap(canvas,m,v,mode='all'){
  const {width:w,height:h}=canvas.getBoundingClientRect();
  const small=w<640;
  v.dy=h<380?8:small?11:30;
  let points=m.net.nodes;
  if(mode==='demo'){
    points=m.net.edges.slice(0,5).filter(e=>e.id!==2).flatMap(e=>e.pts);
    points=points.concat([{x:106,z:328,y:32},{x:174,z:222,y:66}])
  }else if(mode==='new'){
    points=points.concat([{x:0,z:420,y:0}])
  }else if(mode==='all'){
    points=points.concat(m.net.edges.flatMap(e=>e.pts),m.data.props.map(p=>({...p,y:p.height})))
  }else if(mode==='selection'){
    if(m.pick.kind==='edge')points=m.net.edges[m.pick.i].pts;
    else points=[m.point]
  }
  const proj=projection({...v,x:0,z:0,s:1,dy:0},0,0);
  let x0=Infinity,y0=x0,x1=-x0,y1=-x0;
  for(const p of points){
    const [x,y]=proj.xy(p);
    x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x,x1);y1=Math.max(y,y1)
  }
  const left=mode==='demo'?.87:.78;
  const size=Routes.clamp(Math.min((w*left)/Math.max(115,x1-x0),Math.max(90,h-(h<380?114:small?148:209))/Math.max(100,y1-y0)),.015,3.9);
  v.s=mode==='selection'?Math.max(v.s,Math.min(size,2.1)):size;
  Object.assign(v,proj.world((x0+x1)/2,(y0+y1)/2))
}
function drawStudio(canvas,m,view,tool,cursor){
  const {c,w,h,path,dot,label,box}=plot(canvas);
  const P=projection(view,w,h),{xy,world,s,k,vertical,a,b}=P;
  const {max,min,ceil,floor,hypot,abs}=Math;
  const {nodes,edges,errors}=m.net;
  const selected=(kind,i)=>m.pick.kind===kind&&m.pick.i===i;
  const small=w<570,tiny=h<365;
  const mint='#61fbe0',gold='#ffbe70',red='#ff7f83',dark='#092137';
  const grad=c.createRadialGradient(.54*w,.46*h,2,.5*w,.5*h,max(w,h)*.79);
  grad.addColorStop(0,'#17344b');grad.addColorStop(.61,'#0d2134');grad.addColorStop(1,'#081527');
  c.fillStyle=grad;c.fillRect(0,0,w,h);
  const step=[5,10,25,50,100,200,500,1000,2000,5000].find(i=>i*s>=26)||5000;
  const span=ceil(hypot(w,h)/s/k/step)*step;
  c.lineCap='round';c.lineJoin='round';
  for(let dim of ['x','z']){
    const other=dim==='x'?'z':'x';
    for(let i=floor((view[dim]-span)/step);i<=(view[dim]+span)/step;i++){
      const q=t=>xy({[dim]:step*i,[other]:view[other]+t});
      path([q(-span),q(span)],i%5===0?'#749fbc33':'#71a2c319')
    }
  }
  const width=max(5.8,min(90,14.4*s));
  const girder=Routes.clamp(3*s,2,7);
  const depth=p=>p.z*b-p.x*a-(p.y||0)*.6;
  const visible=([x,y],r=50)=>x>-r&&x<w+r&&y>-r&&y<h+r;
  function face(pts,color){
    c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);
    c.closePath();c.fillStyle=color;c.fill()
  }
  // Bridge shadows, vertical height guides and the ground-level footprints.
  for(const e of edges){
    const pts=e.pts.map(p=>xy(p,-3));
    path(pts,'#02091861',width+5);path(pts,'#07101ebb',width+1)
  }
  const spans=edges.map(()=>[]);
  for(const e of edges){
    const focus=selected('edge',e.id);
    const failed=errors.some(t=>t.id===e.id);
    const hue=failed?red:e.turns?gold:focus?mint:'#61d5e9';
    let next=30,post=20;
    for(const p of e.pts){
      const q=e.pts[p.j+1];if(!q)break;
      const u=xy(p),v=xy(q);
      if(!visible(u,100)&&!visible(v,100))continue;
      if(vertical&&p.s>=post&&p.y>3){
        path([xy(p,0),u],'#33576f',max(1.5,2.8*s));
        path([xy(p,0),u],'#98aec150',1);post=p.s+41
      }
      const arrow=p.s>=next;
      if(arrow)next=p.s+max(40,54/s);
      spans[e.id].push({p,q,u,v,dir:depth(p),open:p.open||q.open,focus,hue,arrow,failed})
    }
  }
  // Group short straight runs for smooth, continuous road boundaries.
  const runs=[];
  for(const e of edges){
    let run;
    for(const seg of spans[e.id]){
      if(!run||seg.open!==run.open||seg.p.s-run.p.s>20||run.q!==seg.p){
        run={...seg,list:[]};runs.push(run)
      }
      run.q=seg.q;run.list.push(seg);
    }
  }

  function paintProp(item,i){
    const color=errors.some(q=>q.prop===i)?red:item.type==='building'?'#b8a2ff':'#ff997f';
    const [x,y]=xy(item),t=xy(item,item.height)[1],r=Routes.clamp(s*10,6,50);
    if(!visible([x,y],abs(t-y)+40))return;
    const active=selected('prop',i);
    if(active)dot(x,y,r+5,color+'40',color,2);
    if(!vertical){
      dot(x,y,r,dark,color);label(item.type==='building'?'B':'T',x,y,color,11);return
    }
    if(item.type==='building'){
      const w=r*1.35;
      const corner=(u,v,h)=>[x+u*w,h+v*w*.44];
      for(const j of [-1,1]){
        face([corner(0,1,y),corner(j,0,y),corner(j,0,t),corner(0,1,t)],j===1?'#433e73':'#252f56');
        path([corner(j,0,y),corner(j,0,t)],color,1.4);
        for(let l=t+4;l<y;l+=max(4,5*s))path([corner(j,0,l),corner(0,1,l)],color+'76',1)
      }
      face([corner(0,-1,t),corner(1,0,t),corner(0,1,t),corner(-1,0,t)],color)
    }else{
      const h=y-t;
      for(const j of [-1,1]){
        path([[x+r*j,y],[x+r*.39*j,t+h*.53],[x+r*.22*j,t+h*.26],[x,t+h*.15]],color,max(1.5,s*1.45));
        path([[x+r*j,y],[x-r*.39*j,t+h*.53],[x+r*.22*j,t+h*.26]],color+'b8',max(1,s*.9))
      }
      path([[x,t+h*.31],[x,t]],color,max(1.5,s));
      dot(x,t,2.9,'#ffe5c4',color+'43',6);
      for(const level of [.38,.43,.26]){
        c.beginPath();c.ellipse(x,t+h*level,r*(level===.26?.46:.76),r*.26,0,0,2*Math.PI);
        c.fillStyle=dark;c.fill();c.strokeStyle=color;c.lineWidth=2;c.stroke()
      }
      dot(x,y,4,dark,color)
    }
  }
  for(const [i,item] of m.data.props.entries())runs.push({item,i,dir:depth(item)});
  runs.sort((a,b)=>b.dir-a.dir);
  for(const run of runs){
    if(run.item){paintProp(run.item,run.i);continue}
    const {p,q,hue,focus,list,open}=run,pts=[p,...list.map(t=>t.q)].map(t=>xy(t));
    const rail=side=>[p,...list.map(t=>t.q)].map(t=>{
      const [x,y]=xy(t),r=side*width*.53,phi=t.a+view.turn;
      return [x+r*Math.cos(phi),y+r*k*Math.sin(phi)]
    });
    const left=rail(-1),right=rail(1);
    const surface=left.concat([...right].reverse());
    if(vertical){
      for(const rim of [left,right]){
        const wall=rim.concat([...rim].reverse().map(([x,y])=>[x,y+girder]));
        face(wall,'#070f20')
      }
    }
    const fill=run.failed?'#7f3e50':focus?(hue===gold?'#634332':'#135761'):'#1a3d55';
    face(surface,fill);path(surface,fill,.85);
    for(const side of [-1,1])if(open!==side){
      const rim=side===1?right:left;
      if(focus)path(rim,hue+'49',5);
      path(rim,hue,focus?2.1:1.55)
    }
    if(width>8)path(pts,focus?'#fff1caab':'#9ecad67d',.9,[4,6]);
    for(const seg of list)if(seg.arrow){
      const [x,y]=seg.u,[u,v]=seg.v;
      c.save();c.translate(x,y);c.rotate(Math.atan2(v-y,u-x));
      const r=min(7,width*.38);
      face([[-r,-r*.78],[r*1.18,0],[-r,r*.78],[-r*.52,0]],focus?'#fff7d9':'#9bfff2');
      c.restore()
    }
  }
  if((tool==='join'||tool==='extend')&&cursor){
    path([xy(nodes[m.anchor]),cursor],mint,2,[6,6]);dot(...cursor,5,dark,mint)
  }
  const badges=[];
  for(const n of [...nodes].sort((a,b)=>a.y-b.y)){
    const [x,y]=xy(n),sel=selected('node',n.i),source=tool!=='pick'&&m.anchor===n.i;
    const start=n.i===m.data.start,branch=n.out.length>1,merge=n.ins.length>1;
    const col=errors.some(t=>t.point===n.i)?red:sel||source?mint:branch||merge?'#f5d590':start?mint:'#bcf1fb';
    const r=small?9:11;
    if(sel||source)dot(x,y,r+6,mint+'34',mint+'8c',1);
    dot(x,y,r,sel||source?col:dark,col,2);
    label(String(n.i+1),x,y+.5,sel||source?dark:col,n.i>98?8:10.5);
    if(sel||source){
      const phi=n.a*Routes.rad+view.turn;
      const rad=Math.atan2(-k*Math.cos(phi),Math.sin(phi));
      c.save();c.translate(x,y);c.rotate(rad);
      path([[r+6,0],[r+27,0]],mint,1.7);
      face([[r+25,-4],[r+33,0],[r+25,4]],mint);c.restore()
    }
    if(s>.42&&(start||branch||merge||n.ins.some(i=>edges[i].turns)||n.out.some(i=>edges[i].turns))){
      const text=start?'START':branch?'分岐':merge?'合流':(n.ins.some(i=>edges[i].turns)?'出口 ':'入口 ')+n.y+' m';
      badges.push({text,x:x+(start||branch||merge?18:-85),y,col})
    }
  }
  for(const {text,x,y,col} of badges){
    const w=text.length>4?68:45;
    box(x,y-10,w,20,'#071627eb',col+'55',6);label(text,x+w/2,y+.5,col,10)
  }
  if(view.flat){
    for(const e of edges)if(e.turns){
      const p=Routes.at(e,e.len/(e.turns*2)),[x,y]=xy(p);
      box(x-30,y-11,60,22,dark,gold,6);label(e.turns+' 周',x,y,gold,11)
    }
  }
  if(!small&&!tiny){
    const n=step*(step*s<42?2:1),x=23,y=h-85;
    path([[x,y-4],[x,y],[x+n*s,y],[x+n*s,y-4]],'#a6c6d8',1.5);
    label(n+' m',x,y-14,'#bbd7e6',10,'left');
    const u=w-44,v=48;
    dot(u,v,24,'#0a1a2cad','#4e758c',1);
    c.save();c.translate(u,v);c.rotate(view.turn);
    face([[0,-18],[-7,9],[0,5],[7,9]],mint);c.restore();
    label('+Z',u,v+37,'#a5bdcc',10)
  }
  return P
}
