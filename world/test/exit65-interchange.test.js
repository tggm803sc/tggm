import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3, Vector3, Raycaster} from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { EXIT65_BRIDGE_Z, EXIT65_HANDOFF_Z, EXIT65_LANES, EXIT65_SIGN_Z, exit65PreviewPosition } from '../src/world/game/exit65-interchange.js';
import { SC9_EXIT_X, SC9_Z } from '../src/world/life/chester-sc9-route.js';
import { ROAD_LINKS } from '../src/world/world-road-links.js';

const opt={settings:{mobile:true,detail:'low'}};
test('Exit 65 is visible from SC-9 in the exact world frame used at handoff',()=>{
  const gate=ROAD_LINKS.find(link=>link.id==='chester-i77');
  const town=buildNeighbourhood(opt);
  const overlay=town.root.getObjectByName('chester-exit65-visible-interchange');
  assert.equal(EXIT65_HANDOFF_Z,gate.spawn.z);
  assert.deepEqual(exit65PreviewPosition(gate.spawn.x,gate.spawn.z),{x:SC9_EXIT_X,z:SC9_Z-2.6});
  town.root.updateMatrixWorld(true);
  const bridge=overlay.getObjectByName('exit65-overpass');
  const sign=overlay.getObjectByName('i77-exit-65-north-gantry');
  assert.equal(sign.userData.tggSignText,'I-77 NORTH · EXIT 65 — CHESTER\nROCK HILL 18 MI · CHARLOTTE 42 MI ↑');
  assert.ok(new Box3().setFromObject(bridge).getCenter(new Vector3()).x>sign.getWorldPosition(new Vector3()).x);
  for(const [i,name] of ['exit65-preview-northbound','exit65-preview-southbound'].entries()){
    const road=overlay.getObjectByName(name);
    for(const lane of EXIT65_LANES[i]){
      const {x,z}=exit65PreviewPosition(lane,155);
      assert.ok(new Raycaster(new Vector3(x,2,z),new Vector3(0,-1,0),0,3).intersectObject(road).length,'preview lane is paved');
    }
  }
  const detailed=new Box3().setFromObject(overlay);
  assert.ok(detailed.max.x<SC9_EXIT_X+280,'static batched interchange detail stays in the handoff frame');
  assert.ok(detailed.max.z<SC9_Z+80,'batched guardrails and terrain stay within the preview margins');
  const traffic=overlay.children.filter(n=>n.name.startsWith('i77-traffic-'));
  const before=traffic.map(n=>n.position.z);
  town.update(.25,{vehicle:{x:SC9_EXIT_X-22}});
  const after=traffic.map(n=>n.position.z);
  assert.ok(after.some((z,i)=>z>before[i])&&after.some((z,i)=>z<before[i]));
});
test('drivable ramp under the overpass joins northbound without blocking the return crossing',()=>{
  const road=buildCorridor(opt);
  const ramp=road.root.getObjectByName('exit65-swept-northbound-merge');
  road.root.updateMatrixWorld(true);
  assert.ok(ramp);
  for(const z of [78,86,92,102,110,119]){
    assert.ok(new Raycaster(new Vector3(2.6,2,z),new Vector3(0,-1,0),0,3).intersectObject(ramp).length);
  }
  assert.ok(road.grounds.some(x=>x.tag==='exit65-swept-ramp'&&x.minX<=-6),'widened paved ground is present');
  assert.ok(road.colliders.filter(c=>c.tag==='exit65-overpass-pier').every(c=>c.maxX<0||c.minX>31.6));
  assert.ok(!road.colliders.some(c=>c.tag==='median-guardrail'&&c.minZ<EXIT65_BRIDGE_Z&&c.maxZ>EXIT65_SIGN_Z));
  for(const direction of [-1,1])assert.ok(road.traffic.some(v=>v.direction===direction&&v.mesh.name==='i77-traffic-semi'));
  for(const v of road.traffic)assert.ok(EXIT65_LANES[v.direction===1?0:1].includes(v.x));
});
