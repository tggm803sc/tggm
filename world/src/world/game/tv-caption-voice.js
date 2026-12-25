/** Optional original fictional TV caption narration. Never choose a network voice. */
export function createTvCaptionVoice(media=globalThis){
 let active=null;
 const stop=()=>{
  if(!active)return;
  // SpeechSynthesis.cancel is global; do not cancel another queued utterance.
  const synth=media?.speechSynthesis;
  if(synth?.speaking&&!synth.pending)synth.cancel?.();
  active=null;
 };
 function speak(text){
  const synth=media?.speechSynthesis,Utterance=media?.SpeechSynthesisUtterance;
  if(typeof text!=='string'||!text.trim()||text.length>180)return {ok:false,status:'No caption available'};
  if(!synth||typeof Utterance!=='function')return {ok:false,status:'Local voice unavailable · captions shown'};
  const local=synth.getVoices?.().find(v=>v.localService===true&&/^en(?:-|$)/i.test(v.lang||''))||synth.getVoices?.().find(v=>v.localService===true);
  if(!local)return {ok:false,status:'Local voice unavailable · captions shown'};
  if(synth.speaking||synth.pending||active)return {ok:false,status:'Voice busy · captions shown'};
  const utterance=new Utterance(text.trim());utterance.voice=local;utterance.rate=1;
  active=utterance;
  utterance.onend=utterance.onerror=()=>{if(active===utterance)active=null;};
  try{synth.speak(utterance);return {ok:true,status:'Local voice · fictional caption'};}
  catch{active=null;return {ok:false,status:'Local speech failed · captions shown'};}
 }
 return {speak,stop};
}
