const BLOCK=Tracks.block;
const lamps=['#37ecff','#ff7fb8','#8be7ff','#ffb872','#bf92ff'];
const walls=['#1b2242','#282445','#26325c','#231f42','#141f36','#20254b'];
const pick=(a,r)=>a[floor(r()*a.length)];
const point=(z,d,y)=>[road.at(z,d),road.y(z)+y,z];
function asphalt(mesh,fx,start){
  for(let z=start;z<start+BLOCK;z+=4){
    let n=z+4;
    const strip=(d,y,D,Y,color,kind=0)=>
      mesh.quad(point(z,d,y),point(z,D,Y),point(n,D,Y),point(n,d,y),color,kind,
        kind===10?y:d,n,kind===10?Y-y:D-d,z-n);
    strip(-HALF,0,HALF,0,white,1);
    for(let side of [-1,1]){
      const s=(x,y,w,h,c,m)=>strip(x*side,y,w*side,h,c,m);
      s(6.88,0,6.99,.36,'#53516a',10);
      s(6.99,.36,7.04,.8,'#373652',10);
      s(7.04,.8,7.33,.8,'#b9a6b2');
      s(7.33,.8,7.33,-1,'#20253a');
      s(6.96,.48,6.96,.535,'#42dedf');
      s(6.98,.54,6.98,.62,'#10132a');
      s(7.05,.955,7.05,1.085,'#3d3b5a');
      s(7.05,1.085,7.21,1.085,'#eab2aa');
      s(7.05,1.065,7.05,1.09,'#ffc6b9');
      let x=road.at(z,side*7.11),y=road.y(z);
      mesh.box(x,y+.9,z,.1,.34,.14,'#62677f');
      mesh.box(road.at(z,side*6.96),y+.667,z,.022,.115,.25,mod(z,12)?'#f6eacb':'#ff922f');
      if(mod(z,12)===0){
        mesh.box(road.at(z,side*6.98),y+.28,z,.04,.41,.055,'#0a1529');
        fx.halo(road.at(z,side*6.85),y+.68,z,.46,'#ff8823')
      }
      if(mod(z,36)===8)streetlight(mesh,fx,z,side);
      if(mod(z,12)===0&&abs(road.slope(z+18)-road.slope(z-18))>.127&&Math.sign(road.slope(z+18)-road.slope(z-18))!==side){
        const edge=point(z,6.85*side,1.44);
        const [cx,cy]=edge;
        mesh.box(cx,cy,z,.17,.71,1.74,'#111b31');
        let q=cx-side*.1;
        mesh.image([q,cy-.32,z+side*.8],[q,cy-.32,z-side*.8],[q,cy+.32,z-side*.8],[q,cy+.32,z+side*.8],[601,1491,398,171])
      }
    }
  }
}
function streetlight(m,fx,z,side,frame){
  const p=(x,y)=>frame?Routes.vec(frame,x*side,y):point(z,x*side,y);
  m.beam(p(7.27,.14),p(7.27,5.85),.138,'#414966');
  m.beam(p(7.27,5.82),p(6.29,6.94),.14,'#414966');
  m.beam(p(6.29,6.91),p(4.47,7.15),.165,'#5b6176',0,.22);
  m.beam(p(6.22,6.80),p(4.49,7.04),.08,'#f2ffff',0,.18);
  m.beam(p(7.18,1.61),p(7.18,4.88),.036,'#73fcff');
  m.box(...p(7.27,1.18),.26,.85,.31,'#42455b');
  fx.halo(...p(5.23,6.88),1.67,'#8defff');
  fx.halo(...p(4.71,6.94),.68,'#fff4cd')
}
function gantry(m,fx,z,destination,frame){
  const p=(x,y,off=0)=>frame?Routes.vec(frame,x,y,off):point(z+off,x,y);
  for(let s of [-1,1]){
    m.beam(p(7.46*s,-.55),p(7.46*s,6.52),.36,'#555470');
    m.beam(p(7.46*s,4.23),p(5.6*s,6.18),.21,'#56536c');
    m.beam(p(7.46*s,1.54,-.22),p(7.46*s,5.24,-.22),.067,'#8cecff');
  }
  for(let y of [5.5,6.48])m.beam(p(-7.58,y),p(7.58,y),.23,'#686980',0,.4);
  for(let i=-7;i<7;i++)m.beam(p(i,5.53+(i&1)*.97),p(i+1,6.5-(i&1)*.97),.086,'#777889');
  const sign=(left,right,bottom,top,rect)=>{
    m.quad(p(left-.08,bottom-.08,-.31),p(right+.08,bottom-.08,-.31),p(right+.08,top+.08,-.31),p(left-.08,top+.08,-.31),'#bac1c7');
    m.image(p(left,bottom,-.34),p(right,bottom,-.34),p(right,top,-.34),p(left,top,-.34),rect);
    for(let x of [left+.7,right-.7]){
      m.beam(p(x-.33,bottom-.18,-.48),p(x+.33,bottom-.18,-.48),.07,'#f7edc6');
      fx.halo(...p(x,bottom-.19,-.55),.62,'#ffdb9e')
    }
  };
  if(frame){
    sign(-6.2,-.2,4.75,6.65,[1040,1510+destination[0]*245,490,190]);
    sign(.2,6.2,4.75,6.65,[1544,1510+destination[1]*245,490,190]);
    return
  }
  sign(-5.98,.56,5.35,7.42,[0,292*destination,896,278]);
  sign(1.9,5.63,5.48,6.61,[0,1700,1024,310]);
}
function tower(m,fx,r,x,z,w,d,h,type,detail=true){
  const c=pick(walls,r),neon=pick(lamps,r),X=x-w/2,Z=z-d/2,T=-31;
  const ux=r()*.72,uy=r()*.9,kh=(h-T)/(3.35*64);
  const pane=(u,v,l,k)=>{
    m.quad([u[0],T,u[1]],[v[0],T,v[1]],[v[0],h,v[1]],[u[0],h,u[1]],
           rgb(c,k),2,ux,uy,l/(2.28*64),kh)
  };
  pane([X,Z],[X+w,Z],w,.94);pane([X,Z+d],[X+w,Z+d],w,.82);
  pane([X,Z],[X,Z+d],d,x<road.x(z)?.72:1.19);
  pane([X+w,Z],[X+w,Z+d],d,x<road.x(z)?1.5:.78);
  m.quad([X,h,Z],[X+w,h,Z],[X+w,h,Z+d],[X,h,Z+d],'#4c446b');
  const inner=x<road.x(z)?X+w:X;
  if(detail){
    const height=h-T, mid=(h+T)/2;
    m.box(x,h,z,w+.34,.8,d+.31,'#363858');
    if(type===1||type===3||type===4){
      for(let j of [-1,1]){
        const xx=x+j*(.5*w-.1);
        m.box(xx,mid,Z-.17,.45,height,.56,'#111936');
        m.box(xx,mid+.45,Z-.51,.19,height, .1,neon);
      }
      m.box(x,h+.63,Z,w,.22,.34,neon);
      m.box(inner,h+.63,z,.34,.22,d,neon);
    }else{
      const step=type===2?5.61:15.74;
      for(let y=h-1;y>-5;y-=step){
        m.box(x,y,Z-.2,w,.66,.6,'#12192f');
        m.box(inner,y,z,.6,.66,d,'#151d3a');
        if(r()<.45){
          m.box(x,y+.39,Z-.2,w,.16,.64,neon);
          m.box(inner,y+.39,z,.66,.16,d,neon)
        }
      }
    }
    if(type===4||type===2){
      m.box(x,h+2.4,z,w*.67,4.6,d*.69,'#222746');
      m.box(x,h+5.12,z,w*.69,.3,d*.7,neon);
      m.box(x,h+7,z,w*.26,3.4,d*.28,'#303450');
      m.box(x,h+12,z,.32,8,.29,'#222039');
      m.box(x,h+16,z,.51,.56,.52,'#ff4255',8);
      fx.halo(x,h+16,z,2.87,'#ff2b42')
    }
    if((type===1||type===0)&&h>17){
      const b=w*.85, y=min(h-7,5+11*r());
      m.box(x,y,Z-.37,b+.9,b*.257+.91,1.08,'#131a32');
      m.image([x-b/2,y-b*.129,Z-.94],[x+b/2,y-b*.129,Z-.94],[x+b/2,y+b*.129,Z-.94],[x-b/2,y+b*.129,Z-.94],[928,296*floor(r()*5),1080,275])
    }
  }else if(type%2===0){
    m.box(x,h,z,w,.65,d,neon);
    m.box(x,h+3,z,w*.48,6,d*.5,'#212344');
  }
}
function elevated(m,fx,z,height){
  const baseX=road.x(z),baseY=road.y(z)+height;
  const p=(u,v,k)=>[baseX+u,baseY+v+sin(u*.014)*1.5,z+k];
  for(let i=-144;i<144;i+=12){
    m.quad(p(i,0,-5),p(i+12,0,-5),p(i+12,0,5),p(i,0,5),'#141a34');
    m.quad(p(i,0,-5),p(i+12,0,-5),p(i+12,2.1,-5),p(i,2.1,-5),'#444559');
    m.quad(p(i,0,5),p(i+12,0,5),p(i+12,2.1,5),p(i,2.1,5),'#434358');
    m.beam(p(i,1.74,-5.16),p(i+12,1.74,-5.16),.18,'#ffa168');
    m.beam(p(i,.55,-5.16),p(i+12,.55,-5.16),.12,'#a283ac');
    if(i&&i%36===0)m.box(...p(i,-40,0),3,80,5,'#292940');
    m.beam(p(i,0,-4.85),p(i,0,4.85),.54,'#1f2239');
    fx.halo(...p(i,1.7,-5.3),1.6,'#ffa263')
  }
  m.box(...p(144,-40,0),3,80,5,'#292940');
}
function cableBridge(m,fx,z,height){
  for(let side of [-1,1]){
    const p=(u,h)=>point(z+u,side*(8.84+abs(u)*.045),h<0?h:h*height/42);
    m.beam(p(0,-45),p(0,42),1.43,'#918599',0,2.1);
    m.beam(p(-1.09,4),p(-1.09,41.7),.24,'#ff9f92');
    for(let n=1;n<=8;n++)for(let dir of [-1,1]){
      const t=dir*n*7,last=t-dir*7;
      // Anchor every stay to an outrigger tied to the edge girder.
      m.beam(p(0,41-n*1.16),p(t,.5),.131,'#f8cdb6');
      m.beam(p(last,-.37),p(t,-.37),.7,'#645568',0,.9);
      m.beam(point(z+t,side*7,-.57),p(t,-.57),.72,'#7c7181',0,.82);
      m.beam(p(t,-.28),p(t,.75),.61,'#ffab85');
    }
    fx.halo(...p(0,42.5),2.89,'#ff314f')
  }
  for(let level of [13,34,40]){
    const y=level*height/42;
    m.beam(point(z,-8.93,y),point(z,8.93,y),1.33,'#827891');
    m.beam(point(z-1,-8.93,y-.52),point(z-1,8.93,y-.52),.17,'#ffe3c5')
  }
}
function buildBlock(gpu,i){
  let z=i*BLOCK,r=randomSource(13289+i*3529),m=new Mesh(),fx=new Mesh();
  asphalt(m,fx,z);
  for(const p of Tracks.visible(journey.data.items,z,z+BLOCK)){
    const x=road.at(p.z,p.d);
    if(p.type==='beacon')beacon(m,fx,p.z,x,p.v);
    if(p.type==='sign')gantry(m,fx,p.z,p.v);
    if(p.type==='overpass')elevated(m,fx,p.z,p.v);
    if(p.type==='bridge')cableBridge(m,fx,p.z,p.v);
    if(p.type==='building')tower(m,fx,randomSource(p.index+733),x,p.z,20,20,p.v,4)
  }
  for(const b of Tracks.visible(journey.lots,z,z+BLOCK)){
    tower(m,fx,randomSource(b.id),b.x,b.z,b.w,b.d,b.h,b.style,b.row<2)
  }
  // A continuous central viaduct and piers below the carriageway.
  for(let a=z;a<z+BLOCK;a+=12){
    m.beam(point(a,0,-1),point(a+12,0,-1),14.18,'#31354c',0,1.46);
    if(a%60===0)m.box(...point(a,0,-22),4.3,43,4.8,'#35394c')
  }
  const zone=journey.data.areas[zoneIndex(z+90)];
  m.quad([-850,-21,z],[1080,-21,z],[1080,-21,z+BLOCK],[-850,-21,z+BLOCK],'#2e325d',11);
  if(zone===3||zone===2){
    for(let j=0;j<7;j++){
      const d=sideLoop(j),x=road.x(z)+d*(62+190*r()),zz=z+r()*BLOCK;
      if(journey.data.items.some(p=>Tracks.types[p.type].size&&Tracks.gap(p.z,zz)<24&&abs(road.at(p.z,p.d)-x)<31))continue;
      m.box(x,-19.54,zz,24,3,9,'#1c1c39');
      m.box(x+4,-16.6,zz,8,3,6,'#416184');
      m.box(x+4,-15.75,zz,8.5,.69,6.3,'#ffd77e')
    }
  }
  const city=gpu.upload(m),lights=gpu.upload(fx);
  return {city,lights,dispose(){city.dispose();lights.dispose()}}
}
function sideLoop(j){return j%2?1:-1}

// A tapering observation tower at the western end of the bay.
function beacon(m,fx,z,x,height){
  // All six legs are bolted into a continuous deck supported below sea level.
  const base=-2,top=y=>base+height*y/62.1;
  m.box(x,-13.6,z,22.6,21.2,22.6,'#353b55');
  m.box(x,-2.61,z,23.7,1.22,23.7,'#727990');
  m.box(x,-2.45,z,23.83,.15,23.83,'#ff9975');
  for(let k=0;k<6;k++)m.box(x+9*cos(k*PI/3),base+.11,z+9*sin(k*PI/3),2.2,.7,2.2,'#44384f');
  const bands=[[0,9],[21,4],[37,2.7],[43,2.2],[49,1.1]];
  for(let j=0;j<4;j++){
    const [b,r]=bands[j],[t,R]=bands[j+1];
    for(let k=0;k<6;k++){
      const p=(a,y,d)=>[x+d*cos(a*PI/3),top(y),z+d*sin(a*PI/3)];
      m.beam(p(k,b,r),p(k,t,R),.72,'#ba4c56');
      m.beam(p(k,b,r),p(k+1,t,R),.28,'#ffaf87');
      m.beam(p(k,t,R),p(k+1,b,r),.19,'#ff7766')
    }
  }
  for(let [y,r,height,tint] of [[25,4.1,.8,'#ff693e'],[35,4.8,1,'#333350'],[36,6,.43,'#ffb680'],[36.48,5.85,2.16,'#18223c'],[38.7,6.27,.55,'#83fbff'],[39.32,5.4,1.46,'#412b41'],[41,4,.32,'#ffd5a2'],[48,2.6,.79,'#ffa476']]){
    const P=(a,h)=>[x+r*cos(a*PI/12),top(y+h),z+r*sin(a*PI/12)];
    for(let j=0;j<24;j++)m.quad(P(j,0),P(j+1,0),P(j+1,height),P(j,height),rgb(tint,.9+.2*cos(j*.23)));
  }
  for(let j=0;j<6;j++)m.box(x,top(49.9+j*2.22),z,.89-j*.12,2.32*height/62.1,.89-j*.12,j%2?'#ffd2a5':'#d11b47');
  m.box(x,top(62.1),z,.74,.7,.74,'#ff4f45',8);
  fx.halo(x,top(62.1),z,5.18,'#ff1342');
}
