import test from 'node:test';
import assert from 'node:assert/strict';
import { boundedCreatorPreview } from '../src/world/ui/creation-preview-budget.js';

function frameTimers(){
  let cb;
  return {setTimeout(next){cb=next;return 1;},clearTimeout(){cb=null;},fire(){cb?.();},get active(){return Boolean(cb);}};
}
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}

test('ready figure clears its timer, while rejected requests cannot block the wizard',async()=>{
  const timers=frameTimers(), asset=deferred();
  const ticket=boundedCreatorPreview(()=>asset.promise,100,undefined,timers);
  await Promise.resolve();
  asset.resolve('figure');
  assert.deepEqual(await ticket.promise,{status:'ready',value:'figure'});
  assert.equal(timers.active,false);
  const rejected=boundedCreatorPreview(()=>Promise.reject(Error('offline')),100,undefined,timers);
  assert.equal((await rejected.promise).status,'unavailable');
});

test('budget expiry is final and a late figure is disposed',async()=>{
  const timers=frameTimers(), asset=deferred(), disposed=[];
  const ticket=boundedCreatorPreview(()=>asset.promise,100,v=>disposed.push(v),timers);
  await Promise.resolve();
  timers.fire();
  assert.equal((await ticket.promise).status,'timeout');
  asset.resolve('late model');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(disposed,['late model']);
});

test('leaving before the scheduled work prevents the loader from starting',async()=>{
  const timers=frameTimers();
  let started=0;
  const ticket=boundedCreatorPreview(()=>++started,100,undefined,timers);
  ticket.cancel();
  assert.equal((await ticket.promise).status,'cancelled');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(started,0);
  assert.equal(timers.active,false);
});
