import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultPattern,validFirstTakeProof} from '../src/world/game/sequencer.js';
const valid=()=>({pattern:defaultPattern(),bpm:92,reviewed:true,approved:true,firstTakeProof:{edited:true,steps:8}});
test('First Take requires edited and complete current loop plus review approval',()=>{
 assert.equal(validFirstTakeProof(valid()),true);
 for(const patch of [{reviewed:false},{approved:false},{firstTakeProof:{edited:false,steps:8}},{firstTakeProof:{edited:true,steps:7}},{bpm:999}]){
  assert.equal(validFirstTakeProof({...valid(),...patch}),false);
 }
 const empty=valid();empty.pattern.melody.fill(false);assert.equal(validFirstTakeProof(empty),false);
 const invalid=valid();invalid.pattern.kick[0]=1;assert.equal(validFirstTakeProof(invalid),false);
 const low=valid();low.pattern.bass.fill(false);low.pattern.bass[0]=true;assert.equal(validFirstTakeProof(low),false);
});