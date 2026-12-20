// The same edit operations drive pointer gestures, numeric fields, undo and export.
class MapDraft {
  constructor(data=Tracks.blank()){
    this.data=Tracks.parse(data);this.past=[];this.future=[];
    this.focus={kind:'point',index:0};this.refresh()
  }
  refresh(){
    this.road=Tracks.compile(this.data);this.stats=Tracks.inspect(this.data,this.road);
  }
  get current(){
    const {kind,index}=this.focus;
    if(kind==='point'){
      const [x,v]=this.data.points[index];
      return {type:'point',z:index*Tracks.step,x,v}
    }
    const p=this.data.items[index];
    return {...p,x:this.road.at(p.z,p.d)}
  }
  snapshot(){return {data:Tracks.parse(this.data),focus:{...this.focus}}}
  restore(frame){this.data=frame.data;this.focus=frame.focus;this.refresh()}
  commit(before){
    if(JSON.stringify(before.data)===JSON.stringify(this.data))return false;
    this.past.push(before);if(this.past.length>75)this.past.shift();
    this.future.length=0;return true
  }
  history(redo=false){
    const source=redo?this.future:this.past,target=redo?this.past:this.future;
    if(!source.length)return false;
    target.push(this.snapshot());this.restore(source.pop());return true
  }
  replace(data){
    const next=Tracks.parse(data);
    const before=this.snapshot();
    this.restore({data:next,focus:{kind:'point',index:0}});this.commit(before)
  }
  select(kind,index){this.focus={kind,index}}
  point(index,x,v){
    this.select('point',index);this.edit({x,v})
  }
  area(index,value){
    const before=this.snapshot();this.data.areas[index]=value;this.refresh();this.commit(before)
  }
  edit(fields,continuous=false){
    const before=continuous?null:this.snapshot();
    const p=this.current,k=Tracks.types[p.type],i=this.focus.index;
    const set=(key,low,high)=>Tracks.clamp(Math.round(fields[key]??p[key]),low,high);
    if(!k)this.data.points[i]=[set('x',-210,210),set('v',-10,18)];
    else this.data.items[i]={type:p.type,z:set('z',0,4499),d:k.size?set('d',-140,140):0,v:set('v',k.low,k.high)};
    this.refresh();if(before)this.commit(before)
  }
  add(type,z,d=0,v){
    if(this.data.items.length>=80)throw Error('配置できる設備は80件までです');
    const before=this.snapshot(),k=Tracks.types[type];
    const item={type,z:Tracks.wrap(Math.round(z)),d:k.size?Tracks.clamp(Math.round(d),-140,140):0,
      v:v??(type==='sign'?Tracks.zone(z+120):k.def)};
    this.select('item',this.data.items.push(item)-1);this.refresh();this.commit(before)
  }
  remove(){
    if(this.focus.kind!=='item')return;
    const before=this.snapshot(),z=this.current.z;
    this.data.items.splice(this.focus.index,1);
    this.select('point',Tracks.wrap(Math.round(z/Tracks.step),Tracks.count));
    this.refresh();this.commit(before)
  }
  output(){
    const data=Tracks.parse(this.data);
    if(this.stats.issue)throw Error(this.stats.issue.message);
    return JSON.stringify(data)+'\n'
  }
}
