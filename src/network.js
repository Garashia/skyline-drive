// Free roads. Directed links, shared three-dimensional junctions and a
// distance coordinate per link keep vertically stacked decks independent.
const Routes=(()=>{
  const {abs,atan2,cos,sin,sqrt,hypot,ceil,min,max,floor,round,PI}=Math;
  const rad=PI/180,turn=PI*2,clamp=(n,a,b)=>max(a,min(n,b));
  const angle=a=>atan2(sin(a),cos(a));
  const vec=(p,d=0,h=0,t=0)=>[p.x+cos(p.a)*d+sin(p.a)*t,p.y+h,p.z-sin(p.a)*d+cos(p.a)*t];
  const blank=()=>({version:2,start:0,sky:0,nodes:[{x:0,z:0,y:0,a:0}],links:[],props:[]});
  function parse(data){
    const fail=()=>{throw Error('立体マップの形式または数値が不正です')};
    function n(value,a,b){
      if(!Number.isInteger(value)||value<a||value>b)fail();
      return value
    }
    if(!data||data.version!==2||!Array.isArray(data.nodes)||!Array.isArray(data.links)||
      !Array.isArray(data.props)||!data.nodes.length||data.nodes.length>100||data.links.length>128||data.props.length>90)fail();
    const coord=v=>n(v,-5000,5000),node=i=>n(i,0,data.nodes.length-1);
    const nodes=data.nodes.map(p=>({x:coord(p.x),z:coord(p.z),y:n(p.y,-8,160),a:n(p.a,-180,180)}));
    const links=data.links.map(e=>{
      const from=node(e.from),to=node(e.to);
      if(from===to)fail();
      if(e.turns!==undefined){
        if(e.hand!==1&&e.hand!==-1)fail();
        const a=nodes[from],b=nodes[to];
        if(a.x!==b.x||a.z!==b.z||a.a!==b.a)fail();
        return {from,to,radius:n(e.radius,36,220),turns:n(e.turns,1,4),hand:e.hand}
      }
      return {from,to,pull:n(e.pull??35,14,80)}
    });
    const props=data.props.map(p=>{
      if(p.type!=='building'&&p.type!=='beacon')fail();
      return {type:p.type,x:coord(p.x),z:coord(p.z),height:n(p.height,12,170)}
    });
    return {version:2,start:node(data.start),sky:n(data.sky,0,3),nodes,links,props}
  }
  function ramp(t,b){
    if(t<b)return t*t/(2*b*(1-b));
    if(t>1-b)return 1-(1-t)**2/(2*b*(1-b));
    return (t-b*.5)/(1-b)
  }
  // Link endpoints have the same tangent as their junction. The helix control
  // pair shares X, Z and heading but can span several revolutions in Y.
  function evaluate(e,A,B,t){
    const a=A.a*rad,b=B.a*rad;
    if(e.turns){
      const r=e.radius*e.hand,h=a+turn*t*e.turns*e.hand;
      return {x:A.x+r*(cos(a)-cos(h)),z:A.z+r*(sin(h)-sin(a)),
        y:A.y+(B.y-A.y)*ramp(t,.045/e.turns),a:angle(h)}
    }
    const arm=hypot(B.x-A.x,B.z-A.z)*e.pull/100;
    const f=1-t;
    const axis=(p,q,r,s)=>p+(q-p)*t*t*(3-2*t)+3*arm*t*f*(f*r-t*s);
    const speed=(p,q,r,s)=>2*(q-p)*t*f+arm*((1-4*t+3*t*t)*r+(3*t*t-2*t)*s);
    const x=axis(A.x,B.x,sin(a),sin(b)),z=axis(A.z,B.z,cos(a),cos(b));
    const dir=atan2(speed(A.x,B.x,sin(a),sin(b)),speed(A.z,B.z,cos(a),cos(b)));
    const entry=A.out?.length>1?.3:A.afterSpiral?.18:0,exit=B.ins?.length>1?.3:B.beforeSpiral?.18:0;
    const progress=clamp((t-entry)/(1-entry-exit),0,1);
    return {x,z,y:A.y+(B.y-A.y)*ramp(progress,.19),a:dir}
  }
  function indexAt(edge,s){
    let l=0,h=edge.pts.length-1;
    while(h>l+1){const m=(h+l)>>1;if(edge.pts[m].s<=s)l=m;else h=m}
    return l
  }
  function at(e,s){
    s=clamp(s,0,e.len);
    const j=indexAt(e,s),a=e.pts[j],b=e.pts[j+1],k=(s-a.s)/max(.000001,b.s-a.s);
    return {id:e.id,s,j,x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k,y:a.y+(b.y-a.y)*k,
      a:a.a+angle(b.a-a.a)*k,grade:a.grade+(b.grade-a.grade)*k,k:a.k+(b.k-a.k)*k,d:0}
  }
  const hash=(x,z)=>floor(x/20)*2048+floor(z/20);
  function nearby(grid,x,z,n=1){
    const rows=[],key=hash(x,z);
    for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){
      const found=grid.get(key+i*2048+j);if(found)rows.push(found)
    }
    return rows
  }
  function compile(input,quick=false){
    const data=parse(input),edges=[],nodes=data.nodes.map((n,i)=>({...n,i,out:[],ins:[]}));
    const grid=new Map(),errors=[];
    let length=0,metres=0,steep=0,radius=Infinity;
    const issue=(msg,id=-1,point=-1,prop=-1)=>{
      if(errors.length<12&&!errors.some(e=>e.id===id&&e.msg===msg))errors.push({msg,id,point,prop})
    };
    data.links.forEach((e,i)=>{nodes[e.from].out.push(i);nodes[e.to].ins.push(i);if(e.turns){nodes[e.to].afterSpiral=true;nodes[e.from].beforeSpiral=true}});
    for(const [id,link] of data.links.entries()){
      const A=nodes[link.from],B=nodes[link.to],chord=hypot(A.x-B.x,A.z-B.z);
      const scale=link.turns?turn*link.turns*link.radius:chord;
      metres+=scale;
      if(metres>36000)throw Error('道路の合計が長すぎます。36 km以内にしてください');
      if(!link.turns&&chord<24)issue('地点を24 m以上離してください',id);
      if(link.turns&&abs(A.y-B.y)<10*link.turns)issue('螺旋の高低差は1周10 m以上必要です',id);
      const pts=[],steps=max(10,ceil(scale/(link.turns?3.6:3.2)));
      let s=0;
      for(let j=0;j<=steps;j++){
        const p=evaluate(link,A,B,j/steps),prev=pts[j-1];
        if(prev)s+=hypot(p.x-prev.x,p.z-prev.z);
        pts.push({...p,s,j,id,open:0})
      }
      const edge={...link,id,pts,len:s,minRadius:Infinity,grade:0,join:[],exit:[]};
      for(let j=0;j<pts.length;j++){
        const p=pts[j],prev=pts[max(0,j-1)],next=pts[min(steps,j+1)],ds=max(.0001,next.s-prev.s);
        p.k=angle(next.a-prev.a)/ds;
        p.grade=j===0||j===steps?0:(next.y-prev.y)/ds;
        edge.grade=max(edge.grade,abs(p.grade));
        edge.minRadius=min(edge.minRadius,1/abs(p.k));
      }
      if(edge.minRadius<21)issue('急カーブです。地点の向きや距離を調整してください',id);
      if(edge.grade>.20)issue('勾配が20%を超えます。高低差を減らしてください',id);
      steep=max(steep,edge.grade);radius=min(radius,edge.minRadius);
      length+=s;edges.push(edge)
    }
    // Let the two road surfaces share an open, drivable throat up to the
    // divider. Store the bounds on the two links for local surface tracking.
    for(const n of nodes){
      for(const outgoing of [true,false]){
        const list=outgoing?n.out:n.ins;
        if(list.length<2)continue;
        if(list.length>2){issue('1地点の入口と出口はそれぞれ2本までです',-1,n.i);continue}
        const [u,v]=list.map(i=>edges[i]);
        let distance=0,order=0,split=false;
        const maxS=min(160,.74*min(u.len,v.len));
        for(let s=1;s<maxS;s++){
          const a=at(u,outgoing?s:u.len-s),b=at(v,outgoing?s:v.len-s);
          const lateral=(b.x-a.x)*cos(a.a)-(b.z-a.z)*sin(a.a);
          if(abs(lateral)>.8&&!order)order=Math.sign(lateral);
          distance=s;
          if(abs(a.y-b.y)>.55){issue('分岐と合流は同じ高さでつないでください',v.id);break}
          if(abs(lateral)>14.3){split=true;break}
        }
        if(!split)issue('枝道の間隔を広げてください',v.id);
        if(order<0)list.reverse();
        for(let k=0;k<2;k++){
          const edge=edges[list[k]],side=k===0?1:-1;
          const record={id:list[1-k],d:distance+2,side};
          (outgoing?edge.join:edge.exit).push(record);
          for(const p of edge.pts)if((outgoing?p.s:edge.len-p.s)<distance+1.5)p.open=side
        }
      }
    }
    // Spatial buckets keep clearance checks local, even for multi-level loops.
    for(const e of edges)for(const p of e.pts){
      const key=hash(p.x,p.z);
      if(!quick)for(const bucket of nearby(grid,p.x,p.z))for(const q of bucket){
        if(abs(q.y-p.y)>=8.6||(p.x-q.x)**2+(p.z-q.z)**2>=14.4**2)continue;
        const g=edges[q.id],u=p.s,v=q.s;
        if(q.id===p.id&&abs(u-v)<32)continue;
        if(e.from===g.to&&u+g.len-v<34||e.to===g.from&&e.len-u+v<34)continue;
        if(e.from===g.from&&e.join.some(a=>a.id===g.id&&max(u,v)<a.d+11))continue;
        if(e.to===g.to&&e.exit.some(a=>a.id===g.id&&max(e.len-u,g.len-v)<a.d+11))continue;
        issue('車道が重なります。高低差か間隔を広げてください',p.id)
      }
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(p)
    }
    for(const [i,p] of data.props.entries()){
      for(const bucket of nearby(grid,p.x,p.z,2))if(bucket.some(q=>abs(q.x-p.x)<21&&abs(q.z-p.z)<21)){
        issue('建物を車道から離してください',-1,-1,i);break
      }
      if(data.props.slice(0,i).some(q=>abs(q.x-p.x)<25&&abs(q.z-p.z)<25))issue('建物が重なっています',-1,-1,i)
    }
    if(!edges.length)issue('道路を1本以上作ってください');
    else if(!nodes[data.start].out.length)issue('スタート地点から出る道路がありません',-1,data.start);
    return {data,nodes,edges,grid,length,steep,radius,errors,
      forks:nodes.filter(n=>n.out.length>1).length,merges:nodes.filter(n=>n.ins.length>1).length}
  }
  // Project only onto the current deck and connected neighbours in a small
  // longitudinal window. Never take a global XY nearest point on a spiral.
  function locate(net,old,x,z){
    const e=net.edges[old.id],candidates=[[e.id,old.s]];
    const start=old.s<14,end=e.len-old.s<14;
    if(start)for(const id of net.nodes[e.from].ins)candidates.push([id,net.edges[id].len]);
    if(end)for(const id of net.nodes[e.to].out)candidates.push([id,0]);
    for(const g of e.join)if(old.s<g.d+3)candidates.push([g.id,old.s]);
    for(const g of e.exit)if(e.len-old.s<g.d+3)candidates.push([g.id,net.edges[g.id].len-e.len+old.s]);
    let score=Infinity,best=e,s=old.s;
    for(const [id,station] of candidates){
      const edge=net.edges[id],points=edge.pts,lo=indexAt(edge,station-13),hi=indexAt(edge,station+13);
      for(let i=lo;i<=hi;i++){
        const p=points[i],q=points[i+1],dx=q.x-p.x,dz=q.z-p.z,ds=q.s-p.s;
        const t=clamp(((x-p.x)*dx+(z-p.z)*dz)/(ds*ds||1),0,1);
        const d=(x-p.x-dx*t)**2+(z-p.z-dz*t)**2;
        if(d<score-1e-9){
          best=edge;s=p.s+ds*t;score=d
        }
      }
    }
    const f=at(best,s),dx=x-f.x,dz=z-f.z;
    f.d=dx*cos(f.a)-dz*sin(f.a);
    f.along=dx*sin(f.a)+dz*cos(f.a);
    return f
  }
  function pace(net,f,lateral=4.65){
    let speed=74;
    function visit(edge,from,offset){
      for(let s=from;s<=edge.len&&offset+s-from<=260;s+=6){
        const k=abs(at(edge,s).k);
        if(k>.0007)speed=min(speed,sqrt(lateral/k+6.6*max(0,offset+s-from-9)))
      }
      const next=offset+edge.len-from;
      if(next<260)for(const id of net.nodes[edge.to].out)visit(net.edges[id],0,next)
    }
    visit(net.edges[f.id],f.s,0);
    return speed
  }
  function encode(data,id=-1){
    return '#road='+btoa(JSON.stringify(parse(data))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')+'&edge='+id
  }
  function decode(hash){
    if(hash.length>36000)throw Error('リンクが長すぎます');
    const args=new URLSearchParams(hash.slice(1)),code=args.get('road');
    const data=parse(JSON.parse(atob(code.replace(/-/g,'+').replace(/_/g,'/'))));
    return {data,id:Number(args.get('edge')??-1)}
  }
  function load(hash,sample){
    if(hash!=='#spiral'&&!hash.startsWith('#road='))return null;
    try{
      const {data,id}=hash==='#spiral'?{data:sample,id:-1}:decode(hash);
      const net=compile(data);
      if(net.errors.length)return null;
      net.first=Number.isInteger(id)&&net.edges[id]?id:net.nodes[data.start].out[0];
      return net
    }catch{return null}
  }
  return {blank,parse,compile,at,vec,nearby,evaluate,locate,pace,encode,decode,load,rad,angle,clamp}
})();
