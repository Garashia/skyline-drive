// Steering sign convention on the road plane: +x right, +z forward,
// positive steering turns toward +x. SI units, radians. Integrate at 120 Hz.
const {sin, cos, tan, atan, atan2, sqrt, hypot, abs, min, max, PI, floor, exp} = Math;
const clamp = (n,a,b)=>min(b,max(a,n));
const mix = (a,b,t)=>a+(b-a)*t;
const mod = (v,n)=>((v%n)+n)%n;
const angle = a=>mod(a+PI,2*PI)-PI;
const smooth = (a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const approach = (x,y,s)=>x+clamp(y-x,-s,s);
function randomSource(seed){
  let x=(seed|0)^0x56864a1f;
  return ()=>{x=Math.imul(x,1664525)+1013904223|0;return (x>>>0)/4294967296};
}
const HALF=6.96, LANE=3.76, STEP=1/120;
const road = {
  x(z){return 52*(1-cos(z/185))+20*(1-cos(z/94))+67*sin(z/260)**3},
  slope(z){return 52/185*sin(z/185)+20/94*sin(z/94)+201/260*sin(z/260)**2*cos(z/260)},
  dir(z){return atan(this.slope(z))},
  scale(z){return hypot(1,this.slope(z))},
  y(z){return 3.7*sin(z/160)+1.6*sin(z/90)-2.1*sin(z/335)},
  grade(z){return 3.7/160*cos(z/160)+1.6/90*cos(z/90)-2.1/335*cos(z/335)},
  at(z,d=0){return this.x(z)+d*this.scale(z)},
  offset(x,z){return (x-this.x(z))/this.scale(z)}
};
const districts=[
  ['星浜','Hoshihama','星浜ベイエリア'],
  ['新都心','Shintoshin','新都心タワー街'],
  ['東雲橋','Shinonome Br.','東雲スカイブリッジ'],
  ['海上公園','Marine Park','海上公園'],
  ['光ヶ丘','Hikarigaoka','光ヶ丘ジャンクション']
];
const zoneIndex=z=>mod(floor((z+90)/900),districts.length);
const WHEELBASE=2.72, FRONT=1.24, REAR=WHEELBASE-FRONT;
const gearRatios=[3.55,2.18,1.52,1.15,.9,.74];
class Car {
  constructor(){this.distance=0;this.reset(0)}
  reset(z){
    Object.assign(this,{x:road.x(z),z,yaw:road.dir(z),u:0,v:0,r:0,steer:0,stick:0,
      brake:0,gas:0,reverse:false,gear:0,rpm:850,shift:0,spin:0,roll:0,pitch:0,
      impact:0,skid:0,contact:0});
  }
  get speed(){return hypot(this.u,this.v)}
  changeGear(){
    if(this.speed>.05)return false;
    this.reverse=!this.reverse;this.gear=0;this.u=this.v=this.r=this.gas=0;
    return true;
  }
  bump(delta){this.impact=max(this.impact,clamp(delta/9,.08,1));this.contact=.38}
  update(dt,input){
    const speed=abs(this.u),sgn=this.reverse?-1:1;
    this.impact*=exp(-dt*8);this.contact=max(0,this.contact-dt);
    // A key sets steering demand. Rack travel takes time even at rest.
    const target=clamp(input.turn,-1,1);
    this.stick=approach(this.stick,target,dt*(target===0?3.95:2.28));
    const cut=atan(WHEELBASE*7.7/(speed*speed+32))+.003*smooth(8,35,speed);
    this.steer=approach(this.steer,cut*this.stick,(target===0?2.3:1.65)*dt);
    this.brake=approach(this.brake,input.brake,dt*7.5);
    this.gas=approach(this.gas,input.brake?0:input.gas,dt*5.7);

    const wheelRpm=speed*60/(2*PI*.342)*3.82;
    this.shift=max(0,this.shift-dt);
    if(!this.reverse && !this.shift){
      const rev=wheelRpm*gearRatios[this.gear];
      if(rev>6840 && this.gear<5){this.gear++;this.shift=.19}
      else if(rev<3020 && this.gear>0){this.gear--;this.shift=.13}
    }
    this.rpm=mix(this.rpm,max(850+this.gas*850,wheelRpm*gearRatios[this.gear]),1-exp(-dt*14));
    const torque=1-.18*((this.rpm-4450)/3450)**2;
    const thrust=this.gas*(this.shift?.22:1)*(this.reverse?3.5:6.85*gearRatios[this.gear]/3.55)*
      torque*(1-smooth(this.reverse?10:68,this.reverse?12:72,speed));
    const drag=.14+.00039*speed*speed+.009*speed*(1-this.gas);
    const slope=sgn*9.81*road.grade(this.z)*cos(this.yaw);
    const hold=this.gas<.01&&speed<.45;
    const accel=thrust-drag-this.brake*9.8-(hold?max(0,slope):slope);
    const next=max(0,speed+accel*dt);
    const longA=sgn*(next-speed)/dt;
    this.u=next*sgn;

    // Dynamic single-track model. Load transfer and combined-slip grip limits,
    // with a no-slip kinematic blend below 7 m/s to avoid division near rest.
    const kR=this.u*tan(this.steer)/WHEELBASE, kV=kR*REAR;
    let latA=this.u*kR;
    if(next>3.5&&!this.reverse){
      const mass=1490, inertia=2470, g=9.81;
      const fLoad=mass*(g*REAR-.5*longA)/WHEELBASE;
      const rLoad=mass*g-fLoad;
      const grip=sqrt(max(.1,1.09**2-(longA/g)**2));
      const af=this.steer-atan2(this.v+FRONT*this.r,next);
      const ar=-atan2(this.v-REAR*this.r,next);
      const tire=(a,c,n)=>n*grip*Math.tanh(c*a/(n*grip));
      const F=tire(af,97500,fLoad)*cos(this.steer),R=tire(ar,113000,rLoad);
      latA=(F+R)/mass;
      const w=smooth(3.5,7,next);
      this.v=mix(kV,this.v+(latA-this.r*next)*dt,w);
      this.r=mix(kR,this.r+(F*FRONT-R*REAR)/inertia*dt,w);
      this.skid=clamp((max(abs(af),abs(ar))-.053)*14,0,1);
    }else{this.v=kV;this.r=kR;this.skid=0}
    const yawMid=this.yaw+this.r*dt*.5;
    const dx=(this.u*sin(yawMid)+this.v*cos(yawMid))*dt;
    const dz=(this.u*cos(yawMid)-this.v*sin(yawMid))*dt;
    this.yaw=angle(this.yaw+this.r*dt);
    this.x+=dx;this.z+=dz;this.distance+=hypot(dx,dz);
    this.spin=mod(this.spin+this.u*dt/.342,2*PI);
    this.roll=mix(this.roll,clamp(latA*.0048,-.052,.052),1-exp(-dt*6));
    this.pitch=mix(this.pitch,clamp(longA*.004,-.04,.04),1-exp(-dt*7));
    this.resolveWall(dt);
  }
  resolveWall(dt){
    const d=road.offset(this.x,this.z), side=Math.sign(d);
    const dir=road.dir(this.z), a=angle(this.yaw-dir);
    const edge=HALF-.11-.96*abs(cos(a))-2.17*abs(sin(a));
    if(abs(d)<=edge)return;
    this.x=road.at(this.z,side*edge);
    const normal=side*(this.u*sin(a)+this.v*cos(a));
    if(normal>0){
      if(normal>1.3&&!this.contact)this.bump(normal);
      // Inelastic glancing impact. Only movement into the wall is removed.
      this.u*=max(0,1-dt*(.5+1.6*abs(sin(a))));
      this.v=0;
      if(this.speed>.01){
        const tangent=abs(a)>PI/2?angle(dir+PI):dir;
        this.yaw=angle(this.yaw+angle(tangent-this.yaw)*(1-exp(-dt*min(this.speed*2,12))));
        this.r*=.6;
      }
    }
  }
}
const paintList=['#ff744b','#77afce','#eae5d9','#574f81','#9ea6c0','#e8c25e','#326984','#9c4059'];
class Traffic {
  constructor(z=0){
    this.cars=[];this.rnd=randomSource(261);
    for (let i=0;i<3;i++){
      const lane=i-1;
      for(let k=-2;k<7;k++){
        const t=z+[26,91,49][i]+k*142+(k===0?0:this.rnd()*52);
        const c={lane,z:t,base:18+i*4+this.rnd()*3,paint:paintList[mod(k+i*2+2,8)],type:mod(i+2*k,4),brake:false};
        c.speed=c.base;this.place(c);this.cars.push(c);
      }
    }
  }
  place(c){c.x=road.at(c.z,LANE*c.lane);c.yaw=road.dir(c.z)}
  update(dt,p){
    const lateral=road.offset(p.x,p.z), heading=angle(p.yaw-road.dir(p.z));
    const along=p.u*cos(heading)-p.v*sin(heading);
    for(const c of this.cars){
      // Recycle a vehicle only beyond the visible section of the expressway.
      if(c.z<p.z-255||c.z>p.z+1120){
        const sign=c.z<p.z?1:-1;
        let next=p.z+(sign>0?945:-196);
        for(let i=0;i<12;i++){
          if(!this.cars.some(b=>b!==c&&b.lane===c.lane&&abs(b.z-next)<51))break;
          next-=sign*55;
        }
        c.z=next+sign*this.rnd()*5;c.speed=c.base;
      }
      let desired=c.base;
      const follow=(gap,v)=>{
        if(gap>0)desired=min(desired,max(0,v+(gap-6.5-.93*c.speed)*.78));
      };
      for(const b of this.cars)if(c!==b&&b.lane===c.lane)follow(b.z-c.z,b.speed);
      const across=lateral-LANE*c.lane;
      if(abs(across)<2.1)follow(p.z-c.z,along);
      c.brake=desired<c.speed-1;
      c.speed=approach(c.speed,desired,(desired<c.speed?9.1:2.5)*dt);
      c.z+=c.speed*dt/road.scale(c.z);this.place(c);
      if(abs(p.z-c.z)>6)continue;
      const gap=(p.z-c.z)*road.scale(c.z);
      const width=1.84+1.55*abs(sin(heading));
      const length=2.2+2.17*abs(cos(heading))+.94*abs(sin(heading));
      if(abs(across)>=width||abs(gap)>=length)continue;
      if(width-abs(across)<length-abs(gap)){
        const side=across<0?-1:1;
        p.x=road.at(p.z,LANE*c.lane+side*width);
        p.v=0;p.r*=.5;
        if(!p.contact)p.bump(2.1);
        p.u*=1-dt*.52;
        p.resolveWall(dt);
      }else if(gap<0){
        if(!p.contact)p.bump(abs(along-c.speed));
        p.z=c.z-length/road.scale(c.z);
        if(along>c.speed)p.u*=max(0,c.speed-.4)/max(along,.01);
        p.v*=.4;
      }else{
        c.z=p.z-length/road.scale(c.z);c.speed=max(0,min(along,c.speed));this.place(c);
        if(along<0){p.bump(-along);p.u=p.v=0}
      }
    }
  }
}
