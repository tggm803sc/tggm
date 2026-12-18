// Original synth rhythm: no recordings, external requests or auto-play.
export function createCourtBoombox({enabled=true,onPlaying}={}) {
  let ctx, master, timer, beat=0, disposed=false;
  const tones=new Set();
  function note(freq,length,volume,type='sine',target=freq,when=0) {
    if(!ctx || ctx.state!=='running')return;
    const time=ctx.currentTime+when, osc=ctx.createOscillator(), gain=ctx.createGain();
    osc.type=type; osc.frequency.setValueAtTime(freq,time);
    osc.frequency.exponentialRampToValueAtTime(target,time+length);
    gain.gain.setValueAtTime(.0001,time);gain.gain.exponentialRampToValueAtTime(volume,time+.015);
    gain.gain.exponentialRampToValueAtTime(.0001,time+length);
    osc.connect(gain);gain.connect(master);tones.add(osc);
    osc.onended=()=>{ tones.delete(osc);osc.disconnect();gain.disconnect(); };
    osc.start(time);osc.stop(time+length+.02);
  }
  function play() {
    const i=beat++%16;
    if([0,6,8,14].includes(i))note(92,.19,.28,'sine',42);
    if(i===4||i===12){note(185,.07,.15,'triangle',75);note(540,.09,.08,'square',230);}
    note(i%2?3300:4200,.035,i%2?.032:.05,'triangle',1600);
    if(i%4===0)note([82.4,98,73.4,65.4][i/4],.34,.11,'triangle');
  }
  function stop() {
    const wasPlaying=timer!=null;
    clearInterval(timer);timer=null;
    for(const tone of tones)try{tone.stop();}catch{}
    if(wasPlaying)onPlaying?.(false);
  }
  async function enable(){
    if(!enabled||disposed)return false;
    try{
      const AC=globalThis.AudioContext || globalThis.webkitAudioContext;
      if(!AC)return false;
      if(!ctx){ctx=new AC();master=ctx.createGain();master.gain.value=.21;master.connect(ctx.destination);}
      await ctx.resume();
      return !disposed&&ctx.state==='running';
    }catch{return false;}
  }
  return {
    enable,
    async toggle() {
      if(!enabled||disposed)return false;
      if(timer){stop();return false;}
      try {
        if(!await enable())return false;
        if(!timer){timer=setInterval(play,164);onPlaying?.(true);play();}
        return true;
      } catch {return false;}
    },
    cheer() {
      if(!ctx||ctx.state!=='running')return;
      for(let i=0;i<4;i++){note(310+i*24,.12,.09,'triangle',180+i*14,i*.037);}
    },
    dispose() {disposed=true;stop();if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{});}
  };
}
