// Editing uses the same link definitions as the simulator. Drag previews do
// not enter the undo stack until the pointer is released.
class RouteDraft{
  constructor(data){
    this.data=Routes.parse(data);
    this.pick={kind:'node',i:this.data.start};
    this.undo=[];this.redo=[];this.refresh()
  }
  refresh(quick=false){this.net=Routes.compile(this.data,quick)}
  mark(kind,i){this.pick={kind,i}}
  get anchor(){
    return this.pick.kind==='edge'?this.data.links[this.pick.i].to:
      this.pick.kind==='node'?this.pick.i:this.data.start
  }
  get point(){
    const i=this.pick.i;
    if(this.pick.kind==='edge'){
      const edge=this.net.edges[i];
      return Routes.at(edge,edge.len*(edge.turns?.32:.5))
    }
    return (this.pick.kind==='prop'?this.data.props:this.data.nodes)[i]
  }
  capture(){return {data:Routes.parse(this.data),pick:{...this.pick}}}
  restore(s){this.data=s.data;this.pick=s.pick;this.refresh()}
  finish(old){
    this.refresh();
    if(JSON.stringify(old.data)===JSON.stringify(this.data))return;
    this.undo.push(old);if(this.undo.length>64)this.undo.shift();
    this.redo.length=0
  }
  change(op){
    const old=this.capture();
    try{op();this.finish(old)}catch(err){this.restore(old);throw err}
  }
  history(redo){
    const stack=redo?this.redo:this.undo;
    if(stack.length){(redo?this.undo:this.redo).push(this.capture());this.restore(stack.pop())}
  }
  replace(data){this.change(()=>{this.data=Routes.parse(data);this.mark('node',this.data.start)})}
  // Moving or rotating either port of a helix moves the entire vertical stack.
  setNode(i,patch){
    const {nodes,links}=this.data;
    const connected=new Set([i]);
    for(const j of connected)for(const e of links)if(e.turns&&(e.from===j||e.to===j)){
      connected.add(e.from);connected.add(e.to)
    }
    for(const j of connected){
      for(const key of ['x','z','a'])if(patch[key]!==undefined)nodes[j][key]=patch[key]
    }
    if(patch.y!==undefined)nodes[i].y=patch.y
  }
  append(from,x,z,a=null){
    const {nodes,links}=this.data,A=nodes[from];
    if(Math.hypot(x-A.x,z-A.z)<24)throw Error('24 m以上離れた場所を選んでください');
    if(a===null)a=Math.round(Math.atan2(x-A.x,z-A.z)/Routes.rad);
    const to=nodes.push({x:Math.round(x),z:Math.round(z),a,y:A.y})-1;
    links.push({from,to,pull:35});this.mark('node',to);
    return to
  }
  connect(from,to){
    if(from===to)throw Error('別の地点を選んでください');
    if(this.net.nodes[to].ins.length>=2)throw Error('ここにはすでに2本の入口があります');
    if(this.data.links.some(e=>e.from===from&&e.to===to))throw Error('すでにつながっています');
    this.data.links.push({from,to,pull:35});
    this.mark('edge',this.data.links.length-1)
  }
  branch(i){
    const A=this.net.nodes[i],a=A.a*Routes.rad;
    if(A.out.length>=2)throw Error('ここにはすでに2本の出口があります');
    const place=d=>this.append(i,A.x+Math.sin(a)*198+Math.cos(a)*d,A.z+Math.cos(a)*198-Math.sin(a)*d,A.a);
    if(!A.out.length){place(-65);place(65)}
    else{
      const edge=this.net.edges[A.out[0]],p=Routes.at(edge,Math.min(62,edge.len));
      place((p.x-A.x)*Math.cos(a)-(p.z-A.z)*Math.sin(a)>2?-88:88)
    }
    this.mark('node',i)
  }
  spiral(i){
    const {nodes,links}=this.data,A=nodes[i];
    const delta=A.y<=128?32:-32;
    const to=nodes.push({...A,y:A.y+delta})-1;
    for(const e of links)if(e.from===i)e.from=to;
    links.push({from:i,to,turns:2,radius:68,hand:1});
    this.mark('edge',links.length-1)
  }
  split(i){
    const {nodes,links}=this.data,e=this.net.edges[i];
    if(e.turns||e.len<55)throw Error('55 m以上の通常道路を選んでください');
    const p=Routes.at(e,e.len/2),r=Math.round;
    const id=nodes.push({x:r(p.x),y:r(p.y),z:r(p.z),a:r(p.a/Routes.rad)})-1;
    links[i]={from:e.from,to:id,pull:35};
    links.push({from:id,to:e.to,pull:35});this.mark('node',id)
  }
  remove(){
    const {kind,i}=this.pick,d=this.data;
    if(kind==='prop'){d.props.splice(i,1);this.mark('node',d.start);return}
    if(kind==='edge'){
      const [e]=d.links.splice(i,1);
      if(e.turns&&!d.links.some(q=>q.to===e.to||q.from===e.from)){
        // Collapsing an inserted spiral rejoins its former continuation.
        for(const q of d.links)if(q.from===e.to)q.from=e.from;
        if(d.start===e.to)d.start=e.from;
        d.nodes.splice(e.to,1);
        for(const q of d.links){if(q.from>e.to)q.from--;if(q.to>e.to)q.to--}
        if(d.start>e.to)d.start--;
        if(e.from>e.to)e.from--
      }
      this.mark('node',e.from);return
    }
    if(d.nodes.length===1)throw Error('最後の地点は削除できません');
    d.nodes.splice(i,1);
    d.links=d.links.filter(e=>e.from!==i&&e.to!==i);
    for(const e of d.links){if(e.from>i)e.from--;if(e.to>i)e.to--}
    if(d.start===i)d.start=d.links[0]?.from??0;
    else if(d.start>i)d.start--;
    this.mark('node',d.start)
  }
  static convert(v1){
    const d=Tracks.parse(v1),road=Tracks.compile(d),data=Routes.blank();
    data.nodes=[];
    for(let z=0;z<=4500;z+=150){
      data.nodes.push({x:Math.round(road.x(z)),z,y:Math.round(road.y(z)),a:Math.round(road.dir(z)/Routes.rad)});
      if(z)data.links.push({from:z/150-1,to:z/150,pull:34})
    }
    for(const p of d.items)if(p.type==='beacon'||p.type==='building'){
      data.props.push({x:Math.round(road.at(p.z,p.d)),z:p.z,type:p.type,height:Math.max(12,p.v)})
    }
    return data
  }
}
