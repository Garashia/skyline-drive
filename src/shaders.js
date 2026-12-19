// All meshes and textures are generated locally. Colours are authored in sRGB.
const skyVS=`#version 300 es
out vec2 screen;
void main(){
  screen=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(screen,1.,1.);
}`;
const skyFS=`#version 300 es
precision highp float;
in vec2 screen;
uniform vec4 view; // aspect, focal scale, yaw, pitch
uniform sampler2D noiseMap;
out vec4 outputColor;
float n(vec2 p){return texture(noiseMap,p/512.).r;}
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
  vec3 d=normalize(vec3(screen.x*view.x/view.y,screen.y/view.y,1.));
  float a=view.w;
  d.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*d.yz;
  a=view.z;d.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*d.xz;
  float h=d.y, u=atan(d.x,d.z);
  float s=length(d-vec3(.112,.191,.9752));
  vec3 col=mix(vec3(1.,.68,.57),vec3(1.,.52,.51),smoothstep(.025,.129,h));
  col=mix(col,vec3(.465,.38,.695),smoothstep(.095,.26,h));
  col=mix(col,vec3(.069,.133,.36),smoothstep(.23,.49,h));
  col=mix(col,vec3(.025,.05,.18),smoothstep(.43,.91,h));
  col+=vec3(.24,.15,.02)*exp(-s*5.);
  vec2 p=vec2(u*11.,h*128.)+vec2(50.,302.);
  float f=n(p)*.48+n(p*2.45)*.32+n(p*6.1)*.135+n(p*14.)*.065;
  float clouds=smoothstep(.5,.72,f)*smoothstep(.06,.22,h)*(1.-smoothstep(.25,.65,h));
  col=mix(col,vec3(.96,.42,.58)+.13*exp(-s*5.),clouds*.61);
  col+=vec3(1.,.58,.15)*.51*exp(-8.*s);
  col+=vec3(.58,.46,.17)*.5*exp(-26.*abs(s-.046));
  col=mix(col,vec3(1.,.995,.84),1.-smoothstep(.044,.0455,s));
  vec2 sp=vec2(u,h)*145.;
  float star=hash(floor(sp));
  col+=vec3(.78,.84,1.)*step(.973,star)*(1.-smoothstep(.0,.17,length(fract(sp)-.5)))*smoothstep(.155,.48,h);
  float m=.019+.025*sin(11.*u)+.029*n(vec2(u*36.,20.))+.01*n(vec2(u*200.,40.));
  col=mix(col,vec3(.585,.4,.60),.44*(1.-smoothstep(m,m+.004,h)));
  col=mix(col,vec3(.30,.23,.46),.58*(1.-smoothstep(m*.58,m*.58+.003,h)));
  col=mix(col,vec3(.113,.125,.224),1.-smoothstep(-.098,.012,h));
  outputColor=vec4(col+(hash(gl_FragCoord.xy)-.5)/270.,1.);
}`;
const sceneVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 color;
layout(location=2) in float kind;
layout(location=3) in vec2 tex;
uniform vec4 view;
uniform vec3 eye;
uniform vec3 origin;
uniform vec3 spin;
uniform vec2 glowSize;
out vec2 uv;
out vec3 tint;
out vec3 world;
out float depth;
flat out int mat;
vec2 rot(vec2 p,float a){return mat2(cos(a),-sin(a),sin(a),cos(a))*p;}
void main(){
  vec3 p=position;
  p.xy=rot(p.xy,spin.z);
  p.yz=rot(p.yz,spin.y);
  p.xz=rot(p.xz,spin.x);
  world=p+origin;
  vec3 relative=world-eye;
  relative.xz=rot(relative.xz,-view.z);
  relative.yz=rot(relative.yz,-view.w);
  mat=int(kind+.1);
  if(kind>20.){mat=9;relative.xy+=tex*(kind-20.)*glowSize;}
  const float near=.08, far=1350.;
  depth=relative.z;
  gl_Position=vec4(relative.x*view.y/view.x,relative.y*view.y,relative.z*(far+near)/(far-near)-2.*far*near/(far-near),relative.z);
  tint=color;uv=tex;
}`;
const sceneFS=`#version 300 es
precision highp float;
in vec2 uv;
in vec3 tint;
in vec3 world;
in float depth;
flat in int mat;
uniform vec3 eye;
uniform vec4 driver;
uniform sampler2D noiseMap;
uniform sampler2D atlas;
uniform sampler2D windows;
uniform vec4 carData;
uniform float time;
out vec4 outputColor;
float sat(float x){return clamp(x,0.,1.);}
float band(float d,float radius,float aa){return 1.-smoothstep(radius-aa,radius+aa,d);}
float sqr(float a){return a*a;}
void main(){
  vec3 c=tint;
  float alpha=1.;
  vec3 ray=world-eye;
  float dist=length(ray);
  float fog=smoothstep(18.,950.,dist);
  fog=1.-exp(-.00235*dist)*(1.-fog);
  vec3 haze=mix(vec3(.64,.43,.63),vec3(1.,.635,.52),smoothstep(60.,710.,dist));
  haze=mix(haze,vec3(.22,.18,.43),smoothstep(.13,.49,ray.y/dist)*.56);
  if(mat==1){ // asphalt, lane paint, surface highlights, headlamps
    float x=uv.x,z=uv.y;
    float aa=clamp(fwidth(x)*.55,.001,.32);
    float grain=texture(noiseMap,uv*vec2(.16,.114)).r;
    float wash=texture(noiseMap,uv*vec2(.029,.0018)).g;
    float lineNoise=texture(noiseMap,uv*vec2(.054,.00052)).b;
    float sheen=grain*.43+wash*.32+lineNoise*.25;
    float track=abs(abs(mod(x+1.88,3.76)-1.88)-.78);
    float pavement=1.-.28*exp(-22.*track*track);
    c=vec3(.132,.147,.223)*pavement*(.52+.96*sheen);
    c+=(grain-.5)*.116+(lineNoise-.5)*.041;
    c*=1.-.19*band(abs(mod(z+9.,18.)-9.),.015,min(.05,fwidth(z)*.36));
    c*=1.-.14*band(abs(abs(x)-1.46),.016,aa);
    float edge=6.95-abs(x);
    c*=.7+.3*smoothstep(0.,.77,edge);
    vec3 lampColor=vec3(.39,.65,.91);
    float lamp=exp(-.079*sqr(abs(x)-4.35)-.025*sqr(mod(z+18.,36.)-18.));
    c+=lamp*lampColor*(.064+.157*sheen);
    float horizon=exp(-31.*sqr(ray.x/dist-.097))*smoothstep(4.,49.,dist);
    c+=vec3(.93,.48,.37)*horizon*(.022+.37*pow(sheen,2.6));
    c+=vec3(.0,.50,.76)*exp(-edge*1.28)*(.13+.48*sheen);
    float dash=band(abs(mod(z+6.,12.)-6.),2.9,min(2.8,.5*fwidth(z)));
    float marker=abs(abs(x)-1.88);
    float radius=.092;
    float paint=max(dash*band(marker,radius,aa),band(abs(abs(x)-5.76),.10,aa));
    c=mix(c,vec3(.828,.865,.932)*(.77+.34*sheen),paint);
    float bumps=band(abs(mod(z+.8,6.)-3.),.097,min(.3,fwidth(z)))*band(abs(abs(x)-5.97),.052,aa);
    c+=bumps*vec3(.99,.64,.11);
    c=mix(c,vec3(.88,.47,.11),band(abs(abs(x)-6.64),.063,aa));
    vec2 local=(world.xz-driver.xy);
    float cs=cos(driver.z),sn=sin(driver.z);
    local=mat2(cs,sn,-sn,cs)*local;
    float lx=abs(local.x), lz=local.y;
    float shadows=length(max(vec2(lx-1.,abs(lz)-2.14),0.));
    c*=1.-.89*exp(-sqr(shadows*2.75));
    float red=exp(-2.*sqr(lx-.71)-.36*sqr(lz+2.38))*smoothstep(1.6,2.28,-lz);
    c+=vec3(1.,.028,.055)*red*(.15+.54*driver.w)*(.23+sheen);
    float head=exp(-sqr((lx-1.35)/3.)-sqr((lz-9.)/11.))*smoothstep(1.,4.,lz);
    c+=head*vec3(.131,.16,.177);
    fog*=.67;
  }else if(mat==2){ // office tower
    vec3 pane=texture(windows,uv).rgb;
    float glint=smoothstep(.22,.74,world.y/105.);
    c=c*(.72+glint*.52)+pane*(.62+c.b);
    c+=vec3(.17,.061,.125)*glint*(.1+.9*smoothstep(.4,.66,sin(world.x*.24+world.z*.12)));
  }else if(mat==3){
    c*=texture(atlas,uv).rgb;
  }else if(mat==4){ // metal paint with moving sky reflections
    float stripe=.5+.5*sin(world.z*.145+world.x*.39+uv.x*3.);
    float reflection=sin(uv.x*9.8+uv.y*3.4+world.z*.14);
    c*=.81+stripe*.17;
    c+=vec3(.155,.11,.134)*smoothstep(.25,.95,reflection)*sat(uv.y);
  }else if(mat==5){ // glass
    float h=abs(uv.x)*.38+uv.y;
    c+=vec3(.39,.21,.32)*sqr(sat(h-.16));
    c+=vec3(.36,.23,.32)*.35*smoothstep(.49,.69,h+.26*cos(floor(uv.x*10.+world.z*.13)));
    c+=vec3(.28,.42,.56)*.14*step(.87,fract(uv.x*14.6+world.z*.034))*(1.-h);
  }else if(mat==6){ // brake light
    c+=vec3(.26,.35,.17)*carData.x;
  }else if(mat==7){
    alpha=.76*(1.-smoothstep(.64,1.,length(uv)));
    if(alpha<.01)discard;
  }else if(mat==8){ // aviation light
    c*=.55+.45*sin(time*3.58+world.z*.31);
  }else if(mat==9){ // emissive halo
    float r=length(uv);
    alpha=(.47*exp(-r*5.9)+.155*exp(-r*2.8))*(1.-smoothstep(.58,1.,r));
    outputColor=vec4(c,alpha*(1.-fog));return;
  }else if(mat==10){ // wall floodlighting
    float light=.5+.5*cos(world.z*.174533);
    c+=vec3(.077,.143,.218)*light*light;
  }else if(mat==11){ // water
    float y=texture(noiseMap,world.xz*vec2(.003,.014)).r;
    c+=vec3(.23,.12,.18)*y*y;
  }else if(mat==12){ // backing / shift into reverse
    c+=vec3(.74,.86,1.)*carData.y;
  }
  if(mat==6||mat==8||mat==3)fog*=.75;
  outputColor=vec4(mix(c,haze,fog),alpha);
}`;
