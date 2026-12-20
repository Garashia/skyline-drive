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
const courseHash=typeof location==='undefined'?'':location.hash;
const driftTrial=courseHash==='#drift';
const rushTrial=/^#rush(?:-(missile|tank|limo|meteor|storm|gate))?$/.exec(courseHash);
const network=rushTrial?Routes.load('#spiral',rushMap):driftTrial||courseHash==='#hanabi'?Routes.load('#spiral',hanabiMap):Routes.load(courseHash,spiralMap);
const paradeCourse=!!network&&JSON.stringify(network.data)===JSON.stringify(Routes.parse(hanabiMap));
const nightCourse=paradeCourse||!!rushTrial||!!network&&JSON.stringify(network.data)===JSON.stringify(Routes.parse(rushMap));
const journey=Tracks.trip(bayMap,network?'':courseHash);
const {road}=journey;
const districts=Tracks.districts,zoneIndex=Tracks.zone;
const WHEELBASE=2.72, FRONT=1.24, REAR=WHEELBASE-FRONT;
const gearRatios=[3.55,2.18,1.52,1.15,.9,.74];
class Car {
  constructor(){this.distance=0;this.curveAssist=false;this.guide=false;this.reset(0)}
  reset(z,fromStart=true){
    this.corner=new Corner();
    Object.assign(this,{x:road.x(z),z,yaw:road.dir(z),u:0,v:0,r:0,steer:0,stick:0,
      brake:0,gas:0,reverse:false,gear:0,rpm:850,shift:0,spin:0,roll:0,pitch:0,
      impact:0,skid:0,contact:0,pace:74,sampleZ:-1e6,autoBrake:0,terminal:false});
    if(network){
      const id=!fromStart&&this.nav?this.nav.id:network.first;
      const s=!fromStart&&this.nav?this.nav.s:driftTrial?network.edges[id].len-23:0;
      this.place(id,s)
    }
  }
  rollingStart(){
    if((!driftTrial&&!rushTrial)||this.reverse||this.speed>.01)return;
    this.steer=this.stick=0;this.u=(rushTrial?180:140)/3.6;this.gear=rushTrial?4:3;this.rpm=4750;this.gas=1
  }
  place(id,station){
    this.nav=Routes.at(network.edges[id],station);
    this.x=this.nav.x;this.z=this.nav.z;this.yaw=this.nav.a;
  }
  get speed(){return hypot(this.u,this.v)}
  changeGear(){
    if(this.speed>.05)return false;
    this.reverse=!this.reverse;this.gear=0;this.u=this.v=this.r=this.gas=0;
    return true;
  }
  bump(delta){this.impact=max(this.impact,clamp(delta/9,.08,1));this.contact=.38}
  update(dt,input){
    const corner=this.corner,speed=corner.active?this.speed:abs(this.u),sgn=this.reverse?-1:1;
    this.impact*=exp(-dt*8);this.contact=max(0,this.contact-dt);
    // A key sets steering demand. Rack travel takes time even at rest.
    const target=clamp(input.turn,-1,1);
    // Give short taps fine control and unwind the rack quickly on reversal.
    const highway=smooth(26,36,speed);
    const opposing=target*this.stick<0;
    const rate=opposing?7.8:target===0?5.75:mix(2.53,2.92,highway);
    this.stick=approach(this.stick,target,rate*dt);
    const demand=this.stick*(.62+.38*abs(this.stick));
    // The geometric wheel angle alone ignores tyre slip at speed. Add the
    // front/rear slip angle difference at the intended lateral acceleration.
    const wheelAngle=atan(WHEELBASE*8.25/(speed*speed+34.2));
    const slipAllowance=.0245*smooth(8,36.5,speed);
    const cut=wheelAngle+slipAllowance;
    const rack=corner.prepare(this,dt,input,demand,cut);
    this.steer=approach(this.steer,rack,(opposing||!target?3.2:1.9)*dt);
    // Optional longitudinal help. It has no connection to the steering rack.
    const axis=this.nav?this.nav.a:road.dir(this.z),station=this.nav?this.distance:this.z;
    const assist=this.curveAssist&&!this.reverse&&speed>(this.nav?8:20)&&cos(this.yaw-axis)>.75;
    if(assist&&abs(station-this.sampleZ)>=1.5){
      const lateral=this.guide?12.5:undefined;
      this.pace=this.nav?Routes.pace(network,this.nav,lateral):road.bendSpeed(this.z,lateral);
      this.sampleZ=station;
    }
    if(this.rush)this.rush.checkSpeed(this);
    const ceiling=this.rush&&this.pace>=73.99?this.rush.cap:this.pace;
    const excess=assist?speed-ceiling:-10;
    this.autoBrake=clamp(excess*.17,0,.46);
    this.brake=approach(this.brake,max(input.brake,this.autoBrake),dt*7.5);
    // Ease drive torque near full lock, leaving front grip for the turn.
    const reduction=this.reverse?0:mix(.81,.075,corner.follow)*smooth(.36,1,abs(demand))*smooth(11,27,speed);
    this.gas=approach(this.gas,input.brake?0:input.gas*(1-reduction)*(1-smooth(-2.6,0,excess)),dt*5.7);

    const wheelRpm=speed*60/(2*PI*.342)*3.82;
    this.shift=max(0,this.shift-dt);
    if(!this.reverse && !this.shift){
      const rev=wheelRpm*gearRatios[this.gear];
      if(rev>6840 && this.gear<5){this.gear++;this.shift=.19}
      else if(rev<3020 && this.gear>0){this.gear--;this.shift=.13}
    }
    // The event boost adds jet thrust. Above redline, overdrive keeps
    // the sound and tachometer in their playable range.
    const driveRpm=wheelRpm*gearRatios[this.gear];
    const overdrive=this.rush&&driveRpm>6800?6800+980*Math.tanh((driveRpm-6800)/3800):driveRpm;
    this.rpm=mix(this.rpm,max(850+this.gas*850,overdrive),1-exp(-dt*14));
    const torque=1-.18*((this.rpm-4450)/3450)**2;
    let thrust=this.gas*(this.shift?.22:1)*(this.reverse?3.5:6.85*gearRatios[this.gear]/3.55)*
      torque*(1-smooth(this.reverse?10:68,this.reverse?12:72,speed));
    // Both effects are longitudinal. Tyre load and slip still respond to
    // the resulting acceleration, including during an assisted corner.
    const show=this.festival;
    if(show&&show.boost>0&&!this.reverse&&input.gas>.01&&!input.brake){
      const reserve=.5*corner.heat*(1-smooth(9,14,abs(corner.force)));
      thrust+=this.gas*6.1*(1-smooth(53,68,speed))*max(reserve,1-smooth(.2,.65,abs(demand)))*
        (1-smooth(-4,0,excess))*(1-smooth(0,.08,this.brake))
    }
    if(corner.exit>0&&!input.brake&&input.gas>.01&&!this.reverse)
      thrust+=3.85*this.gas*smooth(0,.35,corner.exit)*(1-smooth(49,67,speed))*(1-smooth(-4,0,excess));
    if(!this.reverse&&this.rush){
      // Extra thrust is reserved for the event and its earned afterburn.
      const cap=this.rush.cap,drive=this.rush.power;
      if(!input.brake&&this.brake<.01&&input.gas>0&&drive>0){
        thrust+=this.gas*drive*24*(1-smooth(cap-12,cap,speed))*(1-smooth(-5,0,excess))
      }
      // With H off, limit only speeds beyond the normal powertrain.
      const limit=this.curveAssist?cap:max(74,cap);
      if(speed>limit)thrust-=min(22,(speed-limit)*1.75)
    }
    const drag=.16*corner.heat+.14+.00039*speed*speed*(1-.61*(show?.draft||0))+.009*speed*(1-this.gas);
    const slope=sgn*9.81*(this.nav?this.nav.grade*cos(this.yaw-axis):road.grade(this.z)*cos(this.yaw));
    const hold=this.gas<.01&&speed<.45;
    const accel=thrust-drag-this.brake*9.8-(hold?max(0,slope):slope);
    const next=max(0,speed+accel*dt);
    const longA=sgn*(next-speed)/dt;
    this.u=next*sgn;

    // Dynamic single-track model. Load transfer and combined-slip grip limits,
    // with a no-slip kinematic blend below 7 m/s to avoid division near rest.
    const kR=this.u*tan(this.steer)/WHEELBASE, kV=kR*REAR;
    let latA=this.u*kR;
    if(corner.active){
      latA=corner.integrate(this,dt,next)
    }else if(next>3.5&&!this.reverse){
      const mass=1490, inertia=2470, g=9.81;
      // Aero drag and gravity act close to the centre of mass. Only use
      // drive and brake force at the contact patch for weight transfer.
      // Event jets act through the centre of mass, not the driven tyres.
      const transfer=this.rush?clamp(thrust-this.brake*9.8,-9.8,7):thrust-this.brake*9.8;
      const fLoad=mass*(g*REAR-.5*transfer)/WHEELBASE;
      const rLoad=mass*g-fLoad;
      const grip=sqrt(max(.1,1.09**2-(transfer/g)**2));
      const af=this.steer-atan2(this.v+FRONT*this.r,next);
      const ar=-atan2(this.v-REAR*this.r,next);
      // Scale stiffness with axle load, including under braking. The two
      // tyres reach saturation progressively without a snap in yaw rate.
      const tire=(a,c,n,arm)=>{
        const normal=mass*g*arm/WHEELBASE;
        return n*grip*Math.tanh(c*a*sqrt(n/normal)/(n*grip))
      };
      const F=tire(af,97500,fLoad,REAR)*cos(this.steer),R=tire(ar,113000,rLoad,FRONT);
      latA=(F+R)/mass;
      const w=smooth(3.5,7,next);
      this.v=mix(kV,this.v+(latA-this.r*next)*dt,w);
      // A corrective yaw moment limits excessive rotation once rear grip
      // runs out. This uses the vehicle state only, never the course heading.
      const yawLimit=grip*g*.78/next;
      const overshoot=this.r-clamp(this.r,-yawLimit,yawLimit);
      const stability=clamp(overshoot*inertia*19,-4350,4350);
      this.r=mix(kR,this.r+(F*FRONT-R*REAR-stability)/inertia*dt,w);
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
    corner.record(this,dt,input);
  }
  resolveWall(dt){
    if(this.nav){
      const f=this.nav=Routes.locate(network,this.nav,this.x,this.z);
      const lane=network.edges[f.id];
      const over=f.s>=lane.len-.0001&&f.along>.001&&!network.nodes[lane.to].out.length;
      const under=f.s<.0001&&f.along<-.001&&!network.nodes[lane.from].ins.length;
      if(over||under){
        this.x=f.x+cos(f.a)*f.d;this.z=f.z-sin(f.a)*f.d;
        if(this.speed>3)this.bump(this.speed);
        this.u=this.v=this.r=0;this.terminal=over;this.corner.active=false;
      }else if(f.s<lane.len-.1)this.terminal=false
    }
    const d=this.nav?this.nav.d:road.offset(this.x,this.z),side=Math.sign(d);
    const dir=this.nav?this.nav.a:road.dir(this.z),a=angle(this.yaw-dir);
    const edge=HALF-.11-.96*abs(cos(a))-2.17*abs(sin(a));
    if(abs(d)<=edge)return;
    if(this.nav){
      this.x+=(side*edge-d)*cos(dir);this.z-=(side*edge-d)*sin(dir);this.nav.d=side*edge
    }else this.x=road.at(this.z,side*edge);
    const normal=side*(this.u*sin(a)+this.v*cos(a));
    if(normal>0){
      if(normal>1.3&&!this.contact)this.bump(normal);
      // Inelastic glancing impact. Only movement into the wall is removed.
      this.u*=max(0,1-dt*(.5+1.6*abs(sin(a))));
      this.v=0;this.corner.active=false;this.corner.phase=0;
      this.corner.heat=this.corner.slide=this.corner.exit=this.corner.pending=0;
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
  constructor(z=0,parade=false){
    this.cars=[];this.pending=[];this.rnd=randomSource(261);
    if(network){
      for(const e of network.edges){
        for(let s=80;s<e.len-30&&this.cars.length<32;s+=240){
          const id=this.cars.length;
          const c={lane:id%3-1,id:e.id,s,speed:16+this.rnd()*4,base:17+this.rnd()*4,
            type:id%4,paint:paintList[id%paintList.length],brake:false,route:id};
          this.graphPlace(c);this.cars.push(c)
        }
      }
      if(parade&&paradeCourse&&network.first===0){
        // The first three cars can all be reached from a standing start.
        this.cars=this.cars.filter(c=>c.id!==0||c.lane!==0);
        for(const [s,speed,type] of [[20,10,0],[103,15,2],[205,19,1],[484,21,3],[760,24,0],[1040,18,2]]){
          const c={lane:0,id:0,s,speed,base:speed,type,paint:paintList[(type*2+3)%paintList.length],brake:false,route:type};
          this.graphPlace(c);this.cars.push(c)
        }
      }
      return
    }
    for (let i=0;i<3;i++){
      const lane=i-1;
      for(let k=-2;k<7;k++){
        const t=z+[26,91,49][i]+k*142+(k===0?0:this.rnd()*52);
        const c={lane,z:t,base:18+i*4+this.rnd()*3,paint:paintList[mod(k+i*2+2,8)],type:mod(i+2*k,4),brake:false};
        c.speed=c.base;this.place(c);this.cars.push(c);
      }
    }
    if(parade&&!journey.custom&&z===0){
      const lead=this.cars.find(c=>c.lane===-1&&c.z===26);
      lead.base=lead.speed=8.8
    }
  }
  // Detach the airborne car from the collision group immediately. Retain
  // only a spawn ticket so it can't be struck again or block its old lane.
  launch(c,p,forward,lateral,closing,sideways){
    if(!p.festival||p.reverse||p.u<1.4||forward<-.25)return false;
    if(closing<=.05&&sideways*Math.sign(lateral)<=.16)return false;
    p.festival.launch(p,c,lateral,max(closing,abs(sideways)));
    c.gone=true;
    this.pending.push({c,delay:4.5});
    return true
  }
  respawn(dt,p){
    for(let i=this.pending.length-1;i>=0;i--){
      const ticket=this.pending[i],c=ticket.c;
      ticket.delay-=dt;
      if(ticket.delay>0)continue;
      if(network){
        c.s=min(12,network.edges[c.id].len*.2);this.graphPlace(c);
        if(hypot(c.x-p.x,c.z-p.z)<54||this.cars.some(t=>abs(t.y-c.y)<3&&hypot(t.x-c.x,t.z-c.z)<18)){
          ticket.delay=.7;continue
        }
      }else{
        c.z=p.z+990;
        while(c.z>p.z+470&&this.cars.some(t=>t.lane===c.lane&&abs(t.z-c.z)<45))c.z-=47;
        if(c.z<=p.z+470){ticket.delay=1;continue}
        this.place(c)
      }
      c.speed=c.base;c.gone=false;c.brake=false;
      this.cars.push(c);this.pending.splice(i,1)
    }
  }
  place(c){c.x=road.at(c.z,LANE*c.lane);c.yaw=road.dir(c.z)}
  graphPlace(c){
    const f=Routes.at(network.edges[c.id],c.s);
    const xyz=Routes.vec(f,c.lane*LANE);
    c.x=xyz[0];c.y=f.y+.01;c.z=xyz[2];c.yaw=f.a;c.grade=f.grade
  }
  graphDrive(dt,p){
    for(const c of this.cars){
      const e=network.edges[c.id],outs=network.nodes[e.to].out;
      let target=outs.length?c.base:min(c.base,max(0,(e.len-c.s-6)*.55));
      if(c.id===p.nav.id&&abs(c.lane*LANE-p.nav.d)<2&&p.nav.s>c.s)
        target=min(target,max(0,(p.nav.s-c.s-6)*.7+max(0,p.u)*.6));
      for(const other of this.cars)if(!other.gone&&other.id===c.id&&other.lane===c.lane&&other.s>c.s)
        target=min(target,max(0,(other.s-c.s-7)*.64+other.speed*.6));
      c.brake=target<c.speed-1;
      c.speed=approach(c.speed,target,dt*(c.brake?8:2.5));c.s+=c.speed*dt;
      if(c.s>=e.len&&outs.length){c.id=outs[c.route++%outs.length];c.s-=e.len}
      this.graphPlace(c);
      if(abs(c.y-p.nav.y)>2.5||hypot(p.x-c.x,p.z-c.z)>5.1)continue;
      const dx=c.x-p.x,dz=c.z-p.z,along=dx*sin(c.yaw)+dz*cos(c.yaw);
      if(abs(along)>4.32||abs(dx*cos(c.yaw)-dz*sin(c.yaw))>=1.88)continue;
      const rel=p.yaw-c.yaw;
      if(this.launch(c,p,along,dx*cos(c.yaw)-dz*sin(c.yaw),p.u*cos(rel)-p.v*sin(rel)-c.speed,p.u*sin(rel)+p.v*cos(rel)))continue;
      if(along>=0&&p.u>c.speed){
        if(!p.contact)p.bump(p.u-c.speed);
        p.u=c.speed*.93;p.v*=.45;
        c.s=min(network.edges[c.id].len,c.s+4.32-along)
      }else if(along<0){
        c.s=max(0,c.s-4.32-along);c.speed=min(c.speed,max(0,p.u));
        if(p.u<0){p.bump(-p.u);p.u=0}
      }
    }
  }
  update(dt,p){
    if(this.pending.length)this.respawn(dt,p);
    if(network)this.graphDrive(dt,p);
    else this.bayDrive(dt,p);
    if(this.pending.length&&this.cars.some(c=>c.gone))this.cars=this.cars.filter(c=>!c.gone)
  }
  bayDrive(dt,p){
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
      for(const b of this.cars)if(c!==b&&!b.gone&&b.lane===c.lane)follow(b.z-c.z,b.speed);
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
      if(this.launch(c,p,-gap,-across,along-c.speed,p.u*sin(heading)+p.v*cos(heading)))continue;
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
