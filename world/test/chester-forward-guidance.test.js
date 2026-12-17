import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { createGuidance, DESTINATIONS, gateForScene, milestonesForScene } from '../src/world/geo/guidance.js';

const scene=buildCorridor({settings:{detail:'low'}});
const guideFor=destination=>createGuidance({sceneId:'scene-corridor',map:scene.map,destination:DESTINATIONS[destination],
  gate:gateForScene('scene-corridor',{destination}),milestones:milestonesForScene('scene-corridor',scene)});
const home=guideFor('chester');
const inbound=gateForScene('scene-corridor',{destination:'chester'});
const mouth=scene.map.homewardExit.ramps.find(r=>r.from.z===scene.map.homewardExit.rampMouthZ);
test('marks the real leftward Exit 78 connector before the player steers, including beyond the physical sign',()=>{
  for(const z of [248,171,138,130]){
    const r=home.updateAt(25.4,z,Math.PI);
    assert.match(r.instruction,/Exit 78.*ramp bends left/);
    assert.ok(r.ok&&!r.offRoute&&!r.arrived);
    assert.equal(r.remaining,z-inbound.at);
    const line=home.routePoints();
    assert.ok(line.some(p=>p.x===mouth.from.x&&p.z===mouth.from.z));
    assert.ok(line.some(p=>p.x===mouth.to.x&&p.z===mouth.to.z));
    assert.deepEqual(line.at(-1),{x:0,z:12});
  }
});
test('keeps the left branch on actual pavement and the separate miss/recovery guard',()=>{
  const r=home.updateAt(19,111,3.45);
  assert.doesNotMatch(r.instruction,/Missed|Off route/);
  assert.deepEqual(home.routePoints().at(-1),{x:0,z:12});
  assert.match(home.updateAt(29.4,117,Math.PI).instruction,/Missed Exit 78/);
  assert.deepEqual(home.routePoints(),[]);
  assert.equal(home.crossedGate(29.4,11.9),null);
  assert.match(home.updateAt(25.4,138,Math.PI).instruction,/ramp bends left/);
  assert.deepEqual(home.crossedGate(0,11.9),{scene:'scene-neighborhood',label:'Chester'});
});
test('does not replace northbound or unrelated distant guidance',()=>{
  const out=guideFor('charlotte');const n=out.updateAt(6.6,170,0);
  assert.doesNotMatch(n.instruction,/ramp bends left/);
  assert.ok(out.routePoints().every(p=>p.x===7||p.x===6.6));
  assert.doesNotMatch(guideFor('chester').updateAt(25,400,Math.PI).instruction,/ramp bends left/);
});
test.after(()=>scene.geoPlaces.forEach(g=>g.dispose()));
