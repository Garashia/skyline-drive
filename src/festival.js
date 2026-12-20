// Hoshihama fireworks. Each driving action writes a colour and a musical
// note to the next three-shell display. All timings use simulation seconds.
const fireColors=['#ffae48','#54f7ef','#ce97ff'];
const fireNames=['打ち上げ','追い越し','コーナリング'];
const roadHeight=p=>p.nav?.y??road.y(p.z);
function flightCenter(f,t=f.age){
  return [f.x+f.vx*t,f.y+f.vy*t-4.905*t*t,f.z+f.vz*t]
}
function flightPose(f,t=f.age){
  const [x,y,z]=flightCenter(f,t),u=t/f.duration;
  const yaw=f.yaw+f.side*u*1.97,pitch=f.pitch-u*PI*2.18,roll=f.side*u*PI*1.43;
  // The mesh origin is on the ground. Rotate about the centre of mass.
  const dx=.72*sin(roll),dy=.72*cos(roll),dz=-dy*sin(pitch);
  return [x-dx*cos(yaw)-dz*sin(yaw),y-dy*cos(pitch),z+dx*sin(yaw)-dz*cos(yaw),yaw,pitch,roll,0,0]
}
class Festival {
  constructor(){
    this.flights=[];this.bursts=[];this.rack=[];this.salvo=[];
    this.draft=0;this.air=0;this.arc=0;this.boost=0;this.duration=0;this.flash=0;
    this.note='';this.noteTime=0;this.events=[];this.elapsed=0;this.serial=0;
    this.counts=[0,0,0];this.displays=0;this.passes=new WeakMap();
    this.combo=0;this.best=0;this.chain=0;this.want=0;this.reduced=false
  }
  get ready(){return this.rack.length===3&&this.boost<=0}
  cue(name,kind=0,value=0){
    if(this.events.length<16)this.events.push({name,kind,value})
  }
  collect(kind){
    this.counts[kind]++;
    if(this.rack.length<3)this.rack.push(kind);
    this.combo=this.chain>0?this.combo+1:1;this.best=max(this.best,this.combo);this.chain=8;
    this.note=fireNames[kind];this.color=fireColors[kind];this.noteTime=1.4;
    this.cue('spark',kind,this.rack.length)
  }
  launch(p,c,lateral,closing){
    const duration=1.01+min(.17,closing*.006);
    const side=abs(lateral)>.27?Math.sign(lateral):this.serial%2?-1:1;
    const heading=p.yaw-(p.corner?.slide||0);
    const push=13.8+min(6,closing*.19),along=p.speed+push;
    const dx=sin(heading),dz=cos(heading),drift=side*(2.3+min(2,abs(lateral)));
    const slope=p.nav?p.nav.grade*cos(heading-p.nav.a):road.grade(p.z)*dz;
    this.flights.push({
      age:0,duration,side,id:++this.serial,type:c.type??0,paint:c.paint??'#ff7547',
      x:c.x,y:(c.y??road.y(c.z))+.72,z:c.z,yaw:c.yaw,
      pitch:atan(c.grade??road.grade(c.z)*cos(c.yaw)),
      vx:along*dx+drift*dz,vz:along*dz-drift*dx,vy:duration*9.81+along*slope,
      speed:p.speed,heading,slope
    });
    if(this.flights.length>6)this.flights.shift();
    this.passes.delete(c);
    this.flash=1;this.collect(0);this.cue('lift',0,closing);
    // Keep most of the forward momentum. Never inject yaw or steering.
    p.u*=.967;p.v*=.967;
  }
  request(){
    if(!this.ready)return false;
    this.want=.32;return true
  }
  ignite(p){
    const colors=this.rack.splice(0),variety=new Set(colors).size;
    this.displays++;this.duration=this.boost=2+.8*(variety-1);
    this.salvo=colors.map((kind,i)=>({kind,slot:i,until:.08+.33*i,large:i===2&&variety===3}));
    this.note=variety===3?'三色開花':'連発花火';this.noteTime=1.45;this.color='#fff4cb';
    this.cue('boost',colors[0],variety)
  }
  explode(x,y,z,angle,speed,slope,kind,scale,large=false){
    this.bursts.push({x,y,z,angle,speed,slope,kind,scale,large,id:++this.serial,age:0});
    if(this.bursts.length>6)this.bursts.shift();
    this.cue('bloom',kind,large?1.3:1)
  }
  animate(dt,p){
    this.elapsed+=dt;
    this.chain=max(0,this.chain-dt);this.noteTime=max(0,this.noteTime-dt);
    this.flash=max(0,this.flash-3.6*dt);this.boost=max(0,this.boost-dt);
    for(let j=this.bursts.length-1;j>=0;j--){
      const b=this.bursts[j];b.age+=dt;if(b.age>1.85)this.bursts.splice(j,1)
    }
    for(let j=this.flights.length-1;j>=0;j--){
      const f=this.flights[j];f.age+=dt;
      if(f.age>=f.duration){
        const [x,y,z]=flightCenter(f,f.duration);
        this.explode(x,y,z,f.heading,f.speed,f.slope,0,.83+min(.26,f.speed/170));
        this.flights.splice(j,1)
      }
    }
    for(let j=this.salvo.length-1;j>=0;j--){
      const s=this.salvo[j];s.until-=dt;
      if(s.until>0)continue;
      const heading=p.yaw-(p.corner?.slide||0);
      const u=sin(heading),v=cos(heading),side=[-1,1,0][s.slot],distance=48+6*s.slot;
      const slope=p.nav?p.nav.grade*cos(heading-p.nav.a):road.grade(p.z)*v;
      const X=p.x+u*distance+v*side*10,Z=p.z+v*distance-u*side*10;
      this.explode(X,roadHeight(p)+slope*distance+13+(s.large?3.5:0),Z,heading,p.speed,slope,s.kind,s.large?2.55:1.78,s.large);
      this.salvo.splice(j,1)
    }
  }
  // Passing is measured in the vehicle's frame on the same deck. Arm
  // ahead of the front bumper, award only after the rear bumper clears.
  slipstream(p,traffic,dt){
    let wind=0;
    if(traffic&&!p.reverse&&p.u>=12)for(const c of traffic.cars){
      const dx=c.x-p.x,dz=c.z-p.z;
      if(abs(dx)>47||abs(dz)>47)continue;
      const rad=c.yaw,axis=cos(p.yaw-rad);
      const ahead=dx*sin(rad)+dz*cos(rad),lat=abs(dx*cos(rad)-dz*sin(rad));
      const rise=roadHeight(p)+ahead*(p.nav?.grade??road.grade(p.z)*cos(p.yaw));
      if(axis<.89||lat>6.3||abs((c.y??road.y(c.z))-rise)>2.6){this.passes.delete(c);continue}
      if(ahead>4.2&&ahead<38&&lat<2&&c.speed>6)
        wind=max(wind,smooth(38,8,ahead)*(1-smooth(.87,2,lat)));
      if(ahead>4.5&&ahead<34&&p.u>c.speed+.45){
        this.passes.set(c,this.elapsed)
      }else if(ahead< -4.5){
        const last=this.passes.get(c);
        if(last!==undefined&&this.elapsed-last<3.5&&ahead> -6.5&&lat<4.95&&p.contact===0)this.collect(1);
        this.passes.delete(c)
      }
    }
    this.draft=approach(this.draft,wind,dt*(wind>this.draft?2.9:1.9))
  }
  update(dt,p,traffic,input){
    this.animate(dt,p);
    const drive=!p.reverse&&!input.brake&&p.autoBrake<.01&&p.u>1;
    if(!drive)this.boost=0;
    if(this.want>0&&this.ready&&drive&&input.gas>.01){this.ignite(p);this.want=0}
    else this.want=!drive?0:max(0,this.want-dt);
    this.slipstream(p,traffic,dt);
    const f=p.nav,dir=f?.a??road.dir(p.z),k=f?.k??road.curvature(p.z);
    // In a powered slide score the direction of travel. An uncontrolled
    // skid, or turning the body without taking the bend, earns nothing.
    const sliding=p.corner?.active&&p.corner.heat>.05;
    const trackAngle=p.yaw+(sliding?atan2(p.v,p.u):0);
    const tracking=p.u>=11&&!p.reverse&&!p.contact&&(sliding||p.skid<.34)&&
      abs(f?f.d:road.offset(p.x,p.z))<5.35&&abs(angle(trackAngle-dir))<.158;
    if(!tracking)this.arc=0;
    else if(abs(k)>.0009&&p.r*k>0){
      if(this.arc*k<0)this.arc=0;
      this.arc+=Math.sign(k)*min(abs(p.r),p.u*abs(k)*1.18)*dt;
      if(abs(this.arc)>.44){
        this.collect(2);if(sliding)this.note='ドリフト';this.arc=0
      }
    }else this.arc=approach(this.arc,0,dt*.028);
    if(p.contact>0)this.chain=0;
    this.air=approach(this.air,this.boost>0&&input.gas>.01?1:0,dt*3.6)
  }
}
