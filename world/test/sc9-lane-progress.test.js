import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { buildChesterRuralApproach } from '../src/world/game/chester-sc9-rural.js';
import { sc9LanePoints } from '../src/world/life/chester-sc9-route.js';
import { crossedLaneJoin, laneOffset } from '../scripts/lib/road-lane-progress.mjs';

test('SC-9 segment 14 hands off a paved keyboard position to the outgoing lane', () => {
  const [incoming, join, outgoing] = sc9LanePoints(-2.45).slice(-3).map(({x,z}) => [x,z]);
  const state = {x:1349.6,z:11.59}; // hosted keyboard failure
  assert.ok(laneOffset(incoming,join,state) > 3.5);
  assert.ok(crossedLaneJoin(incoming,join,outgoing,state));
  assert.ok(laneOffset(join,outgoing,state) < 3.5);
  const {root} = buildChesterRuralApproach(new MeshBasicMaterial());
  root.updateMatrixWorld(true);
  const asphalt = root.getObjectByName('sc9-rural-asphalt');
  const isPaved = ({x,z}) => new Raycaster(new Vector3(x,2,z),new Vector3(0,-1,0),0,3)
    .intersectObject(asphalt).length > 0;
  assert.ok(isPaved(state), 'the reported failure was still over the asphalt mesh');
  assert.equal(crossedLaneJoin(incoming,join,outgoing,{x:incoming[0],z:incoming[1]}),false);
  const grass = {x:1354,z:19};
  assert.ok(crossedLaneJoin(incoming,join,outgoing,grass));
  assert.ok(laneOffset(join,outgoing,grass) > 3.5);
  assert.equal(isPaved(grass), false);
});
