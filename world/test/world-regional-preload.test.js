import test from 'node:test';
import assert from 'node:assert/strict';
import { nextRegionalPreload, createRegionalPreloader } from '../src/world/geo/regional-preload.js';
import { TOWN_EXIT } from '../src/world/life/neighborhood.js';
import { gateForScene } from '../src/world/geo/guidance.js';
import { loadGeoPlace } from '../src/world/geo/dataset.js';

const east = { x: 12, z: 24, heading: Math.PI / 2, speed: 12 };
const west = { x: 0, z: 24, heading: -Math.PI / 2, speed: 12 };

test('predicts the physical road ahead, not the nearest road behind or across town', () => {
  assert.equal(nextRegionalPreload('scene-apartments', east), 'charlotte');
  assert.equal(nextRegionalPreload('scene-apartments', west), 'i77');
  assert.equal(nextRegionalPreload('scene-apartments', { ...east, z: 0 }), null);
  assert.equal(nextRegionalPreload('scene-apartments', { ...east, speed: -6 }), null);
  const returnGate=gateForScene('scene-corridor',{destination:'chester'});
  const chesterApproach={x:0,z:returnGate.at+52,heading:Math.PI,speed:21};
  assert.equal(nextRegionalPreload('scene-corridor',chesterApproach,{destination:'chester'}),'chester');
  assert.equal(nextRegionalPreload('scene-corridor',{...chesterApproach,heading:0},{destination:'chester'}),null);
  // The old town edge is no longer the interchange: don't preload from Main
  // Street by the Fiber props, only from the actual eastbound handoff mouth.
  const exit={x:TOWN_EXIT.triggerX-42,z:TOWN_EXIT.from.z-2.45,heading:Math.PI/2,speed:21};
  assert.equal(nextRegionalPreload('scene-neighborhood',exit),'i77');
  assert.equal(nextRegionalPreload('scene-neighborhood',{...exit,x:TOWN_EXIT.from.x}),null);
  assert.equal(nextRegionalPreload('scene-neighborhood',{...exit,z:exit.z+16}),null);
  assert.equal(nextRegionalPreload('scene-corridor', { x: 4, z: 862, heading: 0, speed: 21 }), '721-east');
});

test('coalesces work, honors data saver and retries without blocking the road', async () => {
  let elapsed = 0, saver = true, calls = [];
  const preloader = createRegionalPreloader({
    now: () => elapsed, connection: () => ({ saveData:saver }),
    load: async slug => { calls.push(slug); if (calls.length === 1) throw Error('temporary'); },
  });
  assert.equal(preloader.update('scene-apartments', east), null);
  saver = false;
  const first = preloader.update('scene-apartments', east);
  assert.equal(preloader.update('scene-apartments', west), null);
  assert.equal(await first, null);
  assert.equal(preloader.update('scene-apartments', east), null);
  elapsed = 5001;
  assert.equal(await preloader.update('scene-apartments', east), 'charlotte');
  assert.equal(preloader.update('scene-apartments', east), null);
  preloader.destroy();
  assert.equal(preloader.update('scene-apartments', west), null);
  assert.deepEqual(calls,['charlotte','charlotte']);
});

test('failed speculative fetch does not poison the actual destination cache', async () => {
  const base = 'test-prefetch/';
  await assert.rejects(loadGeoPlace('chester',{base, fetchImpl:async()=>({ok:false,status:503})}),/503/);
  const dataset = { schema:2, provenance:{ source:'test',license:'ODbL 1.0' }, roads:[], buildings:[],
    terrain:{ size:2, grid:[0,0,0,0] } };
  const arrived = await loadGeoPlace('chester',{base,fetchImpl:async()=>({ok:true,json:async()=>dataset})});
  assert.equal(arrived,dataset);
});
