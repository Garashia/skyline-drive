// Synthesized four-stroke engine, tyre noise and road rumble. No audio files.
class Engine {
  constructor(){this.enabled=true;this.voices=new Set()}
  unlock(){
    if(!this.enabled)return;
    try{
      if(!this.ctx){
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(!Audio){this.enabled=false;return}
        const ctx=this.ctx=new Audio();
        const bus=this.bus=ctx.createGain();bus.gain.value=0;bus.connect(ctx.destination);
        const layer=(node,filter,type='lowpass')=>{
          const f=ctx.createBiquadFilter(),g=ctx.createGain();
          f.type=type;f.frequency.value=filter;f.Q.value=.67;
          node.connect(f);f.connect(g);g.connect(bus);g.gain.value=0;node.start();
          return {node,gain:g.gain,freq:f.frequency}
        };
        this.motor=['sawtooth','triangle','sine'].map((wave,k)=>{
          const node=ctx.createOscillator();node.type=wave;return layer(node,330+k*180)
        });
        const noise=this.noise=ctx.createBuffer(1,2*ctx.sampleRate,ctx.sampleRate);
        const data=noise.getChannelData(0);const rnd=randomSource(9981);
        for(let i=0;i<data.length;i++)data[i]=rnd()*2-1;
        this.noises=[640,1940,124,4900].map(f=>{
          const node=ctx.createBufferSource();node.buffer=noise;node.loop=true;
          return layer(node,f,'bandpass')
        });
      }
      if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
    }catch{this.enabled=false}
  }
  // All one-shots run through the same master bus as the motor. Each
  // shell has its own pitch and an attack, body and falling crackle.
  effect(event,quiet){
    const {name,kind,value}=event,ctx=this.ctx,t=ctx.currentTime;
    const note=[392,493.88,587.33][kind];
    const play=(delay,len,hz,end,volume,noise=false)=>{
      if(this.voices.size>=45)return;
      const node=noise?ctx.createBufferSource():ctx.createOscillator();
      const env=ctx.createGain(),start=t+delay;
      const gain=volume*(quiet?.46:1);
      if(noise){
        node.buffer=this.noise;
        const filter=ctx.createBiquadFilter();filter.type='bandpass';
        filter.frequency.setValueAtTime(hz,start);filter.frequency.exponentialRampToValueAtTime(end,start+len);
        filter.Q.value=.83;
        node.connect(filter);filter.connect(env)
      }else{
        node.type='sine';node.frequency.setValueAtTime(hz,start);
        node.frequency.exponentialRampToValueAtTime(end,start+len);node.connect(env)
      }
      env.gain.setValueAtTime(.0001,start);
      env.gain.exponentialRampToValueAtTime(gain,start+min(.02,len*.12));
      env.gain.exponentialRampToValueAtTime(.0001,start+len);
      env.connect(this.bus);
      this.voices.add(node);node.onended=()=>{this.voices.delete(node);env.disconnect()};
      node.start(start);node.stop(start+len+.01)
    };
    if(name==='alert'){
      for(let j=0;j<3;j++)play(j*.155,.24,440+j*110,440+j*110,.18)
    }else if(name==='go'){
      play(0,.83,63,271,.28);play(0,.93,180,5200,.46,true)
    }else if(name==='kick'){
      play(0,.68,176,29,.99);play(0,.57,3730,214,.99,true);
      play(.095,.55,342,110,.16);play(.135,.7,750,3690,.54,true)
    }else if(name==='spin'){
      for(let j=0;j<3;j++){
        const start=spinTime*(1-(1-j/3)**(1/1.68));
        play(start,.58+j*.11,4630-j*620,210,.76,true);
        play(start,.34,241-j*30,54,.35)
      }
    }else if(name==='finish'){
      play(0,.33,144,43,.38);play(0,.46,1790,220,.38,true)
    }else if(name==='clang'||name==='zap'){
      play(0,.53,3210,77,.73,true);
      play(.023,.34,name==='zap'?533:279,name==='zap'?44:891,.22)
    }else if(name==='win'){
      [392,494,587,784].forEach((n,j)=>play(j*.095,.55,n,n*1.01,.29))
    }else if(name==='end'){
      play(0,.34,392,304,.14);play(.13,.39,280,240,.12)
    }else if(name==='spark'){
      const base=note*[1,1,1.25,1.5][value];
      play(0,.38,base,base*1.01,.24);play(.042,.26,base*2,base*2,.093)
    }else if(name==='lift'){
      play(0,.31,158,42,.65);play(0,.35,5600,280,.69,true);
      play(.055,1.03,390,1630,.19);play(.046,1.02,480,3200,.49,true)
    }else if(name==='bloom'){
      play(0,.83,123,36,.89*value);play(.016,1.03,1200,89,.93*value,true);
      play(.1,.87,note*2,note*1.98,.09);
      for(let k=0;k<5;k++)play(.125+k*.098+.027*sin(k*5),.102,6300,1090,.36-.035*k,true)
    }else if(name==='exit'){
      play(0,.36,83,275,.24);play(.03,.61,590,5700,.56,true)
    }else if(name==='boost'){
      play(0,1.12,72,377,.31);play(0,1.57,320,4600,.56,true)
    }
  }
  update(p,paused){
    const show=p.festival,events=[...(show?.events.splice(0)||[]),...(p.rush?.fx.events.splice(0)||[])];
    if(!this.ctx){if(events)events.length=0;return}
    const t=this.ctx.currentTime;
    const set=(node,x,k=.04)=>node.setTargetAtTime(x,t,k);
    set(this.bus.gain,paused||!this.enabled?0:.235);
    if(paused||!this.enabled){
      if(events)events.length=0;
      for(const node of this.voices)node.stop();
      this.voices.clear();return
    }
    if(events?.length){
      for(const event of events)this.effect(event,p.quiet);
      events.length=0
    }
    const hz=p.rpm/60,g=p.gas*(p.shift?.35:1);
    this.motor.forEach(({node,freq,gain},j)=>{
      set(node.frequency,[hz*2,hz*3.01,hz*1.002][j]);
      set(freq,90+hz*2+g*470);set(gain,(.042+g*.115)*[1,.73,1.12][j]);
    });
    const s=clamp(p.speed/54,0,1);
    const heat=p.corner.heat*(p.quiet?.27:1),exit=p.corner.exit;
    if(exit>0&&!this.exiting)this.effect({name:'exit'},p.quiet);
    this.exiting=exit>0;
    const wind=(show?.air||0)+(show?.draft||0)*.46+heat*.32+exit*.4+(p.rush?.power||0)*.74;
    set(this.noises[0].gain,s*.28+wind*.23);set(this.noises[0].freq,220+s*790+wind*1490);
    set(this.noises[1].gain,p.skid*(p.quiet?.075:.16));
    set(this.noises[1].freq,1760+heat*680+sin(t*22)*122*heat);
    set(this.noises[2].gain,p.impact*.94,.013);
    set(this.noises[3].freq,4100+1300*sin(t*31));
    set(this.noises[3].gain,heat*(.13+.07*sin(t*43)+.048*sin(t*69)),.009)
  }
}
