/** Original, local, user-triggered basic synthesizer. No sequencer, recordings,
 * samples, file access, network or career state. */
export const KEYBOARD_NOTES=Object.freeze(Array.from({length:13},(_,i)=>60+i));
export const KEY_NAMES=Object.freeze(['C4','C♯4','D4','D♯4','E4','F4','F♯4','G4','G♯4','A4','A♯4','B4','C5']);
export const KEY_CODES=Object.freeze(['a','w','s','e','d','f','t','g','y','h','u','j','k']);
export const KEY_PRESETS=Object.freeze({
 smooth:Object.freeze({label:'Warm Sine',type:'sine',cutoff:1600,attack:.025,release:.08}),
 glass:Object.freeze({label:'Glass Triangle',type:'triangle',cutoff:2400,attack:.012,release:.07}),
 pulse:Object.freeze({label:'Soft Pulse',type:'square',cutoff:700,attack:.035,release:.06}),
});
export const VOICE_LIMIT=4, NOTE_MAX_SECONDS=2, ENABLE_DEADLINE_MS=3000;
export const noteHz=n=>440*2**((n-69)/12);
const clamp=(n,min,max)=>Math.min(max,Math.max(min,Number.isFinite(Number(n))?Number(n):min));
export function createKeysAudition({contextFactory=()=>new (window.AudioContext||window.webkitAudioContext)(),onState=()=>{}}={}){
 let context=null,bus=null,generation=0,enabled=false,starting=false,preset='smooth',level=.45,cutoff=1,closed=false;
 const held=new Map(),voices=new Set();
 const state=()=>({enabled,starting,preset,level,cutoff,notes:[...held.values()].map(v=>v.note),voiceCount:voices.size});
 const emit=()=>onState(state());
 function drop(v){if(held.get(v.token)===v)held.delete(v.token);voices.delete(v);try{v.osc.disconnect();v.gain.disconnect();v.filter.disconnect();}catch{}emit();}
 function stop(){
  generation++;enabled=false;starting=false;
  const old=context;context=null;bus=null;
  for(const v of voices){try{v.osc.onended=null;v.osc.stop();v.osc.disconnect();v.gain.disconnect();v.filter.disconnect();}catch{}}
  held.clear();voices.clear();if(old)try{void Promise.resolve(old.close()).catch(()=>{});}catch{}
  emit();
 }
 async function enable(){
  if(closed||enabled||starting)return false;
  const id=++generation;starting=true;emit();
  try{
   const c=contextFactory();context=c;
   bus=c.createGain();bus.gain.value=level*.08;bus.connect(c.destination);
   let timer;
   try{await Promise.race([c.resume(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Local audio needs a browser gesture')),ENABLE_DEADLINE_MS);})]);}
   finally{clearTimeout(timer);}
   if(id!==generation||closed)return false;
   if(c.state!=='running')throw Error('Audio did not start');
   enabled=true;starting=false;emit();return true;
  }catch{if(id===generation)stop();return false;}
 }
 function noteOn(token,note){
  if(!enabled||context?.state!=='running'||closed||held.has(token)||!KEYBOARD_NOTES.includes(note)||voices.size>=VOICE_LIMIT)return false;
  const c=context,p=KEY_PRESETS[preset],t=c.currentTime,osc=c.createOscillator(),gain=c.createGain(),filter=c.createBiquadFilter();
  osc.type=p.type;osc.frequency.value=noteHz(note);filter.type='lowpass';filter.frequency.value=clamp(p.cutoff*cutoff,150,5000);filter.Q.value=.5;
  gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(.8,t+p.attack);
  gain.gain.setValueAtTime(.8,t+NOTE_MAX_SECONDS-.09);gain.gain.linearRampToValueAtTime(.0001,t+NOTE_MAX_SECONDS);
  osc.connect(filter);filter.connect(gain);gain.connect(bus);
  const v={token,note,osc,gain,filter,context:c,release:p.release,deadline:t+NOTE_MAX_SECONDS};
  voices.add(v);held.set(token,v);osc.onended=()=>{if(voices.has(v))drop(v);};
  osc.start(t);osc.stop(t+NOTE_MAX_SECONDS+.005);emit();return true;
 }
 function noteOff(token){
  const v=held.get(token);if(!v)return false;held.delete(token);
  const t=v.context.currentTime,param=v.gain.gain;
  if(typeof param.cancelAndHoldAtTime==='function')param.cancelAndHoldAtTime(t);
  else{const value=param.value;param.cancelScheduledValues(t);param.setValueAtTime(value,t);}
  const end=Math.max(t,Math.min(t+v.release,v.deadline));param.linearRampToValueAtTime(.0001,end);v.osc.stop(end+.005);emit();return true;
 }
 function setPreset(id){if(Object.hasOwn(KEY_PRESETS,id)){preset=id;emit();return true;}return false;}
 function setLevel(value){level=clamp(value,0,1);if(bus&&context)bus.gain.setTargetAtTime(level*.08,context.currentTime,.02);emit();}
 function setCutoff(value){cutoff=clamp(value,.5,1.5);emit();}
 return {enable,stop,noteOn,noteOff,setPreset,setLevel,setCutoff,state,dispose(){closed=true;stop();}};
}
