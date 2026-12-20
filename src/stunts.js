// Original low-poly silhouettes, shared by WebGL and the software rasteriser.
function stuntModel(gpu,id){
  const m=new Mesh(),fx=new Mesh(),steel='#727d96',black='#111522',tire='#090f1c';
  const box=(...a)=>m.box(...a);
  function wheel(x,y,z,r,width,hub){
    const sign=Math.sign(x),p=(n,R,d)=>[x+sign*d,y+R*cos(n*PI/8),z+R*sin(n*PI/8)];
    for(let i=0;i<16;i++){
      const face=(R,r,X,Y,C)=>m.quad(p(i,R,X),p(i+1,R,X),p(i+1,r,Y),p(i,r,Y),C);
      face(r,r,-width,width,i%2?tire:black);
      face(r,r*.7,width,width,tire);
      face(r*.7,r*.56,width,width+.012,hub);
      face(r*.56,0,width,width,i%2?steel:'#343848')
    }
  }
  if(id==='missile'){
    const ring=(i,r,z)=>[r*cos(i*PI/8),r*sin(i*PI/8),z];
    for(let i=0;i<16;i++){
      const tube=(a,b,r,R,c,k=0)=>m.quad(ring(i,r,a),ring(i+1,r,a),ring(i+1,R,b),ring(i,R,b),rgb(c,.79+.22*sin((i+.5)*PI/8)),k);
      tube(-3.12,-2.97,.35,.43,steel,4);
      tube(-2.97,-2.59,.43,.44,black);
      tube(-2.59,-2.44,.44,.44,'#ff5c26');
      tube(-2.44,-.95,.44,.44,'#d8deed',4);
      tube(-.95,-.65,.445,.445,'#ff6322');
      tube(-.65,1.84,.44,.44,'#e7edff',4);
      tube(1.84,2.1,.445,.42,'#ff681e');
      tube(2.1,2.65,.42,.28,'#3b465b',4);
      tube(2.65,3.39,.28,.016,'#292d4a',4);
      tube(-3.135,-3.12,.02,.35,'#fff8ac');
      if(i%4===2){
        const a=ring(i,.4,-2.83),b=ring(i,1.02,-3.18),c=ring(i,.96,-2.57),d=ring(i,.41,-1.22);
        m.quad(a,b,c,d,'#ff5625',4);m.beam(b,c,.076,black);
        m.beam(a,d,.12,steel);
        m.tri(ring(i,.42,.08),ring(i,.74,-.29),ring(i,.43,.77),black)
      }
    }
    fx.halo(0,0,-3.22,2.83,'#ff641d');fx.halo(0,0,-3.25,1.1,'#ffde72')
  }else if(id==='tank'){
    const body='#897b4e',armor='#a99b6a',band='#fbbc37';
    box(0,.83,0,2.98,.99,5.88,body,4);box(0,1.38,-.17,3.08,.21,5.83,armor,4);
    box(0,.51,0,2.45,.58,5.77,black);
    for(const a of [-1,1]){
      box(1.32*a,.53,0,.63,1.01,6.19,tire);
      for(let j=-4;j<=4;j++)wheel(1.58*a,.52,j*.66,.382,.08,armor);
      for(let j=0;j<6;j++){
        box(1.35*a,.1+.17*j,-3.105,.625,.101,.095,'#505667');
        box(1.53*a,1.15,j*.98-2.43,.31,.46,.94,j%2?armor:body,4)
      }
      box(1.31*a,1.21,-3.06,.52,.245,.16,band);
      box(1.31*a,1.2,-3.16,.41,.14,.07,'#ff2951',6);
      fx.halo(1.31*a,1.2,-3.18,.87,'#ff4117');
      m.beam([1.05*a,1.7,-1.32],[1.19*a,3.1,-1.69],.027,black);
      for(let j=0;j<3;j++)m.beam([(.19+j*.25)*a,1.1,-2.98],[(.4+j*.25)*a,.77,-2.98],.12,band);
      box(.94*a,1.87,-1.28,.39,.39,.48,body,4)
    }
    box(0,1.7,0,2.34,.4,2.81,black);
    box(0,2,.09,2.42,.72,2.46,armor,4);
    box(0,2.42,.15,1.84,.18,1.92,body,4);
    box(.1,2.58,.07,.97,.24,1.17,armor,4);
    box(-.7,2.35,-.74,.56,.22,.49,black);box(-.7,2.37,-1,.37,.1,.1,'#6dfdf7');
    m.beam([-.39,2.05,0],[-1.51,2.39,-1.83],.55,body);
    m.beam([-1.38,2.32,-1.63],[-2.94,2.66,-4.01],.267,'#49505a');
    m.beam([-2.58,2.58,-3.46],[-3.08,2.69,-4.18],.46,black);
    m.beam([-2.65,2.63,-3.6],[-2.75,2.65,-3.76],.48,band)
  }else if(id==='limo'){
    const coat='#46334f',chrome='#f1ca7e';
    box(0,.54,0,2.09,.62,8.95,coat,4);
    box(0,.93,0,2.16,.29,8.96,coat,4);
    box(0,.27,0,2.11,.123,8.96,black);
    box(0,1.3,-.19,1.89,.55,6.46,'#111426',5);
    box(0,1.594,-.19,1.94,.099,6.58,coat,4);
    for(const a of [-1,1]){
      const z=a<0?-3.47:3.07;
      m.quad([-.93,1.061,z+.5*a],[.93,1.061,z+.5*a],[.88,1.587,z],[-.88,1.587,z],'#18182b',5,-1,0,2,1);
      box(1.073*a,.78,0,.035,.047,8.9,chrome);
      box(1.065*a,1.07,-.2,.05,.046,7.42,chrome);
      box(.957*a,1.56,-.2,.045,.035,6.52,chrome);
      for(let j=0;j<6;j++){
        const zz=-3.4+j*1.28;
        box(.958*a,1.29,zz,.066,.54,.108,coat,4);
        box(1.087*a,.95,zz+.24,.044,.047,.21,chrome);
        box(1.056*a,.265,zz+.46,.026,.06,1.16,'#f842a2',6);
        fx.halo(a*1.1,.205,zz+.46,.95,'#ed2492')
      }
      for(let j of [-3.28,3.23])wheel(.996*a,.405,j,.427,.112,chrome);
      box(.887*a,.85,-4.495,.24,.4,.14,'#ff143e',6);
      box(.887*a,.93,-4.58,.205,.053,.027,'#ffc982');
      fx.halo(.887*a,.86,-4.6,1.1,'#ff083d');
      box(.72*a,.89,4.49,.56,.17,.05,'#ffffff')
    }
    box(0,.43,-4.51,2.08,.087,.099,chrome);
    box(0,.65,-4.5,.61,.21,.078,black);box(0,.69,-4.549,.5,.069,.02,chrome);
    box(0,.997,-4.496,1.74,.05,.024,'#ff304d',6);
    for(let x of [-.63,.63])box(x,1.67,-.35,.036,.068,6.2,chrome)
  }else if(id==='hero'){
    // A full turn exposes all four wheels in the software renderer.
    const body=makeCar({upload:q=>q.data},'#cbd8ef',0,true).body;
    m.data=body;
    for(let a of [-1,1])for(let z of [-1.44,1.28])wheel(.843*a,.34,z,.34,.14,steel)
  }
  return {body:gpu.upload(m),fx:gpu.upload(fx)}
}
function stuntPoses(p,camera=0){
  const r=p.rush,poses=[];
  if(!r)return poses;
  if(r.phase==='live'&&r.id==='missile'){
    for(const side of [-1,1]){
      const t=r.age,arrival=smooth(0,1.36,t),fly=smooth(0,2.15,2.15-r.left);
      const gap=(camera?5:0)+r.lead+4.4+1.8*sin(t*2.2+side*1.6)+side*.97-16*(1-arrival)+61*fly;
      const lane=clamp(currentLane(p)*.48+side*(3.37+.43*sin(t*2.6)+6*fly),-6.25,6.25);
      const q=eventPoint(p,gap,lane,1.83+.44*sin(2.25*t+side)+15*fly);
      if(!q)continue;
      poses.push({id:'missile',pose:[q.x,q.y,q.z,q.a-side*.143+side*.41*fly,atan(q.grade)+.027*cos(t)+.48*fly,t*.9*side,0,0]})
    }
  }
  for(const o of r.items){
    if(o.id!=='tank'&&o.id!=='limo')continue;
    const q=eventPoint(p,o.gap,o.lane);
    if(!q)continue;
    const swing=o.id==='limo'?.31*cos(o.age*2.23+o.n):.068*sin(o.age);
    poses.push({id:o.id,pose:[q.x,q.y+.018,q.z,q.a+swing,atan(q.grade),0,0,0]})
  }
  for(const f of r.flights)poses.push({id:f.id,pose:r.flying(f),air:true});
  return poses
}
function queueStunts(objects,p,c,project,camera){
  if(!p.rush)return;
  queueFlyingCars(objects,p.rush.fx,c,project);
  const poses=stuntPoses(p,camera);
  if(!camera&&p.rush.spinning)poses.push({id:'hero',pose:[p.x,roadHeight(p),p.z,p.yaw+p.rush.yaw,atan(p.nav?.grade??road.grade(p.z)),p.roll]});
  for(const {id,pose} of poses){
    queueModel(objects,id,pose,c,project,()=>stuntModel({upload:q=>q.data},id).body)
  }
}
