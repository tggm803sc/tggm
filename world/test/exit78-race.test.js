import assert from 'node:assert/strict';
import {test} from 'node:test';
import {armExit78,tickExit78,exit78Receipt} from '../src/world/exit78-race.js';
const setup={scene:'scene-corridor',closedCourse:true,seated:true,storyActive:false,x:25,z:190};
const frame=(z,extras={})=>({...setup,z,dt:0.25,...extras});
const arm=()=>armExit78(setup);
const go=()=>tickExit78(arm(),frame(190,{flash:true}));

test('ordinary traffic, story, unseated drivers and remote starts cannot arm',()=>{
 for(const choice of [{closedCourse:false},{storyActive:true},{seated:false},{z:170},{scene:'scene-neighborhood'}])
  assert.equal(armExit78({...setup,...choice}),null);
});
test('no nitrous before explicit headlight flash',()=>{
 const prep=tickExit78(arm(),frame(189,{nitrous:true}));
 assert.equal(prep.phase,'armed'); assert.equal(prep.remaining,2.5);assert.equal(prep.boosting,false);
});
test('ordered southbound gates finish with one stable non-cash time receipt',()=>{
 let r=go(); for(const z of [180,170,160,149,139,129,115])r=tickExit78(r,frame(z));
 assert.equal(r.phase,'finished');assert.deepEqual(exit78Receipt(r),{event:'exit78-closed-trial',milliseconds:1750,checkpointCount:3,cashAward:0});
 assert.equal(tickExit78(r,frame(107)),r);
});
test('wrong lane and wrong direction do not advance the gate',()=>{
 let r=go();for(const z of [180,170])r=tickExit78(r,frame(z,{x:35}));
 assert.equal(r.gate,0);r=tickExit78(r,frame(175,{x:25}));assert.equal(r.gate,0);
});
test('nitrous has a fixed budget, pause costs nothing and exit disables boost',()=>{
 let r=go(); for(let j=0;j<10;j++)r=tickExit78(r,frame(190,{nitrous:true}));
 assert.equal(r.remaining,0);const paused=tickExit78(r,frame(190,{paused:true,nitrous:true}));
 assert.equal(paused.seconds,r.seconds);assert.equal(paused.boosting,false);
 r=tickExit78(paused,frame(190,{nitrous:true}));assert.equal(r.boosting,false);
 r=tickExit78(r,frame(190,{closedCourse:false}));assert.equal(r.phase,'aborted');
});
test('teleport and timeout cannot create a receipt',()=>{
 assert.equal(tickExit78(go(),frame(116)).phase,'aborted');
 let r=go();for(let j=0;j<220;j++)r=tickExit78(r,frame(190));
 assert.equal(r.phase,'timed-out');assert.equal(exit78Receipt(r),null);
});
