// Share scenery, fork signs and support placement between both renderers.
function forkTypes(n){
  return n.out.map(id=>{
    const e=network.edges[id],next=network.nodes[e.to].out;
    return Number(!!(e.turns||next.length===1&&network.edges[next[0]].turns))
  })
}
function levelInfo(p){
  const f=p.nav,e=network.edges[f.id],n=network.nodes[e.to];
  const left=Math.round(e.len-f.s);
  if(p.terminal)return '終点 ・ 停車後に後退';
  if(e.turns)return (e.hand===1?'右':'左')+'回り '+min(e.turns,1+floor(e.turns*f.s/e.len))+'/'+e.turns+'周 ・ '+Math.round(f.y)+' m';
  if(n.out.length===2&&left<=200){
    const [a,b]=forkTypes(n);
    return '分岐 '+left+' m'+(a===b?'':a?' ・ 左が螺旋':' ・ 右が螺旋')
  }
  if(n.out.length===0&&left<150)return '終点まで '+left+' m';
  if(n.ins.length>1&&left<170)return '合流まで '+left+' m';
  if(n.out.length===1&&network.edges[n.out[0]].turns)return '螺旋まで '+left+' m';
  return '区間 '+(f.id+1)+' ・ 高さ '+Math.round(f.y)+' m'
}
function routeTiles(){
  if(network.tiles)return network.tiles;
  const tiles=network.tiles=new Map(),size=180;
  function add(x,z,name,obj){
    const X=floor(x/size),Z=floor(z/size),key=X*1024+Z;
    if(!tiles.has(key))tiles.set(key,{x:(X+.5)*size,z:(Z+.5)*size,roads:[],lots:[],signs:[],supports:[]});
    tiles.get(key)[name].push(obj)
  }
  const zones=new Set(),r=randomSource(7834);
  for(const e of network.edges){
    for(const p of e.pts){
      if(p.j===e.pts.length-1)continue;
      add(p.x,p.z,'roads',p);
      if(!(p.j%10)){
        const u=floor(p.x/61),v=floor(p.z/61);
        for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++)zones.add((u+i)*1024+v+j)
      }
    }
    // An elevated road may cross itself. Only put columns where the
    // footprint clears every lower carriageway.
    for(let s=21;s<e.len;s+=49){
      const p=Routes.at(e,s);
      const d=e.turns?-10.1*e.hand:0;
      const [x,,z]=Routes.vec(p,d);
      const lower=Routes.nearby(network.grid,x,z).some(row=>row.some(q=>q.y<p.y-3&&hypot(q.x-x,q.z-z)<9.6));
      if(!lower)add(x,z,'supports',{x,y:p.y,z,p,d});
    }
    const n=network.nodes[e.to];
    if(n.out.length===2){
      const a=Routes.at(e,max(5,e.len-26));
      if(!e.pts[a.j].open)add(a.x,a.z,'signs',{a,types:forkTypes(n)})
    }
  }
  for(const item of network.data.props)add(item.x,item.z,'lots',{...item,w:20,id:12,custom:true});
  for(const key of zones){
    const x=(Math.round(key/1024)+.29+r()*.42)*61,z=(key-Math.round(key/1024)*1024+.29+r()*.42)*61;
    if(r()>[.54,.87,.25,0][network.data.sky])continue;
    if(Routes.nearby(network.grid,x,z,2).some(row=>row.some(q=>hypot(x-q.x,z-q.z)<36)))continue;
    if(network.data.props.some(q=>hypot(x-q.x,z-q.z)<43))continue;
    add(x,z,'lots',{x,z,w:16+r()*16,height:9+108*r()**2,id:floor(r()*10000),style:floor(r()*5)})
  }
  return tiles
}
function loadNetwork(world,x,z){
  for(const [id,t] of routeTiles()){
    const distance=hypot(t.x-x,t.z-z);
    if(distance>810&&world.chunks.has(id)){world.chunks.get(id).dispose();world.chunks.delete(id)}
    if(distance>730||world.chunks.has(id))continue;
    const m=new Mesh(),fx=new Mesh();
    for(const p of t.roads)roadSlice(m,fx,p);
    for(const b of t.lots){
      if(b.type==='beacon')beacon(m,fx,b.z,b.x,b.height);
      else tower(m,fx,randomSource(b.id),b.x,b.z,b.w,b.w,b.height,b.style??4,b.custom||b.id%4===0)
    }
    for(const s of t.signs)gantry(m,fx,0,s.types,s.a);
    for(const a of t.supports){
      m.box(a.x,(a.y-24)/2,a.z,2.7,a.y+22,2.7,'#36374e');
      if(a.d)m.beam(Routes.vec(a.p,a.d,-1.53),Routes.vec(a.p,0,-1.53),1.36,'#4b5267');
    }
    const X=t.x,Z=t.z;
    m.quad([X-90,-21,Z-90],[X+90,-21,Z-90],[X+90,-21,Z+90],[X-90,-21,Z+90],'#2e325d',11);
    const city=world.g.upload(m),lights=world.g.upload(fx);
    world.chunks.set(id,{x:X,z:Z,city,lights,dispose(){city.dispose();lights.dispose()}})
  }
}
function roadSlice(m,fx,p){
  const e=network.edges[p.id],q=e.pts[p.j+1],v=Routes.vec,open=p.open||q.open;
  const strip=(d,y,D,Y,col,mat=0)=>
    m.quad(v(p,d,y),v(p,D,Y),v(q,D,Y),v(q,d,y),col,mat,mat===10?y:d,q.s,mat===10?Y-y:D-d,p.s-q.s);
  const lift=open===-1?.014:0;
  strip(-HALF,lift,HALF,lift,open===1?'#ff00ff':open===-1?'#00ffff':white,1);
  strip(-7.21,-1.2,7.21,-1.2,'#252c45');
  const crosses=(n,start=0)=>floor((p.s-start)/n)<floor((q.s-start)/n);
  for(let side of [-1,1]){
    if(open===side)continue;
    const s=(x,y,w,h,c,k)=>strip(x*side,y,w*side,h,c,k);
    s(6.87,-.065,7.03,.84,'#454c64',10);
    s(7.03,.84,7.31,.84,'#b49fac');
    s(7.31,.84,7.21,-1.2,'#373c55');
    s(7.33,.63,7.33,.74,e.turns?'#ffac5d':'#5deefc');
    s(6.949,.46,6.952,.535,e.turns?'#ffb85c':'#4ef0e0');
    s(7.04,.97,7.04,1.09,'#585473');
    s(7.04,1.09,7.25,1.09,'#f4beb2');
    m.box(...v(p,7.11*side,.92),.14,.3,.13,'#5c5972');
    if(crosses(12)){
      fx.halo(...v(p,6.88*side,.67),.66,'#ff8b38');
      m.box(...v(p,6.95*side,.67),.12,.14,.12,'#ffb570');
      if(abs(p.k)>.005&&Math.sign(p.k)!==side){
        const pt=(y,t)=>v(p,6.85*side,y,t*side);
        m.image(pt(1.08,.87),pt(1.08,-.87),pt(1.81,-.87),pt(1.81,.87),[601,1491,398,171])
      }
    }
    if(crosses(36,8)&&e.len-p.s>8)streetlight(m,fx,0,side,p)
  }
  if(q.j===e.pts.length-1&&!network.nodes[e.to].out.length){
    for(let i=-7;i<7;i++)m.beam(v(q,i,.42),v(q,i+1,.42),.84,i%2?'#fff8dd':'#e46537')
  }
}

// Software renderer. Sort individual deck spans with the surrounding city
// so that bridges can pass both in front of and above the camera.
function drawNetworkCanvas(world,p,traffic,w,h,time,dt,camera){
  const c=world.c,cam=cameraPose(world,p,w,h,time,dt,camera);
  const sn=sin(cam.yaw),cs=cos(cam.yaw),f=cam.f*.5*h,horizon=citySky(c,cam,w,h,f,world.art);
  const objects=[],v=Routes.vec;
  function project(x,y,z){
    const dx=x-cam.x,dz=z-cam.z,d=dx*sn+dz*cs,q=f/max(.32,d);
    return [w*.5+(dx*cs-dz*sn)*q,horizon+(cam.y-y)*q,q,d]
  }
  function add(d,show){if(d>.1&&d<690)objects.push({d,show})}
  const surface=world.surface??=makeCanvas(w,h);
  if(surface.canvas.width!==w||surface.canvas.height!==h){surface.canvas.width=w;surface.canvas.height=h}
  surface.clearRect(0,0,w,h);
  world.asphalt.draw(surface,cam,w,h,f,horizon,world.relief!==false);
  const texture=c.createPattern(surface.canvas,'no-repeat');
  const asphalt=ramp(c,0,horizon-17,0,h,['#675d78','#353d54','#20283e','#161d31']);
  function deck(a,b,depth){
    const open=a.open||b.open;
    const pt=(u,k=0)=>project(...v(a,u,k)),qt=(u,k=0)=>project(...v(b,u,k));
    function strip(u,k,U,K,col,seal=false){
      const l=pt(u,k),r=pt(U,K),R=qt(U,K),L=qt(u,k);
      c.beginPath();c.moveTo(l[0],l[1]);c.lineTo(r[0],r[1]);c.lineTo(R[0],R[1]);c.lineTo(L[0],L[1]);c.closePath();
      c.fillStyle=col;c.fill();if(seal){c.strokeStyle=col;c.lineWidth=1;c.stroke()}
    }
    const below=cam.y<a.y-a.grade*((a.x-cam.x)*sin(a.a)+(a.z-cam.z)*cos(a.a))-.5;
    if(!below)strip(-7.2,0,7.2,0,asphalt,true);
    if(!below&&depth<60&&abs(p.nav.y-a.y)<3+depth*.19){
      c.fillStyle=texture;c.fill()
    }
    for(let side of [-1,1]){
      const s=(l,y,r,Y,color,seal)=>strip(l*side,y,r*side,Y,color,seal);
      if(!below&&depth<192&&mod(a.s+3,12)<6)s(1.8,0,1.96,0,'#d4d8e1');
      if(side===open)continue;
      if(!below&&depth<195){
        s(5.67,0,5.85,0,'#e7e5d9');
        s(6.57,0,6.7,0,'#f3a248')
      }
      s(7.13,below?-1.22:0,7.13,1.04,below?'#343959':'#434962',true);
      s(7.07,.52,7.07,.61,network.edges[a.id].turns?'#ffc16b':'#62e6e9');
      s(7.05,1.04,7.27,1.08,'#c7b3b6');
      if(depth<168&&floor((a.s-8)/36)<floor((b.s-8)/36)){
        const [x,y,q,d]=pt(7.22*side),[u,k]=pt(4.6*side,7);
        if(d>2){
          line(c,x,y,x,y-q*5.9,'#46506c',q*.15);
          line(c,x,y-5.9*q,u,k,'#506086',q*.14);
          line(c,x,y-2*q,x,y-4.8*q,'#7dfaff',q*.038);
          line(c,(x+u)*.5,k+.4*q,u,k,'#defcfc',q*.142);
          bloom(c,u,k,q*.87,q*.41,'#8defff')
        }
      }
      if(depth<105&&abs(a.k)>.005&&Math.sign(a.k)!==side&&a.j%4===0){
        const [x,y,q,d]=pt(6.95*side,1.47);
        if(d>1){
          c.fillStyle='#132038';c.fillRect(x-.53*q,y-.33*q,1.06*q,q*.66);
          for(const k of [-.21,.13]){
            const l=x+q*k;
            line(c,l,y-.23*q,l-side*q*.18,y,'#ffae44',q*.11);
            line(c,l,y+.23*q,l-side*q*.18,y,'#ffae44',q*.11)
          }
        }
      }
    }
    if(below)strip(-7.12,-1.2,7.12,-1.2,'#262a42',true);
    const e=network.edges[a.id];
    if(b.j===e.pts.length-1&&!network.nodes[e.to].out.length)
      for(let i=-7;i<7;i++)polygon(c,[qt(i),qt(i+1),qt(i+1,.87),qt(i,.87)].map(t=>t.slice(0,2)),i%2?'#fff8dd':'#e46537')
  }
  for(const t of routeTiles().values()){
    if(hypot(cam.x-t.x,cam.z-t.z)>800)continue;
    for(const a of t.roads){
      const b=network.edges[a.id].pts[a.j+1],dx=(a.x+b.x)/2-cam.x,dz=(a.z+b.z)/2-cam.z;
      const d=sn*dx+cs*dz,extent=abs(dx*cs-dz*sn);
      if(d< -5||d>460||extent>12+d*w*.5/f)continue;
      if(d<2&&max(project(a.x,a.y,a.z)[3],project(b.x,b.y,b.z)[3])+7.24*abs(sin(cam.yaw-a.a))<.25)continue;
      add(max(.2,d),()=>deck(a,b,d))
    }
    for(const a of t.supports){
      const [x,y,q,d]=project(a.x,a.y-1.1,a.z);
      if(d>3&&abs(x-w/2)<w/2+12*q)add(d+2,()=>{
        c.fillStyle='#37385a';c.fillRect(x-q*1.3,y,q*2.6,(a.y+20)*q);
        if(a.d){const [u,k]=project(...v(a.p,0,-1.53));line(c,x,y,u,k,'#44455b',1.36*q)}
      })
    }
    for(const a of t.lots){
      const [x,y,q,d]=project(a.x,-2,a.z),b=a.w*q;
      if(d<6||x<-b*.56||x>w+b*.56)continue;
      if(a.type==='beacon'){add(d,()=>paintBeacon(c,x,y,q,d,{v:a.height}));continue}
      const image=world.towers[a.id%world.towers.length][d<115?0:d<234?1:d<392?2:3];
      add(d,()=>c.drawImage(image,x-b*.52,y-(a.height+2)*q,b*1.04,(a.height+25)*q))
    }
    for(const {a,types} of t.signs){
      const [x,y,q,d]=project(a.x,a.y,a.z);
      if(d<2||abs(x-w/2)>w/2+q*9)continue;
      add(d-2,()=>{
        c.save();c.translate(x,y);c.scale(q*.01,q*.01);
        line(c,-725,-590,725,-590,'#545876',34);
        for(const j of [0,1]){
          const k=j?318:-318;
          line(c,2.27*k,0,2.27*k,-600,'#5e6580',28);
          rect(c,k-296,-676,592,185,8,types[j]?'#a2421f':'#05675e','#dcfff6',7);
          label(c,types[j]?'螺旋':j?'右ルート':'左ルート',k,-608,64);
          label(c,types[j]?'SPIRAL':j?'RIGHT':'LEFT',k,-536,39);
          label(c,j?'↗':'↖',k*1.69,-593,86)
        }
        c.restore()
      })
    }
  }
  if(traffic)for(const t of traffic.cars){
    const [x,y,q,d]=project(t.x,t.y,t.z);
    if(d>1&&d<350)add(d-1.4,()=>paintTraffic(c,t,x,y,q,cos(cam.yaw-t.yaw)<0))
  }
  if(p.rush)queueStunts(objects,p,c,project,camera);
  if(p.festival)queueFlyingCars(objects,p.festival,c,project);
  objects.sort((a,b)=>b.d-a.d);
  for(const o of objects){c.globalAlpha=clamp(1-(o.d-95)/600,.14,1);o.show()}
  c.globalAlpha=1;
  if(camera===0&&!p.rush?.spinning){
    const [x,y,q]=project(p.x,p.nav.y,p.z);
    const size=min(.81*w/433,.36*h/200,q/140);
    paintHero(c,p,x,y+size*77,size,time)
  }
}
