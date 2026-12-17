import test from 'node:test';
import assert from 'node:assert/strict';
import { createBuildHoverQueue } from '../src/world/ui/furniture-build.js';

function frames(){
 const waiting=new Map();
 let next=0,requests=0;
 return {
  request(fn){const id=next++;requests++;waiting.set(id,fn);return id;},
  cancel(id){waiting.delete(id);},
  flush(){const jobs=[...waiting.values()];waiting.clear();for(const fn of jobs)fn();},
  count(){return waiting.size;},
  requests(){return requests;},
 };
}
test('only the most recent mouse/touch sample gets projected once per animation frame',()=>{
 const engine=frames(),samples=[];
 const queue=createBuildHoverQueue(engine.request,engine.cancel,(...sample)=>samples.push(sample));
 for(let i=0;i<1000;i++)queue.push(i,i+1,!!(i%2),false);
 assert.equal(engine.requests(),1);
 assert.equal(engine.count(),1);
 assert.deepEqual(samples,[]);
 engine.flush();
 assert.deepEqual(samples,[[999,1000,true,false]]);
 queue.push(45,67,false,true);
 queue.push(46,68,true,true);
 engine.flush();
 assert.deepEqual(samples,[[999,1000,true,false],[46,68,true,true]]);
});
test('close, cancellation and real placement can discard a pending preview, including frame id zero',()=>{
 const engine=frames(),samples=[];
 const queue=createBuildHoverQueue(engine.request,engine.cancel,(...sample)=>samples.push(sample));
 queue.push(500,300,false,false);queue.clear();queue.clear();engine.flush();
 assert.equal(engine.count(),0);
 assert.deepEqual(samples,[]);
 queue.push(100,90,true,false);engine.flush();
 assert.deepEqual(samples,[[100,90,true,false]]);
});
