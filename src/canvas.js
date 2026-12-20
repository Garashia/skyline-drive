// Software-friendly perspective renderer for browsers without WebGL 2.
// It shares the road, traffic, car dynamics, camera and gauges with the GPU path.
function ramp(c,x,y,u,v,colors){
  const g=c.createLinearGradient(x,y,u,v);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g
}
function bloom(c,x,y,rx,ry,col){
  if(rx<=0||ry<=0)return;
  c.save();c.translate(x,y);c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,col+'ad');g.addColorStop(.35,col+'48');g.addColorStop(1,col+'00');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
}
function towerTexture(i){
  const g=makeCanvas(224,624),r=randomSource(i+430);
  const accents=['#57edf7','#fa85ac','#ffa770','#69baff','#e78cff'],neon=accents[i%5];
  const top=48+floor(r()*28),split=133+floor(r()*42);
  const rects=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  rects(24,top-15,145,23,'#343157');rects(45,top-25,61,24,'#262548');
  if(i%2===0){
    rects(61,2,3,top,'#302649');rects(60,3,5,5,'#ff383f');bloom(g,62,5,13,12,'#ff415a')
  }
  rects(0,top,224,624-top,ramp(g,0,top,0,570,['#4e4976','#242746','#182139']));
  rects(split,top,224-split,624-top,ramp(g,split,0,224,0,['#262744','#171b39']));
  rects(0,top,224,3,'#9086b4');
  for(let y=top+10;y<614;y+=14){
    let row=r(),tint=pick(['#aff4ff','#72a7ee','#ffc39b','#fc9db0','#adbcfa'],r);
    rects(0,y-2,224,11,'#171c354a');
    for(let x=5;x<218;x+=10){
      g.globalAlpha=.05+(r()<.43?row*.85*r():0);
      rects(x,y,8,8,tint);
      if(g.globalAlpha>.12){
        rects(x,y,8,1.4,'#ffede3');rects(x+2,y+5,4,3,'#252a4f');
        rects(x+6,y,1,8,'#141938')
      }
      g.globalAlpha=1
    }
  }
  // Sunset reflected in the window strips, with darker neighbouring towers.
  const shift=12+floor(24*r());
  for(let x=0;x<split-7;x+=10){
    const h=180+floor(r()*180);
    rects(x,top,9,h,ramp(g,0,top,0,top+h,['#819def09','#ff9a9223','#eba2bc31']));
    rects(x,top+h,9,624-top-h,'#0d133225');
    if(x%shift<8)rects(x,top,1.6,624-top,'#080e245a')
  }
  for(let x of [1,split-1,218]){
    rects(x,top,6,624-top,'#151733ab');
    if(i%4===1||x===split-1)rects(x+1,top,2,624-top,neon)
  }
  if(i%3===0)for(let y=top+22;y<600;y+=i%2?42:98){
    rects(0,y,224,5,'#1a1c32');rects(0,y,split,2,neon);
  }
  if(i%4===2){
    const y=top+98;
    rects(3,y,split-3,48,ramp(g,0,y,split,y+48,['#34269c','#ff577b']));
    label(g,i%3?'夜 間 飛 行':'ORBITAL',split/2,y+25,20,white,'bold')
  }
  return [g.canvas,...[.24,.51,.76].map(fog=>{
    const copy=makeCanvas(g.canvas.width,g.canvas.height);
    copy.drawImage(g.canvas,0,0);copy.globalCompositeOperation='source-atop';
    copy.globalAlpha=fog;copy.fillStyle='#c37793';copy.fillRect(0,0,224,624);return copy.canvas
  })]
}
function horizonArt(){
  const g=makeCanvas(2400,720),r=randomSource(54);
  for(let i=0;i<680;i++){
    const x=r()*2400,y=r()*455;
    g.fillStyle='rgba(255,250,242,'+r()*.78+')';g.fillRect(x,y,1.7,1.7)
  }
  for(let i=0;i<57;i++){
    const x=r()*2400,y=365+r()*180;
    for(let j=0;j<18;j++){
      const cx=x+r()*131,cy=y+r()*16;
      g.fillStyle='#ffb59e18';g.beginPath();g.ellipse(cx,cy,6+r()*94,.6+r()*4,-.04,0,PI*2);g.fill()
    }
  }
  for(let k=0;k<3;k++){
    for(let x=-10;x<2400;){
      const width=10+r()*39,h=20+r()**1.6*(141-k*26),y=606-h;
      g.fillStyle=['#bc7495aa','#905d8bd6','#5d487c'][k];
      g.fillRect(x,y,width,h+115);g.fillRect(x+width*.21,y-7,width*.57,9);
      if(r()>.6)g.fillRect(x+width/2,y-30,1,28);
      g.fillStyle='#ffc9bd88';for(let j=0;j<15;j++)g.fillRect(x+r()*width,y+r()*h,2.5,1.5);
      x+=width+r()*4
    }
  }
  return g.canvas
}
function citySky(c,cam,w,h,f,art){
  const y=h*.5+f*tan(cam.pitch),a=angle(cam.yaw);
  c.fillStyle=ramp(c,0,y-.55*f,0,y+f*.07,nightCourse?['#050c23','#0e1a43','#1a2360','#46306c','#8f4677','#ed7b81']:['#0c1636','#252962','#63538d','#d36b92','#ff987e','#ffd39b']);
  c.fillRect(0,0,w,h);
  const x=w*.5+f*angle(.319-a),sy=y-f*.178;
  if(nightCourse){
    const X=w*.5+f*angle(-.191-a),Y=y-f*.258;
    bloom(c,X,Y,.16*f,.16*f,'#78baff');
    c.save();c.translate(X,Y);c.scale(f,f);
    c.beginPath();c.arc(0,0,.035,.43,-1.66);c.arc(.016,-.012,.035,-2.71,1.48,true);
    c.fillStyle='#cef4ff';c.fill();c.restore()
  }else{
  bloom(c,x,sy,.44*f,.31*f,'#ffae50');bloom(c,x,sy,.105*f,.105*f,'#ffef85');
  circle(c,x,sy,f*.045,'#fffdd5')
  }
  const q=f/1050,l=2400*q;
  for(let dx=mod((-a-.5)*f,l)-l;dx<w;dx+=l)c.drawImage(art,dx,y-600*q,l,720*q);
  c.fillStyle=ramp(c,0,y,0,h,['#554373','#242345','#292942']);c.fillRect(0,y+110*q,w,h);
  return y
}
function paintHero(c,p,x,y,size,time){
  c.save();c.translate(x,y);c.scale(size,size);
  // Place the bumper behind the centre of mass. Reveal the outer flank
  // of the fastback as the rear swings away from the line of travel.
  const slide=sin(p.corner.slide),stretch=abs(slide);
  c.translate(-345*slide,26*stretch);
  bloom(c,0,-10,329,78,'#040512');
  bloom(c,0,-7,239,36,'#030611');
  const rev=p.reverse;
  if(stretch>.012){
    c.save();c.scale(Math.sign(slide),1);
    const nose=188+428*stretch;
    polygon(c,[[143,-4],[nose,-85],[nose+2,-143],[113,-109]],'#111022');
    polygon(c,[[153,-14],[nose,-100],[nose+1,-145],[92,-194],[141,-111]],
      ramp(c,157,-132,nose,-78,['#8990b1','#aebedf','#595a79']));
    polygon(c,[[168,-100],[nose-19,-142],[126,-191],[105,-179]],'#17233a');
    line(c,117,-184,nose-19,-142,'#e8dfee',5);
    line(c,175,-102,nose-19,-142,'#494e76',5);
    line(c,165,-67,nose,-124,'#f3e9ff',3);
    for(let v of [.24,.88]){
      const x=mix(166,nose,v),y=-28-86*v;
      c.beginPath();c.ellipse(x,y,9+stretch*27,35-v*8,0,0,PI*2);c.fillStyle='#0b1021';c.fill();
      c.beginPath();c.ellipse(x+3,y,3+stretch*17,21-v*5,0,0,PI*2);c.fillStyle='#575878';c.fill()
    }
    c.restore()
  }
  for(let s of [-1,1]){
    bloom(c,s*128,15,133,48+43*p.brake,rev?'#88caff':'#a91327');
    bloom(c,s*131,18,114,22+54*p.brake,rev?'#99daff':'#e91a2c');
    rect(c,s*167-26,-83,52,86,11,'#080914')
  }
  c.translate(0,-2+p.pitch*112+sin(time*26)*min(.8,p.speed*.016));c.rotate(-p.roll);
  const paint=ramp(c,0,-190,0,0,['#9da8d1','#f6e7e5','#a5b3d0','#faf7ff','#8993b7','#484868','#161b31']);
  const silver=ramp(c,-210,0,210,0,['#666784','#efe0f1','#aebde1','#666b93','#e7c6d4']);
  const glass=ramp(c,0,-184,0,-99,['#23233c','#705583','#e69398','#353155','#10182d']);
  for(let s of [-1,1]){
    c.save();c.scale(s,1);line(c,135,-125,197,-137,'#1a192d',10);
    rect(c,176,-149,43,18,7,silver);rect(c,178,-144,38,11,4,'#1e223b');c.restore()
  }
  polygon(c,[[-187,-96],[-143,-169],[-116,-193],[-91,-199],[91,-199],[116,-193],[143,-169],[187,-96]],paint);
  polygon(c,[[-156,-103],[-114,-179],[-96,-184],[96,-184],[114,-179],[156,-103]],glass);
  polygon(c,[[-156,-103],[-117,-164],[-80,-152],[-80,-142],[-57,-142],[-57,-133],[-44,-133],[-44,-146],[-25,-146],[-25,-119],[34,-119],[34,-154],[59,-154],[59,-127],[95,-127],[95,-151],[122,-151],[156,-103]],'#1b1b38a4');
  c.save();
  polygon(c,[[-156,-103],[-114,-179],[-96,-184],[96,-184],[114,-179],[156,-103]],'#081a352f');
  c.clip();
  const travel=p.z*.43+p.x*.24-p.yaw*151;
  for(let x=-192+mod(travel,32);x<170;x+=32){
    const id=floor((x-travel)/32+.5),h=15+32*abs(sin(id*27));
    c.fillStyle='#10162f85';c.fillRect(x,-115-h,31,h+8);
    for(let j=0;j<4;j++){
      c.fillStyle=j===2?'#cbe6ff36':'#f8c0a828';c.fillRect(x+4+j*6,-110-h,4,3)
    }
  }
  const glint=148*sin(p.z*.038+p.x*.027+p.yaw*2.6);
  c.fillStyle=ramp(c,glint-46,0,glint+46,0,['#adc8ff00','#e7f7ff43','#becced00']);
  c.fillRect(-156,-185,312,79);c.restore();
  if(!rev){
    for(let j=0;j<7;j++)line(c,-119-4.9*j,-170+j*10,119+4.9*j,-170+j*10,'#1b223965',1.4);
    rect(c,-39,-185,78,4.5,1,p.brake>.05?'#ff985d':'#ff2146')
  }
  polygon(c,[[-194,-29],[-201,-96],[-178,-119],[-145,-115],[145,-115],[178,-119],[201,-96],[194,-29],[168,-12],[-168,-12]],paint);
  polygon(c,[[-199,-89],[-181,-113],[-151,-108],[151,-108],[181,-113],[199,-89]],silver);
  c.save();c.clip();
  const ribbon=ramp(c,glint-59,-116,glint+54,-89,['#8af3ff00','#88e0ff66','#ffffffcb','#f7d2b446','#faa79200']);
  c.fillStyle=ribbon;c.fillRect(-198,-118,396,34);
  line(c,-182,-107,173,-107,'#f4f8ffc5',2);
  if(size>.31){
    const seed=randomSource(717);
    for(let j=0;j<166;j++){
      const x=seed()*390-195,y=-113+seed()*23;
      c.globalAlpha=(.24+.61*cos(.05*x-glint*.044)**4)*min(1,size*1.4);
      c.fillStyle=seed()<.4?'#999fbe':white;c.fillRect(x,y,1.9,1.9)
    }
  }
  c.restore();
  for(let side of [-1,1]){
    c.save();c.scale(side,1);
    line(c,114,-180,151,-120,'#f8e3ef',3.1);
    line(c,159,-113,194,-95,'#fbe8fd',2.8);
    line(c,191,-55,189,-34,'#b7baec',3.2);
    line(c,190,-55,101,-56,'#ffd3de',1.3);
    c.restore()
  }
  if(!rev){
    rect(c,-188,-121,376,10,4,'#12152c');
    line(c,-182,-121,182,-121,'#fbd4e4',2.6);
  }
  polygon(c,[[-198,-91],[198,-91],[190,-57],[78,-57],[65,-62],[-65,-62],[-78,-57],[-190,-57]],'#101123');
  polygon(c,[[-198,-31],[-97,-43],[97,-43],[198,-31],[181,-8],[-181,-8]],'#101628');
  if(!rev)line(c,-95,-79,95,-79,p.brake>.1?'#ff9782':'#ff2447',4);
  for(let s of [-1,1]){
    c.save();c.scale(s,1);
    polygon(c,[[68,-86],[192,-86],[180,-63],[93,-63]],rev?'#e8ffff':'#951128');
    polygon(c,[[69,-86],[191,-86],[187,-78],[78,-78]],rev?'#ffffff':'#ff3148');
    polygon(c,[[84,-73],[184,-73],[179,-66],[93,-66]],rev?'#bce4ff':'#ff1b38');
    line(c,70,-86,190,-86,rev?white:'#ffb294',2.8);
    bloom(c,142,-77,107,28+p.brake*17,rev?'#bcffff':'#ff1428');
    line(c,83,-82,187,-82,rev?white:p.brake>.1?'#fff0ce':'#ff7158',3.2);
    polygon(c,[[116,-37],[127,-51],[179,-47],[184,-32]],'#252844');
    for(let j=0;j<3;j++)line(c,128,-48+j*4,177,-45+j*4,'#555676',1.6);
    line(c,128,-51,178,-48,rev?'#aaa9c5':'#ef2940',2.5);
    if(!rev)rect(c,102,-30,59,16,4,'#04081b','#8889a0',3);
    for(let i=0;i<3;i++)polygon(c,[[12+i*27,-31],[19+i*27,-31],[17+i*27,-3],[12+i*27,-3]],'#30334c');
    c.restore()
  }
  polygon(c,[[-90,-45],[-64,-59],[64,-59],[90,-45],[68,-30],[-68,-30]],'#222237');
  rect(c,-48,-58,96,29,3,'#0d1323','#62627d',1.8);
  label(c,'S K Y  –  0 7',0,-43,14,'#eeeefe','bold');
  polygon(c,[[-13,-74],[0,-70],[13,-74],[0,-65]],'#e8f2ff');c.restore()
}
function paintTraffic(c,car,x,y,q,back){
  c.save();c.translate(x,y);c.scale(q,q);
  rect(c,-1.12,-.25,2.24,.29,.14,'#05081bab');
  for(let s of [-1,1])rect(c,s*.79-.125,-.42,.25,.42,.035,'#060a1c');
  polygon(c,[[-.96,-.16],[-.96,-.84],[-.62,-1.36],[.62,-1.36],[.96,-.84],[.96,-.16]],car.paint);
  polygon(c,[[-.8,-.88],[-.58,-1.27],[.58,-1.27],[.8,-.88]],'#232442');
  rect(c,-.93,-.76,1.86,.21,.041,'#171936');
  rect(c,-.217,-.49,.434,.17,.015,'#d1d1cd');
  rect(c,-.91,-.27,1.82,.14,.034,'#131626');
  for(let s of [-1,1]){
    rect(c,s*.64-.222,-.735,.444,.132,.015,back?'#ceffff':car.brake?'#ffee9c':'#ff3353');
    if(q>7)bloom(c,s*.67,-.64,.81,.32,back?'#88ccee':'#ff2732')
  }
  c.restore()
}
// World-locked inverse projection. The road near the camera is treated as a
// sloping plane. The far end blends into the projected road mesh. A short
// depth march is enough at this resolution, with no GPU or texture reads
// from the displayed canvas.
class SoftwareRoad{
  constructor(){
    this.map=surfaceMaps();
    this.buffer=makeCanvas(1,1);
  }
  draw(c,cam,w,h,f,horizon,relief){
    const sn=sin(cam.yaw),cs=cos(cam.yaw),grade=cam.surface?.grade??road.grade(cam.z),eye=cam.y-(cam.surface?.y??road.y(cam.z));
    const dir=cam.surface?.dir??0,dx=sin(dir),dz=cos(dir);
    const start=max(0,floor(horizon+f*(eye/58-grade*(sn*dx+cs*dz))));
    if(start>=h)return;
    const width=min(700,Math.ceil(w*.84)),height=min(310,Math.ceil((h-start)*width/w));
    const buffer=this.buffer;
    if(!this.frame||this.frame.width!==width||this.frame.height!==height){
      buffer.canvas.width=width;buffer.canvas.height=height;
      this.frame=buffer.createImageData(width,height)
    }
    const data=this.frame.data,tex=this.map.pixels;
    const tx=.965925826,tz=.258819045,size=this.map.width/3.2;
    const u0=(cam.x*tx-cam.z*tz)*size,v0=(cam.x*tz+cam.z*tx)*size;
    const sunX=angle(.319-cam.yaw),sunFacing=max(0,cos(sunX));
    const a=cam.yaw-(cam.surface?.dir??road.dir(cam.z)),roadX=cam.surface?.offset??road.offset(cam.x,cam.z),rightX=cos(a),aheadX=sin(a);
    const sx=w/(width*f),sy=(h-start)/(height*f);
    let offset=0;
    for(let row=0;row<height;row++){
      const down=(start-horizon)/f+(row+.5)*sy;
      for(let col=0;col<width;col++,offset+=4){
        const right=(col+.5-width*.5)*sx,rx=sn+cs*right,rz=cs-sn*right;
        const slope=down+grade*(rx*dx+rz*dz);
        if(slope<eye/57){data[offset+3]=0;continue}
        const depth=eye/slope,close=clamp((18-depth)*.09,0,1);
        const du=(rx*tx-rz*tz)*size,dv=(rx*tz+rz*tx)*size;
        const u=u0+du*depth,v=v0+dv*depth;
        let i=(((floor(v)&511)<<9)+(floor(u)&511))*4;
        if(relief&&close>0){
          const advance=close*this.map.relief/(5*max(.10,slope));
          const dx=du*advance,dy=dv*advance;
          let prev=tex[i];
          for(let j=1;j<=5;j++){
            i=(((floor(v+dy*j)&511)<<9)+(floor(u+dx*j)&511))*4;
            const delta=tex[i]-51*j;
            if(delta<=0){
              const t=j-1+prev/(prev-delta+.001);
              i=(((floor(v+dy*t)&511)<<9)+(floor(u+dx*t)&511))*4;
              break
            }
            prev=delta
          }
        }
        const u2=floor(u*.075)&511,v2=floor(v*.075)&511;
        const rough=tex[4*((v2<<9)+u2)+3]-120;
        const normal=(tex[i+1]-128)*.55+(tex[i+2]-128)*.83;
        const noise=(tex[i+3]-120)*.23+(100-tex[i])*.07+normal*.23;
        const detail=clamp(1.04-depth*.063,.045,1);
        const shade=detail*noise+rough*.055;
        const z=cam.z+rz*depth;
        const joint=abs(z-floor((z+11)/36)*36-7);
        const seam=joint<.064?-23:joint<.085?10:0;
        const streak=right-sunX+normal*.00083*detail;
        const reflection=sunFacing*clamp(depth*.098,.29,1)*
          (1+detail*(rough*.006+noise*.043))/(1+streak*streak*23);
        const laneX=abs(roadX+depth*(aheadX+rightX*right));
        const lampX=laneX-4.5;
        const shine=max(0,1+noise*.038*detail);
        const lamp=clamp(1-joint*.072,0,1)*shine/(1+lampX*lampX*.56);
        const rim=clamp(laneX-5.71,0,1);
        const l=shade+seam+min(20,depth*1.6)+lamp*22;
        data[offset]=33+l+reflection*(nightCourse?31:106);
        data[offset+1]=40+l+reflection*70+lamp*8+rim*14;
        data[offset+2]=55+l+reflection*(nightCourse?129:60)+lamp*15+rim*24;
        data[offset+3]=min(255,(57-depth)*9)
      }
    }
    buffer.putImageData(this.frame,0,0);
    c.drawImage(buffer.canvas,0,start,w,h-start)
  }
}
class CanvasWorld{
  constructor(c){
    this.c=c;this.look=0;this.lastZ=-1e4;
    this.art=horizonArt();this.towers=Array.from({length:14},(_,i)=>towerTexture(i));
    this.asphalt=new SoftwareRoad();
    // Freeze the repeatedly drawn canvases as reusable bitmap sources.
    if(typeof window.createImageBitmap==='function'){
      const cache=(holder,key)=>window.createImageBitmap(holder[key])
        .then(bitmap=>{holder[key]=bitmap}).catch(()=>{});
      cache(this,'art');
      for(const variants of this.towers)for(let k=0;k<variants.length;k++)cache(variants,k)
    }
  }
  render(p,traffic,w,h,time,dt,camera){
    if(p.nav)return drawNetworkCanvas(this,p,traffic,w,h,time,dt,camera);
    const c=this.c,cam=cameraPose(this,p,w,h,time,dt,camera);
    const sn=sin(cam.yaw),cs=cos(cam.yaw),f=cam.f*.5*h,half=w*.5;
    const horizon=citySky(c,cam,w,h,f,this.art);
    function project(x,y,z){
      const dx=x-cam.x,dz=z-cam.z,d=dx*sn+dz*cs,scale=f/max(.1,d);
      return [half+scale*(dx*cs-dz*sn),horizon+(cam.y-y)*scale,scale,d]
    }
    const at=(z,d,y=0)=>project(road.at(z,d),road.y(z)+y,z);
    const sign=cos(cam.yaw-road.dir(cam.z))<0?-1:1;
    const structures=[],objects=[];

    const features=Tracks.visible(journey.data.items,cam.z-810,cam.z+811);
    const facade=(X,z,width,roof,id)=>{
      const [x,y,q,d]=project(X,-21,z),b=width*q,height=(roof+21)*q*1.10;
      if(d<6||d>675||x<-b*.5||x>w+b*.5)return;
      const image=this.towers[id%this.towers.length][d<115?0:d<234?1:d<392?2:3];
      structures.push({d,show:()=>{
        c.globalAlpha=clamp(1-(d-548)/125,0,1);
        c.drawImage(image,x-b/2,y-height,b,height);c.globalAlpha=1
      }})
    };
    for(const b of Tracks.visible(journey.lots,cam.z-820,cam.z+820)){
      if(b.row<3)facade(b.x,b.z,b.w*1.11,b.h,b.id)
    }
    for(const item of features){
      const X=road.at(item.z,item.d);
      if(item.type==='building')facade(X,item.z,21,item.v,12);
      if(item.type!=='beacon')continue;
      const [x,y,q,d]=project(X,-2,item.z);
      if(d<7||d>690||x<-q*12||x>w+q*12)continue;
      structures.push({d,show:()=>{
        paintBeacon(c,x,y,q,d,item)
      }})
    }
    structures.sort((a,b)=>b.d-a.d).forEach(t=>t.show());
    // A continuous projected ribbon for each strip keeps the draw count low
    // even where a curved road spans hundreds of individual sections.
    const z0=3*Math.round(cam.z/3),sections=[];
    function section(z){
      const x=road.x(z),y=road.y(z),a=road.dir(z),r=cos(a),s=sin(a);
      const dx=x-cam.x,dz=z-cam.z,depth=dx*sn+dz*cs;
      if(depth<-6)return false;
      const u=dx*cs-dz*sn,v=cam.y-y,right=r*cs+s*sn,k=r*sn-s*cs;
      sections.push({z,depth,pt(offset,rise=0){
        const scale=f/max(.22,depth+offset*k);
        return [half+scale*(u+offset*right),horizon+scale*(v-rise),scale];
      }});
      return true
    }
    for(let j=540;j>=-12;j-=j>180?12:j>60?6:j>15?3:1)if(!section(z0+sign*j))break;
    const n=sections.length;
    function ribbon(l,r,y,Y,color,distance=600){
      c.beginPath();let i=0;
      while(i<n&&sections[i].depth>distance)i++;
      for(let j=i;j<n;j++){
        const a=sections[j].pt(l,y);c.lineTo(a[0],a[1])
      }
      for(let j=n-1;j>=i;j--){
        const b=sections[j].pt(r,Y);c.lineTo(b[0],b[1])
      }
      c.closePath();c.fillStyle=color;c.fill()
    }
    const base=ramp(c,0,horizon-17,0,h,['#75607a','#3f435f','#262d44','#262b43','#161e33']);
    const rail=ramp(c,0,horizon,0,h,['#736986','#353f58','#131932']);
    ribbon(-HALF,HALF,0,0,base);
    c.save();c.clip();
    this.asphalt.draw(c,cam,w,h,f,horizon,this.relief!==false);
    c.restore();
    for(const side of [-1,1]){
      ribbon(side*5.97,side*6.88,0,0,'#12d6fa19',96);
      for(let k=-1;k<=1;k++)ribbon(k*LANE+side*.66,k*LANE+side*1.05,0,0,'#060c2320',88);
    }
    for(let s of [-1,1]){
      ribbon(s*5.68,s*5.86,0,0,'#dfeafaed');
      ribbon(s*6.55,s*6.623,0,0,'#ffa35a');
      c.beginPath();
      for(let i=0;i<n-1;i++){
        const a=sections[i],b=sections[i+1];
        if(a.depth>298||mod((a.z+b.z)*.5+3,12)>=6)continue;
        const left=a.pt(s*1.785),right=a.pt(s*1.975),end=b.pt(s*1.975),inner=b.pt(s*1.785);
        c.moveTo(left[0],left[1]);c.lineTo(right[0],right[1]);c.lineTo(end[0],end[1]);c.lineTo(inner[0],inner[1]);c.closePath()
      }
      c.fillStyle='#e7edffe6';c.fill();
      ribbon(s*6.96,s*6.96,0,.81,rail);
      c.save();c.clip();
      for(const a of sections){
        if(a.depth<.4||a.depth>65||mod(a.z,3))continue;
        const [x,y,q]=a.pt(s*6.96);
        if(x<0||x>w||q>f*2)continue;
        line(c,x,y,x,y-.81*q,'#15172bca',max(.65,q*.024));
        line(c,x+q*.025,y,x+q*.025,y-.81*q,'#fae6ed42',max(.5,q*.009));
        for(let t of [.18,.61])circle(c,x+s*sign*q*.14,y-q*t,q*.021,'#0b1323c0')
      }
      c.restore();
      ribbon(s*6.95,s*6.95,0,.069,'#0b1429ac');
      ribbon(s*6.95,s*6.95,.37,.55,'#4dfaff23');
      ribbon(s*6.95,s*6.95,.745,.804,'#f5b0ad');
      ribbon(s*6.95,s*6.95,.43,.5,'#41f1fa');
      ribbon(s*7.05,s*7.05,.97,1.07,'#262844');
      ribbon(s*7.05,s*7.05,1.07,1.11,'#fdc7b4');
      for(const a of sections){
        if(a.depth<.5||a.depth>105||mod(a.z,6))continue;
        const [x,y,q]=a.pt(s*7.05,.81);
        if(q>f||x<0||x>w)continue;
        c.fillStyle='#333a58';c.fillRect(x,y-.24*q,.08*q,.25*q);
        c.fillStyle='#ffe298';c.fillRect(x,y+.077*q,.11*q,.105*q)
      }
    }
    // Place signs, bridge pylons, lights and traffic in depth order.
    const object=(z,draw)=>{
      const [x,y,q,d]=at(z,0);
      if(d>.6&&d<499)objects.push({d,show:()=>draw(x,y,q,d)})
    };
    for(let j=-1;j<11;j++){
      const z=(floor(cam.z/36)+sign*j)*36+8;
      object(z,(cx,cy,q,d)=>{
        for(let s of [-1,1]){
          const [x,y,width,depth]=at(z,7.2*s,0);
          if(depth<1||x<-w*.65||x>w*1.65)continue;
          const top=y-6.75*width;
          const end=x-s*sign*width*2.35;
          line(c,x,y-.76*width,x,top+.91*width,'#34374d',max(.82,width*.144));
          line(c,x,top+.94*width,x-s*sign*.76*width,top,'#4b4b69',max(1,width*.146));
          line(c,x-s*sign*.76*width,top,end,top-.2*width,'#2b2c48',max(1.4,width*.17));
          line(c,x-s*sign*.81*width,top+.067*width,end,top-.125*width,'#ebfeff',max(1,width*.075));
          if(d<156){
            line(c,x,y-1.14*width,x,y-4.6*width,'#70dfff',width*.036);
            bloom(c,end,top,width*1.47,width*1.14,'#9fcaff')
          }
        }
      })
    }
    for(const item of features){
      const z=item.z;
      if(item.type==='overpass')object(z,(x,y,q)=>{
        const top=y-item.v*q;
        if(top<-4*q)return;
        for(let j=-4;j<=4;j++)if(j){
          const X=x+36*j*q;
          c.fillStyle='#343651';c.fillRect(X-1.3*q,top,q*2.6,y-top+23*q)
        }
        c.fillStyle='#252a45';c.fillRect(x-144*q,top-2*q,288*q,2*q);
        line(c,x-144*q,top-1.6*q,x+144*q,top-1.6*q,'#ffa168',q*.17)
      });
      if(item.type==='sign')object(z,(x,y,q)=>{
        if(abs(x-half)>w+q*9||q>h*.22)return;
        c.save();c.translate(x,y);c.scale(q*sign,q);
        for(let side of [-1,1]){
          line(c,side*7.21,-.72,side*7.21,-6.24,'#494763',.28);
          line(c,side*7.21,-4.21,side*5.39,-6.13,'#5b586e',.17);
        }
        line(c,-7.34,-6.16,7.34,-6.16,'#4c465e',.23);line(c,-7.34,-5.44,7.34,-5.44,'#373450',.15);
        for(let j=-7;j<7;j++)line(c,j,-5.45-(j&1)*.68,j+1,-6.13+(j&1)*.68,'#53506b',.083);
        c.scale(.01,.01);
        rect(c,-587,-733,685,211,9,sign>0?'#07675e':'#4b4858','#c0f7ee',7);
        if(sign>0){
          circle(c,-482,-628,60,null,white,6);label(c,'B7',-482,-628,52);
          const info=districts[item.v];
          label(c,info[0],-196,-663,75);label(c,info[1],-196,-576,33);
          label(c,'↑',27,-646,111)
        }
        c.restore()
      });
      const bridge=z;
      if(item.type==='bridge')object(bridge,(x,y,q)=>{
        const height=item.v/42;
        for(let s of [-1,1]){
          const X=x+q*s*8.84;
          line(c,X,y,X,y-42*q*height,'#a28492',1.24*q);
          line(c,X,y-q*3,X,y-41*q*height,'#ffb494',.16*q);
          for(let k=1;k<9;k++){
            const [u,v]=at(bridge+sign*k*7,s*sign*(8.84+.315*k),.5);
            line(c,X,y-(42-k)*q*height,u,v,'#ffe3ce',max(1,.092*q))
          }
        }
        for(let level of [12,36,42])line(c,x-8.84*q,y-level*q*height,x+8.84*q,y-level*q*height,'#ad8b98',q*1.07)
      })
    }
    if(traffic)for(const t of traffic.cars){
      const [x,y,q,d]=project(t.x,road.y(t.z),t.z);
      if(d>1&&d<400)objects.push({d,show:()=>paintTraffic(c,t,x,y,q,sign<0)})
    }
    if(p.rush)queueStunts(objects,p,c,project,camera);
  if(p.festival)queueFlyingCars(objects,p.festival,c,project);
    objects.sort((a,b)=>b.d-a.d);
    for(const o of objects){c.globalAlpha=clamp(1-(o.d-65)/480,.15,1);o.show()}
    c.globalAlpha=1;
    if(camera===0&&!p.rush?.spinning){
      const [x,y,q]=project(p.x,road.y(p.z),p.z);
      const size=min(.81*w/433,.36*h/200,q/140);
      paintHero(c,p,x,y+size*77,size,time)
    }
  }
}
function paintBeacon(c,x,y,q,d,item){
        c.save();c.translate(x,y);c.scale(q,q);
        c.globalAlpha=clamp(1-(d-68)/660,.05,1);
        c.fillStyle='#33344d';c.fillRect(-11,0,22,20);
        c.fillStyle='#ff9975';c.fillRect(-11.7,0,23.4,.65);
        c.scale(1,item.v/62);
        const bands=[[9,0],[4,21],[2.7,37],[1.2,49]];
        for(let side of [-1,1]){
          for(let j=0;j<3;j++){
            const [r,h]=bands[j],[R,H]=bands[j+1];
            line(c,side*r,-h,side*R,-H,'#b8485e',1.08);
            line(c,side*r,-h,-side*R,-H,'#f8967c',.38);
            line(c,side*r*.51,-h,side*R*.51,-H,'#fa976b',.48)
          }
        }
        line(c,0,-47,0,-62,'#f2b995',.66);
        for(const [r,h,col] of [[5,25,'#f69571'],[6,36,'#ff9663'],[6,38,'#291e44'],[6.4,39,'#66f3ee'],[4.5,41,'#402843']]){
          c.fillStyle=col;c.fillRect(-r,-h,r*2,1.6)
        }
        bloom(c,0,-62,2.6,2.6,'#ff2b41');circle(c,0,-62,.44,'#ff6661');
        c.restore()
}
