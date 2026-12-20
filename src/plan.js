const pinColors={beacon:'#ff9f77',building:'#ac9afe',sign:'#66d7ff',bridge:'#ffcb76',overpass:'#e497dc',point:'#62f5dd'};
function plot(canvas){
  const {width:w,height:h}=canvas.getBoundingClientRect(),dpi=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpi)||canvas.height!==Math.round(h*dpi)){
    canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi)
  }
  const c=canvas.getContext('2d');c.setTransform(dpi,0,0,dpi,0,0);
  c.clearRect(0,0,w,h);
  function path(pts,color,width=1,dash=[]){
    c.beginPath();c.setLineDash(dash);
    pts.forEach(([x,y])=>c.lineTo(x,y));
    c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([])
  }
  function box(x,y,b,a,color,border,r=0){
    c.beginPath();c.roundRect(x,y,b,a,r);c.fillStyle=color;c.fill();
    if(border){c.strokeStyle=border;c.lineWidth=1;c.stroke()}
  }
  function dot(x,y,r,bg,fg,width=1.6){
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=bg;c.fill();
    if(fg){c.strokeStyle=fg;c.lineWidth=width;c.stroke()}
  }
  function label(str,x,y,col,size=11,align='center',bold=600){
    c.fillStyle=col;c.textBaseline='middle';c.textAlign=align;
    c.font=bold+' '+size+'px Arial,"Noto Sans CJK JP","Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif';c.fillText(str,x,y)
  }
  return {c,w,h,path,box,dot,label}
}
function drawPlan(canvas,m,view,lots){
  const {c,w,h,path,box,dot,label}=plot(canvas);
  const {floor,ceil,min,max,abs,round}=Math;
  const scale=view.s,X=x=>w/2+(x-view.x)*scale,Y=z=>h/2+(view.z-z)*scale;
  const edge=h*.5/scale,bottom=view.z-edge,top=view.z+edge,left=view.x-w*.5/scale;
  const compact=w<640||h<420,road=m.road;
  const bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#0c2333');bg.addColorStop(.55,'#0a1e30');bg.addColorStop(1,'#101b32');
  c.fillStyle=bg;c.fillRect(0,0,w,h);
  const grid=scale<.75?100:scale<3?50:25;
  const row=grid/5;
  for(let i=ceil(left/row);i<(left+w/scale)/row;i++){
    const x=X(i*row);
    path([[x,0],[x,h]],i%5===0?'#394f6969':'#4b75921e')
  }
  for(let i=ceil(bottom/row);i<top/row;i++){
    const z=i*row,y=Y(z);
    path([[0,y],[w,y]],i%5===0?'#405e7469':'#51719021');
    if(i%5===0&&y<h-39)label(Tracks.wrap(z)+' m',10,y-8,'#8ba7bc',10,'left',500)
  }
  // Muted parcels use the same dimensions and exclusion zones as the 3D scene.
  for(const b of Tracks.visible(lots,bottom-50,top+50)){
    const x=X(b.x-b.w/2),y=Y(b.z+b.d/2),B=scale*b.w,H=scale*b.d;
    if(x>w||x+B<0)continue;
    const tint=b.h>60?'#22364d':'#1a3043';
    box(x+3,y+4,B,H,'#040d1c55',null,2);
    box(x,y,B,H,tint,'#3e5a74ac',2);
    if(B>16){
      box(x+3,y+3,B-6,H-6,'#14294170','#49647e50',1);
      box(x+B*.19,y+H*.22,B*.37,H*.24,'#55769435','#45648050');
      if(B>40)for(let j=0;j<3;j++)box(x+B*.7,y+H*(.22+.12*j),B*.11,H*.065,'#3c5572')
    }
  }
  const pathAt=(d,start=bottom-30,end=top+30)=>{
    const pts=[];for(let z=start;z<end;z+=Math.max(2,3/scale))pts.push([X(road.at(z,d)),Y(z)]);
    return pts
  };
  const items=Tracks.visible(m.data.items,bottom-75,top+75);
  for(const a of items){
    const u=X(road.at(a.z,a.d)),v=Y(a.z),s=Tracks.types[a.type].size*scale,col=pinColors[a.type];
    if(s){
      box(u-s,v-s,s*2,s*2,col+'25',col+'a0',3);
      if(a.type==='beacon')dot(u,v,s*.78,'#ffad6914',col+'bb');
    }
    if(a.type==='overpass'){
      const ends=[[u-144*scale,v],[u+144*scale,v]];
      path(ends,'#775b7e',Math.max(4,scale*10));path(ends,'#261e3a',Math.max(2,scale*9));path(ends,col,1,[5,7]);
    }
    if(a.type==='bridge')for(const s of [-1,1]){
      const line=pathAt(12*s,a.z-57,a.z+60);path(line,col+'91',2);
      for(let dir of [-1,1])for(let k=1;k<=6;k++){
        const z=a.z+k*dir*9;
        path([[X(road.at(a.z,19*s)),v],[X(road.at(z,11*s)),Y(z)]],col+'94')
      }
    }
  }
  const centre=pathAt(0);
  c.lineJoin='round';c.shadowColor='#3cfae773';c.shadowBlur=13;
  path(centre,'#428f9966',17*scale+4);c.shadowBlur=0;
  path(centre,'#071523',15*scale+4);path(centre,'#284359',14*scale);
  for(let d of [-7,-5.65,-1.88,1.88,5.65,7]){
    const edge=abs(d)===7,lane=abs(d)<4;
    path(pathAt(d),edge?'#79e4da':lane?'#eaf3ff9e':'#d4eafa91',edge?1.7:1,lane?[4*scale,4*scale]:[])
  }
  for(let z=ceil(bottom/60)*60;z<=top;z+=60){
    const x=X(road.x(z)),y=Y(z),a=Math.atan(road.slope(z));
    c.save();c.translate(x,y);c.rotate(a);
    if(Tracks.wrap(z)===0){
      for(let i=-6;i<6;i++)for(let j=0;j<2;j++)box(i*scale,scale*j,scale+.1,scale+.1,(i+j)%2?'#f7fcff':'#0c1119');
    }else if(Tracks.wrap(z)%150!==0&&scale>1.1)path([[-3,2],[0,-3],[3,2]],'#e6ffffa6',1.5);
    c.restore()
  }
  const marks=[];
  for(const p of Tracks.visible(m.data.points.map(([x],index)=>({x,z:index*150})),bottom-50,top+50)){
    marks.push({kind:'point',index:p.index,type:'point',x:X(p.x),y:Y(p.z),z:p.z})
  }
  for(const p of items){
    marks.push({kind:'item',index:p.index,type:p.type,x:X(road.at(p.z,p.d)),y:Y(p.z),z:p.z})
  }
  for(const a of marks)a.selected=a.kind===m.focus.kind&&a.index===m.focus.index;
  marks.sort((a,b)=>Number(a.selected)-Number(b.selected));
  for(const a of marks){
    const {x,y,type,selected}=a,point=type==='point',col=pinColors[type];
    if(selected){
      if(point)path([[0,y],[w,y]],col+'83',1,[4,5]);
      dot(x,y,21,col+'2b',col+'77',1);
      if(point)for(let s of [-1,1])path([[x+26*s,y-4],[x+31*s,y],[x+26*s,y+4]],col,2)
    }
    if(point){
      dot(x,y,selected?11:7,'#0b2231',col,selected?3:2);
      dot(x,y,selected?5:3,col)
    }else{
      dot(x,y,selected?14:11,'#101c2d',col,1.8);
      label(({beacon:'塔',building:'B',bridge:'橋',sign:'↑',overpass:'╳'})[type],x,y+.5,col,selected?13:11);
    }
    if((point&&!selected&&a.index!==0)||(scale<.78&&!selected))continue;
    const msg=point?(a.index?'P'+String(a.index+1).padStart(2,'0'):'START'):Tracks.types[type].name;
    const wd=point?(a.index?41:61):msg.length*12+18;
    const pad=point&&selected?38:19;
    const dir=x> w-wd-pad-8||(!point&&x<w*.5&&x>wd+pad+5)?-1:1;
    const l=x+(dir>0?pad:-wd-pad);
    box(l,y-11,wd,22,selected?col:'#081528ed',selected?null:col+'66',6);
    label(msg,l+wd/2,y+.5,selected?'#061425':col,11)
  }
  if(m.stats.issue){
    const err=m.stats.issue,z=err.z+round((view.z-err.z)/4500)*4500;
    const point=err.index>=0?m.data.items[err.index]:null;
    dot(X(road.at(z,point?.d||0)),Y(z),26,'#f54d3835','#ff8775',2)
  }
  const size=scale<1?100:scale<1.9?50:scale<3.4?25:10;
  const l=compact?14:22,b=h-(compact?15:21);
  path([[l,b-5],[l,b],[l+size*scale,b],[l+size*scale,b-5]],'#9dbbcc',1.5);
  label(size+' m',l,b-14,'#a7c4d4',10,'left');
  return marks
}
function drawStrip(canvas,m,view,span){
  const {w,h,path,box,dot}=plot(canvas);
  const X=z=>z*w/4500,Y=x=>h*(.5-x/465);
  for(let i=1;i<5;i++)path([[i*w/5,0],[i*w/5,h]],'#73889d51',1,[3,4]);
  for(let d=-1;d<=1;d++){
    const x=X(Tracks.wrap(view.z)-span/2+4500*d);
    box(x,1,X(span),h-2,'#6af9da18','#7bf3db87',4)
  }
  const points=[];
  for(let z=0;z<=4500;z+=10)points.push([X(z),Y(m.road.x(z))]);
  path(points,'#61cfcc',2.2);
  for(const p of m.data.items){
    dot(X(p.z),Y(m.road.x(p.z)),w>520?3.25:2.5,pinColors[p.type],'#0c1b2c',1)
  }
  dot(X(m.current.z),Y(m.road.x(m.current.z)),5,'#0c1b2c','#fff',2)
}
