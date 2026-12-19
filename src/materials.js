// Periodic material maps. Packed RGBA8 contains surface depth (R), two normal
// slopes (GB) and diffuse reflectance (A). Byte uploads preserve all four
// channels independently of canvas alpha premultiplication and color settings.
function surfaceMaps(wall=false){
  const width=512,height=wall?128:512,count=width*height,rand=randomSource(wall?84256:80091);
  const depth=new Float32Array(count),tone=new Float32Array(count);
  const pixels=new Uint8Array(4*count);
  const idx=(x,y)=>(x&511)+((y&(height-1))<<9);
  const relief=wall?.024:.016;
  // Each octave repeats continuously, including the normals at tile seams.
  function grid(sx,sy=sx){
    const nx=width/sx,ny=height/sy,v=Float32Array.from({length:nx*ny},()=>rand()-.5);
    return (x,y)=>{
      let u=x/sx,t=y/sy,i=floor(u),j=floor(t);
      u-=i;t-=j;u*=u*(3-2*u);t*=t*(3-2*t);
      const i1=(i+1)%nx,j0=j*nx,j1=((j+1)%ny)*nx;
      return mix(mix(v[j0+i],v[j0+i1],u),mix(v[j1+i],v[j1+i1],u),t)
    }
  }
  const coarse=grid(64),mid=grid(16),small=grid(4),streak=grid(4,64),fine=grid(2);
  const centers=Float32Array.from({length:2*128*128},()=>rand()*.83+.085);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const at=idx(x,y),r=rand()-.5,b=coarse(x,y),a=mid(x,y),s=small(x,y),v=fine(x,y);
    if(wall){
      const edge=min(x,width-1-x);
      const joint=(1-smooth(1,3.5,edge))*.81;
      const hole=hypot(mod(x+64,128)-64,mod(y+1,64)-32);
      const recess=1-smooth(2.4,4.15,hole);
      const pore=rand()<.028?.12+rand()*.3:0;
      const dirt=streak(x,y)*(1-y/height);
      depth[at]=.16+b*.058+a*.048+s*.071+v*.04+r*.09+joint+recess*.73+pore;
      tone[at]=.62+b*.19+a*.1+s*.095+dirt*.23+v*.094+r*.19-.44*joint-.23*recess-pore*.8;
    }else{
      // Rounded aggregate grains in a darker, slightly recessed binder.
      let closest=9,next=9,stone=0;
      const ox=x>>2,oy=y>>2;
      for(let j=oy-1;j<=oy+1;j++)for(let i=ox-1;i<=ox+1;i++){
        const cell=2*((j&127)*128+(i&127));
        const dx=x*.25-i-centers[cell],dy=y*.25-j-centers[cell+1],d=dx*dx+dy*dy;
        if(d<closest){next=closest;closest=d;stone=centers[cell+1]}
        else if(d<next)next=d
      }
      const top=smooth(.012,.31,next-closest)*(1-smooth(.075,.46,closest));
      const rock=top*(.52+stone*.48);
      depth[at]=.5-.32*rock+.10*b+.10*a+.14*s+.08*v+.13*r;
      tone[at]=.39+.26*rock+.11*b+.10*a+.15*s+.19*v+.26*r+.11*streak(x,y);
    }
  }
  if(!wall){
    // Thin, branching fissures. Their actual depth is sampled by the renderer.
    function fracture(x,y,a,length,girth,branch){
      for(let i=0;i<length;i++){
        const w=girth*(.47+.54*sin(PI*i/length))*(.72+.5*rand());
        for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
          const u=Math.round(x)+dx,v=Math.round(y)+dy,j=idx(u,v);
          const f=1-smooth(.3*w,w+.56,hypot(x-u,y-v));
          depth[j]=max(depth[j],.32+.63*f);tone[j]*=1-f*.54
        }
        if(branch&&rand()<.024)fracture(x,y,a+(rand()>.5?.91:-.91),20+rand()*44,girth*.55,false);
        a+=(rand()-.5)*.64;x+=cos(a);y+=sin(a);
      }
    }
    fracture(39,172,.31,210,1.29,true);fracture(219,315,1.14,89,.97,true)
  }
  const strength=relief/(2*3.2/width);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=idx(x,y),j=i*4;
    const nx=(depth[idx(x+1,y)]-depth[idx(x-1,y)])*strength;
    const ny=(depth[idx(x,y+1)]-depth[idx(x,y-1)])*strength;
    pixels[j]=Math.round(255*clamp(depth[i],0,1));
    pixels[j+1]=Math.round(127.5+127.5*clamp(nx,-1,1));
    pixels[j+2]=Math.round(127.5+127.5*clamp(ny,-1,1));
    pixels[j+3]=Math.round(255*clamp(tone[i],0,1));
  }
  return {width,height,pixels,relief}
}
