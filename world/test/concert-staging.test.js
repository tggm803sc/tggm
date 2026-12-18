import test from 'node:test';
import assert from 'node:assert/strict';
import { concertLook, roomMixState } from '../src/world/game/concert-staging.js';

test('in-world trim and EQ clamp independently',()=>{
  assert.deepEqual(roomMixState({gainDb:50,lowDb:-34,highDb:6}),{gainDb:24,lowDb:-18,highDb:6});
  assert.deepEqual(roomMixState({gainDb:NaN,lowDb:Infinity,highDb:'6'}),{gainDb:0,lowDb:0,highDb:0});
});
test('reduced-motion singalong keeps steady color without lifting the crowd',()=>{
  assert.equal(concertLook({phase:'idle',energy:100,singalong:true}).chorus,false);
  assert.equal(concertLook({phase:'playing',energy:59,singalong:true}).chorus,false);
  const shown=concertLook({phase:'playing',energy:76,singalong:true});
  const reduced=concertLook({phase:'playing',energy:76,singalong:true,reducedMotion:true});
  assert.equal(shown.chorus,true);
  assert.equal(shown.lifted,true);
  assert.equal(reduced.lifted,false);
  assert.equal(reduced.wash,shown.wash);
});
