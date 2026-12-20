// Light, vapour and pickups are composited in projected road space in both renderers.
function missileTrail(c,w,h,project,pose,time,quiet){
  const [x,y,z,a,pitch]=pose,dx=sin(a)*cos(pitch),dz=cos(a)*cos(pitch),dy=sin(pitch);
  const at=d=>project(x-dx*d,y-dy*d,z-dz*d);
  const [u,v,q,d]=at(3.12);
  if(d<1.85||u<-.2*w||u>w*1.2)return;
  const size=.335*q,flame=min(quiet?3.5:6.3+.74*sin(time*24),d-1.25);
  const [ex,ey]=at(3.12+flame);
  c.save();c.translate(u,v);c.rotate(Math.atan2(ey-v,ex-u));
  const len=Math.hypot(ex-u,ey-v);
  bloom(c,0,0,size*3.9,size*3.9,'#ff5626');
  for(const [s,col,to] of [[1.54,'#ff351d',1],[.99,'#ff9322',.88],[.81,'#ffef99',.76],[.57,'#fffbef',.54]]){
    const g=c.createLinearGradient(0,0,len*to,0);
    g.addColorStop(0,col);g.addColorStop(.43,col+'cc');g.addColorStop(1,col+'00');
    const r=size*s;
    polygon(c,[[0,-r],[len*to*.36,-r*1.32],[len*to,0],[len*to*.36,r*1.32],[0,r]],g)
  }
  circle(c,0,0,size,'#fff7d6');
  if(!quiet)for(let j=0;j<22;j++){
    const f=mod(time*(2.9+.52*cos(6*j))+j*.381,1),yy=size*(1.2+f*1.45)*sin(j*13);
    c.globalAlpha=(1-f)*.94;line(c,f*len,yy,len*(f+.1),yy*1.16,j%2?'#ffab56':white,size*.064)
  }
  c.restore()
}
function spinWake(c,project,p,camera){
  const r=p.rush,t=r.spin/spinTime,y=roadHeight(p),quiet=p.quiet;
  const scale=camera?1.52:1,opacity=min(1,t*10,(1-t)*5)*(quiet?.49:.93);
  const spoke=(a,radius,z)=>project(p.x+radius*scale*sin(a),y+z,p.z+radius*scale*cos(a));
  c.save();
  for(let i=0;i<3;i++){
    const color=['#6ffff8','#ff992d','#ff5a9c'][i],theta=r.yaw+2*PI/3*i;
    let previous;
    for(let j=0;j<=33;j++){
      const f=j/33,a=theta-r.twist*f*1.94;
      const R=2.85+.43*i+.37*sin(t*PI)+.5*f;
      const q=spoke(a,R,.46+.52*f+.27*sin(3*a+i));
      if(previous&&min(previous[3],q[3])>.95){
        const [x,Y,s]=q,sw=clamp(s*.061,1,8);
        c.globalAlpha=opacity*(1-f);
        for(let [k,col] of [[5,color+'42'],[2,color],[.66,'#fff6e8']])
          line(c,...previous.slice(0,2),x,Y,col,sw*k);
        if(!quiet&&j%2===0){
          const b=spoke(a-.11*r.twist,R+.51*f,.25+i*.3+.7*sin(j*27+t*18));
          if(b[3]>1)line(c,x,Y,b[0],b[1],color,sw*.39)
        }
      }
      previous=q
    }
  }
  c.restore()
}
function streetSignal(c,project,p,o){
  const q=eventPoint(p,o.gap,o.lane);
  if(!q||o.gap<0)return;
  const at=(u,v)=>project(q.x+cos(q.a)*u,q.y+v,q.z-sin(q.a)*u);
  const [x,y,s,d]=at(0,.06);
  if(d<1.12)return;
  const color=incidents[o.id].color;
  function trace(path,weight){
    const list=path.map(point=>at(...point));
    for(const [thickness,col] of [[.51,color+'39'],[.16,color],[.045,white]]){
      c.beginPath();for(const [x,y,,depth] of list)if(depth>.99)c.lineTo(x,y);
      c.strokeStyle=col;c.lineWidth=max(1,s*thickness*weight);c.stroke()
    }
  }
  c.save();
  if(o.id==='gate'){
    trace([[-2.47,.1],[-2.47,2.91],[-1.44,3.89],[1.44,3.89],[2.47,2.91],[2.47,.1]],1);
    for(const side of [-1,1]){
      const a=side*2;
      trace([[a,.83],[a*.77,1.25],[a,1.68]],.72);
      bloom(c,at(a,.1)[0],y,s*1.32,s*.52,color)
    }
    trace([[-2.37,.08],[2.37,.08]],.62)
  }else if(o.id==='meteor'){
    const drop=11*(1-smooth(0,.68,o.age)),[u,v]=at(0,1.61+drop+.33*sin(o.age*6));
    const radius=max(4,.94*s);
    if(drop>0)for(let i=0;i<9;i++)
      line(c,u,v-i*s,u+.06*s,v-i*s-1.03*s,'#ff995d'+(89-9*i),radius*(.55-i*.05));
    bloom(c,x,y,s*1.9,s*.57,'#ff8127');bloom(c,u,v,2.12*radius,2.12*radius,'#ff8a23');
    for(let j=0;j<2;j++){
      const points=[];
      for(let i=0;i<10;i++){
        const a=i*PI/5+o.age*.55,R=radius*(j?.62:1)*(i%2?.48:1);
        points.push([u+sin(a)*R,v-cos(a)*R])
      }
      polygon(c,points,j?'#fffbe1':'#ffb72c')
    }
  }else{
    const band=[...Array(39)].map((_,i)=>[-7+i*14/38,1.11+.29*sin(i*37+o.age*12)]);
    trace(band,1.8);trace(band.map(([x,y])=>[x,2.85-y*1.22]),.87);
    for(const side of [-1,1]){trace([[side*6.8,.1],[side*6.8,4.36]],1.24);bloom(c,at(6*side,1)[0],y,3*s,4*s,color)}
  }
  c.restore()
}
function drawRush(c,w,h,p,cam,camera,time){
  const r=p.rush,project=skyProject(cam,w,h),quiet=p.quiet,live=r.phase==='live';
  const color=r.frame?.color||aqua,storm=r.id==='storm';
  c.save();c.lineCap='round';c.lineJoin='round';
  if(r.sky>0&&storm){
    c.globalAlpha=r.sky;
    c.fillStyle=ramp(c,0,0,0,h*.62,['#20114dcf','#43156985','#512f8600']);c.fillRect(0,0,w,h*.62)
  }
  c.globalCompositeOperation='lighter';
  if(r.sky>0&&(r.id==='meteor'||storm)){
    const rng=randomSource(storm?612:244);
    for(let j=0;j<(storm?6:quiet?9:33);j++){
      const ox=rng()*w*1.47,oy=rng()*.15*h,u=mod(rng()+r.elapsed*(.3+.37*rng()),1);
      c.globalAlpha=r.sky*(quiet?.22:.78)*sin(PI*u);
      if(storm){
        const rnd=randomSource(j*34+floor(r.elapsed*.95));
        let x=ox,y=0;
        if(quiet||ox>w||abs(ox-w/2)<w*.13)continue;
        for(let k=0;k<16;k++){
          const a=x+(rnd()-.61)*h*.062,b=y+h*(.015+.013*rnd());
          line(c,x,y,a,b,'#9161ff5e',h*.012);line(c,x,y,a,b,'#e9c9ff',h*.0021);
          x=a;y=b
        }
      }else{
        const x=ox-u*h*.54,y=oy+(u-.32)*h*.64;
        const g=c.createLinearGradient(x,y,x+.16*h,y-.188*h);
        g.addColorStop(0,'#fff8b5');g.addColorStop(.32,'#ff9739');g.addColorStop(1,'#ff4c8100');
        line(c,x,y,x+.16*h,y-.188*h,g,1+rng()*2.3);
        bloom(c,x,y,.019*h,.019*h,'#ff8c31')
      }
    }
  }
  c.globalAlpha=1;
  if(live&&r.id==='missile')for(const {pose} of stuntPoses(p,camera))missileTrail(c,w,h,project,pose,time,quiet);
  if(live)for(const o of r.items)if(o.id==='meteor'||o.id==='gate'||o.id==='storm')streetSignal(c,project,p,o);
  if(!quiet){
    const power=smooth(71,144,p.speed),flash=max(r.flash*3,r.shock,r.spark*2);
    if(power||flash){
      const rnd=randomSource(971);
      for(let i=0;i<81;i++){
        const a=rnd()*PI*2,k=mod(rnd()+time*(2+.88*rnd()),1);
        const dx=w*.68*sin(a),dy=h*.68*cos(a),v=.44+.58*k;
        c.globalAlpha=sin(PI*k)*power*(.11+.43*rnd());
        line(c,w*.5+dx*v,h*.45+dy*v,w*.5+dx*(v+.28),h*.45+dy*(v+.28),i%3===0?color:white,.51+2*rnd())
      }
      c.globalAlpha=.72*max(power*.5,flash);
      for(const x of [0,w])bloom(c,x,h*.58,w*.43,h*.72,color)
    }
    c.globalAlpha=1;
    for(const f of r.flights){
      let prev;
      for(let i=0;i<=9;i++){
        const a=r.flying(f,max(0,f.age-i*.017));
        const [x,y,s,d]=project(a[0],a[1]+.3,a[2]);
        if(d>1&&prev)line(c,prev[0],prev[1],x,y,'#ff842a86',s*(1-i*.093));
        if(d>1)prev=[x,y]
      }
    }
  }
  if(r.spinning)spinWake(c,project,p,camera);
  for(const f of r.fx.flights)rocketTrail(c,project,f,quiet);
  for(const b of r.fx.bursts)fireBloom(c,w,h,project,b,quiet||r.fx.bursts.length>2);
  c.restore()
}
