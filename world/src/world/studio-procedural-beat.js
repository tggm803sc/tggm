/** Original generic four-bar groove, procedurally synthesized without samples.
 * Preview-only: no mic, network, imported files, session writer or career state. */
export const PREVIEW_STEMS=Object.freeze(['kick','snare','hat','bass_808','synth_pad']);
export const DEFAULT_PREVIEW_BPM=136;
const SAMPLE_RATE=22050;
const clamp=(n,lo,hi,fallback)=>Number.isFinite(Number(n))&&n!==''?Math.max(lo,Math.min(hi,Number(n))):fallback;
const bpmFor=n=>Math.round(clamp(n,40,220,DEFAULT_PREVIEW_BPM));
const gainFor=n=>clamp(n,0,1,1);
const TAU=2*Math.PI;
const midiHz=n=>440*2**((n-69)/12);
const env=(t,len,attack=.004)=>Math.min(1,t/attack)*Math.max(0,Math.min(1,(len-t)/.018));
const rhythm=Object.freeze({
 kick:Object.freeze([0,6,10,14,16,23,26,30,32,38,41,46,48,55,58,62]),
 snare:Object.freeze([4,12,20,28,36,44,52,60]),
 hat:Object.freeze(Array.from({length:32},(_,i)=>i*2)),
 bass:Object.freeze([0,6,10,16,23,26,32,38,41,48,55,58]),
});
/** Same deterministic source at the same tempo, five mono stems, each capped
 * to a conservative voice amplitude. Four bars at 40..220 BPM. */
export function renderProceduralStems(bpm=DEFAULT_PREVIEW_BPM){
 bpm=bpmFor(bpm);
 const beat=60/bpm,step=beat/4,length=Math.round(16*beat*SAMPLE_RATE);
 const stems=Object.fromEntries(PREVIEW_STEMS.map(id=>[id,new Float32Array(length)]));
 let seed=0x51bc927d;
 const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
 const add=(id,index,duration,sample)=>{
  const start=Math.round(index*step*SAMPLE_RATE),end=Math.min(length,start+Math.round(duration*SAMPLE_RATE));
  for(let i=start;i<end;i++){const t=(i-start)/SAMPLE_RATE;stems[id][i]+=sample(t,duration);}
 };
 for(const i of rhythm.kick)add('kick',i,.20,(t,d)=>.62*Math.sin(TAU*(48*t+3.8*(1-Math.exp(-t*40))))*Math.exp(-t*20)*env(t,d,.002));
 for(const i of rhythm.snare)add('snare',i,.16,(t,d)=>(noise()*.55+.22*Math.sin(TAU*165*t))*.35*Math.exp(-t*27)*env(t,d,.001));
 for(const i of rhythm.hat){let prev=0;add('hat',i,.055,(t,d)=>{const next=noise(),high=next-prev;prev=next;return high*.10*Math.exp(-t*75)*env(t,d,.001);});}
 const roots=[36,39,34,37];
 for(const i of rhythm.bass){
  const frequency=midiHz(roots[Math.floor(i/16)]);
  const duration=Math.min(step*3,.32);
  add('bass_808',i,duration,(t,d)=>.32*Math.sin(TAU*(frequency*t+1.1*(1-Math.exp(-t*45))))*Math.exp(-t/d*2)*env(t,d,.012));
 }
 for(let bar=0;bar<4;bar++){
  const root=roots[bar]+24,chord=[root,root+7,root+12];
  add('synth_pad',bar*16,beat*4,(t,d)=>chord.reduce((v,n)=>v+.038*Math.sin(TAU*midiHz(n)*t)+.018*Math.sin(TAU*midiHz(n)*1.002*t),0)*
    Math.min(1,t/.11)*Math.min(1,(d-t)/.12));
 }
 return {bpm,sampleRate:SAMPLE_RATE,length,duration:length/SAMPLE_RATE,stems};
}

/** One explicit play starts exactly five looped buffer sources, all sharing
 * a common sample-accurate start; playback is capped at 90 seconds, with no
 * interval or animation timer. A newer play or stop invalidates async resume. */
export function createProceduralPreview({AudioContextClass=globalThis.AudioContext||globalThis.webkitAudioContext,onState=()=>{}}={}){
 let ctx=null,channels=[],master=null,active=false,starting=false,epoch=0;
 const volume=Object.fromEntries(PREVIEW_STEMS.map(id=>[id,1]));
 const muted=Object.fromEntries(PREVIEW_STEMS.map(id=>[id,false]));
 let masterVolume=.65,bpm=DEFAULT_PREVIEW_BPM;
 const setGain=(node,value)=>node?.gain.setTargetAtTime(value,ctx.currentTime,.015);
 const notify=()=>onState({active,starting,bpm});
 function stop(){
  ++epoch;
  active=false;starting=false;
  for(const {source,gain} of channels){source.onended=null;try{source.stop();}catch{}try{source.disconnect();gain.disconnect();}catch{}}
  channels=[];
  try{master?.disconnect();}catch{}master=null;
  const prior=ctx;ctx=null;try{prior?.close?.()?.catch?.(()=>{});}catch{}
  notify();
 }
 async function play(value=bpm){
  stop();bpm=bpmFor(value);
  if(!AudioContextClass)return {ok:false,reason:'Web Audio unavailable.'};
  const request=++epoch;starting=true;notify();
  try{
   const current=new AudioContextClass();ctx=current;
   if(current.state==='suspended')await current.resume();
   if(request!==epoch)return {ok:false,reason:'Preview cancelled.'};
   if(current.state!=='running'){stop();return {ok:false,reason:'Playback not permitted.'};}
   const data=renderProceduralStems(bpm);
   master=current.createGain();master.gain.value=masterVolume*.55;master.connect(current.destination);
   const at=current.currentTime+.04;
   for(const id of PREVIEW_STEMS){
    const source=current.createBufferSource(), gain=current.createGain();
    const buffer=current.createBuffer(1,data.length,data.sampleRate);
    buffer.getChannelData(0).set(data.stems[id]);
    source.buffer=buffer;source.loop=true;gain.gain.value=muted[id]?0:volume[id];
    source.connect(gain);gain.connect(master);channels.push({id,source,gain});
    source.onended=()=>{if(request===epoch)stop();};
    source.start(at);source.stop(at+90);
   }
   starting=false;active=true;notify();return {ok:true,bpm};
  }catch{if(request===epoch)stop();return {ok:false,reason:'Preview could not play.'};}
 }
 function setVolume(id,value){
  if(!PREVIEW_STEMS.includes(id))return false;
  volume[id]=gainFor(value);setGain(channels.find(c=>c.id===id)?.gain,muted[id]?0:volume[id]);return true;
 }
 function setMute(id,value){
  if(!PREVIEW_STEMS.includes(id))return false;
  muted[id]=Boolean(value);setGain(channels.find(c=>c.id===id)?.gain,muted[id]?0:volume[id]);return true;
 }
 function setMaster(value){masterVolume=gainFor(value);setGain(master,masterVolume*.55);}
 return {play,stop,setVolume,setMute,setMaster,get active(){return active;},get starting(){return starting;}};
}
