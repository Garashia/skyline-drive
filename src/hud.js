const aqua='#69ffe9',rose='#ff5964',ink='#081326';
const fontStack='Arial, "Noto Sans CJK JP", "Hiragino Kaku Gothic ProN", sans-serif';
function line(c,x,y,u,v,color,width=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
function rect(c,x,y,w,h,r,fill,stroke,sw=1){
  c.beginPath();c.roundRect(x,y,w,h,r);
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=sw;c.stroke()}
}
function circle(c,x,y,r,fill,stroke,sw=1,a=0,b=PI*2){
  c.beginPath();c.arc(x,y,r,a,b);
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=sw;c.stroke()}
}
function label(c,s,x,y,size,color=white,weight='600',align='center',family=fontStack){
  c.font=weight+' '+size+'px '+family;c.fillStyle=color;c.textBaseline='middle';c.textAlign=align;c.fillText(s,x,y)
}
function polygon(c,points,color){
  c.beginPath();for(let p of points)c.lineTo(...p);c.closePath();c.fillStyle=color;c.fill()
}
function gauge(c,car){
  const rpm=clamp(car.rpm/8000,0,1),speed=Math.round(car.speed*3.6);
  let gradient=c.createRadialGradient(0,0,0,0,0,112);
  gradient.addColorStop(0,'#050919cf');gradient.addColorStop(.77,'#071023a1');gradient.addColorStop(1,'#050c1a00');
  circle(c,0,0,112,gradient);
  const a=.81*PI,span=1.38*PI;
  circle(c,0,0,99,null,'#d7f0ff44',1,a,a+span);
  circle(c,0,0,88,null,'#a7bed956',4,a,a+span);
  circle(c,0,0,88,null,'#ff6067b3',4,a+span*.85,a+span);
  c.save();c.shadowColor=aqua;c.shadowBlur=8;
  circle(c,0,0,88,null,rpm>.85?rose:aqua,4.8,a,a+span*rpm);c.restore();
  for(let i=0;i<=40;i++){
    const theta=a+i/40*span,major=i%5===0,r=major?81:86;
    const col=i>=35?'#ff666f':(i/40<=rpm?aqua:major?'#ffffffee':'#dbe8f388');
    line(c,r*cos(theta),r*sin(theta),94*cos(theta),94*sin(theta),col,major?2:1);
    if(major)label(c,i/5,72*cos(theta),72*sin(theta),10,col);
  }
  c.save();c.rotate(a+span*rpm);polygon(c,[[78,0],[98,-3],[98,3]],white);c.restore();
  const num=String(speed);
  c.save();c.transform(1,0,-.135,1,0,0);
  label(c,num,-1,-3,num.length===3?55:60,white,'900');c.restore();
  label(c,'km/h',0,37,13,'#d4e0ef','bold');
  rect(c,-19,-57,38,20,5,car.reverse?rose:aqua);
  label(c,car.reverse?'R':'D'+(car.gear+1),0,-46,14,ink,'800');
  line(c,-56,57,56,57,'#b8dbeb59');
  label(c,'TRIP',-50,72,10,'#afc4d7','bold','left');
  label(c,(car.distance/1000).toFixed(2),26,72,16,white,'bold','right');
  label(c,'km',49,72,10,'#dae7ff','bold','right')
}
function navigatorDial(c,p,traffic){
  const a=p.nav?.a??road.dir(p.z),heading=angle(p.yaw-a);
  const local=(x,z)=>[.245*((x-p.x)*cos(a)-(z-p.z)*sin(a)),34-.245*((z-p.z)*cos(a)+(x-p.x)*sin(a))];
  circle(c,0,0,82,'#07152abf','#bed5eb5e',1);
  circle(c,0,0,78,null,'#e3eeff23',1);
  c.save();c.clip();
  c.save();c.translate(0,34);c.rotate(-a);
  const grid=24;
  for(let k=-11;k<=11;k++){
    let x=k*grid-mod(.245*p.x,grid),y=k*grid+mod(.245*p.z,grid);
    line(c,x,-220,x,220,'#94b7e319');line(c,-220,y,220,y,'#94b7e319')
  }
  c.restore();
  if(p.nav){
    for(const e of network.edges){
      c.beginPath();
      for(const q of e.pts)c.lineTo(...local(q.x,q.z));
      c.lineWidth=7;c.strokeStyle='#091728';c.stroke();
      c.lineWidth=4;c.strokeStyle=e.turns?'#ffac5d':e.id===p.nav.id?aqua:'#82a7c9';c.stroke()
    }
    for(const n of network.nodes)if(n.out.length>1)circle(c,...local(n.x,n.z),4,white,ink);
  }else{
  c.beginPath();
  for(let i=-210;i<=540;i+=5){
    const z=p.z+i;
    c.lineTo(...local(road.x(z),z));
  }
  for(const [width,col] of [[15,'#101d36'],[11,'#67849f'],[8,'#324a63'],[3,aqua]]){
    c.lineWidth=width;c.strokeStyle=col;c.stroke();
  }
  }
  if(traffic)for(const car of traffic.cars){
    let [x,y]=local(car.x,car.z);
    if(abs(y-34)>12&&abs(y)<92)circle(c,x+car.lane*2.6,y,2.25,white,ink,1);
  }
  c.translate(0,34);c.rotate(heading);
  polygon(c,[[0,-14],[-10,11],[0,7],[10,11]],ink);
  polygon(c,[[0,-11],[-8,9],[0,5],[8,9]],aqua);
  c.restore();
  for(let i=0;i<40;i++){
    let t=i/40*PI*2;
    line(c,76*cos(t),76*sin(t),79*cos(t),79*sin(t),i%5===0?white:'#b9d4f154',i%5===0?2:1)
  }
  rect(c,-25,-73,50,18,8,'#0b182adc');
  label(c,p.nav?Math.round(p.nav.y)+' m':'400 m',0,-63,11,'#ddedff');
}
function cockpit(c,w,h,p){
  const q=min(w/860,h/600);
  c.save();c.translate(w/2,h);
  // Dashboard and cowl
  const g=c.createLinearGradient(0,-h*.195,0,0);
  g.addColorStop(0,'#474868');g.addColorStop(.21,'#1b203a');g.addColorStop(1,'#080e1d');
  c.fillStyle=g;c.beginPath();c.moveTo(-w/2,0);c.lineTo(-w/2,-.15*h);
  c.quadraticCurveTo(0,-.23*h,w/2,-.15*h);c.lineTo(w/2,0);c.fill();
  c.strokeStyle='#6797aa';c.lineWidth=2;c.stroke();
  line(c,-w/2,-.105*h,w/2,-.105*h,'#65edff7a',2);
  c.scale(q,q);
  rect(c,-136,-143,272,139,60,'#0a1024','#36384b',6);
  label(c,Math.round(p.speed*3.6),0,-100,41,white,'bold');
  label(c,p.reverse?'R':'D'+(p.gear+1),61,-98,16,aqua);
  for(let j=0;j<32;j++)rect(c,-80+5*j,-74,3,6,1,j/32<p.rpm/8000?(j>26?rose:aqua):'#57637a');
  c.translate(0,23);c.rotate(p.steer*14.2);
  circle(c,0,0,188,null,'#050a18',38);
  circle(c,0,0,188,null,'#191d2b',32);
  circle(c,0,0,204,null,'#484554',3);
  circle(c,0,0,188,null,aqua,30,1.49*PI,1.51*PI);
  for(let i=0;i<3;i++){
    c.save();c.rotate([0,PI,PI/2][i]);
    polygon(c,[[33,-43],[176,-21],[176,14],[33,39]],'#252a3b');
    line(c,56,-36,174,-18,'#858497',4);c.restore()
  }
  circle(c,0,0,74,'#0d1320','#39404f',3);
  c.restore()
}
function drawHud(c,w,h,state){
  const {car:p,camera,time,mobile,traffic,started}=state;
  const portrait=w/h<.91,small=h<540,touch=mobile;
  const scale=clamp(min(w/1160,h/750),.71,1.34);
  c.clearRect(0,0,w,h);
  let top=c.createLinearGradient(0,0,0,h);
  top.addColorStop(0,'#03081e91');top.addColorStop(.2,'#080c1c00');
  top.addColorStop(.65,'#04091900');top.addColorStop(1,'#050b20a8');
  c.fillStyle=top;c.fillRect(0,0,w,h);
  if(state.cam&&(p.corner.traces.length||p.corner.exit))drawSlide(c,w,h,p,state.cam,camera);
  if(p.festival&&state.cam)drawFireworks(c,w,h,p,state.cam,camera);
  if(p.rush&&state.cam)drawRush(c,w,h,p,state.cam,camera,time);
  if(camera===1&&!p.reverse)cockpit(c,w,h,p);
  if(p.autoBrake>.005&&(!p.rush||p.rush.phase==='wait')){
    c.save();c.translate(w*.5,max(76,h*.145));c.scale(scale,scale);
    rect(c,-83,-15,166,30,15,'#071325de','#ffbc639e');
    label(c,'カーブ減速   '+Math.round((p.rush&&p.pace>=73.99?p.rush.cap:p.pace)*3.6)+' km/h',0,0,13,'#ffcc80','bold');
    c.restore()
  }
  if(p.impact>.06){
    const g=c.createRadialGradient(w/2,h/2,h*.18,w/2,h/2,w*.61);
    g.addColorStop(0,'#ff694300');g.addColorStop(1,'rgba(255,85,42,'+p.impact*.43+')');
    c.fillStyle=g;c.fillRect(0,0,w,h)
  }
  if(touch){
    c.save();
    const q=portrait?min(w/430,1):clamp(h/565,.713,1);
    c.translate(w-16-61*q,portrait?109*q+22:max(79,94*q));c.scale(q,q);
    rect(c,-62,-27,124,54,13,'#071126ab','#cbdff444');
    label(c,Math.round(3.6*p.speed),-10,-4,27,white,'bold','right');
    label(c,'km/h',-4,-1,10,'#cedce8','bold','left');
    label(c,p.reverse?'R':'D'+(p.gear+1),43,-2,15,p.reverse?rose:aqua,'bold');
    rect(c,-49,15,98,3,1,'#cedce844');rect(c,-49,15,98*clamp(p.rpm/8000,0,1),3,1,aqua);c.restore();
    if((w>620||h>694)&&!(portrait&&p.rush&&p.rush.phase!=='wait')){
      c.save();let q=portrait?.59:clamp(h/850,.47,.74);
      c.translate(20+82*q,portrait?148:144*q+52);c.scale(q,q);
      navigatorDial(c,p,traffic);c.restore()
    }
  }else{
    c.save();c.translate(w-132*scale,h-119*scale);c.scale(scale,scale);gauge(c,p);c.restore();
    c.save();c.translate(120*scale,h-119*scale);c.scale(scale,scale);navigatorDial(c,p,traffic);c.restore()
  }
  if((started||abs(p.steer)>.0001)&&camera!==1&&(!touch||!small)){
    c.save();c.translate(w/2,h-(touch?portrait?145:20:31)*scale);
    c.scale(scale,scale);
    rect(c,-93,-12,186,24,12,'#081122ad');
    const alpha=p.steer*180/PI;
    line(c,-77,0,77,0,'#9ab3cb8a',2);line(c,0,-5,0,5,white);
    const x=77*p.stick;
    line(c,0,0,x,0,aqua,3);circle(c,x,0,3.7,aqua);
    if(!touch)label(c,'舵角 '+(alpha>0?'+':'')+alpha.toFixed(1).replace('-0.0','0.0')+'°',0,-26,12,'#ebf4ff','600');
    c.restore()
  }
}
