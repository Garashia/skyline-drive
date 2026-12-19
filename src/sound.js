// Synthesized four-stroke engine, tyre noise and road rumble. No audio files.
class Engine {
  constructor(){this.enabled=true}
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
        const noise=ctx.createBuffer(1,2*ctx.sampleRate,ctx.sampleRate);
        const data=noise.getChannelData(0);const rnd=randomSource(9981);
        for(let i=0;i<data.length;i++)data[i]=rnd()*2-1;
        this.noises=[640,1940,124].map(f=>{
          const node=ctx.createBufferSource();node.buffer=noise;node.loop=true;
          return layer(node,f,'bandpass')
        });
      }
      if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
    }catch{this.enabled=false}
  }
  update(p,paused){
    if(!this.ctx)return;
    const t=this.ctx.currentTime;
    const set=(node,x,k=.04)=>node.setTargetAtTime(x,t,k);
    set(this.bus.gain,paused||!this.enabled?0:.235);
    if(paused||!this.enabled)return;
    const hz=p.rpm/60,g=p.gas*(p.shift?.35:1);
    this.motor.forEach(({node,freq,gain},j)=>{
      set(node.frequency,[hz*2,hz*3.01,hz*1.002][j]);
      set(freq,90+hz*2+g*470);set(gain,(.042+g*.115)*[1,.73,1.12][j]);
    });
    const s=clamp(p.speed/54,0,1);
    set(this.noises[0].gain,s*.28);set(this.noises[0].freq,220+s*790);
    set(this.noises[1].gain,p.skid*.16);set(this.noises[2].gain,p.impact*.94,.013)
  }
}
