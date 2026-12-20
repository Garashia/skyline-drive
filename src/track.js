// Shared map format, editor operations, spline evaluation and parcel placement.
// z is the northing along a straight reference axis. Metres repeat every 4.5 km.
// Lateral distances on objects and lanes are relative to the road centre.
const Tracks=(()=>{
  const {abs,min,max,floor,atan,sqrt,round}=Math;
  const step=150,count=30,length=count*step,block=180;
  const wrap=(z,n=length)=>(z%n+n)%n;
  const gap=(a,b)=>abs(wrap(a-b+length/2)-length/2);
  const clamp=(x,l,h)=>min(h,max(l,x));
  const districts=[
    ['星浜','Hoshihama','星浜ベイエリア'],['新都心','Shintoshin','新都心タワー街'],
    ['東雲橋','Shinonome Br.','東雲スカイブリッジ'],['海上公園','Marine Park','海上公園'],
    ['光ヶ丘','Hikarigaoka','光ヶ丘ジャンクション']
  ];
  const terrain=['市街地','高層街','湾岸','海上','空き地'];
  const zone=z=>floor(wrap(z)/900);
  const types={
    beacon:{name:'展望塔',size:12,def:64,low:38,high:126},
    building:{name:'ビル',size:11,def:45,low:10,high:146},
    sign:{name:'標識',size:0,def:0,low:0,high:4},
    bridge:{name:'斜張橋',size:0,def:42,low:28,high:72},
    overpass:{name:'高架橋',size:0,def:14,low:10,high:32}
  };
  const blank=()=>({version:1,points:Array.from({length:count},()=>[0,0]),areas:[0,1,2,3,0],items:[]});
  const integer=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
  // Reconstruct values from known fields only. No part of a course is code or markup.
  function parse(value){
    const bad=()=>{throw Error('マップの形式や数値の範囲を確認してください')};
    if(!value||value.version!==1||!Array.isArray(value.points)||value.points.length!==count||
      !Array.isArray(value.areas)||value.areas.length!==5||!value.areas.every(x=>integer(x,0,4))||
      !Array.isArray(value.items)||value.items.length>80)bad();
    const points=value.points.map(p=>{
      if(!Array.isArray(p)||p.length!==2||!integer(p[0],-210,210)||!integer(p[1],-10,18))bad();
      return [p[0],p[1]]
    });
    const items=value.items.map(p=>{
      if(!p||typeof p.type!=='string'||!Object.hasOwn(types,p.type))bad();
      const k=types[p.type];
      if(!integer(p.z,0,length-1)||!integer(p.d,-140,140)||(!k.size&&p.d!==0)||
        !integer(p.v,k.low,k.high))bad();
      return {type:p.type,z:p.z,d:p.d,v:p.v}
    });
    return {version:1,points,areas:value.areas.slice(),items}
  }
  // Solve the cyclic quintic B-spline interpolation system at the control
  // stations. Cache one polynomial per interval for fast physics and rendering.
  function spline(values){
    const control=values.slice(),get=i=>control[wrap(i,count)];
    for(let pass=0;pass<44;pass++){
      for(let i=0;i<count;i++){
        control[i]=(120*values[i]-26*(get(i-1)+get(i+1))-get(i-2)-get(i+2))/66
      }
    }
    // When the two points next to the start match, align the starting grid.
    const slope=i=>i%count===0&&values[count-1]===values[1]?0:
      ((get(i+2)-get(i-2))+10*(get(i+1)-get(i-1)))/24;
    const accel=i=>(get(i-2)+get(i+2)+2*(get(i-1)+get(i+1))-6*get(i))/6;
    const coeff=values.map((a,i)=>{
      const b=slope(i),c=accel(i)*.5;
      const u=values[(i+1)%count]-a-b-c,v=slope(i+1)-b-2*c,w=accel(i+1)-2*c;
      return [a,b,c,10*u-4*v+w*.5,-15*u+7*v-w,6*u-3*v+w*.5]
    });
    return (z,order=0)=>{
      const k=z/step,i=floor(k),t=k-i,q=coeff[wrap(i,count)];
      if(order===1)return (q[1]+t*(2*q[2]+t*(3*q[3]+t*(4*q[4]+t*5*q[5]))))/step;
      if(order===2)return (2*q[2]+t*(6*q[3]+t*(12*q[4]+t*20*q[5])))/(step*step);
      return q[0]+t*(q[1]+t*(q[2]+t*(q[3]+t*(q[4]+t*q[5]))))
    }
  }
  function compile(data){
    const x=spline(data.points.map(p=>p[0])),y=spline(data.points.map(p=>p[1]));
    const slope=z=>x(z,1),scale=z=>sqrt(1+slope(z)**2);
    const curvature=z=>x(z,2)/scale(z)**3;
    function bendSpeed(z,lateral=4.8){
      let limit=74,distance=0,prev=scale(z);
      for(let i=0;i<31;i++){
        const at=z+i*9,k=abs(curvature(at)),next=scale(at);
        if(i)distance+=4.5*(prev+next);
        prev=next;
        if(k>.0007)limit=min(limit,sqrt(lateral/k+2*3.25*max(0,distance-12)));
      }
      return limit
    }
    return {x,y,slope,scale,grade:z=>y(z,1),dir:z=>atan(slope(z)),curvature,bendSpeed,
      at:(z,d=0)=>x(z)+d*scale(z),offset:(X,z)=>(X-x(z))/scale(z)}
  }
  function visible(items,start,end){
    const out=[];
    for(let loop=floor(start/length);loop<=floor(end/length);loop++){
      items.forEach((p,index)=>{
        const z=p.z+length*loop;
        if(z>=start&&z<end)out.push({...p,z,index})
      })
    }
    return out
  }
  function fits(road,x,z,w,d){
    for(let u=z-d;u<=z+d+1;u+=2){
      if(abs(x-road.x(u))<w+9.5*road.scale(u))return false
    }
    return true
  }
  function inspect(data,road=compile(data)){
    let radius=Infinity,steep=0,issue=null,distance=0;
    function warn(message,z,index=-1){if(!issue)issue={message,z,index}}
    for(let z=0;z<length;z+=3){
      const r=1/abs(road.curvature(z)),g=abs(road.grade(z));
      radius=min(radius,r);steep=max(steep,g);
      distance+=3*road.scale(z+1.5);
      if(r<105||abs(road.slope(z))>.76)warn('カーブが急です。前後の道路点を近づけてください',z);
      if(g>.088)warn('勾配が急です。隣の道路点との高低差を減らしてください',z);
    }
    for(let i=0;i<data.items.length;i++){
      const a=data.items[i],s=types[a.type].size,x=road.at(a.z,a.d);
      if(s&&!fits(road,x,a.z,s,s))warn('敷地が道路に重なっています。道路から離してください',a.z,i);
      for(let j=0;j<i;j++){
        const b=data.items[j],t=types[b.type].size,dz=gap(a.z,b.z);
        if(s&&t){
          if(dz<s+t+2&&abs(x-road.at(b.z,b.d))<s+t+2)warn('建物の敷地が重なっています',a.z,i);
        }else if(!s&&!t){
          const spacing=p=>p.type==='bridge'?60:p.type==='overpass'?12:7;
          if(dz<spacing(a)+spacing(b))warn('道路設備の間隔を広げてください',a.z,i);
        }else if((s?b:a).type==='overpass'&&dz<s+t+9)warn('高架橋と建物が重なっています',a.z,i);
      }
    }
    return {radius,steep,distance,issue}
  }
  // Both renderers and the plan view use these exact lots. The near blocks
  // leave space for hand-placed buildings, bridge crossings and the road.
  function parcels(data,road){
    let seed=318273;
    const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
    const lots=[];
    for(let row=0;row<5;row++)for(const side of [-1,1]){
      const n=[100,100,75,75,50][row],pitch=length/n;
      for(let j=0;j<n;j++){
        const z=(j+.5+(rand()-.5)*.18)*pitch,area=data.areas[zone(z)];
        const w=(.6+rand()*.4)*(25+row*6),d=(.42+rand()*.31)*pitch;
        const x=road.x(z)+side*([42,94,165,280,440][row]+rand()*10);
        let h=(8+rand()**1.58*(row===0?44:100))*[1,1.48,.88,.48,0][area];
        const style=floor(rand()*5),id=floor(rand()*1e6);
        if(area===4||(area>=2&&(row<2||area===3&&row===2)))continue;
        if(!fits(road,x,z,w*.5+2,d*.5+2))continue;
        if(data.items.some(p=>{
          if(p.type==='overpass')return gap(p.z,z)<d/2+9&&abs(x-road.x(p.z))<148+w/2;
          const s=types[p.type].size;
          if(!s)return false;
          if(p.type==='beacon'&&gap(z,p.z)<120&&abs(x-road.at(p.z,p.d))<w/2+24)return true;
          return gap(p.z,z)<s+d/2+3&&abs(x-road.at(p.z,p.d))<s+w/2+3
        }))continue;
        if(lots.some(b=>gap(b.z,z)<(b.d+d)/2+1&&abs(b.x-x)<(b.w+w)/2+1))continue;
        lots.push({x,z,w,d,h,style,id,row})
      }
    }
    return lots
  }
  // Choose a test approach that frames roadside landmarks within the narrow
  // mobile field of view. Facilities on the road itself start 110 m ahead.
  function approachStart(road,p){
    if(p.type==='point')return p.z;
    if(!types[p.type].size)return max(0,p.z-110);
    const x=road.at(p.z,p.d);
    let score=Infinity,start=0;
    for(let d=100;d<=480;d+=5){
      const z=max(0,p.z-d);
      if(z===p.z)break;
      const angle=abs(Math.atan2(x-road.x(z),p.z-z)-road.dir(z));
      const cost=abs(angle-.185)+.00026*(p.z-z)+max(0,p.v/(p.z-z)-.40);
      if(cost<score){start=z;score=cost}
      if(z===0)break
    }
    return start
  }
  function load(data){
    const road=compile(data),check=inspect(data,road);
    if(check.issue)throw Error(check.issue.message);
    return {data,road,lots:parcels(data,road)}
  }
  function trip(base,hash){
    if(hash&&hash.startsWith('#map=')){
      try{
        if(hash.length>18000)throw Error();
        const args=new URLSearchParams(hash.slice(1)),raw=args.get('map');
        const data=parse(JSON.parse(atob(raw.replace(/-/g,'+').replace(/_/g,'/'))));
        const at=Number(args.get('at'));
        return {...load(data),custom:true,start:integer(at,0,length-1)?at:0}
      }catch{return {...load(base),start:0,invalid:true}}
    }
    return {...load(base),start:0}
  }
  function link(data,at=0){
    const json=JSON.stringify(parse(data));
    const raw=btoa(json).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    return '#map='+raw+'&at='+wrap(round(at))
  }
  return {step,count,length,block,wrap,gap,zone,districts,terrain,types,blank,parse,compile,
    inspect,visible,parcels,trip,link,clamp,approachStart}
})();
