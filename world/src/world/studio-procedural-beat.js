/** Original generic four-bar groove, procedurally synthesized without samples.
 * Preview-only: no mic, network, imported files, session writer or career state. */
import { encodeWav } from './studio-console.js';
export const PREVIEW_STEMS=Object.freeze(['kick','snare','hat','bass_808','lead','synth_pad']);
export const DEFAULT_PREVIEW_BPM=136;
const SAMPLE_RATE=22050;
const clamp=(n,lo,hi,fallback)=>Number.isFinite(Number(n))&&n!==''?Math.max(lo,Math.min(hi,Number(n))):fallback;
const bpmFor=n=>Math.round(clamp(n,40,220,DEFAULT_PREVIEW_BPM));
const gainFor=n=>clamp(n,0,1,1);
const TAU=2*Math.PI;
const env=(t,len,attack=.004)=>Math.min(1,t/attack)*Math.max(0,Math.min(1,(len-t)/.018));
const makeSteps=hits=>Object.freeze(Array.from({length:16},(_,i)=>hits.includes(i)));
/** The user supplied these exact 16-step triggers/frequencies, repeated for the four-bar preview. */
export const DEFAULT_STEP_PATTERN=Object.freeze({
 kick:makeSteps([0,6,10]),snare:makeSteps([4,12]),hat:makeSteps([0,2,4,6,8,10,12,14,15]),
 bass_808:makeSteps([0,6,10,14]),lead:makeSteps([0,3,6,8,11,14]),synth_pad:makeSteps([0]),
});
export const DEFAULT_STEM_LEVELS=Object.freeze({kick:.9,snare:.75,hat:.4,bass_808:.85,lead:.55,synth_pad:.45});
const bassHz=Object.freeze({0:43.65,6:34.65,10:51.91,14:38.89});
const leadHz=Object.freeze({0:349.23,3:415.30,6:523.25,8:311.13,11:349.23,14:466.16});
const chordHz=Object.freeze([174.61,207.65,261.63,311.13]);
export function normalizeStepPattern(raw={}){
 return Object.fromEntries(PREVIEW_STEMS.map(id=>[id,Array.from({length:16},(_,i)=>
  typeof raw?.[id]?.[i]==='boolean'?raw[id][i]:DEFAULT_STEP_PATTERN[id][i])]));
}
/** Same deterministic source at the same tempo, six mono stems, each capped
 * to a conservative voice amplitude. Four bars at 40..220 BPM. */
export function renderProceduralStems(bpm=DEFAULT_PREVIEW_BPM,steps=DEFAULT_STEP_PATTERN){
 bpm=bpmFor(bpm);
 const beat=60/bpm,step=beat/4,length=Math.round(16*beat*SAMPLE_RATE);
 const pattern=normalizeStepPattern(steps);
 const hits=id=>Array.from({length:64},(_,i)=>i).filter(i=>pattern[id][i%16]);
 const stems=Object.fromEntries(PREVIEW_STEMS.map(id=>[id,new Float32Array(length)]));
 let seed=0x51bc927d;
 const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
 const add=(id,index,duration,sample)=>{
  const start=Math.round(index*step*SAMPLE_RATE),end=Math.min(length,start+Math.round(duration*SAMPLE_RATE));
  for(let i=start;i<end;i++){const t=(i-start)/SAMPLE_RATE;stems[id][i]+=sample(t,duration);}
 };
 for(const i of hits('kick'))add('kick',i,.20,(t,d)=>.62*Math.sin(TAU*(48*t+3.8*(1-Math.exp(-t*40))))*Math.exp(-t*20)*env(t,d,.002));
 for(const i of hits('snare'))add('snare',i,.16,(t,d)=>(noise()*.55+.22*Math.sin(TAU*165*t))*.35*Math.exp(-t*27)*env(t,d,.001));
 for(const i of hits('hat')){let prev=0;add('hat',i,.055,(t,d)=>{const next=noise(),high=next-prev;prev=next;return high*.10*Math.exp(-t*75)*env(t,d,.001);});}
 for(const i of hits('bass_808')){
  const frequency=bassHz[i%16]??43.65, duration=Math.min(step*3,.32);
  add('bass_808',i,duration,(t,d)=>.32*Math.sin(TAU*(frequency*t+1.1*(1-Math.exp(-t*45))))*Math.exp(-t/d*2)*env(t,d,.012));
 }
 for(const i of hits('lead')){
  const frequency=leadHz[i%16]??349.23, duration=Math.min(step*2,.20);
  add('lead',i,duration,(t,d)=>(.10*Math.sin(TAU*frequency*t)+.022*Math.sin(TAU*frequency*2*t))*Math.exp(-t/d*1.5)*env(t,d,.008));
 }
 const padHits=hits('synth_pad');
 for(let n=0;n<padHits.length;n++){
  const index=padHits[n],duration=Math.min(beat*4,((padHits[n+1]??64)-index)*step);
  add('synth_pad',index,duration,(t,d)=>chordHz.reduce((v,hz)=>v+.027*Math.sin(TAU*hz*t)+.011*Math.sin(TAU*hz*1.002*t),0)*
   Math.min(1,t/.11)*Math.min(1,(d-t)/.12));
 }
 return {bpm,sampleRate:SAMPLE_RATE,length,duration:length/SAMPLE_RATE,stems};
}

/** One explicit play starts exactly six looped buffer sources, all sharing
 * a common sample-accurate start; playback is capped at 90 seconds, with no
 * interval or animation timer. A newer play or stop invalidates async resume. */
export function createProceduralPreview({AudioContextClass=globalThis.AudioContext||globalThis.webkitAudioContext,onState=()=>{}}={}){
 let ctx=null,channels=[],master=null,active=false,starting=false,epoch=0;
 const volume={...DEFAULT_STEM_LEVELS};
 const pattern=normalizeStepPattern();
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
   const data=renderProceduralStems(bpm,pattern);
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
 function setStep(id,index,value){
  if(!PREVIEW_STEMS.includes(id)||!Number.isInteger(index)||index<0||index>=16)return false;
  stop();pattern[id][index]=Boolean(value);return true;
 }
 function exportWav(value=bpm){
  const {length,sampleRate,stems}=renderProceduralStems(value,pattern);
  const mix=new Float32Array(length);
  for(const id of PREVIEW_STEMS)if(!muted[id])for(let i=0;i<length;i++)mix[i]+=stems[id][i]*volume[id]*masterVolume*.55;
  return encodeWav({channels:[mix],sampleRate});
 }
 return {play,stop,setVolume,setMute,setMaster,setStep,exportWav,get pattern(){return normalizeStepPattern(pattern);},get active(){return active;},get starting(){return starting;}};
}
