// Corner assist and powered slides. Work in the velocity frame, not the
// body frame: the nose can be 15 degrees inside a bend while the tyres
// carry the car along the road. No corrections to x, z, yaw or route ID.
class Corner {
  constructor(){
    this.active=false;this.side=0;this.catch=0;this.hold=0;this.follow=0;this.lane=0;
    this.slide=0;this.heat=0;this.force=0;this.rate=0;this.release=0;this.align=0;
    this.phase=0;this.exit=0;this.pending=0;this.distance=0;this.best=0;
    this.traces=[];this.tick=0
  }
  // Preview only the local deck and unambiguous continuations. The open
  // throat of a fork must stay neutral until the player chooses a side.
  roadSample(p,speed){
    const ahead=clamp(.13*speed,2,8),f=p.nav;
    if(!f){
      const z=p.z;
      return {d:road.offset(p.x,z),dir:road.dir(z),k:road.curvature(z),
        next:road.curvature(z+ahead/road.scale(z))}
    }
    const edge=network.edges[f.id],remaining=edge.len-f.s;
    if(edge.join.some(j=>f.s<min(22,j.d*.43))||
      (remaining<ahead&&network.nodes[edge.to].out.length>1))return null;
    let next=f.k;
    if(remaining>=ahead)next=Routes.at(edge,f.s+ahead).k;
    else{
      const out=network.nodes[edge.to].out;
      if(out.length===1)next=Routes.at(network.edges[out[0]],ahead-remaining).k
    }
    return {d:f.d,dir:f.a,k:f.k,next}
  }
  prepare(p,dt,input,demand,cut){
    const speed=p.speed,slip=atan2(-p.v,max(.01,p.u));
    const sample=p.guide&&!p.reverse&&speed>9&&!p.contact?this.roadSample(p,speed):null;
    const course=sample?angle(p.yaw-slip-sample.dir):0;
    const valid=sample&&abs(course)<.48;
    const k=valid?sample.k:0,sign=Math.sign(k);
    const threshold=this.active&&this.side===sign?.00016:.00058;
    const matching=abs(k)>threshold&&input.turn*sign>.09;
    const corner=matching&&!input.brake;
    // Correct a late entry against the travel direction, including cases
    // where the nose has already swung inward but momentum still runs wide.
    const normal=valid?speed*sin(course):0;
    const outward=valid?max(0,-sign*(normal+sample.d*.95)):0;
    this.catch=corner?smooth(.45,4.2,outward):0;
    this.exit=max(0,this.exit-dt);
    if(!p.guide||p.reverse||p.contact||speed<8||input.brake)this.exit=0;
    // Bleed off the last few tenths of a degree of lateral drift before
    // handing the car back to the ordinary tyre model on a long straight.
    this.align=max(0,this.align-dt);
    if(!valid||input.brake||input.turn&&!corner)this.align=0;
    if(corner){
      if(this.distance>25)this.align=1.91;
      if(sign!==this.side){
        this.hold=0;this.distance=0;this.phase=0;this.side=sign;
        this.lane=clamp(sample.d,-3.65,3.65)*(1-.62*this.catch)
      }
      this.hold=min(1,this.hold+dt);
      this.release=this.distance>25?.94:.43;
      if(speed>=11&&(demand*sign>.07||this.catch>.15))this.active=true;
    }else{
      this.release=max(0,this.release-dt);
      this.hold=0
    }
    const pressing=corner&&demand*sign>0;
    const authority=corner?max(this.catch*smooth(.1,.65,abs(input.turn)),
      pressing?smooth(.04,.64,abs(demand)):0):0;
    const power=authority*smooth(.11,.42,this.hold)*smooth(13,24,speed)*input.gas;
    const winding=valid&&abs(k)>.00012&&k*this.side>0;
    const ending=this.active&&(!winding||!input.turn);
    const opposing=input.turn*this.side<0;
    // Harder and faster bends let the rear swing farther out. Stick reversal
    // or a lift unwinds it; the vehicle still needs room to settle.
    const load=speed*speed*abs(k);
    const desire=power*(.075+.198*smooth(1.2,12,load));
    this.follow=approach(this.follow,authority,dt*(authority>this.follow?6:opposing?15:7));
    this.heat=approach(this.heat,this.active?power*(.4+.6*smooth(1.4,10,load)):0,dt*4.4);
    if(!this.active){
      this.slide=0;this.force=0;this.rate=0;this.phase=0;this.distance=0;
      if(!this.release)this.side=0;
      // Hands off: only a fraction of the geometric steering, never lane
      // centring. No input correction on straights, in reverse or at forks.
      const hint=valid&&!input.turn&&!input.brake&&abs(k)>.0005?
        .27*clamp(k*(WHEELBASE+.0028*speed*speed),-cut,cut)*smooth(9,18,speed):0;
      return cut*demand+hint
    }
    this.slide=slip;
    const control=opposing||!valid||input.brake?0:max(this.follow,corner?this.catch*authority:0);
    const aim=clamp(this.lane+sign*.72*authority,-4,4);
    // Feed-forward for the arc plus bounded damping of outward velocity.
    // The steering request remains proportional on an analogue stick.
    const aimK=winding?mix(k,sample.next,.48):0;
    const path=speed*speed*aimK/max(.66,1-aimK*(valid?sample.d:0));
    const reserve=5.7+23*this.catch;
    const trim=clamp(-(2.45+4.45*this.catch)*normal-(1.55+2.9*this.catch)*((valid?sample.d:0)-aim),-reserve,reserve);
    const guided=path*(.79+.21*max(abs(demand),this.catch))+trim;
    const neutral=winding&&valid&&!opposing?.27*path:0;
    let free=8.25*demand+neutral;
    if(ending&&!opposing&&!input.brake&&this.release>0&&valid){
      // Allow for thumb lift just before the tangent. Carry the last
      // fraction of a long arc, then damp lateral speed on the way out.
      const carry=smooth(.39,.69,this.release)*input.gas;
      const settle=smooth(.05,.37,this.release);
      free=mix(free,mix(neutral,path,carry)-clamp(5.4*normal,-6,6),settle)
    }
    const align=this.align>0&&valid&&!input.turn&&abs(k)<.00015;
    if(align)free=clamp(-6.1*normal,-9,9);
    const requested=mix(free,guided,control);
    // Scale arcade grip with curvature and reserve force to recover a
    // late turn. No teleporting to the centreline or changing the deck.
    const base=9.3+6.9*smooth(11,20,speed);
    const recovery=control*max(0,abs(path)+4+22*this.catch-base);
    const limit=min(62,base+recovery)*sqrt(max(.23,1-.74*p.brake*p.brake));
    const rise=opposing?125:52+this.catch*390+abs(path)*5;
    this.force=approach(this.force,clamp(requested,-limit,limit),dt*rise);
    this.rate=approach(this.rate,desire*sign,dt*(opposing?.97:.78));
    const settled=!align&&!corner&&this.release===0&&abs(slip)<.021&&abs(this.rate)<.01;
    if(settled||speed<8||p.reverse||p.contact){
      this.active=false;this.rate=this.force=this.slide=this.follow=0;
      return cut*demand
    }
    // At high slip angles the front wheels counter-steer into the slide.
    return clamp(atan(WHEELBASE*this.force/max(64,speed*speed))+.0026*this.force-slip*.85,-.36,.36)
  }
  integrate(p,dt,speed){
    // Simplified arcade tyre model. Allocate a bounded lateral force and
    // yaw moment to the two axles. Resolve speed along the resulting travel
    // direction so that creating sideslip cannot create kinetic energy.
    const slip=this.slide,accel=this.force;
    const travelRate=accel/max(8,speed);
    const yawGoal=travelRate+clamp((this.rate-slip)*6,-.93,.93);
    const moment=clamp((yawGoal-p.r)*2470*13,-11700,11700);
    const front=(1490*accel*REAR+moment)/WHEELBASE;
    const rear=1490*accel-front;
    const dr=dt*(front*FRONT-rear*REAR)/2470;
    const beta=slip+(p.r+dr*.5-travelRate)*dt;
    p.r+=dr;
    this.slide=beta;
    p.u=speed*cos(beta);p.v=-speed*sin(beta);
    p.skid=smooth(.046,.26,abs(beta));
    return accel
  }
  record(p,dt,input){
    this.tick++;
    const lit=this.active&&!p.contact&&!input.brake&&this.heat>.12&&abs(this.slide)>.034;
    if(lit){
      this.pending=0;this.distance+=dt*p.speed;
      this.best=max(this.best,this.distance);
      this.phase=1
    }else if(this.phase===1&&this.heat<=.12){
      // A clean exit earns a short kick. Reversing, braking and impacts
      // always win, and a partial slide cannot be farmed by tapping.
      if(this.distance>25&&p.guide&&!p.reverse&&!p.contact&&!input.brake&&
        !p.autoBrake&&input.gas>.1&&input.turn*this.side>=0&&p.speed>14){
        this.pending=.57
      }
      this.phase=0;this.distance=0
    }
    if(p.contact||input.brake||p.autoBrake||!p.guide||p.reverse){
      this.phase=0;this.distance=0;this.exit=this.pending=0
    }
    if(this.pending>0){
      this.pending=max(0,this.pending-dt);
      if(input.turn*this.side<0||input.gas<.1)this.pending=0;
      else if(abs(input.turn)<.1){this.pending=0;this.exit=.78}
    }
    // Save real tyre positions in world space. A ring of 30 samples covers
    // the visible road behind the car even on a low refresh-rate phone.
    if(!(this.tick%2)&&lit){
      this.traces.push({x:p.x,z:p.z,y:p.nav?.y??road.y(p.z),yaw:p.yaw,bearing:p.yaw-this.slide,
        slope:(p.nav?.grade??road.grade(p.z))*cos(p.yaw-(p.nav?.a??0)),
        side:Math.sign(this.slide),speed:p.speed,heat:this.heat,tick:this.tick})
    }
    while(this.traces.length&&this.tick-this.traces[0].tick>=60)this.traces.shift()
  }
}
