import test from 'node:test';
import assert from 'node:assert/strict';
import {createTvCaptionVoice} from '../src/world/game/tv-caption-voice.js';
import {tvProgramAt} from '../src/world/game/home-tv-program.js';
const original=(n,hour=9,options={})=>({name:'family-television-screen',powered:true,seated:true,channel:n,program:tvProgramAt(n-1,{day:3,hour}),...options});
function setup(){
 let calls=[],cancelled=0,voices=[{lang:'en-US',localService:false},{lang:'en-US',localService:true}];
 class Utterance{constructor(text){this.text=text;}}
 const synth={getVoices:()=>voices,speaking:false,pending:false,
 speak(u){calls.push(u);this.speaking=true;u.onstart?.();},
 cancel(){cancelled++;this.speaking=false;calls.at(-1)?.onend?.();}};
 const controller=createTvCaptionVoice({speechSynthesis:synth,SpeechSynthesisUtterance:Utterance});
 return {controller,synth,calls,get cancelled(){return cancelled;},voices(v){voices=v;},end(){synth.speaking=false;calls.at(-1)?.onend?.();}};
}
test('off by default; eligible original scene/quarter only, explicit gesture and exact local text',()=>{
 const t=setup();const v=t.controller;
 v.update(original(4));assert.equal(t.calls.length,0);assert.equal(v.snapshot().enabled,false);
 for(const n of [1,2,3])assert.equal(v.toggle(original(n)).enabled,false);
 assert.equal(v.toggle(original(4,9,{seated:false})).enabled,false);
 const first=original(4);assert.equal(v.toggle(first).enabled,true);
 assert.equal(t.calls[0].text,first.program.dialogue);assert.equal(t.calls[0].voice.localService,true);assert.equal(t.calls[0].rate,1);
 v.update(original(4,9+5/60));assert.equal(t.calls.length,1);
 t.end();v.update(original(4,9+23/60));assert.equal(t.calls.length,2);
 assert.equal(t.calls[1].text,original(4,9+23/60).program.dialogue);
 assert.equal(v.toggle(original(4)).enabled,false);assert.equal(t.cancelled,1);
});
test('sports one current-score cue per quarter, busy foreign cue skipped with no replay',()=>{
 const t=setup(),v=t.controller;assert.ok(v.toggle(original(6,8+40/60)).enabled);t.end();
 for(let n=1;n<10;n++)v.update(original(6,8+(40+n)/60));
 assert.equal(t.calls.length,1);
 t.synth.speaking=true;v.update(original(6,8+50/60));assert.equal(t.calls.length,1);
 t.synth.speaking=false;v.update(original(6,8+51/60));assert.equal(t.calls.length,1);
 v.update(original(6,9));assert.equal(t.calls.length,2);
 assert.equal(t.calls[1].text,original(6,9).program.dialogue);assert.equal(t.cancelled,0);
});
test('automatic station change, power, range/menu and stand disarm without stale callbacks',()=>{
 for(const next of [original(5),null,original(4,9,{powered:false}),original(4,9,{seated:false})]){
  const t=setup(),v=t.controller;v.toggle(original(4));const old=t.calls[0];
  assert.equal(v.update(next).enabled,false);assert.equal(t.cancelled,1);
  v.update(original(4));assert.equal(t.calls.length,1);
  v.toggle(original(4));old.onend?.();assert.equal(v.speak('Test').ok,false);
 }
});
test('foreign pending queue cannot be selectively canceled; HOLD, never global cancel or backlog',()=>{
 const t=setup(),v=t.controller;v.toggle(original(5));t.synth.pending=true;
 const h=v.stop();assert.equal(h.enabled,false);assert.match(h.status,/HOLD/);assert.equal(t.cancelled,0);
 t.synth.pending=false;v.update(null);assert.equal(t.cancelled,0);
 assert.equal(v.toggle(original(5)).enabled,false);assert.equal(t.calls.length,1);
 t.end();assert.ok(v.toggle(original(5)).enabled);
});
test('unavailable or network-only, no gesture and foreign busy are honest disabled outcomes',()=>{
 const t=setup(),v=t.controller;t.voices([{localService:false,lang:'en-US'}]);assert.equal(v.toggle(original(5)).enabled,false);assert.match(v.snapshot().status,/unavailable/);assert.equal(t.calls.length,0);
 t.voices([{localService:true,lang:'en-US'}]);t.synth.speaking=true;assert.equal(v.toggle(original(5)).enabled,false);assert.equal(t.cancelled,0);
 assert.equal(createTvCaptionVoice({}).toggle(original(5)).enabled,false);
});

test('owned speech errors disarm auto and stale callbacks cannot cancel a new utterance',()=>{
 const t=setup(),v=t.controller;v.toggle(original(5));const first=t.calls[0];t.synth.speaking=false;first.onerror?.();
 assert.equal(v.snapshot().enabled,false);assert.match(v.snapshot().status,/failed/);
 v.toggle(original(5));first.onend?.();assert.equal(v.speak('Another').ok,false);assert.equal(t.cancelled,0);
});
