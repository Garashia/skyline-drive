// Tyre trails are reconstructed from time-stamped rear axle poses. Each
// particle inherits some vehicle velocity, cooling and falling as it fans out.
function rearPoint(sample,side,back=1.92,width=.89){
  const {x,y,z,yaw,slope}=sample,c=cos(yaw),s=sin(yaw);
  return [x+side*width*c-back*s,y+.055-slope*back,z-side*width*s-back*c]
}
function drawSlide(c,w,h,p,cam,camera){
  const corner=p.corner,quiet=p.quiet||p.festival?.reduced;
  if(!corner.traces.length&&!corner.exit||p.reverse)return;
  const project=skyProject(cam,w,h),intensity=corner.heat;
  c.save();c.lineCap='round';c.globalCompositeOperation='lighter';
  const kick=smooth(.02,.64,corner.exit);
  if(!quiet){
    const time=corner.tick*STEP;
    for(let side of [-1,1]){
      const lit=side*corner.side<0;
      c.globalAlpha=(lit?.29:.12)*intensity+.32*kick;
      bloom(c,side>0?w:0,h*.71,w*.24,h*.47,kick?'#39ffea':lit?'#ff783c':'#9659ff');
      if(camera!==0||kick>0){
        const r=randomSource(725+side);
        for(let j=0;j<24;j++){
          const phase=mod(r()+time*(1.05+r()),1),u=.5+phase*.78;
          const x=side*(w*.58+.23*h*r()),y=(r()-.22)*h,len=.06+.18*r();
          c.globalAlpha=sin(PI*phase)*(.49*intensity+.43*kick);
          line(c,w/2+x*u,h*.4+y*u,w/2+x*(u-len),h*.4+y*(u-len),
            kick?'#9afffe':j%2?'#ffb14b':'#e292ff',.75+r()*2)
        }
      }
    }
  }
  if(camera!==0){c.restore();return}
  const scale=clamp(h/740,.68,1.45);
  for(let side of [-1,1]){
    const outer=side*corner.side<0;
    let last=null;
    for(let i=corner.traces.length-1;i>=0;i--){
      const e=corner.traces[i],age=(corner.tick-e.tick)*STEP;
      const [X,Y,Z]=rearPoint(e,side);
      const start=project(X,Y,Z);
      if(!quiet&&start[3]>1.25&&start[1]<1.4*h){
        if(last&&last.tick-e.tick===2){
          const end=last.start;
          c.globalAlpha=.18*e.heat;
          line(c,start[0],start[1],end[0],end[1],outer?'#ff563e':'#ac5aff',.132*start[2]);
          c.globalAlpha=.58*e.heat;
          line(c,start[0],start[1],end[0],end[1],outer?'#ff9748':'#bb85ff',.028*start[2])
        }else if(age<.03){
          c.globalAlpha=intensity*.89;
          bloom(c,start[0],start[1],start[2]*.96,start[2]*.43,outer?'#ff631b':'#ab57fd');
          bloom(c,start[0],start[1],start[2]*.44,start[2]*.17,'#ffbf51')
        }
        last={start,tick:e.tick}
      }
      if(age>.345)break;
      const rnd=randomSource(e.tick*131+side*273),dx=sin(e.bearing),dz=cos(e.bearing);
      const count=quiet?2:outer?17:12;
      for(let j=0;j<count;j++){
        const life=.114+.23*rnd(),speed=e.speed*(.29+.54*rnd()),lat=side*(.6+rnd()**2*(outer?21:16));
        const up=.65+rnd()**2*(outer?9.4:7.3),tail=.006+.024*rnd(),width=(.54+1.55*rnd())*scale;
        const t=age+rnd()*.016;
        if(t>life)continue;
        const point=t=>{
          const u=speed*t*(1-.78*t),v=lat*t;
          const lift=up*t-7.4*t*t;
          return project(X+dx*u+dz*v,Y+u*e.slope+(lift>0?lift:-.26*lift),Z+dz*u-dx*v)
        };
        const A=point(max(0,t-tail)),B=point(t);
        if(B[3]<1||A[3]<1||B[0]<-w*.2||B[0]>1.2*w||B[1]>1.32*h||B[1]<.36*h)continue;
        const strength=(quiet?.38:1)*e.heat*(1-smooth(.16,1,t/life))*smooth(0,.044,t);
        const color=j%5===0?'#cb59ed':j%3===0?'#ff3614':j%2?'#ff8312':'#ffd565';
        if(!quiet){
          c.globalAlpha=.16*strength;
          line(c,A[0],A[1],B[0],B[1],color,width*3.7)
        }
        c.globalAlpha=strength;
        line(c,A[0],A[1],B[0],B[1],color,width);
        if(!quiet){
          c.globalAlpha=.89*strength;
          line(c,mix(A[0],B[0],.72),mix(A[1],B[1],.72),B[0],B[1],'#fff8c7',width*.86);
          if(j%5===0){
            circle(c,B[0],B[1],width*1.22,'#fff2c0');
            if(j===0&&width>1.26){
              const n=width*4;
              line(c,B[0]-n,B[1],B[0]+n,B[1],'#ffb84a',.84);
              line(c,B[0],B[1]-n,B[0],B[1]+n,'#fff59b',.84)
            }
          }
        }
      }
    }
    if(kick&&!quiet){
      const [X,Y,Z]=rearPoint({...p,y:roadHeight(p),slope:p.nav?.grade??road.grade(p.z)},side,2.22,.635);
      const [x,y,q]=project(X,Y+.14,Z);
      c.globalAlpha=kick*.73;
      bloom(c,x,y,.33*q,.25*q,'#45cdf9');bloom(c,x,y+.15*q,.52*q,.32*q,'#46fedb')
    }
  }
  c.restore()
}
