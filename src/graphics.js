const colors=new Map();
function rgb(code,light=1){
  if(typeof code==='string'){
    if(!colors.has(code)){
      const n=parseInt(code.slice(1),16);
      colors.set(code,[(n>>16)/255,((n>>8)&255)/255,(n&255)/255]);
    }
    code=colors.get(code);
  }
  return light===1?code:code.map(x=>x*light);
}
const white='#ffffff';
const atlasSide=2048;
class Mesh {
  constructor(){this.data=[]}
  vert(p,c,m,u,v){this.data.push(...p,...rgb(c),m,u,v)}
  // Quads start at lower left in texture space.
  quad(a,b,c,d,color,m=0,u=0,v=0,w=1,h=1){
    this.vert(a,color,m,u,v+h);this.vert(b,color,m,u+w,v+h);this.vert(c,color,m,u+w,v);
    this.vert(a,color,m,u,v+h);this.vert(c,color,m,u+w,v);this.vert(d,color,m,u,v);
  }
  tri(a,b,c,color,m=0){
    this.vert(a,color,m,0,1);this.vert(b,color,m,1,1);this.vert(c,color,m,.5,0)
  }
  image(a,b,c,d,rect,color=white){
    this.quad(a,b,c,d,color,3,...rect.map(k=>k/atlasSide))
  }
  box(x,y,z,w,h,l,color,m=0){
    const a=x-w/2,b=x+w/2,c=y-h/2,d=y+h/2,e=z-l/2,f=z+l/2;
    this.quad([a,c,e],[b,c,e],[b,d,e],[a,d,e],color,m);
    this.quad([a,c,f],[b,c,f],[b,d,f],[a,d,f],rgb(color,.94),m);
    this.quad([a,d,e],[b,d,e],[b,d,f],[a,d,f],rgb(color,1.31),m);
    this.quad([a,c,e],[b,c,e],[b,c,f],[a,c,f],rgb(color,.55),m);
    this.quad([a,c,e],[a,c,f],[a,d,f],[a,d,e],rgb(color,1.1),m);
    this.quad([b,c,e],[b,c,f],[b,d,f],[b,d,e],rgb(color,.71),m);
  }
  // Strut between arbitrary points, including tilted gantry supports.
  beam(a,b,w,color,m=0,thick=w){
    const [dx,dy,dz]=b.map((v,i)=>v-a[i]);
    const l=hypot(dx,dy,dz)||1,s=hypot(dx,dz)||1;
    const u=dx||dz?[dz/s,0,-dx/s]:[1,0,0];
    const v=[dy*u[2]/l,(dz*u[0]-dx*u[2])/l,-dy*u[0]/l];
    const corners=p=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>p.map((k,t)=>k+.5*(i*w*u[t]+j*thick*v[t])));
    const A=corners(a),B=corners(b);
    for(let i=0;i<4;i++)this.quad(A[i],A[(i+1)%4],B[(i+1)%4],B[i],rgb(color,[1.17,.75,.6,1][i]),m);
    this.quad(...A,color,m);this.quad(...B,color,m)
  }
  halo(x,y,z,r,color){
    const p=[x,y,z];this.quad(p,p,p,p,color,20+r,-1,-1,2,2)
  }
}
function makeCanvas(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')
}
function makeTextures(){
  const rnd=randomSource(4204),a=makeCanvas(atlasSide,atlasSide),w=makeCanvas(1024,1024);
  const fill=(g,c,x,y,b,h)=>{g.fillStyle=c;g.fillRect(x,y,b,h)};
  const print=(g,str,x,y,font,c=white,align='center')=>{
    g.font=font;g.fillStyle=c;g.textAlign=align;g.textBaseline='middle';g.fillText(str,x,y)
  };
  const frame=(g,x,y,b,h,r,c,width)=>{
    g.beginPath();g.roundRect(x,y,b,h,r);g.strokeStyle=c;g.lineWidth=width;g.stroke()
  };
  const chars='Arial, "Noto Sans CJK JP", sans-serif';
  fill(a,'#182333',0,0,2048,2048);
  for(let i=0;i<5;i++){
    const [jp,en]=districts[i],y=i*292;
    const grad=a.createLinearGradient(0,y,0,y+276);
    grad.addColorStop(0,'#087e74');grad.addColorStop(1,'#064947');
    fill(a,grad,0,y,896,278);frame(a,8,y+8,880,262,9,'#dffff6',6);
    frame(a,42,y+54,154,154,77,white,8);
    print(a,'B7',118,y+138,'bold 75px Arial');
    print(a,jp,475,y+100,'bold 96px '+chars);
    print(a,en,475,y+202,'bold 42px Arial','#def9f7');
    fill(a,white,770,y+99,21,109);
    a.fillStyle=white;a.beginPath();a.moveTo(780,y+53);a.lineTo(719,y+127);a.lineTo(781,y+110);a.lineTo(842,y+127);a.fill();
  }
  // Original fictional billboards, drawn into a texture atlas.
  for(let i=0;i<5;i++){
    const x=928,y=i*296,colors=[['#5814bc','#ff5481'],['#024c6f','#069eaa'],['#99234b','#ff8929'],['#173ec1','#6328b0'],['#222d4a','#503a8a']][i];
    const grad=a.createLinearGradient(x,y,x+875,y+260);
    grad.addColorStop(0,colors[0]);grad.addColorStop(1,colors[1]);fill(a,grad,x,y,1080,275);
    a.save();a.beginPath();a.rect(x,y,1080,275);a.clip();
    for(let j=0;j<18;j++){
      a.strokeStyle='#ffffff44';a.lineWidth=4;a.beginPath();a.ellipse(x+130+3*j,y+148,105+j*7,138-j*7,j*.14,0,2*PI);a.stroke()
    }
    print(a,['ORBITAL','潮 風 電 鉄','R A D I O','夜 間 飛 行','A S T R A'][i],x+656,y+116,'italic 900 124px '+chars);
    print(a,['S T A T I O N    0 7','S H I O K A Z E    R A I L','B A Y   F M    9 4 . 7','N I G H T    F L I G H T','S P A C E    L A B'][i],x+647,y+222,'bold 35px Arial');
    a.restore()
  }
  fill(a,'#101728',0,1490,570,173);frame(a,6,1496,558,161,14,'#c7dcdd',5);
  print(a,'S K Y  –  0 7',285,1577,'bold 85px Arial','#ecfbff');
  fill(a,'#181a2a',600,1490,400,173);
  for(let i=0;i<3;i++){
    a.beginPath();let x=608+128*i;
    for(let [u,v] of [[0,0],[58,0],[130,86],[58,172],[0,172],[71,86]])a.lineTo(x+u,1490+v);
    a.fillStyle='#ffb538';a.fill();
  }
  fill(a,'#102533',0,1700,1024,310);
  print(a,'B A Y    L I N E',512,1817,'bold 95px Arial','#92ffff');
  print(a,'湾   岸   高   速   道   路',512,1942,'bold 64px '+chars);
  if(network)for(let i=0;i<2;i++)for(let j=0;j<2;j++){
    const x=1040+j*504,y=1510+i*245;
    fill(a,i?'#a2421f':'#05675e',x,y,490,190);
    frame(a,x+6,y+6,478,178,6,'#fffae9',5);
    print(a,i?'螺旋':['左ルート','右ルート'][j],x+245,y+66,'bold 62px '+chars);
    print(a,i?'SPIRAL':j?'RIGHT':'LEFT',x+245,y+143,'bold 37px Arial');
    a.save();a.translate(x+(j?426:64),y+96);a.scale(j?1:-1,1);
    a.beginPath();a.moveTo(-23,42);a.lineTo(-23,0);a.lineTo(21,-44);a.lineTo(-17,-44);a.moveTo(21,-44);a.lineTo(21,-5);
    a.lineWidth=13;a.strokeStyle=white;a.stroke();a.restore()
  }
  fill(w,'#040814' ,0,0,1024,1024);
  for(let j=0;j<64;j++){
    const lit=rnd()>.19, intensity=.38+rnd()*.61;
    const cool=rnd()>.34;
    const base=cool?['#72b4ff','#bed9ff','#6f8fcd','#a5faff']:['#ffb48e','#ffeac0','#fe9091','#eac4be'];
    fill(w,'#080e1a',0,j*16,1024,13);
    for(let i=0;i<64;i++){
      let x=i*16,y=j*16;
      if(!lit||rnd()<.58){
        fill(w,rnd()>.62?'#0d192d':'#040915',x,y,13,10);continue;
      }
      w.globalAlpha=intensity*(.15+.82*rnd());
      fill(w,base[floor(rnd()*4)],x,y,13,10);
      w.globalAlpha=.65;fill(w,'#0a1029',x+9,y,1,10);
      if(rnd()<.36)fill(w,'#13203e',x,y+2,13,4);
      fill(w,'#080f26',x+2,y+6+(j*i%3),4,3);
      fill(w,'#1c2842',x,y+9,13,2);
      w.globalAlpha=1;
    }
  }
  const n=makeCanvas(512,512),pixels=n.createImageData(512,512);
  for(let i=0;i<pixels.data.length;i+=4){
    pixels.data[i]=255*rnd();pixels.data[i+1]=255*rnd();pixels.data[i+2]=255*rnd();pixels.data[i+3]=255;
  }
  n.putImageData(pixels,0,0);
  return [n.canvas,a.canvas,w.canvas,surfaceMaps(false),surfaceMaps(true)];
}
class GPU {
  constructor(gl){
    this.gl=gl;
    const compile=(source,type)=>{
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;
    };
    const program=(vs,fs)=>{
      const p=gl.createProgram();
      gl.attachShader(p,compile(vs,gl.VERTEX_SHADER));gl.attachShader(p,compile(fs,gl.FRAGMENT_SHADER));
      gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      gl.useProgram(p);
      const u={};for(let name of ['view','eye','time','driver','origin','spin','carData','glowSize','relief','festival'])
        u[name]=gl.getUniformLocation(p,name);
      ['noiseMap','atlas','windows','pavementMap','panelMap'].forEach((k,i)=>gl.uniform1i(gl.getUniformLocation(p,k),i));
      return {p,u}
    };
    this.sky=program(skyVS,skyFS);this.main=program(sceneVS,sceneFS);
    makeTextures().forEach((c,i)=>{
      const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);
      if(c.pixels)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,c.width,c.height,0,gl.RGBA,gl.UNSIGNED_BYTE,c.pixels);
      else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    });
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);
  }
  upload(mesh){
    const gl=this.gl,buf=gl.createBuffer(),vao=gl.createVertexArray();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.data),gl.STATIC_DRAW);
    let offset=0;
    [3,3,1,2].forEach((n,i)=>{
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,36,offset);
      offset+=n*4
    });
    gl.bindVertexArray(null);
    return {vao,count:mesh.data.length/9,dispose(){gl.deleteVertexArray(vao);gl.deleteBuffer(buf)}}
  }
  start(cam,car,w,h,time,relief){
    const gl=this.gl;
    gl.viewport(0,0,w,h);gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
    gl.useProgram(this.sky.p);
    const festival=pulseColor(car.festival);
    if(car.rush){
      const lights=pulseColor(car.rush.fx);
      for(let i=0;i<3;i++)festival[i]=min(1,lights[i]+festival[i])
    }
    gl.uniform4f(this.sky.u.festival,Number(nightCourse),0,0,0);
    gl.uniform4f(this.sky.u.view,w/h,cam.f,cam.yaw,cam.pitch);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.main.p);
    const u=this.main.u;
    gl.uniform4f(u.festival,Number(nightCourse),...festival);
    gl.uniform4f(u.view,w/h,cam.f,cam.yaw,cam.pitch);
    gl.uniform3f(u.eye,cam.x,cam.y,cam.z);
    gl.uniform4f(u.driver,car.x,car.z,car.yaw+(car.rush?.yaw||0),car.brake);
    gl.uniform1f(u.time,time);gl.uniform1f(u.relief,relief===false?0:1);
    gl.uniform2f(u.glowSize,1,1);
  }
  transform(x=0,y=0,z=0,yaw=0,pitch=0,roll=0,brake=0,reverse=0){
    const gl=this.gl,u=this.main.u;
    gl.uniform3f(u.origin,x,y,z);gl.uniform3f(u.spin,yaw,pitch,roll);
    gl.uniform4f(u.carData,brake,reverse,0,0)
  }
  draw(m){if(!m.count)return;const gl=this.gl;gl.bindVertexArray(m.vao);gl.drawArrays(gl.TRIANGLES,0,m.count)}
  glow(enable){
    const gl=this.gl;gl.blendFunc(gl.SRC_ALPHA,enable?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(!enable)
  }
}
