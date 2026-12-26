import test from 'node:test';
import assert from 'node:assert/strict';
import {createKeysAudition,KEYBOARD_NOTES,KEY_NAMES,KEY_PRESETS,noteHz,VOICE_LIMIT,NOTE_MAX_SECONDS} from '../src/world/studio-keys.js';
function fake({pending=false}={}){
 const nodes=[],param=()=>({value:0,calls:[],setValueAtTime(v,t){this.calls.push(['set',v,t]);},linearRampToValueAtTime(v,t){this.calls.push(['ramp',v,t]);},cancelAndHoldAtTime(t){this.calls.push(['hold',t]);},setTargetAtTime(v,t,d){this.calls.push(['target',v,t,d]);}});
 const node=()=>({connect(){},disconnect(){this.disconnected=true;}});
 let resume;
 const c={state:'suspended',currentTime:10,destination:{},closed:false,
 createGain:()=>({...node(),gain:param()}),createBiquadFilter:()=>({...node(),frequency:param(),Q:param()}),
 createOscillator(){const n={...node(),frequency:param(),starts:[],stops:[],start(t){this.starts.push(t);},stop(t){this.stops.push(t);}};nodes.push(n);return n;},
 resume(){if(pending)return new Promise(r=>resume=()=>{this.state='running';r();});this.state='running';return Promise.resolve();},
 close(){this.closed=true;this.state='closed';return Promise.resolve();}};
 return {c,nodes,resolve:()=>resume?.()};
}
test('original equal temperament keyboard and bounded generic presets',()=>{assert.equal(KEYBOARD_NOTES.length,13);assert.equal(KEY_NAMES[0],'C4');assert.equal(KEY_NAMES.at(-1),'C5');assert.equal(noteHz(69),440);assert.equal(noteHz(72)/noteHz(60),2);assert.deepEqual(Object.keys(KEY_PRESETS),['smooth','glass','pulse']);assert.equal(VOICE_LIMIT,4);assert.equal(NOTE_MAX_SECONDS,2);});
test('explicit opt-in, polyphony, note release/reread, expiry and cleanup',async()=>{
 const {c,nodes}=fake();const k=createKeysAudition({contextFactory:()=>c});
 assert.equal(k.noteOn('a',60),false);assert.equal(await k.enable(),true);
 assert.equal(k.noteOn('a',60),true);assert.equal(k.noteOn('a',60),false);
 assert.equal(k.noteOn('b',61),true);assert.equal(k.noteOn('c',62),true);assert.equal(k.noteOn('d',63),true);assert.equal(k.noteOn('e',64),false);
 assert.equal(nodes[0].starts[0],10);assert.equal(nodes[0].stops[0],12.005);
 assert.equal(k.noteOff('a'),true);assert.equal(k.state().notes.length,3);
 assert.equal(k.noteOn('a',65),false,'releasing voice still occupies the limit');
 nodes[0].onended();assert.equal(k.noteOn('a',65),true);assert.equal(k.state().notes.length,4);
 nodes[1].onended();assert.equal(k.state().notes.length,3);
 assert.equal(k.noteOn('outside',100),false);
 k.stop();assert.equal(c.closed,true);assert.equal(k.state().voiceCount,0);assert.equal(k.state().enabled,false);
});
test('preset/volume/brightness clamps, explicit user note type only',async()=>{
 const {c,nodes}=fake();const k=createKeysAudition({contextFactory:()=>c});await k.enable();
 assert.equal(k.setPreset('unknown'),false);assert.equal(k.setPreset('pulse'),true);k.setLevel(4);k.setCutoff(-4);
 assert.equal(k.state().level,1);assert.equal(k.state().cutoff,.5);k.noteOn('a',69);
 assert.equal(nodes[0].type,'square');assert.equal(nodes[0].frequency.value,440);
 k.noteOff('a');k.dispose();assert.equal(await k.enable(),false);
});
test('stop invalidates asynchronous audio enable; no delayed note',async()=>{
 const f=fake({pending:true});const k=createKeysAudition({contextFactory:()=>f.c});const pending=k.enable();k.stop();f.resolve();assert.equal(await pending,false);assert.equal(k.state().enabled,false);assert.equal(f.c.closed,true);assert.equal(k.noteOn('x',60),false);
});

test('browser audio never becoming ready times out, closes context and remains off',async()=>{
 const f=fake({pending:true});const k=createKeysAudition({contextFactory:()=>f.c});
 assert.equal(await k.enable(),false);assert.equal(k.state().enabled,false);assert.equal(k.state().starting,false);assert.equal(f.c.closed,true);assert.equal(k.noteOn('a',60),false);
});
