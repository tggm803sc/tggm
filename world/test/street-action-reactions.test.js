import test from 'node:test';
import assert from 'node:assert/strict';
import { createStreetActionReactions } from '../src/world/game/street-action-reactions.js';

test('scene-local audience pulses are bounded, cool down and decline unknown actions', () => {
  const accepted=[];
  const reactions=createStreetActionReactions(pulse=>{accepted.push(pulse);return true;});
  const point={x:4,z:-2};
  assert.equal(reactions.pulse('performance',point),false);
  reactions.enter('street');
  assert.equal(reactions.pulse('dunk',point,17),true);
  assert.equal(reactions.pulse('dunk',point),false);
  assert.equal(reactions.pulse('spar',point,.6),true);
  assert.equal(reactions.pulse('foo',point),false);
  assert.equal(reactions.pulse('performance',{x:Infinity,z:0}),false);
  assert.deepEqual(accepted,[{kind:'dunk',x:4,z:-2,strength:1},{kind:'spar',x:4,z:-2,strength:.6}]);
  for(let i=0;i<7;i++)reactions.tick(.2);
  assert.equal(reactions.pulse('dunk',point,.5),true);
  reactions.enter('studio-row');
  assert.equal(reactions.pulse('dunk',point),true);
});

const segment=(n,extra)=>({
  before:{x:n,z:0,speed:10,heading:n*.08},after:{x:n+1,z:0,speed:10,heading:(n+1)*.08},
  delta:.1,braking:true,steering:.8,...extra,
});
test('only a completed turn emits; collisions, teleports and scene changes clear the pending action', () => {
  const accepted=[];
  const reactions=createStreetActionReactions(pulse=>{accepted.push(pulse);return true;});
  reactions.enter('uptown');
  for(let i=0;i<3;i++)assert.equal(reactions.observeDriving(segment(i)),false);
  assert.equal(reactions.observeDriving(segment(3,{braking:false})),true);
  assert.deepEqual(accepted,[{kind:'drift',x:4,z:0,strength:.84}]);
  for(const invalidate of [
    () => reactions.observeDriving(segment(2,{impact:2})),
    () => reactions.observeDriving(segment(2,{after:{x:40,z:0,speed:10,heading:.3}})),
    () => reactions.enter('chester'),
  ]){
    for(let i=0;i<3;i++)reactions.observeDriving(segment(i));
    invalidate();
    assert.equal(reactions.observeDriving(segment(3,{braking:false})),false);
  }
  assert.equal(accepted.length,1);
});

test('an event with no crowd nearby does not suppress the next valid event', () => {
  const r=createStreetActionReactions(({x})=>x<20);
  r.enter('studio-row');
  assert.equal(r.pulse('performance',{x:25,z:0}),false);
  assert.equal(r.pulse('performance',{x:5,z:0}),true);
});
