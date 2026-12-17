import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CONVOY_MISSIONS, CONVOY_ROUTES, batchBConvoyGate, completeBatchBConvoy,
  readBatchBConvoy, startBatchBConvoy, stepBatchBConvoy,
} from '../src/world/batch-b-convoy.js';

const seed = () => ({ profile:{id:'test',cash:500}, world:{
  entry:{stage:'family-home'}, garage:{vehicles:[{id:'family-sedan'}]}, position:{x:42,z:17},
} });
const route = (run, id) => stepBatchBConvoy(run,{kind:'route',id});
const move = (run,lane,pace) => stepBatchBConvoy(run,{kind:'gate',lane,pace});

function finish(id, routes) {
  let run = startBatchBConvoy(id);
  for (const id of routes) {
    run = route(run,id);
    while (batchBConvoyGate(run)) {
      const gate = batchBConvoyGate(run);
      run = move(run,gate.lane,gate.pace);
    }
  }
  return run;
}

test('two authored missions with independent terminal receipts',()=>{
  const baseline = seed();
  let save = baseline;
  const original = structuredClone(baseline);
  for (const mission of CONVOY_MISSIONS) {
    const result = finish(mission.id, CONVOY_ROUTES.map(({id})=>id).slice(0,mission.chapters));
    assert.equal(result.status,'finished');
    assert.equal(result.integrity,mission.startingIntegrity);
    assert.equal(result.pressure,0);
    const paid = completeBatchBConvoy(save,result,1234);
    assert.equal(paid.ok,true);
    assert.equal(paid.save.profile.cash - save.profile.cash,mission.reward);
    assert.deepEqual(save.world.entry,paid.save.world.entry);
    assert.deepEqual(save.world.position,paid.save.world.position);
    assert.equal(save.world.garage,paid.save.world.garage);
    assert.equal(paid.completion.missionId,mission.id);
    assert.equal(completeBatchBConvoy(paid.save,result).ok,false);
    save = paid.save;
  }
  assert.deepEqual(baseline,original);
  assert.equal(save.profile.cash,920);
  const reloaded = JSON.parse(JSON.stringify(save));
  assert.deepEqual(Object.keys(readBatchBConvoy(reloaded).completed),['master-tape','paparazzi']);
  assert.deepEqual(readBatchBConvoy(seed()),{completed:{}});
});

test('lose by camera pressure when repeatedly misreading the route; nothing can be filed',()=>{
  const mission = startBatchBConvoy('paparazzi');
  let run = route(mission,'glass-deck');
  run = move(run,2,'boost');
  assert.equal(run.status,'running');
  assert.equal(run.integrity,2);
  assert.equal(run.pressure,3);
  run = move(run,2,'boost');
  assert.equal(run.status,'failed');
  assert.equal(run.pressure,5);
  assert.equal(run.integrity,1);
  assert.equal(move(run,1,'steady'),run);
  assert.equal(route(run,'echo-subway'),run);
  const save = seed();
  const failed = completeBatchBConvoy(save,run);
  assert.equal(failed.save,save);
  assert.equal(failed.ok,false);
  assert.equal(save.profile.cash,500);
});

test('only adjacent integer steering, recognized pace and unused routes are allowed',()=>{
  assert.equal(startBatchBConvoy('__proto__'),null);
  assert.equal(startBatchBConvoy('constructor'),null);
  const start = startBatchBConvoy('master-tape');
  assert.equal(route(start,'__proto__'),start);
  assert.equal(move(start,1,'steady'),start);
  let run = route(start,'glass-deck');
  assert.equal(route(run,'neon-spine'),run);
  assert.equal(move(run,'1','steady'),run);
  assert.equal(move(run,1,'auto'),run);
  assert.equal(move(run,NaN,'boost'),run);
  run = move(run,1,'steady');
  run = move(run,0,'steady');
  assert.equal(move(run,2,'boost'),run);
  run = move(run,1,'boost');
  assert.equal(run.status,'route');
  assert.equal(route(run,'glass-deck'),run);
});

test('receipt validation refuses fabricated or incomplete results and invalid balances',()=>{
  const good = finish('master-tape',['echo-subway','neon-spine']);
  const bad = good.actions.slice();
  bad[1] = {kind:'gate',lane:-1,pace:'boost'};
  for (const receipt of [null,{...good,actions:bad},{...good,actions:Array(8)},{...good,actions:good.actions.slice(0,-1)},
    {...good,actions:[...good.actions,good.actions[0]]},{missionId:good.missionId,status:'finished',reward:100_000}]) {
    assert.equal(completeBatchBConvoy(seed(),receipt).ok,false);
  }
  const maxed = seed();
  maxed.profile.cash = Number.MAX_SAFE_INTEGER;
  assert.equal(completeBatchBConvoy(maxed,good).ok,false);
  assert.equal(maxed.profile.cash,Number.MAX_SAFE_INTEGER);
  const trusted = completeBatchBConvoy(seed(),{...good, reward:100_000});
  assert.equal(trusted.save.profile.cash,680);
});
