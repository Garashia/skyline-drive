// Use the actual 3D vehicle in either renderer. Software rendering only
// builds the extra faces for the vehicles currently in flight.
function pulseColor(show){
  const out=[0,0,0];
  if(!show||show.reduced)return out;
  for(const b of show.bursts){
    const col=rgb(fireColors[b.kind]),k=exp(-3.1*b.age);
    for(let i=0;i<3;i++)out[i]=min(1,out[i]+col[i]*k)
  }
  return out
}
const flyingModels=new Map();
function queueFlyingCars(objects,show,c,project){
  for(const f of show.flights){
    queueModel(objects,f.type+f.paint,flightPose(f),c,project,
      ()=>makeCar({upload:m=>m.data},f.paint,f.type,false,true).body)
  }
}
function queueModel(objects,key,pose,c,project,build){
    const d=project(...pose)[3];
    if(d<=1)return;
    if(!flyingModels.has(key)){
      const verts=build(),faces=[];
      for(let i=0;i<verts.length;i+=27){
        const points=[0,9,18].map(j=>verts.slice(i+j,i+j+3));
        const color=verts.slice(i+3,i+6).map(x=>floor(clamp(x,0,1)*255));
        faces.push({points,color:'rgb('+color.join(',')+')'})
      }
      flyingModels.set(key,faces)
    }
    // The software road is sorted in strips. Keep wheels above the
    // strip under them, including a long limousine spanning two strips.
    const bias=key==='hero'?d-.1:key==='limo'?4.4:key==='tank'?3.25:0;
    objects.push({d:d-bias,show:()=>{
      const [x,y,z,yaw,pitch,roll]=pose;
      if(key==='hero'){
        const [x0,y0,q]=project(x,y,z);
        bloom(c,x0,y0,q*3.42,q*.97,'#000212');bloom(c,x0,y0,q*2.83,q*.67,'#010516')
      }
      const u=cos(yaw),v=sin(yaw),s=sin(pitch),k=cos(pitch),a=cos(roll),b=sin(roll);
      const vertex=([i,j,h])=>{
        const X=i*a+j*b,Y=j*a-i*b,Z=h*k-Y*s;
        return project(x+X*u+Z*v,y+Y*k+h*s,z+Z*u-X*v)
      };
      const mesh=flyingModels.get(key).map(face=>{
        const pts=face.points.map(vertex);
        return {pts,tint:face.color,z:pts[0][3]+pts[1][3]+pts[2][3]}
      });
      mesh.sort((a,b)=>b.z-a.z);
      c.save();c.lineWidth=.65;c.lineJoin='round';
      for(const face of mesh){
        const [A,B,C]=face.pts;
        if(min(A[3],B[3],C[3])<.22)continue;
        c.beginPath();c.moveTo(A[0],A[1]);c.lineTo(B[0],B[1]);c.lineTo(C[0],C[1]);
        c.closePath();c.fillStyle=c.strokeStyle=face.tint;c.fill();c.stroke()
      }
      c.restore()
    }})
}
function skyProject(cam,w,h){
  const u=cos(cam.yaw),v=sin(cam.yaw),s=sin(cam.pitch),k=cos(cam.pitch),f=cam.f*h*.5;
  const horizon=h*.5+(cam.software?f*tan(cam.pitch):0);
  return (x,y,z)=>{
    const dx=x-cam.x,dy=y-cam.y,dz=z-cam.z,forward=dx*v+dz*u;
    const depth=cam.software?forward:forward*k+dy*s;
    const q=f/max(.1,depth);
    return [w*.5+(dx*u-dz*v)*q,horizon-(cam.software?dy:dy*k-forward*s)*q,q,depth]
  }
}
// A spherical chrysanthemum, double ring or six comet fans. The radial
// expansion is damped by air resistance, then the trails sag under gravity.
function shellStars(b){
  const r=randomSource(b.id*23853+123),stars=[];
  const hues=[['#ff8f37','#ffd972','#ff4567','#fff6cd'],['#16cadc','#5cffff','#559aff','#f2ffef'],['#f872d0','#9873ff','#deb9ff','#fff1c8']][b.kind];
  const count=b.large?178:b.kind===0?116:98;
  for(let j=0;j<count;j++){
    const group=j%4,azimuth=j*2.39996,polar=2*(j+.5)/count-1;
    let x=cos(azimuth)*sqrt(1-polar*polar),y=polar,z=sin(azimuth)*sqrt(1-polar*polar);
    if(b.kind===1&&group!==3){
      const a=(floor(j/4)%6)*PI/3+.19+(r()-.5)*.46;
      x=cos(a);y=sin(a);z=(r()-.5)*.95
    }else if(b.kind===2&&group!==3){
      const a=2*PI*j/count,ring=j%2;
      x=cos(a)*(ring?.76:1);y=sin(a)*(ring?.86:.48)+x*(ring?.36:-.33);z=sin(a)*.52
    }
    const radius=(b.kind===1?3.6+3.7*r():5.5+r()*1.7)*(group===3?.62:1)*b.scale;
    const color=b.large?fireColors[j%3]:hues[group];
    stars.push({x:x*radius,y:y*radius,z:z*radius,color,
      trail:.22+r()*.27,delay:r()*.061,life:.79+r()*.92,phase:r()*6.28,width:1+r()*1.37})
  }
  return stars
}
function fireBloom(c,w,h,project,b,thin){
  const a=b.age,base=fireColors[b.kind],dirX=sin(b.angle),dirZ=cos(b.angle);
  const drift=b.speed*(1-exp(-.45*a))/.45;
  const X=b.x+dirX*drift,Y=b.y+b.slope*drift,Z=b.z+dirZ*drift;
  const [x,y,q,d]=project(X,Y,Z);
  if(d<2||x<-h||x>w+h||y<-h||y>h*1.8)return;
  const scale=clamp(h/800,.58,1.6),R=min(h*.53,7*q*b.scale);
  c.save();
  c.globalAlpha=(thin?.3:.56)*exp(-3.1*a);
  bloom(c,x,y,R*1.36,R*1.36,base);
  if(a<.27){
    c.globalAlpha=(thin?.19:.83)*(1-a/.27);
    const shock=(.05+1.18*(1-exp(-6.2*a)))*R;
    circle(c,x,y,shock,null,base,2.8*scale);
    circle(c,x,y,shock*.97,null,'#fff0c7',1.3*scale);
    bloom(c,x,y,R*.63,R*.63,'#fff2b3');
    bloom(c,x,y,R*.98,R*.07,'#ffe7b0')
  }
  const stars=b.stars??=shellStars(b);
  for(let i=0;i<stars.length;i+=thin?2:1){
    const star=stars[i],t=a-star.delay;
    if(t<=0||t>=star.life)continue;
    const alpha=(1-smooth(.55,star.life,t))*(.75+.25*cos(star.phase+26*t));
    const position=t=>{
      const r=1-exp(-3.25*t),u=star.x*r,v=star.z*r;
      return project(X+u*dirZ+v*dirX,Y+star.y*r-2.93*t*t,Z-u*dirX+v*dirZ)
    };
    const [u,v,,depth]=position(t);
    if(depth<.7||u< -R||u>w+R||v< -R||v>h+R)continue;
    const len=min(t,star.trail*(1+.38*t)),A=position(t-len),B=position(t-len*.38);
    c.globalAlpha=alpha*.42;
    line(c,A[0],A[1],B[0],B[1],star.color,scale*star.width);
    if(!thin){
      c.globalAlpha=alpha*.31;
      line(c,B[0],B[1],u,v,star.color,scale*star.width*3.7)
    }
    c.globalAlpha=alpha;
    line(c,B[0],B[1],u,v,star.color,scale*star.width);
    if(!thin&&t>.25){
      c.globalAlpha=.55*alpha;
      for(let j=1;j<=3;j++){
        const s=j*.24;
        circle(c,mix(u,A[0],s)+sin(star.phase*j)*2,mix(v,A[1],s)+cos(star.phase*j)*3,scale*(1.5-.29*j),star.color)
      }
    }
    c.globalAlpha=alpha;
    circle(c,u,v,scale*star.width*1.32,'#fff5da');
    if(!thin&&i%3===0){
      const L=scale*(2.1+4*alpha);
      line(c,u-L,v,u+L,v,star.color,scale*.85);
      line(c,u,v-L,u,v+L,star.color,scale*.85)
    }
  }
  // Reflect just the short-lived light of the shell on the tarmac.
  if(!thin&&a<.68){
    c.globalAlpha=.25*(1-a/.68);bloom(c,x,h*.68,R*.6,h*.33,base)
  }
  c.restore()
}
function rocketTrail(c,project,f,quiet){
  const [x,y,q,d]=project(...flightCenter(f));
  if(d<1)return;
  const r=randomSource(9343+f.id),k=min(1,f.age*5);
  c.save();
  c.globalAlpha=.36*k;bloom(c,x,y,2.8*q,2.8*q,'#ff8e34');
  for(let i=0;i<(quiet?16:48);i++){
    const t=mod(r()+f.age*(1.75+r()*.42),1);
    const dt=f.age-t*.29;if(dt<0)continue;
    const [u,v,z]=flightCenter(f,dt);
    const spin=i*2.4+dt*8.1,radius=.47+r()*1.05+t*1.8;
    const [a,b,g,depth]=project(u+radius*cos(spin)*cos(f.yaw),v+radius*sin(spin)*.61-.98*t,z-radius*cos(spin)*sin(f.yaw));
    if(depth<1.1)continue;
    c.globalAlpha=(1-t)*.86*k;
    line(c,a,b,a+(x-a)*.095,b+(y-b)*.095,i%3?'#ffb048':'#ff5a45',max(.7,g*.052));
    circle(c,a,b,max(.65,g*.036),'#ffe7b0')
  }
  c.restore()
}
function speedWind(c,w,h,p,show){
  const strength=max(show.air,show.draft*.64,smooth(41,65,p.u)*.32);
  if(strength<.03||show.reduced)return;
  const rand=randomSource(10492),t=show.elapsed;
  const x=w*(.5-clamp(p.r*.28,-.09,.09)),y=h*.41;
  c.save();
  for(let i=0;i<58;i++){
    const side=i%2?1:-1,Y=(rand()-.43)*h*1.33;
    const X=side*(w*.51+h*.14*rand()),v=mod(rand()+t*(.99+rand()*1.61),1);
    const u=.52+v*.65,tail=u-.037-.168*strength*rand();
    c.globalAlpha=(.07+rand()*.46)*strength*sin(v*PI);
    line(c,x+tail*X,y+tail*Y,x+u*X,y+u*Y,i%3?'#90ffff':'#fefbff',.65+rand()*1.85)
  }
  for(let side of [-1,1]){
    c.globalAlpha=.32*strength;
    bloom(c,side>0?w:0,h*.58,w*.21,h*.58,side>0?'#5e90ff':'#3ddaff')
  }
  c.restore()
}
function drawFireworks(c,w,h,p,cam,camera){
  const show=p.festival,project=skyProject(cam,w,h);
  c.save();c.lineCap='round';c.globalCompositeOperation='lighter';
  speedWind(c,w,h,p,show);
  for(const f of show.flights)rocketTrail(c,project,f,show.reduced);
  for(const b of show.bursts)fireBloom(c,w,h,project,b,show.reduced||show.bursts.length>3);
  c.restore()
}
