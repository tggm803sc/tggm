import test from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCinematicScheduler } from '../src/world/game/scene-cinematic-scheduler.js';
function harness(){
 const timers=new Map();let id=0;
 const scheduler=createSceneCinematicScheduler({schedule:fn=>{timers.set(++id,fn);return id;},cancel:id=>timers.delete(id),maxRetries:2});
 const step=()=>{const next=timers.entries().next().value;if(next){timers.delete(next[0]);next[1]();}};
 return {scheduler,timers,step};
}
test('entry beat waits for current cinematic then starts once',()=>{
 const {scheduler,timers,step}=harness();let busy=true,starts=0;
 scheduler.enqueue({valid:()=>true,busy:()=>busy,start:()=>starts++});
 step();assert.equal(starts,0);assert.equal(timers.size,1);
 busy=false;step();assert.equal(starts,1);assert.equal(timers.size,0);
});
test('scene transitions cancel old callbacks even when an old timer already queued',()=>{
 const {scheduler,timers,step}=harness();let old=0,next=0;
 scheduler.enqueue({valid:()=>true,busy:()=>false,start:()=>old++});
 const stale=[...timers.values()][0];
 scheduler.enqueue({valid:()=>true,busy:()=>false,start:()=>next++});
 stale();step();assert.equal(old,0);assert.equal(next,1);
});
test('stale session and exhausted busy retry do not start or leave timers',()=>{
 const {scheduler,timers,step}=harness();let starts=0;
 scheduler.enqueue({valid:()=>false,busy:()=>false,start:()=>starts++});
 step();assert.equal(timers.size,0);
 scheduler.enqueue({valid:()=>true,busy:()=>true,start:()=>starts++});
 step();step();step();assert.equal(starts,0);assert.equal(timers.size,0);
});
