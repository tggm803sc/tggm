import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { material } from './meshes.js';

/** Local +Z is forward. Rendering only: the corridor still owns all colliders. */
export function createCorridorTrafficCar(color, truck = false) {
  const group = new THREE.Group();
  const buckets = new Map();
  const paint = material(color, { roughness: .42, metalness: .34 });
  const rubber = material('#222529', { roughness: .92 });
  const rims = material('#747d82', { roughness: .44, metalness: .6 });
  const glass = material('#243846', { roughness: .22, metalness: .25 });
  const head = material('#f5ead1', { emissive: '#f4d494', emissiveIntensity: .55 });
  const stop = material('#a41e23', { emissive: '#dd281d', emissiveIntensity: .42 });
  const cargo = material('#c4c9cd', { roughness: .68 });
  function add(key, mat, geo, x, y, z) {
    geo.translate(x, y, z);
    // A consistent indexed vertex format lets the whole material batch render
    // once, including the four tires and both lamps at each end.
    if (!buckets.has(key)) buckets.set(key, { mat, parts: [] });
    buckets.get(key).parts.push(geo);
  }
  const box = (key, mat, w, h, d, x, y, z) =>
    add(key, mat, new THREE.BoxGeometry(w, h, d), x, y, z);
  const width = truck ? 2.48 : 1.83;
  const length = truck ? 6.6 : 4.24;
  box('paint', paint, width * .89, .46, length, 0, .56, 0);
  box('paint', paint, width, .29, length - .39, 0, .52, 0);
  const cabin = new THREE.BoxGeometry(truck ? 2.22 : 1.58, truck ? 1.12 : .56, truck ? 1.52 : 2.12);
  const positions = cabin.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    if (positions.getY(i) > 0) {
      positions.setX(i, positions.getX(i) * .82);
      positions.setZ(i, positions.getZ(i) * (truck ? .8 : .61) - .075);
    }
  }
  cabin.computeVertexNormals();
  add('glass', glass, cabin, 0, truck ? 1.32 : 1.04, truck ? 2.33 : -.15);
  box('paint', paint, truck ? 1.78 : 1.27, .075, truck ? 1.18 : 1.3,
    0, truck ? 1.9 : 1.34, truck ? 2.25 : -.225);
  if (truck) box('cargo', cargo, 2.38, 1.94, 4.3, 0, 1.68, -1.08);
  const radius = truck ? .43 : .32;
  for (const side of [-1, 1]) {
    for (const axle of truck ? [-2.15, 2.13] : [-1.35, 1.35]) {
      const wheel = new THREE.CylinderGeometry(radius, radius, truck ? .33 : .25, 10);
      wheel.rotateZ(Math.PI / 2);
      wheel.computeBoundingBox();
      const wheelY = -wheel.boundingBox.min.y;
      add('tires', rubber, wheel, side * (width / 2 - .16), wheelY, axle);
      const rim = new THREE.CylinderGeometry(radius * .58, radius * .58, .025, 10);
      rim.rotateZ(Math.PI / 2);
      add('rims', rims, rim, side * (width / 2 - .025), wheelY, axle);
    }
    box('headlights', head, .35, .105, .052, side * width * .32, .61, length / 2 - .012);
    box('taillights', stop, .35, .105, .052, side * width * .32, .60, -length / 2 + .012);
  }
  box('tires', rubber, width * .44, .16, .06, 0, .45, length / 2 - .008);
  for (const [key, { mat, parts }] of buckets) {
    const geo = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'i77-traffic-' + key;
    group.add(mesh);
  }
  return group;
}
