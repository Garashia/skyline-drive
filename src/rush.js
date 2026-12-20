// Each bag deals one of every incident before the next shuffle. A practice
// link fixes the first draw only. All durations below use simulation time.
const incidents={
  missile:{title:'ミサイル並走',goal:'全開で3秒並走！',color:'#ff8c4b',time:9,target:3},
  tank:{title:'戦車隊、進入',goal:'戦車を吹き飛ばせ',color:'#ffb636',time:10,target:2},
  limo:{title:'リムジン乱入',goal:'長い車体を弾き飛ばせ',color:'#ff79c1',time:9,target:2},
  meteor:{title:'星の雨',goal:'路上の星を3個拾おう',color:'#ffd568',time:10,target:3},
  storm:{title:'電磁嵐',goal:'迫る電磁波をスピンで弾け',color:'#c198ff',time:10,target:2},
  gate:{title:'光速回廊',goal:'光のゲートを4つ通過',color:'#54ffef',time:10,target:4}
};
const spinTime=1.96;
function spinAngle(t){return 6*PI*(1-(1-clamp(t/spinTime,0,1))**1.68)}
// Work in road distance. An oncoming object may cross a single connected
// endpoint. Never sample a different deck or guess an exit at a fork.
function eventPoint(p,gap,lane=0,up=0){
  if(!p.nav){
    let z=p.z+gap/road.scale(p.z);
    for(let j=0;j<2;j++)z=p.z+gap/road.scale((z+p.z)*.5);
    return {x:road.at(z,lane),y:road.y(z)+up,z,a:road.dir(z),grade:road.grade(z)/road.scale(z)}
  }
  let e=network.edges[p.nav.id],s=p.nav.s+gap;
  for(let j=0;j<12&&(s<0||s>e.len);j++){
    if(s<0){
      const ins=network.nodes[e.from].ins;
      if(ins.length!==1)return null;
      e=network.edges[ins[0]];s+=e.len
    }else{
      const out=network.nodes[e.to].out;
      if(out.length!==1)return null;
      s-=e.len;e=network.edges[out[0]]
    }
  }
  if(s<0||s>e.len)return null;
  const f=Routes.at(e,s),[x,y,z]=Routes.vec(f,lane,up);
  return {x,y,z,a:f.a,grade:f.grade}
}
const currentLane=p=>p.nav?p.nav.d:road.offset(p.x,p.z);
function forecast(p){
  // Curvature samples every 10 metres, cached between nearby physics ticks.
  // An early warning gives time to unwind steering for a change of direction.
  let cap=154,turn=0,distance=Infinity;
  const maxDist=clamp(p.speed*p.speed/32+125,150,880);
  let edge=p.nav?network.edges[p.nav.id]:null,s=p.nav?.s??0,z=p.z;
  for(let i=0;i<maxDist;i+=10){
    let k;
    if(edge){
      if(s>edge.len){
        const next=network.nodes[edge.to].out;
        if(next.length!==1){
          cap=min(cap,sqrt(43**2+32*max(i-40,0)));break
        }
        s-=edge.len;edge=network.edges[next[0]]
      }
      k=Routes.at(edge,s).k;s+=10
    }else{k=road.curvature(z);z+=10/road.scale(z)}
    if(abs(k)>.00065){
      cap=min(cap,sqrt(21/abs(k)+32*max(i-35,0)));
      if(!turn&&abs(k)>.00125){turn=Math.sign(k);distance=i}
    }
  }
  return {cap,turn,distance}
}
class Rush {
  constructor(random=Math.random,first=rushTrial?.[1]||'',fast=!!rushTrial){
    this.random=random;this.first=first;this.fast=fast;
    this.stack=[];this.phase='wait';this.left=fast?.44:paradeCourse?23:9;
    this.elapsed=0;this.id='';this.age=0;this.items=[];this.flights=[];this.fx=new Festival();
    this.spin=0;this.twist=1;this.cool=0;this.power=0;this.charge=0;
    this.cap=154;this.last=-1e6;this.hint=0;this.nextTurn=Infinity;
    this.points=0;this.cleared=0;this.played=0;this.hits=0;this.strikes=0;
    this.shock=0;this.spark=0;this.sky=0;this.success=false;this.flash=0
  }
  get frame(){return incidents[this.id]}
  get yaw(){return this.spinning?this.twist*spinAngle(this.spin):0}
  get spinning(){return this.spin>0&&this.spin<spinTime}
  get available(){return !this.spinning&&this.cool<=0}
  checkSpeed(p){
    if(abs(p.distance-this.last)>4){
      const ahead=forecast(p);
      this.last=p.distance;this.hint=ahead.turn;this.nextTurn=ahead.distance;
      this.cap=(p.guide||p.curveAssist)?max(32,ahead.cap):154
    }
  }
  attack(p){
    if(!this.available||p.reverse||p.speed<8||p.terminal)return false;
    this.spin=.00001;this.cool=spinTime+1.8;this.twist=p.stick<-.1?-1:1;
    this.fx.cue('spin');return true
  }
  drawEvent(){
    if(!this.stack.length){
      const list=this.stack=Object.keys(incidents);
      for(let i=list.length-1;i>0;i--){
        const j=floor(this.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]
      }
      const n=list.length-1;
      if(this.first&&list.includes(this.first)){
        const i=list.indexOf(this.first);[list[n],list[i]]=[list[i],list[n]];this.first=''
      }else if(list[n]===this.id)[list[0],list[n]]=[list[n],list[0]]
    }
    return this.stack.pop()
  }
  predict(){
    this.id=this.drawEvent();this.phase='alert';this.age=0;this.left=2.15;
    this.points=0;this.success=false;this.strikes=0;this.fx.cue('alert')
  }
  begin(){
    this.phase='live';this.age=0;this.lead=0;this.left=this.frame.time;this.played++;this.next=0;this.serial=0;
    this.fx.cue('go')
  }
  tally(p,amount=1){
    const old=this.points;
    this.points=min(this.frame.target,this.points+amount);
    if(this.id!=='missile'&&this.points>old)this.fx.cue('spark',this.points%3,min(3,this.points));
    if(this.points>=this.frame.target&&!this.success){
      this.cleared++;this.success=true;this.charge=2.7;this.fx.cue('win');
      if(p.festival&&p.festival.rack.length<3)p.festival.collect(this.cleared%3);
      this.fire(p,0,2.15)
    }
  }
  fire(p,kind,scale){
    const b=eventPoint(p,57,0,16);
    if(b)this.fx.explode(b.x,b.y,b.z,b.a,p.speed,b.grade,kind,scale,scale>=2)
  }
  spawn(p){
    const n=this.serial++,id=this.id;
    let gap=clamp(p.speed*1.85,45,174),lane=0,pace=0,delay;
    if(id==='tank'||id==='limo'){
      lane=(n%3===2?(n===2?-1:1):0)*LANE;
      pace=clamp(p.speed*.48,9,42);
      gap=clamp((p.speed-pace)*2.05,38,154);
      delay=id==='tank'?2.62:2.38
    }else if(id==='gate'){
      lane=[0,0,-1,0,1,0,0,1,0][n%9]*LANE;delay=1.03
    }else if(id==='meteor'){
      lane=[0,-1,0,1,0,1,-1,0][n%8]*LANE;delay=.97
    }else if(id==='storm'){
      gap=clamp(p.speed*1.75,48,198);pace=-8;delay=3.82
    }else return;
    this.next+=delay;
    this.items.push({id,gap,lane,pace,age:0,n,initial:gap})
  }
  kick(p,o){
    const q=eventPoint(p,o.gap,o.lane);
    if(!q)return;
    const side=o.lane===0?(o.n%2?1:-1):Math.sign(o.lane);
    const life=o.id==='tank'?1.49:1.28;
    this.flights.push({...q,id:o.id,side,age:0,life,pace:p.speed});
    this.shock=1;this.hits++;this.fx.cue('kick',o.id==='tank'?0:2);
    this.tally(p);o.gone=true
  }
  flying(f,t=f.age){
    const u=t/f.life,q=f.pace*t+17*t,drift=f.side*(6*t+2.9*t*t);
    const a=f.a,c=cos(a),s=sin(a);
    const lift=(f.id==='tank'?12.5:11.5)*(2*u-u*u);
    return [f.x+q*s+drift*c,f.y+f.grade*q+lift,f.z+q*c-drift*s,
      a+f.side*5.7*u,atan(f.grade)-u*PI*2.34,f.side*4.56*u,0,0]
  }
  strikeTraffic(p,t){
    if(!this.spinning||!t)return;
    for(const o of t.cars){
      const dx=o.x-p.x,dz=o.z-p.z,dy=(o.y??road.y(o.z))-roadHeight(p);
      if(o.gone||abs(dy)>3.1||dx*dx+dz*dz>13**2)continue;
      const side=dx*cos(p.yaw)-dz*sin(p.yaw);
      const speed=p.u,lat=p.v;
      (p.festival||this.fx).launch(p,o,side,26);
      p.u=speed;p.v=lat;
      this.hits++;this.shock=max(this.shock,.6);o.gone=true;
      t.pending.push({c:o,delay:4.5})
    }
    if(t.cars.some(o=>o.gone))t.cars=t.cars.filter(o=>!o.gone)
  }
  objects(dt,p){
    for(const o of this.items){
      const prev=o.gap;
      o.gap+=(o.pace-p.speed)*dt;o.age+=dt;
      if(o.gap< -16){o.gone=true;continue}
      const offset=abs(currentLane(p)-o.lane);
      if(!eventPoint(p,o.gap,o.lane))continue;
      const spin=this.spinning&&o.gap<15&&o.gap> -5;
      if(o.id==='tank'||o.id==='limo'){
        const nose=o.id==='tank'?5.54:6.85;
        const near=offset<(o.id==='tank'?2.58:2.07)&&o.gap<=nose&&o.gap>=-nose;
        // A charged drift can ram on a tight ramp even when the speed
        // assist is holding the driver below the normal impact threshold.
        const drift=p.corner.heat>.49&&p.corner.active&&p.speed>18;
        if(spin||near&&(p.speed>=42||drift))this.kick(p,o);
        else if(near&&!o.bump){
          o.bump=true;p.impact=max(p.impact,.46);p.u*=.79;p.v*=.79;
          o.pace=p.speed+4;this.fx.cue('clang')
        }
      }else if(o.id==='storm'){
        if(spin){this.tally(p);this.shock=1;this.fx.cue('clang');o.gone=true}
        else if(prev>=0&&o.gap<0){
          this.strikes++;this.flash=.25;p.u*=.79;p.v*=.79;this.fx.cue('zap');o.gone=true
        }
      }else if(prev>=0&&o.gap<0){
        if(offset<(o.id==='gate'?2.58:1.93)){
          this.tally(p);this.spark=.42;this.charge=max(this.charge,1.05);
          if(o.id==='meteor')this.cool=max(0,this.cool-.8)
        }
        o.gone=true
      }
    }
    this.items=this.items.filter(o=>!o.gone)
  }
  update(dt,p,t,input){
    this.elapsed+=dt;this.fx.reduced=p.quiet;this.fx.animate(dt,p);
    this.cool=max(0,this.cool-dt);this.shock=max(0,this.shock-dt*2.65);
    this.spark=max(0,this.spark-dt);this.flash=max(0,this.flash-dt);this.charge=max(0,this.charge-dt);
    if(this.spinning){
      this.spin=min(spinTime,this.spin+dt);
      if(p.reverse||p.speed<.25)this.spin=0;
      else if(!this.spinning)this.fx.cue('finish')
    }
    this.strikeTraffic(p,t);
    for(const f of this.flights){
      f.age+=dt;
      if(f.age>=f.life){
        const [x,y,z]=this.flying(f,f.life);
        this.fx.explode(x,y,z,f.a,f.pace,f.grade,f.id==='tank'?0:2,2.2,true)
      }
    }
    this.flights=this.flights.filter(f=>f.age<f.life);
    const running=!p.reverse&&p.u>5&&!p.terminal;
    if(!running&&this.phase!=='wait'&&this.phase!=='result'&&(p.reverse||p.terminal)){
      this.phase='wait';this.left=3;this.items.length=0
    }
    if(this.phase!=='wait'||running){this.left-=dt;this.age+=dt}
    if(this.left<=0){
      if(this.phase==='wait')this.predict();
      else if(this.phase==='alert')this.begin();
      else if(this.phase==='live'){
        this.phase='result';this.left=2.25;this.items.length=0;
        if(!this.success)this.fx.cue('end')
      }else{
        this.phase='wait';this.left=this.fast?1.4:6+this.random()*4
      }
    }
    let thrust=this.charge>0?.92:0;
    this.sky=approach(this.sky,this.phase==='live'||this.phase==='alert'?1:0,dt*2);
    if(this.phase==='live'){
      if(this.id==='missile'){
        thrust=max(thrust,1.14);
        // If the driver lifts, the pair pulls ahead. Matching speed closes
        // the gap again. Do not award time on approach or during climb-out.
        const pace=p.curveAssist&&p.pace<73.99?p.pace:Infinity;
        const matching=running&&input.gas>.65&&!input.brake&&!p.contact&&p.speed>=min(88,this.cap*.78,pace*.83);
        if(this.age>1.25)this.lead=approach(this.lead,matching?0:42,dt*(matching?16:12));
        if(matching&&this.age>=1.36&&this.left>2.15&&this.lead<=4&&eventPoint(p,8))
          this.tally(p,dt)
      }else{
        if(running&&this.age>=this.next&&this.left>.84)this.spawn(p);
        if(running)this.objects(dt,p);
        if(this.id==='gate')thrust=max(thrust,.68)
      }
    }
    this.power=approach(this.power,running&&!input.brake?thrust:0,dt*3.1)
  }
}
