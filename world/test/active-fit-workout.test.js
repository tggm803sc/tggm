import test from 'node:test';
import assert from 'node:assert/strict';
import { createActiveFitWorkout, setActiveFitPaused, advanceActiveFitWorkout, recordActiveFitInput,
  activeFitWorkoutView, activeFitButtonKind } from '../src/world/life/active-fit-workout.js';
const run=createActiveFitWorkout, tick=advanceActiveFitWorkout, view=activeFitWorkoutView, hit=recordActiveFitInput;
test('workout advances through four intervals, pauses and finishes without accumulating time',()=>{
 const start=run(); let s=start;
 for(let i=0;i<240;i++)s=tick(s,.1);
 assert.equal(s.elapsed,24);assert.equal(view(s).phase.id,'cardio');
 assert.equal(tick(setActiveFitPaused(s),1000).elapsed,24);
 s=tick(setActiveFitPaused(s,false),36);assert.equal(view(s).phase.id,'shadowboxing');
 s=tick(s,36);assert.equal(view(s).phase.id,'cooldown');
 s=tick(s,1000);assert.equal(s.elapsed,120);assert.equal(view(s).complete,true);
 assert.strictEqual(hit(s),s);
 assert.equal(start.elapsed,0);
});
test('only paced beats score once across input devices; invalid timing, held input and pause do not',()=>{
 let s=hit(run());
 assert.equal(view(s).beatsHit,1);
 assert.strictEqual(hit(s,{source:'touch'}),s);
 s=tick(s,.3);assert.strictEqual(hit(s),s);
 s=tick(s,.3);s=hit(s,{source:'keyboard'});assert.equal(view(s).beatsHit,2);
 assert.equal(view(s).effortZone,'steady');
 const p=setActiveFitPaused(s);assert.strictEqual(hit(p),p);
 assert.equal(view(p).effortZone,'idle');
});
test('Xbox alternatives match the motion cue, with A and other accessible beat input always offered',()=>{
 assert.deepEqual(['A','b','x','Y',8,0,2].map(activeFitButtonKind),['beat','dodge','jab','cross',null,'beat','jab']);
 assert.equal(activeFitButtonKind(''),null);
 let s=tick(run(),60);
 assert.equal(view(s).expectedKind,'jab');
 assert.strictEqual(hit(s,{kind:'cross'}),s);
 s=hit(s,{kind:'jab',source:'motion'});assert.equal(view(s).beatsHit,1);
 s=tick(s,.6);
 assert.equal(view(s).expectedKind,'cross');
 s=hit(s,{kind:'beat',source:'touch'});
 assert.equal(view(s).beatsHit,2);
});
