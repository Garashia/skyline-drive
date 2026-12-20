function cameraPose(state,p,w,h,time,dt,camera){
    const ratio=w/h,v=p.speed,reverse=p.reverse,back=reverse?PI:0;
    const bend=p.corner,slide=bend.slide,heat=p.quiet?0:bend.heat;
    // Chase along the direction of travel, leaving the rotating body visible.
    const bearing=p.yaw-slide*(p.quiet?1:1.18);
    if(abs(state.lastZ-p.z)>18||abs(angle(state.look-bearing))>1.1)state.look=bearing;
    state.look=angle(state.look+angle(bearing-state.look)*(1-exp(-dt*9)));
    state.lastZ=p.z;
    const cy=p.nav?.y??road.y(p.z),dir=p.nav?.a??0,tilt=p.nav?.grade??road.grade(p.z);
    const grade=atan(tilt*cos(p.yaw-dir));
    const ground=(x,z)=>p.nav?cy+tilt*((x-p.x)*sin(dir)+(z-p.z)*cos(dir)):road.y(z);
    let jolt=p.impact*.055*sin(time*69);
    let cam={x:p.x,y:cy,z:p.z,f:1.97,pitch:0,yaw:p.yaw+back};
    if(camera===0){
      const narrow=smooth(.1,1.36,ratio), reach=mix(8.25,6.92,narrow)+min(.72,v*.011)+.50*heat;
      const look=state.look+back;
      cam.x=p.x-sin(look)*reach;cam.z=p.z-cos(look)*reach;
      if(p.nav){
        const d=(cam.x-p.nav.x)*cos(dir)-(cam.z-p.nav.z)*sin(dir),shift=clamp(d,-6.75,6.75)-d;
        cam.x+=cos(dir)*shift;cam.z-=sin(dir)*shift;
      }else cam.x=road.at(cam.z,clamp(road.offset(cam.x,cam.z),-6.75,6.75));
      cam.y=ground(cam.x,cam.z)+mix(2.69,2.14,narrow)+min(v,52)*.003+jolt+.10*heat;
      cam.yaw=atan2(p.x-cam.x,p.z-cam.z)+angle(bearing-state.look)*.39+slide*mix(.085,.22,narrow);
      cam.pitch=(reverse?-grade:grade)-mix(.068,.115,narrow)+.14*p.pitch;
      cam.f=mix(1.32,1.97,narrow)-.19*smooth(0,58,v);
    }else{
      const ahead=camera===1?.285:2.14;
      cam.x+=sin(cam.yaw)*ahead;cam.z+=cos(cam.yaw)*ahead;
      cam.y=ground(cam.x,cam.z)+(camera===1?1.175:.565)+jolt;
      cam.pitch=(reverse?-grade:grade)+(camera===1?-.069:-.037)+p.pitch*.46;
      cam.f=min(1.87,1.03+ratio*.58)
    }
    // Let the driver see the bend opening up. Pan with the measured yaw
    // rate, without changing either the physics or the path of the vehicle.
    if(!reverse)cam.yaw+=clamp(p.r*(camera===0?.095:.17),-.054,.054)*smooth(7,22,v);
    if(camera!==0)cam.yaw-=slide*.86;
    if(!p.quiet){
      cam.f*=1-.072*heat-.075*smooth(.06,.67,bend.exit);
      cam.pitch+=.012*heat
    }
    if(p.nav)cam.surface={dir,grade:tilt,y:ground(cam.x,cam.z),
      offset:(cam.x-p.nav.x)*cos(dir)-(cam.z-p.nav.z)*sin(dir)};
    const show=p.festival;
    if(show&&!show.reduced){
      cam.f*=1-.092*show.air-.031*show.draft-.025*show.flash;
      cam.pitch+=show.air*.009+show.flash*.012;
    }
    if(p.rush&&!p.quiet){
      const fast=smooth(58,146,v),strike=p.rush.shock,turn=p.rush.spinning?sin(PI*p.rush.spin/spinTime):0;
      cam.f*=1-.138*fast-.054*strike-.108*turn;
      cam.pitch+=.011*fast+.016*strike;
      if(!camera)cam.y+=turn*.46+.033*strike*sin(time*42)
    }
    cam.software=!!state.c;state.currentCamera=cam;
    return cam
}
class World {
  constructor(gpu){
    this.g=gpu;this.chunks=new Map();this.paint=new Map();
    this.hero=makeCar(gpu,'#cbd8ef',0,true);
    this.wheel=makeWheel(gpu);
    this.look=0;this.lastZ=-1e4;
  }
  load(z,x){
    if(network)return loadNetwork(this,x,z);
    let index=floor(z/BLOCK);
    for(const [i,c] of this.chunks)if(i<index-5||i>index+6){
      c.dispose();this.chunks.delete(i)
    }
    for(let i=index-5;i<=index+6;i++)if(!this.chunks.has(i))this.chunks.set(i,buildBlock(this.g,i))
  }
  render(p,traffic,w,h,time,dt,camera){
    this.load(p.z,p.x);
    const g=this.g,cam=cameraPose(this,p,w,h,time,dt,camera);
    const cy=p.nav?.y??road.y(p.z),rise=atan((p.nav?.grade??road.grade(p.z))*cos(p.yaw-(p.nav?.a??0)))+p.pitch,reverse=p.reverse;
    g.start(cam,p,w,h,time,this.relief);
    const facing=cos(cam.yaw);
    const visible=[];
    for(const [i,chunk] of this.chunks){
      const delta=(i+.5)*BLOCK-cam.z;
      if(network?((chunk.z-cam.z)*facing+(chunk.x-cam.x)*sin(cam.yaw)<-155):abs(facing)>.79&&delta*facing<-280)continue;
      visible.push(chunk)
    }
    g.transform();
    for(const chunk of visible)g.draw(chunk.city);
    const vehicles=[];
    if(traffic)for(const car of traffic.cars){
      if(network?hypot(car.x-cam.x,car.z-cam.z)>560:abs(car.z-cam.z)>566||(car.z-cam.z)*facing<-35)continue;
      const id=car.paint+car.type;
      if(!this.paint.has(id))this.paint.set(id,makeCar(g,car.paint,car.type));
      const mesh=this.paint.get(id),pose=[car.x,(car.y??road.y(car.z))+.01,car.z,car.yaw,atan(car.grade??road.grade(car.z)*cos(car.yaw)),0,car.brake?1:0,0];
      vehicles.push([pose,mesh.fx]);
      g.transform(...pose);g.draw(mesh.body)
    }
    if(p.rush)for(const {id,pose} of stuntPoses(p,camera)){
      if(!this.paint.has(id))this.paint.set(id,stuntModel(g,id));
      const mesh=this.paint.get(id);
      vehicles.push([pose,mesh.fx]);g.transform(...pose);g.draw(mesh.body)
    }
    for(const show of [p.festival,p.rush?.fx])if(show)for(const flight of show.flights){
      const key='air'+flight.paint+flight.type;
      if(!this.paint.has(key))this.paint.set(key,makeCar(g,flight.paint,flight.type,false,true));
      const mesh=this.paint.get(key),pose=flightPose(flight);
      vehicles.push([pose,mesh.fx]);g.transform(...pose);g.draw(mesh.body)
    }
    if(camera===0){
      const heading=p.yaw+(p.rush?.yaw||0);
      const grade=p.nav?.grade??road.grade(p.z),dir=p.nav?.a||0;
      const bodyRise=p.rush?.spinning?atan(grade*cos(heading-dir))+p.pitch:rise;
      const pose=[p.x,cy+.01,p.z,heading,bodyRise,p.roll,p.brake,reverse?1:0];
      g.transform(...pose);g.draw(this.hero.body);vehicles.push([pose,this.hero.fx]);
      for(let side of [-1,1])for(let front of [false,true]){
        const x=(front?.82:.84)*side,z=front?1.28:-1.44;
        const steer=front?atan(tan(p.steer)/(1-x*tan(p.steer)/WHEELBASE)):0;
        const X=p.x+cos(heading)*x+sin(heading)*z, Z=p.z+cos(heading)*z-sin(heading)*x;
        g.transform(X,(p.nav?cy+z*sin(bodyRise):road.y(Z))+.343,Z,heading+steer,p.spin);
        g.draw(this.wheel)
      }
    }
    g.glow(true);
    g.transform();
    for(const chunk of visible)g.draw(chunk.lights);
    for(const [pose,mesh] of vehicles){
      g.transform(...pose);
      g.gl.uniform2f(g.main.u.glowSize,1+pose[6]*.6,1+pose[6]*.6);
      g.draw(mesh)
    }
    g.glow(false)
  }
}
