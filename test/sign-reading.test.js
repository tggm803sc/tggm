/**
 * Which way does sign lettering run?
 *
 * A sign is a quad with a tile of an atlas on it. Readable means the image's
 * left edge lands on the viewer's left. This test builds the real boards the
 * city builds (`createSignStudio().board`) and projects their corners through a
 * camera standing where a player would have to stand to see that face, so it
 * fails if a rear face ever goes back to sampling its map reversed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { createSignStudio, buildShopfrontBatch } from '../src/world/game/midtown-art.js';
import { board as streetBoard } from '../src/world/game/street-kit.js';
import { signBoard } from '../src/world/game/meshes.js';

const dom = installDom();
test.after(() => dom.restore());

/**
 * Project the geometry's u=min and u=max vertices from a camera placed on the
 * face's visible side. FrontSide only shows the side its normal points at, so
 * that is the side a player can read.
 */
function readsForward(node, { start = 0, count = null } = {}) {
  const pos = node.geometry.attributes.position;
  const uv = node.geometry.attributes.uv;
  const end = start + (count ?? pos.count);
  const point = (index) => new THREE.Vector3().fromBufferAttribute(pos, index).applyMatrix4(node.matrixWorld);

  // The visible side is the winding's side, so read the triangle from the index
  // buffer rather than assuming the first three vertices are wound that way.
  const index = node.geometry.index;
  let tri = [start, start + 1, start + 2];
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      if (corners.every((corner) => corner >= start && corner < end)) {
        tri = corners;
        break;
      }
    }
  }
  const [p0, p1, p2] = tri.map(point);
  const normal = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p2, p0)).normalize();

  const center = new THREE.Vector3();
  for (let i = start; i < end; i += 1) center.add(point(i));
  center.divideScalar(end - start);

  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
  camera.position.copy(center).addScaledVector(normal, 8);
  camera.up.set(0, 1, 0);
  camera.lookAt(center);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  let left = null;
  let right = null;
  for (let i = start; i < end; i += 1) {
    const u = uv.getX(i);
    const x = point(i).project(camera).x;
    if (!left || u < left.u) left = { u, x };
    if (!right || u > right.u) right = { u, x };
  }
  return { readable: left.x < right.x, leftX: +left.x.toFixed(4), rightX: +right.x.toFixed(4) };
}

test('a sign reads from the front and from its rear face', () => {
  const studio = createSignStudio({ atlases: 1, cols: 2, rows: 4 });
  const pair = studio.board('TEST SIGN', 'REAR FACE', { width: 4, height: 1 });
  assert.equal(pair.children.length, 2, 'a two-sided board is a front and a rear plane');
  const [front, rear] = pair.children;

  assert.equal(front.material.side, THREE.FrontSide, 'the atlas material is single-sided');
  assert.equal(rear.material, front.material, 'both faces share the atlas material, so they batch together');

  const frontUv = front.geometry.attributes.uv;
  const rearUv = rear.geometry.attributes.uv;
  assert.equal(rearUv.count, frontUv.count);
  for (let i = 0; i < frontUv.count; i += 1) {
    assert.equal(rearUv.getX(i), frontUv.getX(i), `rear UV u[${i}] must be the front's, not a second mirror`);
    assert.equal(rearUv.getY(i), frontUv.getY(i), `rear UV v[${i}] must be the front's`);
  }
  assert.ok(rear.geometry.attributes.position.getZ(0) < 0, 'the rear plane sits behind the front');
});

test('rear lettering stays readable at every board rotation', () => {
  const studio = createSignStudio({ atlases: 1, cols: 2, rows: 4 });
  const pair = studio.board('BLADE', 'STUDIO ROW', { width: 2.4, height: 0.8 });
  const [front, rear] = pair.children;
  const host = new THREE.Group();
  host.add(pair);

  // Boards are placed at 0 (facade), ±π/2 (projecting blade) and π (the other
  // frontage of a block). The rear face has to read at all of them.
  for (const rotation of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    host.rotation.y = rotation;
    host.updateMatrixWorld(true);
    assert.ok(readsForward(front).readable, `front reads at ${rotation.toFixed(2)}`);
    assert.ok(readsForward(rear).readable, `rear reads at ${rotation.toFixed(2)}`);
  }
});

test('a board with a solid back gets one face only', () => {
  const studio = createSignStudio({ atlases: 1, cols: 2, rows: 4 });
  const pair = studio.board('EAST END', 'OFFICES · RETAIL · NIGHT', { width: 8, height: 3, back: false });
  assert.equal(pair.children.length, 1, 'roof billboards supply their own metal panel');
  const host = new THREE.Group();
  host.rotation.y = Math.PI;
  host.add(pair);
  host.updateMatrixWorld(true);
  assert.ok(readsForward(pair.children[0]).readable, 'the single face reads after a π turn');
});

test('the street-kit double-sided board reads on both faces', () => {
  const sign = streetBoard('SIGNAL', 'RECORDS · TAPES · LATE', { width: 2.3, height: 0.62, doubleSided: true });
  assert.equal(sign.isMesh, true, 'the board stays a mesh, so call sites keep .position/.rotation/.material');
  assert.equal(sign.material.side, THREE.FrontSide, 'the rear is real geometry, not a DoubleSide material');
  const rear = sign.children.find((child) => child.isMesh);
  assert.ok(rear, 'a double-sided board carries a rear face');
  assert.equal(rear.material, sign.material, 'both faces share the material, so they batch together');
  assert.ok(rear.geometry.attributes.uv.count > 0);
  assert.equal(rear.geometry.attributes.uv.getX(0), sign.geometry.attributes.uv.getX(0), 'rear UVs are the front\'s');

  const host = new THREE.Group();
  host.add(sign);
  // The Studio Row blade is the reason this exists: it is turned π/2 so it reads
  // down the pavement, and its reverse used to show the name reversed.
  for (const rotation of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    host.rotation.y = rotation;
    host.updateMatrixWorld(true);
    assert.ok(readsForward(sign).readable, `street front reads at ${rotation.toFixed(2)}`);
    assert.ok(readsForward(rear).readable, `street rear reads at ${rotation.toFixed(2)}`);
  }
});

test('the legacy signBoard reads on both faces', () => {
  // The Crown, the airport and every interior sign are built by this one.
  const sign = signBoard('THE CROWN', 'MAIN ROOM · TONIGHT', { width: 24, height: 4.6 });
  assert.equal(sign.isMesh, true);
  assert.equal(sign.material.side, THREE.FrontSide);
  const rear = sign.children.find((child) => child.isMesh);
  assert.ok(rear, 'signBoard carries a rear face');
  assert.equal(rear.material, sign.material);
  assert.equal(rear.geometry.attributes.uv.getX(0), sign.geometry.attributes.uv.getX(0), 'rear UVs are the front\'s');

  const host = new THREE.Group();
  host.add(sign);
  for (const rotation of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    host.rotation.y = rotation;
    host.updateMatrixWorld(true);
    assert.ok(readsForward(sign).readable, `signBoard front reads at ${rotation.toFixed(2)}`);
    assert.ok(readsForward(rear).readable, `signBoard rear reads at ${rotation.toFixed(2)}`);
  }
});

test('the shopfront batch reads on both frontages', () => {
  const buildings = [{
    id: 'shop-test',
    x: 10,
    z: -4,
    w: 12,
    d: 8,
    height: 14,
    style: 'brick',
    storefront: { units: [] },
  }];
  const { mesh, texture } = buildShopfrontBatch(buildings);
  assert.ok(mesh, 'the batch builds a mesh');
  assert.ok(texture, 'the batch owns its atlas');
  mesh.updateMatrixWorld(true);

  // Two quads, four vertices each: the south (front) frontage and the north
  // (rear) one. Each is projected from the side its winding faces.
  const count = mesh.geometry.attributes.position.count;
  assert.equal(count, 8, 'one frontage plane and one rear plane');
  for (let start = 0; start < count; start += 4) {
    const result = readsForward(mesh, { start, count: 4 });
    assert.ok(result.readable, `shopfront quad at vertex ${start} reads forward (left ${result.leftX} < right ${result.rightX})`);
  }
});
