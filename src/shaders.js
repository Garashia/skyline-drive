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
uniform vec4 festival; // indigo sky and reflected display colour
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
  vec3 col=mix(vec3(1.,.68,.57),vec3(.995,.55,.49),smoothstep(.025,.129,h));
  col=mix(col,vec3(.418,.404,.621),smoothstep(.095,.26,h));
  col=mix(col,vec3(.061,.144,.292),smoothstep(.23,.49,h));
  col=mix(col,vec3(.025,.05,.18),smoothstep(.43,.91,h));
  col+=vec3(.24,.15,.02)*exp(-s*5.);
  vec2 p=vec2(u*11.,h*128.)+vec2(50.,302.);
  float f=n(p)*.48+n(p*2.45)*.32+n(p*6.1)*.135+n(p*14.)*.065;
  float clouds=smoothstep(.5,.72,f)*smoothstep(.06,.22,h)*(1.-smoothstep(.25,.65,h));
  col=mix(col,vec3(.96,.42,.58)+.13*exp(-s*5.),clouds*.42);
  col+=vec3(1.,.58,.15)*.51*exp(-8.*s);
  col+=vec3(.58,.46,.17)*.5*exp(-26.*abs(s-.046));
  col=mix(col,vec3(1.,.995,.84),1.-smoothstep(.044,.0455,s));
  if(festival.x>.5){
    col=mix(vec3(.875,.396,.46),vec3(.27,.184,.462),smoothstep(.008,.132,h));
    col=mix(col,vec3(.047,.098,.247),smoothstep(.096,.293,h));
    col=mix(col,vec3(.017,.037,.116),smoothstep(.27,.59,h));
    col+=vec3(.16,.071,.211)*clouds;
    vec2 moon=vec2(u+.191,h-.253);
    col+=vec3(.20,.29,.49)*exp(-13.*length(moon));
    col+=vec3(.8,.94,.89)*(1.-smoothstep(.035,.036,length(moon)))*
      smoothstep(.034,.036,length(moon-vec2(.016,.012)));
  }
  vec2 sp=vec2(u,h)*145.;
  float star=hash(floor(sp));
  col+=vec3(.78,.84,1.)*step(.973,star)*(1.-smoothstep(.0,.17,length(fract(sp)-.5)))*smoothstep(.155-.09*festival.x,.48-.25*festival.x,h);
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
out vec3 modelPos;
out vec3 world;
out float depth;
flat out int mat;
vec2 rot(vec2 p,float a){return mat2(cos(a),-sin(a),sin(a),cos(a))*p;}
void main(){
  modelPos=position;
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
in vec3 modelPos;
uniform vec3 spin;
in vec3 world;
in float depth;
flat in int mat;
uniform vec3 eye;
uniform vec4 driver;
uniform sampler2D noiseMap;
uniform vec4 festival; // indigo sky and reflected display colour
uniform sampler2D atlas;
uniform sampler2D windows;
uniform highp sampler2D pavementMap;
uniform highp sampler2D panelMap;
uniform float relief;
uniform vec4 carData;
uniform float time;
out vec4 outputColor;
float sat(float x){return clamp(x,0.,1.);}
float band(float d,float radius,float aa){return 1.-smoothstep(radius-aa,radius+aa,d);}
float sqr(float a){return a*a;}
// March from the top plane towards the eye ray's first crossing of the height
// field. Explicit gradients keep the mip level stable while rays diverge.
vec2 parallaxUV(highp sampler2D field,vec2 at,vec2 span,vec2 sx,vec2 sy,float grazing,out float layer){
  float steps=mix(7.,17.,grazing*grazing);
  float dt=1./steps;
  vec2 du=span*dt;
  vec2 q=at;
  layer=0.;
  float before=textureGrad(field,q,sx,sy).r;
  for(int i=0;i<18;i++){
    layer+=dt;q+=du;
    float after=textureGrad(field,q,sx,sy).r-layer;
    if(after<=0.){
      float w=clamp(-after/max(before-after,.00001),0.,1.);
      layer-=dt*w;
      return q-du*w;
    }
    before=after;
  }
  return q;
}

struct Finish {vec3 n;float albedo;float ao;float rough;};
Finish mappedFinish(highp sampler2D field,vec2 tile,vec3 ray,float dist,float height){
  // Dual tangent basis from the actual triangles. It accounts for the road's
  // gradient, shear around bends, mirrored barriers and both camera directions.
  vec3 dx=dFdx(world),dy=dFdy(world);
  vec2 ux=dFdx(tile),uy=dFdy(tile);
  vec3 N=normalize(cross(dx,dy));
  if(dot(N,ray)>0.)N=-N;
  vec3 a=cross(dy,N),b=cross(N,dx);
  float area=dot(dx,a);
  float inv=sign(area)/max(abs(area),1e-11);
  vec3 U=(a*ux.x+b*uy.x)*inv,V=(a*ux.y+b*uy.y)*inv;
  float nv=sat(-dot(N,ray));
  float fade=relief*(1.-smoothstep(7.,26.,dist))*smoothstep(.018,.105,nv);
  // Light anisotropy approximation: limit the elongated texture footprint
  // while retaining mip filtering outside the detailed foreground.
  vec2 gx=ux*.84,gy=uy*mix(.37,1.,smoothstep(6.,26.,dist));
  vec2 q=tile;float level=0.;
  if(fade>.001){
    vec2 span=vec2(dot(U,ray),dot(V,ray))*(height*fade/max(.095,nv));
    q=parallaxUV(field,tile,span,gx,gy,1.-nv,level);
  }
  vec4 s=textureGrad(field,q,gx,gy);
  vec2 slope=(s.gb*2.-1.)*(1.-smoothstep(9.,48.,dist));
  vec3 normal=normalize(N+normalize(U)*slope.x+normalize(V)*slope.y);
  float ao=1.-.46*smoothstep(.4,.93,s.r);
  // Three additional taps towards the brightest part of the sky for contact shadows.
  if(fade>.06&&level>.13){
    vec3 sun=normalize(vec3(.112,.24,.966));
    vec2 path=vec2(dot(U,sun),dot(V,sun))*height/max(.18,dot(sun,N));
    float block=0.;
    for(int j=1;j<=3;j++){
      float t=level*float(j)*.24;
      float gap=level-t-textureGrad(field,q+path*t,gx,gy).r;
      block=max(block,smoothstep(.025,.28,gap));
    }
    ao*=1.-.48*block*fade;
  }
  return Finish(normal,s.a,ao,sat(.84-s.a*.41+(s.r-.3)*.2));
}
vec3 reflectedSky(vec3 r){
  float horizon=smoothstep(-.045,.075,r.y);
  float sun=exp(-7.*length(r-vec3(.112,.191,.9752)));
  vec3 sky=mix(vec3(.97,.55,.42),vec3(.21,.27,.47),smoothstep(.055,.44,r.y));
  sky+=sun*vec3(.64,.47,.29);
  float lane=atan(r.x,r.z)*11.5;
  float block=.055+.21*fract(sin(floor(lane)*45.15)*381.454);
  float edge=smoothstep(block-.012,block+.01,r.y);
  return mix(vec3(.083,.092,.143),sky,mix(.21,1.,edge)*horizon);
}
void main(){
  vec3 c=tint;
  float alpha=1.;
  vec3 ray=world-eye;
  float dist=length(ray);
  float fog=smoothstep(18.,950.,dist);
  fog=1.-exp(-.00205*dist)*(1.-fog);
  vec3 haze=mix(vec3(.54,.425,.58),vec3(.99,.668,.565),smoothstep(60.,710.,dist));
  haze=mix(haze,vec3(.22,.18,.43),smoothstep(.13,.49,ray.y/dist)*.56);
  if(festival.x>.5)haze=mix(vec3(.23,.215,.435),vec3(.76,.341,.507),smoothstep(60.,770.,dist));
  if(mat==1){ // Pigmented asphalt with aggregate, cracks and tire-polished bands.
    float x=uv.x,z=uv.y;
    vec3 incident=ray/dist;
    float aa=clamp(fwidth(x)*.52,.001,.27);
    float za=max(.001,fwidth(z));
    vec2 stoneUV=mat2(.9659,.2588,-.2588,.9659)*uv;
    stoneUV+=vec2(.27*sin(uv.y*1.07),.37*sin(uv.x*.875+uv.y*.48));
    Finish asphalt=mappedFinish(pavementMap,stoneUV/3.20,incident,dist,.016);
    float track=abs(abs(mod(x+1.88,3.76)-1.88)-.79);
    float tire=exp(-18.*track*track);
    float grain=asphalt.albedo;
    vec3 wash=texture(noiseMap,uv*vec2(.0048,.00149)).rgb;
    float streaks=texture(noiseMap,uv*vec2(.035,.00057)).b;
    float sheen=sat(.12+.35*tire+.6*wash.r+.35*wash.b+.18*streaks-.42*asphalt.rough);
    // Red / green carry the left / right edge marking masks at junctions.
    float verge=x<0.?tint.r:tint.g;
    float edge=mix(7.,6.95-abs(x),verge);
    float joint=abs(mod(z+11.,36.)-18.);
    float tar=abs(abs(x)-1.48+.024*(wash.g-.5));
    float surface=(.49+grain*1.14)*(.78+.29*wash.g+.18*streaks);
    vec3 N=asphalt.n;
    vec3 lit=normalize(vec3(.112,.24,.966));
    float diffuse=sat(dot(N,lit));
    vec3 R=reflect(incident,N);
    float fresnel=pow(1.-sat(dot(-incident,N)),3.);
    c=vec3(.138,.161,.196)*surface*(.72+.67*diffuse)*asphalt.ao;
    c*=1.-.25*tire;
    c*=1.-.32*band(tar,.018,aa);
    c+=vec3(.08,.095,.14)*pow(sheen,2.)*(.4+grain);
    float scatter=exp(-35.*sqr(R.x-.112)-4.*sqr(R.y-.18))*smoothstep(.08,.85,R.z);
    float hot=pow(sat(dot(R,lit)),47.);
    float micro=mix(.48,1.23,sheen)*(.63+.65*grain)*asphalt.ao;
    c+=(mix(vec3(.95,.49,.263),vec3(.35,.46,.96),festival.x)*(.31*scatter+.60*hot)*micro
       +vec3(.215,.258,.342)*(.31+sheen*.38))*(.19+.81*fresnel);
    c*=.67+.33*smoothstep(.02,.78,edge);
    // Streetlight pools anchored to the actual poles, plus broken highlights
    // on the polished tracks at a grazing view angle.
    float lampZ=mod(z-8.+18.,36.)-18.;
    float lamp=exp(-.092*sqr(abs(x)-4.75)-.033*sqr(lampZ));
    float glint=exp(-1.2*sqr(abs(x)-4.75)-.023*sqr(lampZ+2.7))*sheen;
    c+=vec3(.47,.69,.92)*(lamp*(.073+.101*micro)+glint*.22*micro);
    c+=vec3(.038,.62,.76)*exp(-edge*1.07)*(.033+.235*micro*sheen);
    float dash=band(abs(mod(z+6.,12.)-6.),2.9,min(2.8,.5*za));
    float marker=abs(abs(x)-1.88);
    float paint=max(dash*band(marker,.092,aa),band(abs(abs(x)-5.76),.10,aa)*verge);
    float wear=smoothstep(.11,.41,grain+.19*streaks)*asphalt.ao;
    c=mix(c,vec3(.783,.819,.861)*(.78+.38*grain)+.06*lamp,paint*wear);
    float bumps=band(abs(mod(z+.8,6.)-3.),.097,min(.3,za))*band(abs(abs(x)-5.97),.052,aa);
    c+=bumps*verge*vec3(.99,.61,.17);
    c=mix(c,vec3(.90,.54,.21),band(abs(abs(x)-6.64),.063,aa)*wear*verge);
    // Expansion joints include their rubber gap and the polished steel lips.
    float plate=band(joint,.103,za*.46);
    vec3 steel=vec3(.215,.232,.27)*(.55+.86*grain);
    steel+=vec3(.31,.27,.23)*band(abs(joint-.087),.009,za*.39);
    steel*=1.-.84*band(joint,.034,za*.43);
    c=mix(c,steel,plate*(1.-smoothstep(.11,.36,za)));
    vec2 local=(world.xz-driver.xy);
    float cs=cos(driver.z),sn=sin(driver.z);
    local=mat2(cs,sn,-sn,cs)*local;
    float lx=abs(local.x),lz=local.y;
    float shadows=length(max(vec2(lx-.99,abs(lz)-2.12),0.));
    c*=1.-.92*exp(-sqr(shadows*2.55));
    float red=exp(-4.15*sqr(lx-.72)-.30*sqr(lz+2.38))*smoothstep(1.66,2.36,-lz);
    c+=vec3(1.,.018,.042)*red*(.19+.58*driver.w)*micro;
    float head=exp(-sqr((lx-1.35)/3.)-sqr((lz-9.)/11.))*smoothstep(1.,4.,lz);
    c+=head*vec3(.104,.126,.143)*(.51+.52*micro);
    // A travelling light pool from the display, broken up by the wet grain.
    float ribbon=exp(-.024*lx*lx-.003*sqr(lz-10.))*smoothstep(1.,7.,lz);
    c+=festival.yzw*ribbon*micro*(.17+.45*grain);
    fog*=.68;
  }else if(mat==2){ // Recessed window cells, mullions and reflected sky
    vec2 grid=uv*64.;
    vec2 cell=fract(grid);
    vec2 beam=min(cell,1.-cell);
    float line=1.-smoothstep(.022,.067,min(beam.x,beam.y));
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    vec3 reflectDir=reflect(ray/dist,n);
    float reflectivity=pow(1.-abs(dot(n,ray/dist)),2.);
    float tilt=.015*cos(floor(grid.x)*11.32+floor(grid.y)*.69);
    vec3 sky=reflectedSky(reflectDir+vec3(tilt,tilt*.3,0.));
    vec3 pane=texture(windows,uv).rgb;
    float lit=smoothstep(.11,.5,pane.g);
    float ceiling=(1.-smoothstep(.06,.18,cell.y))*lit;
    float fade=1.-smoothstep(.24,.73,max(fwidth(grid.x),fwidth(grid.y)));
    float base=mix(.84,1.12,smoothstep(0.,68.,world.y));
    c=tint*.43*base+pane*(.92+tint.b);
    c+=vec3(.34,.28,.19)*ceiling*fade;
    c+=sky*(.19+.23*reflectivity)*(.96-lit*.69);
    c=mix(c,vec3(.066,.093,.145)+sky*.065,line*fade*.82);
  }else if(mat==3){
    c*=texture(atlas,uv).rgb;
  }else if(mat==4||mat==5){ // Clear finish over a wider metallic lobe.
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    vec3 incident=ray/dist;
    if(dot(n,incident)>0.)n=-n;
    // Bend the virtual surface a little between the hard panel creases.
    vec3 local=modelPos;
    vec3 curve=vec3(.064*local.x,.078*(local.y-.7),.023*local.z);
    curve.xz=mat2(cos(spin.x),-sin(spin.x),sin(spin.x),cos(spin.x))*curve.xz;
    n=normalize(n+curve);
    vec3 r=reflect(incident,n);
    float grazing=1.-sat(dot(n,-incident));
    float fresnel=.04+.96*pow(grazing,5.);
    vec3 light=normalize(vec3(.112,.191,.975));
    float spec=sat(dot(r,light));
    float az=atan(r.x,r.z);
    float travel=.013*world.z+.009*world.x;
    float building=fract(sin(floor(az*6.+travel))*514.93)*.49;
    float skyline=1.-smoothstep(building-.025,building+.01,r.y);
    vec3 city=texture(windows,vec2(az*.24+travel*.09,r.y*.52+local.y*.17)).rgb;
    vec3 env=reflectedSky(r);
    if(festival.x>.5)env=mix(env*vec3(.73,.74,1.13),vec3(.21,.23,.52),.18);
    env+=skyline*city*.29;
    // Moving light ribbons across glass and shoulders, in world coordinates.
    float strip=cos(az*5.5+3.94*travel+1.45*local.x+.92*local.y);
    float lightBox=1.-smoothstep(.037,.22,abs(r.y-.32));
    vec3 lamps=mix(vec3(.53,.88,1.),vec3(1.,.71,.55),smoothstep(-.25,.25,r.x));
    vec3 highlight=lamps*(.21+.48*lightBox)*smoothstep(.976,.999,strip)+vec3(1.,.82,.65)*pow(spec,210.);
    if(mat==4){
      float key=.67+.25*max(0.,n.y)+.12*max(0.,n.x);
      float occlusion=mix(.7,1.,smoothstep(.14,.76,local.y));
      vec3 pearl=mix(vec3(1.04,.994,.967),vec3(.82,.98,1.14),smoothstep(.12,.83,grazing));
      vec3 base=tint*pearl*(key+.085*smoothstep(.68,.99,strip))*occlusion;
      base+=tint*vec3(.28,.24,.21)*pow(spec,13.);
      // Flakes stay fixed to the part. Filter to a small average as the
      // footprint starts to cover several particles, avoiding distant shimmer.
      vec3 cell=local*61.;
      float footprint=length(fwidth(cell));
      float resolve=(1.-smoothstep(.6,2.42,footprint))*(1.-smoothstep(8.,20.,dist));
      if(resolve>.001){
        vec3 u=fract(floor(cell)*vec3(.11369,.13787,.09987));
        u+=dot(u,u.yzx+19.19);
        float grain=fract((u.x+u.y)*u.z);
        float glint=smoothstep(.938,1.,grain)*smoothstep(.28,.96,cos(az*4.+grain*23.+r.y*3.));
        base+=resolve*((grain-.5)*.045+.39*glint)*vec3(.92,.97,1.);
      }
      c=base*(1.-.63*fresnel)+env*(.23+.68*fresnel)+highlight*(.34+.58*fresnel);
    }else{
      float skylineMask=1.-smoothstep(building-.025,building+.02,uv.y-.14);
      float edge=smoothstep(.61,1.,abs(uv.x));
      vec3 glass=tint*.59+mix(vec3(.06,.091,.175),vec3(.34,.18,.27),uv.y);
      glass*=1.-.51*skylineMask;
      glass+=skylineMask*city*.31;
      c=glass*(.95-.28*edge)+env*(.22+.57*fresnel)+highlight*(.45+.45*fresnel);
    }
  }else if(mat==6){ // brake light
    c+=vec3(.26,.35,.17)*carData.x;
    c*=.921+.079*smoothstep(.23,.50,fract(uv.x*21.));
  }else if(mat==7){
    alpha=.76*(1.-smoothstep(.64,1.,length(uv)));
    if(alpha<.01)discard;
  }else if(mat==8){ // aviation light
    c*=.55+.45*sin(time*3.58+world.z*.31);
  }else if(mat==9){ // emissive halo
    float r=length(uv);
    alpha=(.47*exp(-r*5.9)+.155*exp(-r*2.8))*(1.-smoothstep(.58,1.,r));
    outputColor=vec4(c,alpha*(1.-fog));return;
  }else if(mat==10){ // Poured concrete with recessed form ties and seams
    vec2 coords=vec2(uv.y*.3125,uv.x*1.25);
    Finish panel=mappedFinish(panelMap,coords,ray/dist,dist,.024);
    float light=exp(-.03*sqr(mod(world.z+10.,36.)-18.));
    float grain=panel.albedo;
    float rim=sat(dot(panel.n,normalize(vec3(.16,.37,.9))));
    float grime=1.-smoothstep(.0,.22,uv.x);
    c=vec3(.271,.284,.356)*(.34+1.05*grain)*(.84+.63*rim);
    c+=vec3(.062,.123,.196)*light;
    c+=vec3(.015,.207,.251)*exp(-20.*abs(uv.x-.507));
    c*=panel.ao*(1.-grime*.37);
  }else if(mat==11){ // water
    float y=texture(noiseMap,world.xz*vec2(.003,.014)).r;
    c+=vec3(.23,.12,.18)*y*y;
  }else if(mat==12){ // backing / shift into reverse
    c+=vec3(.74,.86,1.)*carData.y;
  }
  if(mat==6||mat==8||mat==3)fog*=.75;
  outputColor=vec4(mix(c,haze,fog),alpha);
}`;
