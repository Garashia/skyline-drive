function cameraPose(state,p,w,h,time,dt,camera){
    const ratio=w/h,v=p.speed,reverse=p.reverse,back=reverse?PI:0;
    if(abs(state.lastZ-p.z)>18||abs(angle(state.look-p.yaw))>1.1)state.look=p.yaw;
    state.look=angle(state.look+angle(p.yaw-state.look)*(1-exp(-dt*9)));
    state.lastZ=p.z;
    const cy=road.y(p.z),grade=atan(road.grade(p.z)*cos(p.yaw));
    let jolt=p.impact*.055*sin(time*69);
    let cam={x:p.x,y:cy,z:p.z,f:1.97,pitch:0,yaw:p.yaw+back};
    if(camera===0){
      const narrow=smooth(.1,1.36,ratio), reach=mix(8.25,6.92,narrow)+min(.72,v*.011);
      const look=state.look+back;
      cam.x=p.x-sin(look)*reach;cam.z=p.z-cos(look)*reach;
      cam.x=road.at(cam.z,clamp(road.offset(cam.x,cam.z),-6.75,6.75));
      cam.y=road.y(cam.z)+mix(2.69,2.14,narrow)+min(v,52)*.003+jolt;
      cam.yaw=atan2(p.x-cam.x,p.z-cam.z)+angle(p.yaw-state.look)*.39;
      cam.pitch=(reverse?-grade:grade)-mix(.068,.115,narrow)+.14*p.pitch;
      cam.f=mix(1.32,1.97,narrow)-.19*smooth(0,58,v);
    }else{
      const ahead=camera===1?.285:2.14;
      cam.x+=sin(cam.yaw)*ahead;cam.z+=cos(cam.yaw)*ahead;
      cam.y=road.y(cam.z)+(camera===1?1.175:.565)+jolt;
      cam.pitch=(reverse?-grade:grade)+(camera===1?-.069:-.037)+p.pitch*.46;
      cam.f=min(1.87,1.03+ratio*.58)
    }
    // Let the driver see the bend opening up. Pan with the measured yaw
    // rate, without changing either the physics or the path of the vehicle.
    if(!reverse)cam.yaw+=clamp(p.r*(camera===0?.095:.17),-.054,.054)*smooth(7,22,v);
    return cam
}
class World {
  constructor(gpu){
    this.g=gpu;this.chunks=new Map();this.paint=new Map();
    this.hero=makeCar(gpu,'#cbd8ef',0,true);
    this.wheel=makeWheel(gpu);
    this.look=0;this.lastZ=-1e4;
  }
  load(z){
    let index=floor(z/BLOCK);
    for(const [i,c] of this.chunks)if(i<index-5||i>index+6){
      c.dispose();this.chunks.delete(i)
    }
    for(let i=index-5;i<=index+6;i++)if(!this.chunks.has(i))this.chunks.set(i,buildBlock(this.g,i))
  }
  render(p,traffic,w,h,time,dt,camera){
    this.load(p.z);
    const g=this.g,cam=cameraPose(this,p,w,h,time,dt,camera);
    const cy=road.y(p.z),rise=atan(road.grade(p.z)*cos(p.yaw))+p.pitch,reverse=p.reverse;
    g.start(cam,p,w,h,time,this.relief);
    const facing=cos(cam.yaw);
    const visible=[];
    for(const [i,chunk] of this.chunks){
      const delta=(i+.5)*BLOCK-cam.z;
      if(abs(facing)>.79&&delta*facing<-280)continue;
      visible.push(chunk)
    }
    g.transform();
    for(const chunk of visible)g.draw(chunk.city);
    const vehicles=[];
    if(traffic)for(const car of traffic.cars){
      if(abs(car.z-cam.z)>566||(car.z-cam.z)*facing<-35)continue;
      const id=car.paint+car.type;
      if(!this.paint.has(id))this.paint.set(id,makeCar(g,car.paint,car.type));
      const mesh=this.paint.get(id),pose=[car.x,road.y(car.z)+.01,car.z,car.yaw,atan(road.grade(car.z)*cos(car.yaw)),0,car.brake?1:0,0];
      vehicles.push([pose,mesh.fx]);
      g.transform(...pose);g.draw(mesh.body)
    }
    if(camera===0){
      const pose=[p.x,cy+.01,p.z,p.yaw,rise,p.roll,p.brake,reverse?1:0];
      g.transform(...pose);g.draw(this.hero.body);vehicles.push([pose,this.hero.fx]);
      for(let side of [-1,1])for(let front of [false,true]){
        const x=(front?.82:.84)*side,z=front?1.28:-1.44;
        const steer=front?atan(tan(p.steer)/(1-x*tan(p.steer)/WHEELBASE)):0;
        const X=p.x+cos(p.yaw)*x+sin(p.yaw)*z, Z=p.z+cos(p.yaw)*z-sin(p.yaw)*x;
        g.transform(X,road.y(Z)+.343,Z,p.yaw+steer,p.spin);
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
