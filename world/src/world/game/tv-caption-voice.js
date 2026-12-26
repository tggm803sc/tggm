/** Original fictional TV captions. Browser-local voices only; never a network fallback. */
const unavailable='Local voice unavailable · captions shown';
const busy='Voice busy · captions shown';
const off='Auto voice off';
function originalCue(channel){
 const p=channel?.program,n=channel?.channel;
 if(!channel?.powered||!channel.seated||![4,5,6].includes(n)||p?.channel!==n||p?.source!=='IN-GAME · FICTIONAL')return null;
 const expected=n===4?/^movie-\d+-scene-[0-3]$/:n===5?/^news-\d+-\d+$/:/^sports-\d+-\d+$/;
 if(!expected.test(p.programId)||typeof p.dialogue!=='string'||!p.dialogue.trim()||p.dialogue.length>180)return null;
 if(n===6&&(!Number.isInteger(p.score?.quarter)||p.score.quarter<1||p.score.quarter>4))return null;
 return {name:channel.name,channel:n,key:p.programId+(n===6?':Q'+p.score.quarter:''),text:p.dialogue};
}
export function createTvCaptionVoice(media=globalThis){
 let active=null,auto=null,status=off;
 const snapshot=()=>({enabled:!!auto,status});
 function cancelOwned(){
  if(!active)return true;
  const synth=media?.speechSynthesis,owned=active;
  owned.revoked=true;
  // SpeechSynthesis.cancel is page-global. A pending queue cannot be resolved to our utterance.
  // Do not cancel another subsystem's speech; keep the owned reference until end/error.
  if(synth?.pending){owned.ambiguous=true;return false;}
  if(owned.ambiguous)return false;
  if(synth?.speaking){
   if(!owned.started)return false;
   try{if(typeof synth.cancel!=='function')return false;synth.cancel();}
   catch{return false;}
  }
  if(active===owned)active=null;
  return true;
 }
 function stop(){
  auto=null;
  status=cancelOwned()?off:'Auto voice off · HOLD: browser speech queue cannot safely cancel only TV';
  return snapshot();
 }
 function speak(text,context=null){
  const synth=media?.speechSynthesis,Utterance=media?.SpeechSynthesisUtterance;
  if(typeof text!=='string'||!text.trim()||text.length>180)return {ok:false,status:'No caption available'};
  if(!synth||typeof Utterance!=='function')return {ok:false,status:unavailable};
  const voices=synth.getVoices?.()||[];
  const local=voices.find(v=>v.localService===true&&/^en(?:-|$)/i.test(v.lang||''))||voices.find(v=>v.localService===true);
  if(!local)return {ok:false,status:unavailable};
  if(synth.speaking||synth.pending||active)return {ok:false,status:busy};
  const utterance=new Utterance(text.trim()),owned={utterance,context,revoked:false,started:false,ambiguous:false};
  utterance.voice=local;utterance.rate=1;
  active=owned;
  utterance.onend=()=>{if(active===owned)active=null;};
  utterance.onerror=()=>{if(active===owned){active=null;owned.failed=true;if(auto){auto=null;status='Auto voice off · local speech failed · captions shown';}}};
  utterance.onstart=()=>{if(active===owned){owned.started=true;if(owned.revoked&&!owned.ambiguous&&cancelOwned())status=off;}};
  try{synth.speak(utterance);if(owned.failed)return {ok:false,status:'Local speech failed · captions shown'};return {ok:true,status:'Local voice · fictional caption'};}
  catch{if(active===owned)active=null;return {ok:false,status:'Local speech failed · captions shown'};}
 }
 function toggle(channel){
  if(auto)return stop();
  const cue=originalCue(channel);
  if(!cue){status='Auto voice unavailable · sit at powered Movies, News or Sports';return snapshot();}
  const result=speak(cue.text,cue);
  if(!result.ok){status=result.status;return snapshot();}
  auto={name:cue.name,channel:cue.channel,lastKey:cue.key};status='Auto voice on · original local dialogue';
  return snapshot();
 }
 function update(channel){
  // Manual one-shot context also must not carry into a different rotating station.
  if(active?.context&&(!channel?.powered||active.context.name!==channel.name||active.context.channel!==channel.channel)){
   return stop();
  }
  if(!auto)return snapshot();
  const cue=originalCue(channel);
  if(!cue||auto.name!==cue.name||auto.channel!==cue.channel)return stop();
  if(auto.lastKey===cue.key)return snapshot();
  auto.lastKey=cue.key; // drop busy cues, never queue or replay older text
  if(active&&!cancelOwned()){auto=null;status='Auto voice off · HOLD: browser speech queue cannot safely cancel only TV';return snapshot();}
  const result=speak(cue.text,cue);
  if(result.ok)status='Auto voice on · original local dialogue';
  else if(result.status===busy)status='Auto voice on · busy cue skipped';
  else {auto=null;status=result.status;}
  return snapshot();
 }
 return {speak,stop,toggle,update,snapshot};
}
