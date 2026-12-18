import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Matrix4, Vector3 } from 'three';
import { mountCrewConvoy } from '../src/world/game/crew-convoy-scene.js';
import { beginCrewConvoy, CREW_CONVOY_SCENE, stepCrewConvoy } from '../src/world/story/crew-convoy.js';

const frame = (x, z) => ({ sceneId: CREW_CONVOY_SCENE, mode: 'vehicle', dt: .1, speed: 8, position: { x, z } });
function position(mesh, index) {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  return new Vector3().setFromMatrixPosition(matrix);
}

test('crew silhouettes and checkpoint markers stay in a low-cost local scene group and move with the run', () => {
  assert.equal(mountCrewConvoy(null), null);
  const root = new Group();
  const mount = mountCrewConvoy(root, { mobile: true });
  assert.equal(root.children[0], mount.group);
  const [bodies, tires, lights] = mount.group.children;
  assert.equal(mount.group.children.length, 3);
  assert.equal(tires.geometry.parameters.radialSegments, 8);
  let run = beginCrewConvoy('i77-north');
  run = stepCrewConvoy(run, frame(6.6, 147));
  mount.update(run, { x: 6.6, z: 147 }, .1);
  assert.equal(mount.group.visible, true);
  assert.equal(bodies.count, 14); // two fixed posts + three hull meshes per vehicle
  assert.equal(tires.count, 16);
  assert.equal(lights.count, 20);
  assert.equal(position(bodies, 0).z, 152);
  const tariq = position(bodies, 2);
  assert.ok(tariq.z > 147);
  run = stepCrewConvoy(run, frame(6.6, 153));
  mount.update(run, { x: 6.6, z: 153 }, .1);
  assert.equal(position(bodies, 0).z, 239);
  assert.ok(position(bodies, 2).z > tariq.z);
  mount.update(null, { x: 6.6, z: 153 }, .1);
  assert.equal(mount.group.visible, false);
  mount.dispose();
  mount.dispose();
  assert.equal(root.children.length, 0);
});

test('normal desktop route uses the same three batched drawables with smoother wheels', () => {
  const root = new Group();
  const mount = mountCrewConvoy(root);
  assert.equal(mount.group.children.length, 3);
  assert.equal(mount.group.children[1].geometry.parameters.radialSegments, 12);
  mount.dispose();
});
