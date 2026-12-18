/**
 * 721 East Apartments, in 3D.
 *
 * A real slice of the building: the lobby and leasing office, the second-floor
 * hallway, unit 2B (bedroom, kitchen, bathroom, recording corner), the laundry
 * room, the courtyard, the parking lot and a rooftop terrace up a real staircase.
 * The leasing office, the unit and the roof are anchors the session turns into
 * prompts; the neighbours stand where their flats are.
 *
 * The staircase is 12 steps of 0.30 m, which is inside the foot solver's 0.32 m
 * step height, so the roof is reachable by walking rather than by a teleport.
 */
import * as THREE from 'three';
import { box, material, signTexture } from './meshes.js';
import { roofVolume } from './weather-exclusion.js';
import { BUILDING, UNITS, NEIGHBORS, UNIT_2B_DETAIL_ANCHORS } from '../life/apartments.js';
import { FIRST_NIGHT_CLOSE_ANCHOR } from '../life/apartment-first-night.js';
import { attachRealPlace } from '../geo/district.js';
import { buildPassageDoor } from './door-system.js';
import { pbrMaterial } from '../reality/pbr-materials.js';
import { markNextgenMaterial } from '../reality/nextgen-materials.js';
import { batchStaticScene } from './static-batch.js';
import { fitLaundryRoom } from './apartment-laundry-scene.js';
import { buildComplexEdge } from './apartment-edge.js';
import { buildApartmentFloors } from './apartment-floors.js';
import { buildApartmentUnits } from './apartment-units.js';
import { APARTMENT_2B_SWITCHES, APARTMENT_2B_WARDROBE, buildHomePhysicalControls, buildSlidingHomeWardrobe, markHomeCircuit } from './home-physical-controls.js';

const CEILING = 2.7;
const DECK = 3.37;
// 16 rises of 0.23 m land exactly on the 3.68 m roof deck.
const STEP_RISE = 0.23;
const STAIR_START_Z = -8.3;
const STAIR_TREAD = 0.36;

function repeatedBoxes(width, height, depth, finish, positions, name) {
  const instances = new THREE.InstancedMesh(new THREE.BoxGeometry(width, height, depth), finish, positions.length);
  const transform = new THREE.Matrix4();
  positions.forEach(([x, y, z], index) => instances.setMatrixAt(index, transform.makeTranslation(x, y, z)));
  instances.name = name;
  instances.receiveShadow = true;
  instances.computeBoundingSphere();
  return instances;
}

function floor(root, { x, z, w, d, color = '#4a3f37', y = 0, name = null, finish = 'concrete', roughness = 0.94 }) {
  const surface = pbrMaterial(finish, { color: new THREE.Color(color), roughness });
  if (name === 'unit-2b') markNextgenMaterial(surface, 'oak-planks');
  if (name === 'lobby') markNextgenMaterial(surface, 'marble-slabs');
  const mesh = box(w, 0.08, d, surface, [x, y, z]);
  if (name) mesh.name = name;
  if(name==='unit-2b')Object.assign(mesh.userData,{buildSurface:'floor',keep:true});
  root.add(mesh);
  return mesh;
}

function wall(root, colliders, x1, z1, x2, z2, color = '#c9bda8', height = CEILING) {
  const length = Math.hypot(x2 - x1, z2 - z1);
  if (length < 0.05) return;
  const horizontal = Math.abs(z2 - z1) < 0.01;
  const thickness = 0.24;
  const mesh = box(
    horizontal ? length : thickness,
    height,
    horizontal ? thickness : length,
    pbrMaterial('plaster', { color: new THREE.Color(color) }),
    [(x1 + x2) / 2, height / 2, (z1 + z2) / 2],
  );
  root.add(mesh);
  if(Math.min(x1,x2)>=6&&Math.max(x1,x2)<=18&&Math.min(z1,z2)>=-4&&Math.max(z1,z2)<=8)Object.assign(mesh.userData,{buildSurface:'wall',keep:true});
  colliders.push({
    minX: Math.min(x1, x2) - (horizontal ? 0 : thickness / 2),
    maxX: Math.max(x1, x2) + (horizontal ? 0 : thickness / 2),
    minZ: Math.min(z1, z2) - (horizontal ? thickness / 2 : 0),
    maxZ: Math.max(z1, z2) + (horizontal ? thickness / 2 : 0),
    tag: 'wall',
    maxY: height,
  });
}

function solid(root, colliders, { x, z, w, d, h = 1, color = '#41352c', y = 0, tag = 'prop' }) {
  root.add(box(w, h, d, pbrMaterial('concrete-rough', { color: new THREE.Color(color), roughness: 0.85 }), [x, y + h / 2, z]));
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y, top: y + h, tag, maxY: y + h });
}

function ceilingLamp(root, x, z, color = '#ffe2b8', active = true, circuit=null) {
  root.add(markHomeCircuit(box(0.5, 0.1, 0.5, pbrMaterial('warmShade'), [x, CEILING - 0.16, z]),circuit));
  if (!active) return;
  // Six, not twelve: five rooms share the exposure and a mobile profile only
  // carries two dynamic lights, so a hotter bulb blows the walls out.
  const light = new THREE.PointLight(color, 4.2, 8, 2);
  light.position.set(x, CEILING - 0.5, z);
  root.add(markHomeCircuit(light,circuit));
}

/**
 * A window, not a pane.
 *
 * One grey rectangle on a solid wall read as a blank slab from inside the
 * unit: no head, no sill, nothing behind the glass. This builds the opening
 * the room was missing — a painted outside, the glass, jambs, head, sill and
 * one mullion — and keeps the glass mesh's original name so the scene tests
 * that look for `apartment-kitchen-window` still find it.
 */
function windowPane(root, x, y, z, width = 1.5, height = 1.2, name = null, face = 1) {
  const frame = pbrMaterial('plaster-rough', { color: new THREE.Color('#efe7d8'), roughness: 0.88 });
  const daylight = new THREE.MeshBasicMaterial({ color: '#b9cfdc', toneMapped: false });
  const suffix = name || 'apartment-window';
  // `face` is the side the room is on (+1 = the viewer is at greater z). Every
  // frame part must sit on that side, or a wall on z = 8 shows its window from
  // the back and the opening reads as a dark slab.
  const out = (d) => z + face * d;
  const part = (w, h, d, mat, px, py, pz, tag) => {
    const mesh = box(w, h, d, mat, [px, py, pz]);
    mesh.name = `${suffix}-${tag}`;
    root.add(mesh);
    return mesh;
  };
  part(width + 0.24, 0.12, 0.18, frame, x, y + height / 2 + 0.05, out(0.06), 'head');
  part(width + 0.3, 0.09, 0.22, frame, x, y - height / 2 - 0.04, out(0.07), 'sill');
  part(0.1, height, 0.18, frame, x - width / 2 - 0.05, y, out(0.05), 'jamb-left');
  part(0.1, height, 0.18, frame, x + width / 2 + 0.05, y, out(0.05), 'jamb-right');
  part(0.06, height - 0.1, 0.14, frame, x, y, out(0.04), 'mullion');
  const mesh = box(width, height, 0.05, daylight, [x, y, out(0.01)]);
  if (name) mesh.name = name;
  root.add(mesh);
  return mesh;
}

/**
 * A brick face with window openings, a sill band and a coping.
 *
 * `axis: 'z'` runs the face along x at a fixed z; `axis: 'x'` runs it along z
 * at a fixed x. Windows are placed by `u` on the run. Colliders are tagged
 * `wall`, so a face that lands on an existing interior wall is not a defect.
 */
function brickFace(root, colliders, { axis, at, from, to, height = 4.3, windows = [], glazing = null, name = 'apartment-exterior-wall' }) {
  const brick = markNextgenMaterial(pbrMaterial('brick', { color: new THREE.Color('#8f5a44'), roughness: 0.94 }), 'brick-facade');
  const cap = pbrMaterial('concrete', { color: new THREE.Color('#c6bfb2'), roughness: 0.9 });
  const thickness = 0.28;
  const length = to - from;
  const centre = (from + to) / 2;
  const face = axis === 'z'
    ? box(length, height, thickness, brick, [centre, height / 2, at])
    : box(thickness, height, length, brick, [at, height / 2, centre]);
  face.name = name;
  root.add(face);
  colliders.push(axis === 'z'
    ? { minX: from, maxX: to, minZ: at - thickness / 2, maxZ: at + thickness / 2, tag: 'wall', maxY: height }
    : { minX: at - thickness / 2, maxX: at + thickness / 2, minZ: from, maxZ: to, tag: 'wall', maxY: height });
  const cope = axis === 'z'
    ? box(length + 0.1, 0.14, thickness + 0.16, cap, [centre, height + 0.07, at])
    : box(thickness + 0.16, 0.14, length + 0.1, cap, [at, height + 0.07, centre]);
  cope.name = `${name}-coping`;
  root.add(cope);
  for (const win of windows) {
    glazing?.push({
      x: axis === 'z' ? win.u : at + 0.16,
      y: win.y ?? 1.7,
      z: axis === 'z' ? at + 0.16 : win.u,
      ry: axis === 'z' ? 0 : Math.PI / 2,
      w: win.w ?? 1.2,
      h: win.h ?? 1.1,
    });
  }
}

/**
 * All the facade windows in three instanced draws, not three meshes each.
 *
 * The phone profile only carries a small draw-call budget; sixteen openings as
 * loose boxes would cost forty-eight calls on their own.
 */
function buildGlazing(root, windows) {
  if (!windows.length) return;
  const glass = pbrMaterial('glass-tinted', { color: new THREE.Color('#243139'), metalness: 0.42, roughness: 0.24 });
  const surround = pbrMaterial('plaster-rough', { color: new THREE.Color('#e7dfd0'), roughness: 0.9 });
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const place = (geometry, finish, sizeOf, name) => {
    const mesh = new THREE.InstancedMesh(geometry, finish, windows.length);
    mesh.name = name;
    windows.forEach((win, index) => {
      const [sw, sh, sd] = sizeOf(win);
      quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), win.ry);
      matrix.compose(new THREE.Vector3(win.x, win.y, win.z), quaternion, new THREE.Vector3(sw, sh, sd));
      mesh.setMatrixAt(index, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
    return mesh;
  };
  place(new THREE.BoxGeometry(1, 1, 0.06), glass, (w) => [w.w + 0.14, w.h + 0.14, 1], 'apartment-exterior-glazing');
  place(new THREE.BoxGeometry(1, 1, 0.1), surround, (w) => [w.w + 0.26, 0.09, 1], 'apartment-exterior-lintels');
  place(new THREE.BoxGeometry(1, 1, 0.16), surround, (w) => [w.w + 0.3, 0.08, 1], 'apartment-exterior-sills');
}

/**
 * The outside of the building: brick, windows, the front entrance, courtyard
 * edge and parking-lot service strip.
 *
 * The interior walls are 2.7 m plaster boxes with a flat roof; nothing about
 * them said "1962 brick walk-up" from the parking lot or the street, and the
 * bare south wall filled the camera at the apartment spawn. These faces wrap
 * the existing footprint without moving a single room or collider inside it.
 */
function exteriorEnvironment(root, colliders) {
  const glazing = [];
  const brick = markNextgenMaterial(pbrMaterial('brick', { color: new THREE.Color('#8f5a44'), roughness: 0.94 }), 'brick-facade');
  const cap = pbrMaterial('concrete', { color: new THREE.Color('#c6bfb2'), roughness: 0.9 });
  const trim = pbrMaterial('plaster-rough', { color: new THREE.Color('#e7dfd0'), roughness: 0.9 });
  const metal = pbrMaterial('steel-dark', { color: new THREE.Color('#4b5359'), metalness: 0.65, roughness: 0.42 });
  const lamp = new THREE.MeshStandardMaterial({ color: '#ffe6bb', emissive: '#ffc477', emissiveIntensity: 1.25, roughness: 0.6 });
  const hedge = pbrMaterial('grass', { color: new THREE.Color('#3f5a3a'), roughness: 1 });
  const add = (name, w, h, d, mat, x, y, z) => {
    const mesh = box(w, h, d, mat, [x, y, z]);
    mesh.name = name;
    root.add(mesh);
    return mesh;
  };

  // Street elevation: unit 2B above the laundry and its two window storeys.
  brickFace(root, colliders, {
    axis: 'z', at: 8.44, from: 10.2, to: 26.2, height: 4.6, glazing,
    name: 'apartment-exterior-south',
    windows: [
      { u: 12.6, y: 1.7 }, { u: 16.2, y: 1.7 }, { u: 20.0, y: 1.7 }, { u: 23.8, y: 1.7 },
      { u: 14.4, y: 3.35, w: 1.1, h: 1.0 }, { u: 18.2, y: 3.35, w: 1.1, h: 1.0 }, { u: 22.2, y: 3.35, w: 1.1, h: 1.0 },
    ],
  });
  // West face of the lobby, and the north side of the block.
  brickFace(root, colliders, { axis: 'x', at: -18.44, from: -14.1, to: -4.1, height: 3.2, glazing, name: 'apartment-exterior-west', windows: [{ u: -11.6 }, { u: -6.8 }] });
  brickFace(root, colliders, { axis: 'z', at: -14.44, from: -18.4, to: 18.2, height: 3.2, glazing, name: 'apartment-exterior-north', windows: [{ u: -12 }, { u: -4 }, { u: 4 }, { u: 12 }] });
  brickFace(root, colliders, { axis: 'x', at: 26.44, from: -4.1, to: 8.1, height: 4.6, glazing, name: 'apartment-exterior-east', windows: [{ u: -0.6, y: 1.7 }, { u: 4.4, y: 1.7 }, { u: 1.9, y: 3.35, w: 1.1, h: 1.0 }] });
  // Laundry wing, which steps south of the main block.
  brickFace(root, colliders, { axis: 'z', at: 16.44, from: -2.2, to: 10.2, height: 3.0, glazing, name: 'apartment-exterior-laundry-south', windows: [{ u: 1.4, y: 1.9, w: 1.0, h: 0.7 }, { u: 6.4, y: 1.9, w: 1.0, h: 0.7 }] });
  brickFace(root, colliders, { axis: 'x', at: 10.44, from: 8.2, to: 16.2, height: 3.0, glazing, name: 'apartment-exterior-laundry-east', windows: [{ u: 12.2, y: 1.9, w: 0.9, h: 0.6 }] });
  // Lobby front, split around the front-door opening at x -14..-10.
  brickFace(root, colliders, { axis: 'z', at: -4.44, from: -18.4, to: -14.1, height: 3.4, glazing, name: 'apartment-exterior-front-west', windows: [{ u: -16.2, y: 1.8 }] });
  brickFace(root, colliders, { axis: 'z', at: -4.44, from: -9.9, to: -1.9, height: 3.4, glazing, name: 'apartment-exterior-front-east', windows: [{ u: -6.2, y: 1.8 }, { u: -3.4, y: 1.8 }] });
  buildGlazing(root, glazing);

  // Entrance: brick piers, a canopy over the step, the address, and a light.
  for (const x of [-14.6, -9.4]) {
    add('apartment-exterior-pier', 0.62, 2.9, 0.62, brick, x, 1.45, -3.6);
    colliders.push({ minX: x - 0.31, maxX: x + 0.31, minZ: -3.91, maxZ: -3.29, tag: 'wall', maxY: 2.9 });
  }
  add('apartment-exterior-canopy', 6.2, 0.22, 2.4, cap, -12, 2.86, -2.6);
  add('apartment-exterior-canopy-fascia', 6.2, 0.34, 0.12, trim, -12, 3.02, -1.44);
  add('apartment-exterior-step', 4.6, 0.16, 1.4, cap, -12, 0.08, -3.3);
  add('apartment-exterior-lamp-entrance', 0.34, 0.2, 0.2, lamp, -12, 2.62, -2.1);
  add('apartment-exterior-lamp-south', 0.3, 0.18, 0.18, lamp, 16.2, 2.9, 8.62);
  add('apartment-exterior-lamp-west', 0.18, 0.18, 0.3, lamp, -18.62, 2.6, -8.6);
  const address = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.5),
    new THREE.MeshBasicMaterial({ map: typeof document !== 'undefined' ? signTexture('721 EAST', { width: 512, height: 170, background: '#2a2320', color: '#f4e0a7' }) : null, toneMapped: false }));
  address.name = 'apartment-exterior-address';
  address.position.set(-12, 3.42, -1.5);
  root.add(address);

  // Rain goods and service detail: downpipes, AC units, laundry vents.
  for (const [x, z] of [[10.62, 8.6], [25.9, 8.6], [-17.9, -4.2]]) {
    add('apartment-exterior-downpipe', 0.14, 4.4, 0.14, metal, x, 2.2, z);
  }
  for (const [x, z] of [[13.8, 8.62], [19.4, 8.62]]) {
    add('apartment-exterior-ac', 0.9, 0.6, 0.5, metal, x, 3.6, z);
  }
  for (const z of [10.2, 14.2]) {
    add('apartment-exterior-laundry-vent', 0.14, 0.5, 0.8, metal, 10.6, 2.4, z);
  }

  // Courtyard edge: a low brick wall and hedge, west of the walk to the lot.
  add('apartment-exterior-courtyard-wall', 0.3, 1.05, 12, brick, -16.4, 0.52, 10);
  colliders.push({ minX: -16.55, maxX: -16.25, minZ: 4, maxZ: 16, tag: 'wall', maxY: 1.05 });
  for (const z of [6, 9.5, 13, 15]) {
    add('apartment-exterior-hedge', 2.6, 0.9, 1.1, hedge, -14.6, 0.45, z);
  }

  // Parking-lot service strip: two dumpsters, a bike rack, a light.
  for (const [x, z, name] of [[20.4, 19.6, 'a'], [23.4, 19.6, 'b']]) {
    add(`apartment-exterior-dumpster-${name}`, 2.2, 1.35, 1.5, metal, x, 0.68, z);
    add(`apartment-exterior-dumpster-lid-${name}`, 2.3, 0.12, 1.6, pbrMaterial('asphalt-faded'), x, 1.41, z);
    colliders.push({ minX: x - 1.1, maxX: x + 1.1, minZ: z - 0.75, maxZ: z + 0.75, tag: 'prop', maxY: 1.5 });
  }
  // Open U-shaped rails instead of two opaque strips that looked like a
  // road barricade. Repeated steel tubing lands on the same service pad,
  // within the existing whole-rack walk/drive guard.
  const rackRail = new THREE.CurvePath();
  const point = (x, y) => new THREE.Vector3(x, y, 0);
  rackRail.add(new THREE.LineCurve3(point(-0.36, .056), point(-0.36, .60)));
  rackRail.add(new THREE.QuadraticBezierCurve3(point(-0.36, .60), point(-0.36, .82), point(-0.17, .82)));
  rackRail.add(new THREE.LineCurve3(point(-0.17, .82), point(0.17, .82)));
  rackRail.add(new THREE.QuadraticBezierCurve3(point(0.17, .82), point(0.36, .82), point(0.36, .60)));
  rackRail.add(new THREE.LineCurve3(point(0.36, .60), point(0.36, .056)));
  const rails = new THREE.InstancedMesh(new THREE.TubeGeometry(rackRail, 18, .038, 6, false), metal, 4);
  rails.name = 'apartment-exterior-bike-rack';
  const rackZ = [18.13, 19.12, 20.11, 21.10];
  const rackMatrix = new THREE.Matrix4();
  rackZ.forEach((z, i) => rails.setMatrixAt(i, rackMatrix.makeTranslation(-16.8, 0, z)));
  rails.computeBoundingSphere();
  root.add(rails);
  for (const z of rackZ) {
    for (const x of [-17.16, -16.44]) {
      add('apartment-exterior-bike-rack-foot', .16, .027, .14, cap, x, .0425, z);
    }
  }
  colliders.push({ minX: -17.35, maxX: -16.25, minZ: 17.5, maxZ: 21.7, tag: 'prop', maxY: 0.95 });
  add('apartment-exterior-lamp-lot', 3.6, 0.14, 0.18, metal, 8, 4.2, 18.4);
  add('apartment-exterior-lamp-lot-head', 0.5, 0.16, 0.4, lamp, 6.4, 4.1, 18.4);
}

function unitInterior(root, colliders) {
  // Unit 2B is a real one-bedroom: kitchen and recording corner on the north
  // side, bedroom/living on the south, bath in the east bay. The old counter at
  // x=4 and the old bath at x=8.2 were outside the unit footprint or in the
  // kitchen aisle; this plan keeps every fixture inside the 6..26 / -4..8 rooms.
  const frame = pbrMaterial('oak-dark', { roughness: 0.86 });
  const oak = pbrMaterial('oak-light', { roughness: 0.82 });
  const stone = pbrMaterial('tile-matte', { roughness: 0.58 });
  const steel = pbrMaterial('steel-brushed', { metalness: 0.72, roughness: 0.3 });
  const linen = pbrMaterial('linen', { roughness: 0.96 });
  const duvet = pbrMaterial('duvet', { roughness: 0.98 });
  const fabric = pbrMaterial('fabric', { roughness: 1 });
  const tile = pbrMaterial('tile-gloss', { roughness: 0.7 });
  const porcelain = pbrMaterial('porcelain', { roughness: 0.36 });
  const glass = pbrMaterial('glass', { transparent: true, opacity: 0.42 });
  const leaf = pbrMaterial('grass', { roughness: 0.95 });
  const terracotta = pbrMaterial('terracotta', { roughness: 0.9 });
  const warmShade = pbrMaterial('warmShade', { roughness: 0.6 });
  const ink = material('#182128', { roughness: 0.72 });
  const satin = material('#f1e6d4', { roughness: 0.92 });
  const mutedOlive = material('#687068', { roughness: 0.93 });
  const acoustic = material('#394148', { roughness: 1 });
  const warmEdge = material('#b08c63', { roughness: 0.78 });
  const detail = (name, w, h, d, mat, x, y, z, ry = 0) => {
    const mesh = box(w, h, d, mat, [x, y, z]);
    mesh.name = name;
    mesh.rotation.y = ry;
    root.add(mesh);
    return mesh;
  };
  const plant = (name, x, z, scale = 1) => {
    detail(`${name}-pot`, 0.34 * scale, 0.36 * scale, 0.34 * scale, terracotta, x, 0.18 * scale, z);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * scale, 0.05 * scale, 0.55 * scale, 8), leaf);
    stem.position.set(x, 0.56 * scale, z);
    stem.name = `${name}-stem`;
    root.add(stem);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.34 * scale, 10, 7), leaf);
    crown.position.set(x, 0.92 * scale, z);
    crown.scale.set(1.0, 0.78, 0.9);
    crown.name = `${name}-leaf`;
    root.add(crown);
  };

  // --- Bedroom: the bed is the anchor, so its collider and centre stay put. --
  // Retain the usable bed footprint; render a grounded frame rather than
  // using the collision proxy as the furniture.
  colliders.push({ minX: 14.4, maxX: 16.4, minZ: 3.6, maxZ: 5.6, y: 0, top: 0.50, tag: 'bed', maxY: 0.50 });
  for (const [dx, dz] of [[-.87,-.85], [-.87,.85], [.87,-.85], [.87,.85]]) {
    detail('apartment-bed-leg-' + dx + '-' + dz, 0.11, 0.18, 0.11, frame, 15.4 + dx, 0.09, 4.6 + dz);
  }
  detail('apartment-bed-base', 2.12, 0.22, 2.12, frame, 15.4, 0.28, 4.6);
  detail('apartment-bed-mattress', 1.96, 0.22, 2.02, satin, 15.4, 0.50, 4.6);
  detail('apartment-bed-sheet', 1.98, 0.025, 2.03, linen, 15.4, 0.616, 4.6);
  const coverGeometry = new THREE.BoxGeometry(1.86, 0.145, 1.64, 12, 1, 8);
  const coverPosition = coverGeometry.attributes.position;
  for (let i = 0; i < coverPosition.count; i++) {
    if (coverPosition.getY(i) < 0) continue;
    const x = coverPosition.getX(i), z = coverPosition.getZ(i);
    const envelope = Math.cos(Math.PI * x / 1.86) * Math.cos(Math.PI * z / 1.64);
    coverPosition.setY(i, coverPosition.getY(i) + envelope * (0.038 + 0.012 * Math.cos(15 * x + 4 * z)));
  }
  coverGeometry.computeVertexNormals();
  const cover = new THREE.Mesh(coverGeometry, duvet);
  cover.name = 'apartment-bed-duvet';
  cover.castShadow = true;
  cover.receiveShadow = true;
  cover.position.set(15.4, 0.677, 4.36);
  root.add(cover);
  detail('apartment-bed-throw', 1.82, 0.045, 0.36, fabric, 15.4, 0.773, 3.78);
  detail('apartment-bed-pillow-left', 0.72, 0.16, 0.42, linen, 14.98, 0.69, 5.30);
  detail('apartment-bed-pillow-right', 0.72, 0.16, 0.42, linen, 15.82, 0.69, 5.30);
  detail('apartment-bed-headboard', 2.14, 0.92, 0.16, frame, 15.4, 0.92, 5.62);
  detail('apartment-bed-rug', 4.2, 0.018, 2.8, material('#5b3a3a', { roughness: 1 }), 14.8, 0.035, 3.4);
  detail('apartment-dresser', 1.5, 0.9, 0.5, oak, 7.1, 0.45, 7.6);
  detail('apartment-dresser-top', 1.6, 0.06, 0.56, stone, 7.1, 0.93, 7.6);
  for (const dx of [-0.42, 0, 0.42]) detail(`apartment-dresser-drawer-${dx}`, 0.36, 0.2, 0.03, frame, 7.1 + dx, 0.62, 7.34);
  plant('apartment-bedroom-plant', 14.64, 7.27, 0.9);
  detail('apartment-bedroom-art', 1.0, 0.72, 0.04, material('#c8a55a', { roughness: 0.7 }), 17.86, 1.55, 4.4, -Math.PI / 2);
  // Bedside tables and a lamp with a shade that glows without a new light.
  for (const [x, id] of [[14.0, 'left'], [16.8, 'right']]) {
    detail(`apartment-bedside-${id}`, 0.5, 0.52, 0.44, oak, x, 0.26, 5.0);
    detail(`apartment-bedside-top-${id}`, 0.56, 0.05, 0.5, stone, x, 0.54, 5.0);
  }
  detail('apartment-bedside-lamp-base', 0.16, 0.26, 0.16, steel, 14.0, 0.69, 5.0);
  const bedsideShade = detail('apartment-bedside-lamp-shade', 0.3, 0.26, 0.3, warmShade, 14.0, 0.95, 5.0);
  bedsideShade.material = new THREE.MeshStandardMaterial({ color: '#ffe6c2', emissive: '#ffb86b', emissiveIntensity: 0.7, roughness: 0.8 });
  detail('apartment-bedroom-mirror', 0.9, 1.1, 0.04, glass, 17.88, 1.55, 6.1, -Math.PI / 2);

  // --- Living corner: sofa, table, media unit and a warm floor lamp. --------
  solid(root, colliders, { x: 8.6, z: 4.9, w: 2.5, d: 0.9, h: 0.48, color: '#43515b', tag: 'sofa' });
  detail('apartment-sofa-back', 2.5, 0.62, 0.22, fabric, 8.6, 0.76, 5.25);
  detail('apartment-sofa-cushion-left', 0.82, 0.2, 0.72, material('#6f7f88', { roughness: 1 }), 8.02, 0.62, 4.9);
  detail('apartment-sofa-cushion-right', 0.82, 0.2, 0.72, material('#6f7f88', { roughness: 1 }), 9.18, 0.62, 4.9);
  solid(root, colliders, { x: 8.6, z: 3.5, w: 1.25, d: 0.62, h: 0.38, color: '#5a3f2c', tag: 'coffee-table' });
  detail('apartment-coffee-table-top', 1.35, 0.06, 0.7, oak, 8.6, 0.41, 3.5);
  detail('apartment-living-rug', 4.0, 0.018, 3.0, material('#6a4a42', { roughness: 1 }), 8.6, 0.04, 4.2);
  detail('apartment-media-console', 0.49, 0.55, 1.55, frame, 6.40, 0.275, 4.6);
  colliders.push({ minX: 6.155, maxX: 6.645, minZ: 3.825, maxZ: 5.375, tag: 'media-console', maxY: 0.55 });
  // The screen faces the living room. Both feet rest on the console.
  for (const z of [4.16, 5.04]) detail('apartment-television-foot-' + z, 0.24, 0.10, 0.09, ink, 6.40, 0.60, z);
  detail('apartment-television', 0.06, 0.74, 1.32, ink, 6.40, 1.02, 4.6);
  detail('apartment-television-screen', 0.012, 0.66, 1.20, new THREE.MeshBasicMaterial({ color: '#20323c' }), 6.437, 1.02, 4.6);
  // An empty furnishing corner remains usable for every saved layout. Keep
  // finishing beyond z=7.5, mount trim to the south wall and park the lamp
  // beside it, not halfway across the player's seating camera.
  detail('apartment-2b-nook-inset', 3.22, 0.86, 0.028, mutedOlive, 12.12, 0.47, 7.866);
  detail('apartment-2b-nook-cap', 3.25, 0.042, 0.052, warmEdge, 12.12, 0.90, 7.854);
  detail('apartment-2b-nook-skirting', 3.24, 0.088, 0.054, frame, 12.12, 0.084, 7.851);
  detail('apartment-2b-nook-wall-print-frame', 0.51, 0.43, 0.044, frame, 12.05, 1.55, 7.855);
  detail('apartment-2b-nook-wall-print', 0.438, 0.36, 0.013, satin, 12.05, 1.55, 7.828);
  detail('apartment-2b-nook-wall-print-horizon', 0.438, 0.14, 0.005, mutedOlive, 12.05, 1.452, 7.820);
  detail('apartment-2b-nook-wall-print-sun', 0.086, 0.085, 0.004, warmEdge, 12.13, 1.593, 7.817);
  detail('apartment-floor-lamp-base', 0.28, 0.05, 0.28, steel, 10.70, 0.065, 7.68);
  detail('apartment-floor-lamp-stem', 0.046, 1.36, 0.046, steel, 10.70, 0.768, 7.68);
  detail('apartment-floor-lamp-shade', 0.32, 0.28, 0.32, warmShade, 10.70, 1.555, 7.68);
  plant('apartment-living-plant', 6.9, 6.9, 1.0);

  // --- Kitchen: counter on the partition, fridge and boxes off the hall ---
  // The hall/unit-2B doorway is measured across z = -4. Keep every kitchen
  // collider more than a capsule radius south of it, or the gate reads 0.89 m.
  solid(root, colliders, { x: 11.9, z: -2.3, w: 0.6, d: 1.8, h: 0.9, color: '#4a4f55', tag: 'counter' });
  detail('apartment-kitchen-worktop', 0.68, 0.08, 1.88, stone, 11.9, 0.94, -2.3);
  detail('apartment-kitchen-sink', 0.4, 0.05, 0.52, steel, 11.9, 0.99, -2.55);
  detail('apartment-kitchen-tap', 0.05, 0.28, 0.05, steel, 12.16, 1.13, -2.55);
  detail('apartment-kitchen-cabinet-left', 0.36, 0.72, 0.9, frame, 12.31, 1.9, -2.75);
  detail('apartment-kitchen-cabinet-right', 0.36, 0.72, 0.9, frame, 12.31, 1.9, -1.65);
  detail('apartment-kitchen-backsplash-wall', 0.025, 0.55, 1.90, tile, 12.46, 1.25, -2.27);
  for (const z of [-2.75, -1.65]) detail('apartment-kitchen-cabinet-pull-' + z, 0.055, 0.036, 0.25, steel, 12.10, 1.70, z);
  solid(root, colliders, { x: 6.8, z: -2.4, w: 0.7, d: 0.7, h: 1.85, color: '#c9cfd4', tag: 'fridge' });
  detail('apartment-fridge-handle', 0.05, 0.72, 0.05, steel, 7.18, 1.18, -2.07);
  solid(root, colliders, { x: 11.95, z: -0.1, w: 0.55, d: 0.6, h: 1.9, color: '#8a6a48', tag: 'pantry' });
  windowPane(root, 10.1, 1.72, -3.88, 1.25, 0.9, 'apartment-kitchen-window');
  detail('apartment-kitchen-curtain-left', 0.28, 1.05, 0.06, linen, 9.42, 1.65, -3.76);
  detail('apartment-kitchen-curtain-right', 0.28, 1.05, 0.06, linen, 10.78, 1.65, -3.76);
  detail('apartment-kitchen-mat', 1.6, 0.018, 0.65, material('#5c4b3e', { roughness: 1 }), 9.6, 0.035, -2.72);
  // Splashback, extractor and the small things that make a counter used.
  detail('apartment-kitchen-splashback', 1.3, 0.56, 0.03, tile, 11.9, 1.24, -3.86);
  detail('apartment-kitchen-extractor', 0.8, 0.16, 0.42, steel, 11.9, 1.98, -3.62);
  detail('apartment-kitchen-kettle', 0.18, 0.26, 0.18, steel, 11.74, 1.11, -2.15);
  detail('apartment-kitchen-board', 0.24, 0.03, 0.30, oak, 12.07, 0.995, -2.07);
  detail('apartment-kitchen-dish-rack', 0.42, 0.1, 0.26, steel, 11.86, 1.03, -1.78);

  // --- Bathroom: frame the wet room and leave a 1.68 m entry. ---------------
  // The fixtures were open to the kitchen. Solid walls give the bathroom its
  // own footprint without obstructing either interaction approach.
  wall(root, colliders, 6, 0.07, 7.40, 0.07, '#d8d1c5');
  wall(root, colliders, 9.08, 0.07, 10.52, 0.07, '#d8d1c5');
  wall(root, colliders, 10.52, 0.07, 10.52, 1.60, '#d8d1c5');
  detail('apartment-bath-floor-tile', 4.27, 0.012, 1.40, tile, 8.28, 0.047, 0.80);
  detail('apartment-bath-threshold', 1.62, 0.033, 0.19, oak, 8.24, 0.054, 0.07);
  for (const x of [7.40, 9.08]) detail('apartment-bath-jamb-' + x, 0.065, 2.12, 0.26, satin, x, 1.06, 0.07);
  detail('apartment-bath-jamb-head', 1.75, 0.075, 0.26, satin, 8.24, 2.16, 0.07);
  detail('apartment-bath-jamb-lintel', 1.68, 0.50, 0.24, satin, 8.24, 2.45, 0.07);
  solid(root, colliders, { x: 7.2, z: 0.56, w: 0.6, d: 0.7, h: 0.78, color: '#e7ebed', tag: 'toilet' });
  detail('apartment-toilet-tank', 0.6, 0.55, 0.22, porcelain, 7.2, 0.92, 0.90);
  solid(root, colliders, { x: 8.7, z: 1.2, w: 0.9, d: 0.45, h: 0.84, color: '#e7ebed', tag: 'bath-sink' });
  detail('apartment-bath-vanity', 1.0, 0.08, 0.52, stone, 8.7, 0.9, 1.2);
  detail('apartment-bath-mirror', 0.94, 0.9, 0.04, pbrMaterial('glass-mirror', { transparent: false }), 8.7, 1.55, 1.465);
  detail('apartment-bath-tap', 0.11, 0.16, 0.06, steel, 8.7, 1.02, 1.40);
  detail('apartment-bath-vanity-basin', 0.50, 0.024, 0.28, porcelain, 8.7, 0.95, 1.15);
  solid(root, colliders, { x: 9.7, z: 0.585, w: 0.9, d: 0.72, h: 0.12, color: '#dfe3e6', tag: 'shower-tray' });
  detail('apartment-bath-shower-tray', 0.98, 0.06, 0.78, porcelain, 9.7, 0.14, 0.585);
  detail('apartment-bath-screen', 0.05, 1.75, 0.72, glass, 9.22, 0.9, 0.585);
  // The screen is glass visually, but it is still a wall to the foot capsule:
  // without this the player walks through the pane and into the shower.
  colliders.push({ minX: 9.19, maxX: 9.25, minZ: 0.225, maxZ: 0.945, tag: 'bath-screen', maxY: 1.78 });
  detail('apartment-bath-mat', 0.8, 0.02, 0.95, material('#7b8a90', { roughness: 1 }), 8.25, 0.04, 0.35);
  detail('apartment-bath-towel', 0.52, 0.58, 0.06, material('#8aa0a8', { roughness: 1 }), 9.9, 1.25, 1.38);
  detail('apartment-bath-towel-rail', 0.64, 0.035, 0.05, steel, 9.9, 1.52, 1.43);
  detail('apartment-bath-shower-riser', 0.032, 0.68, 0.032, steel, 10.35, 1.46, 0.49);
  detail('apartment-bath-shower-head', 0.23, 0.044, 0.18, steel, 10.24, 1.82, 0.49);
  detail('apartment-bath-shower-post', 0.038, 1.75, 0.045, steel, 9.22, 0.9, 0.95);
  detail('apartment-bath-shower-post-front', 0.038, 1.75, 0.045, steel, 9.22, 0.9, 0.225);
  detail('apartment-bath-tile-band', 3.3, 0.6, 0.03, tile, 8.5, 0.4, 1.42);

  // --- Recording corner: desk, chair, monitors, interface and treatment. -----
  solid(root, colliders, { x: 14.8, z: -1.4, w: 2.2, d: 0.7, h: 0.76, color: '#2c2723', tag: 'studio-desk' });
  detail('apartment-studio-worktop', 2.25, 0.06, 0.74, oak, 14.8, 0.79, -1.4);
  // The two separate displays have visible desk supports. A dark UI with a
  // small signal accent keeps the screen from turning into a glowing slab.
  const displayFace = new THREE.MeshBasicMaterial({ color: '#182731', toneMapped: false });
  const meter = new THREE.MeshBasicMaterial({ color: '#77c5a9', toneMapped: false });
  for (const [i, x] of [[0, 14.17], [1, 14.79]]) {
    detail('apartment-studio-monitor-foot-' + i, 0.23, 0.025, 0.17, ink, x, 0.8325, -1.57);
    detail('apartment-studio-monitor-neck-' + i, 0.047, 0.072, 0.052, ink, x, 0.876, -1.63);
    detail('apartment-studio-monitor' + (i ? '-right' : ''), 0.54, 0.34, 0.086, ink, x, 1.082, -1.62);
    detail('apartment-studio-monitor-screen' + (i ? '-right' : ''), 0.475, 0.278, 0.009, displayFace, x, 1.088, -1.572);
    detail('apartment-studio-screen-track-' + i, 0.40, 0.027, 0.007, meter, x, 1.16, -1.565);
    detail('apartment-studio-screen-meter-' + i, 0.22 + i * 0.07, 0.026, 0.007, meter, x - 0.074, 1.06, -1.565);
  }
  detail('apartment-studio-interface', 0.34, 0.08, 0.26, ink, 15.66, 0.86, -1.30);
  detail('apartment-studio-interface-indicator', 0.19, 0.013, 0.010, meter, 15.66, 0.867, -1.166);
  detail('apartment-studio-headphone-stand', 0.05, 0.19, 0.055, ink, 15.51, 0.915, -1.58);
  detail('apartment-studio-headphones', 0.17, 0.14, 0.08, acoustic, 15.51, 1.02, -1.58);
  detail('apartment-studio-keyboard', 0.72, 0.035, 0.21, ink, 14.39, 0.8375, -1.19);
  for (const z of [-1.13, -1.19, -1.25]) detail('apartment-studio-key-strip-'+z, 0.60, 0.005, 0.023, satin, 14.39, 0.858, z);
  detail('apartment-studio-mic-foot', 0.16, 0.038, 0.13, ink, 13.77, 0.839, -1.40);
  detail('apartment-studio-mic-boom', 0.031, 0.52, 0.036, steel, 13.77, 1.10, -1.40);
  detail('apartment-studio-mic', 0.089, 0.15, 0.082, ink, 13.77, 1.368, -1.40);
  detail('apartment-studio-pop-filter', 0.13, 0.13, 0.02, acoustic, 13.77, 1.366, -1.319);
  solid(root, colliders, { x: 13.45, z: -0.05, w: 0.55, d: 0.55, h: 0.47, color: '#2b2f38', tag: 'studio-chair' });
  detail('apartment-studio-chair-back', 0.55, 0.57, 0.12, frame, 13.45, 0.74, 0.16);
  // The west divider is the only solid wall inside this open recording nook.
  // Its east face is x=12.72, so treatment backs onto the wall, not mid-air.
  for (let i = 0; i < 3; i += 1) {
    detail(`apartment-acoustic-panel-${i}`, 0.06, 0.82, 0.54, acoustic, 12.75, 1.56, -3.55 + i * 0.59);
  }
  detail('apartment-studio-panel-side', 0.04, 0.035, 1.75, warmEdge, 12.738, 1.12, -2.96);
  detail('apartment-studio-rug', 2.7, 0.018, 2.1, material('#3d4248', { roughness: 1 }), 14.6, 0.04, -0.65);
  detail('apartment-studio-lamp-base', 0.16, 0.045, 0.16, ink, 15.82, 0.8425, -1.62);
  detail('apartment-studio-lamp-stem', 0.035, 0.29, 0.035, steel, 15.82, 1.01, -1.62);
  detail('apartment-studio-lamp', 0.18, 0.17, 0.17, warmShade, 15.82, 1.225, -1.62);

  // Actual south window, shared curtain rail: no panels inside the footprint
  // of the living-room seat or on the path to the studio/bedroom.
  windowPane(root, 14.8, 1.7, 7.88, 2.4, 1.3, 'apartment-studio-window', -1);
  detail('apartment-2b-south-window-rail', 2.83, 0.045, 0.044, steel, 14.8, 2.43, 7.775);
  for (const [x, side] of [[13.55,'left'],[16.05,'right']]) {
    detail('apartment-bedroom-curtain-' + side, 0.24, 1.67, 0.05, linen, x, 1.573, 7.775);
    detail('apartment-studio-curtain-' + side, 0.10, 1.67, 0.056, satin, x + 0.065, 1.573, 7.741);
  }

  // The boxes to unpack sit against the kitchen's west wall, not in the 1.2 m
  // unit doorway. The old x=6.4 / z=-1.2 stack narrowed that opening to 0.89 m
  // once the capsule radius was counted.
  // Matte kraft cartons, separate sizes and recessed tape, using the same
  // two box meshes plus tape and the original conservative collision footprint.
  detail('apartment-box-kraft-bottom', 0.8, 0.5, 0.6, material('#ab8960', { roughness: 0.99 }), 8.8, 0.25, -2.4);
  detail('apartment-box-kraft-top', 0.73, 0.5, 0.55, material('#b9976d', { roughness: 0.97 }), 8.82, 0.75, -2.41);
  detail('apartment-box-tape', 0.065, 0.006, 0.547, material('#ded1a8', { roughness: 0.7 }), 8.7, 1.004, -2.41);
  for (const y of [0, 0.5]) {
    colliders.push({ minX: 8.8 - 0.4, maxX: 8.8 + 0.4, minZ: -2.4 - 0.3, maxZ: -2.4 + 0.3, y, top: y + 0.5, tag: 'boxes', maxY: y + 0.5 });
  }
}

export function buildApartments({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-apartments';
  const colliders = [];
  const unit = UNITS.find((row) => row.id === '2b') || UNITS[4];
  const grounds = [];
  const lights = settings.dynamicLights ?? 5;

  // Ground outside: courtyard grass, path, parking lot.
  root.add(box(70, 0.1, 60, pbrMaterial('grass', { roughness: 1 }), [0, -0.05, 4]));
  grounds.push({ minX: -34, maxX: 34, minZ: -26, maxZ: 32, top: 0, y: 0, tag: 'ground' });
  floor(root, { x: 0, z: 22, w: 30, d: 10, color: '#3a3d41', name: 'parking' });
  root.add(repeatedBoxes(0.12, 0.02, 4.4, material('#c9c2a6'),
    Array.from({ length: 8 }, (_, i) => [-12 + i * 3.2, 0.05, 22]), 'parking-lines'));
  // Courtyard: grass, path, benches, grills.
  // The old lawn overlapped the laundry from x=-2 to 0.5 and was one
  // centimetre higher than the indoor slab. End it at the exterior walls.
  floor(root, { x: -8.25, z: 10, w: 12.5, d: 12, color: '#3f5a3d', y: 0.01, name: 'courtyard' });
  floor(root, { x: -0.75, z: 6, w: 2.5, d: 4, color: '#3f5a3d', y: 0.01, name: 'courtyard-entry-strip' });
  floor(root, { x: -7, z: 4, w: 4, d: 16, color: '#8a8378', y: 0.02 });
  for (const [x, z] of [[-13, 8], [-1, 8], [-13, 14], [-1, 14]]) {
    root.add(box(1.8, 0.45, 0.6, material('#6b4f34'), [x, 0.25, z]));
    root.add(box(0.12, 1.4, 0.12, material('#5a4632'), [x + 0.7, 0.7, z]));
  }
  root.add(box(1.4, 0.9, 0.8, material('#3a3a3a', { metalness: 0.5 }), [-12, 0.45, 16]));

  // Indoor floors: lobby, office, hall, unit 2B, laundry, stairwell.
  floor(root, { x: -10, z: -9, w: 16, d: 10, color: '#4a3d34', name: 'lobby' });
  floor(root, { x: 4, z: -11, w: 12, d: 6, color: '#4f4438', name: 'office' });
  floor(root, { x: 4, z: -6, w: 28, d: 4, color: '#3f322c', name: 'hall' });
  floor(root, { x: 16, z: 2, w: 20, d: 12, color: '#765947', name: 'unit-2b', finish: 'oak-light', roughness: 0.56 });
  floor(root, { x: 4, z: 12, w: 12, d: 8, color: '#41454a', name: 'laundry' });
  floor(root, { x: 14, z: -12, w: 8, d: 4, color: '#3a3f43', name: 'stairs' });
  // Hall finish stops at the unit slab; coincident tops flicker on mobile.
  floor(root, { x: 20, z: -6, w: 4, d: 4, color: '#3f322c', name: 'unit-hall' });
  grounds.push(
    { minX: -18, maxX: -2, minZ: -14, maxZ: -4, top: 0, y: 0, tag: 'lobby' },
    { minX: -2, maxX: 10, minZ: -14, maxZ: -8, top: 0, y: 0, tag: 'office' },
    // The hall floor used to start at z = -7 while the office ended at -8: a
    // one-metre strip with no surface, so the office door led onto nothing.
    { minX: -2, maxX: 18, minZ: -8, maxZ: -4, top: 0, y: 0, tag: 'hall' },
    { minX: 6, maxX: 26, minZ: -4, maxZ: 8, top: 0, y: 0, tag: 'unit-2b' },
    { minX: -2, maxX: 10, minZ: 8, maxZ: 16, top: 0, y: 0, tag: 'laundry' },
    { minX: 10, maxX: 18, minZ: -14, maxZ: -8, top: 0, y: 0, tag: 'stairwell' },
  );

  // Outer walls, with the front door gap and courtyard openings.
  wall(root, colliders, -18, -14, 18, -14);
  wall(root, colliders, -18, -14, -18, -4);
  wall(root, colliders, 18, -14, 18, -8);
  wall(root, colliders, 26, 8, 18, 8);
  wall(root, colliders, 26, 8, 26, -4);
  wall(root, colliders, 26, -4, 18, -4);
  wall(root, colliders, -18, -4, -14, -4); // lobby front, door gap -14..-10
  wall(root, colliders, -10, -4, -2, -4);
  // Office and hall partitions, with doorways.
  // Lobby | office, door gap -13..-11. The old gap at -9.2..-7.4 opened into
  // the side of the office/hall wall at z = -8, so the room could not be entered.
  wall(root, colliders, -2, -14, -2, -13);
  wall(root, colliders, -2, -11, -2, -4);
  wall(root, colliders, -2, -8, 4.6, -8);
  // Office | hall door gap 4.6..6.6, and the stairwell door 10.2..14.2.
  wall(root, colliders, 6.6, -8, 10.2, -8);
  wall(root, colliders, 14.2, -8, 18, -8);
  // Unit 2B partitions: kitchen/bedroom/bath and the unit hall.
  wall(root, colliders, 6, -4, 6, -1.2);
  wall(root, colliders, 6, 0.2, 6, 8);
  wall(root, colliders, 18, -4, 18, -2.4);
  wall(root, colliders, 18, -1.2, 18, 8);
  wall(root, colliders, 6, 1.6, 10.6, 1.6);
  wall(root, colliders, 12.4, 1.6, 18, 1.6);
  wall(root, colliders, 12.6, -4, 12.6, 1.6);
  wall(root, colliders, 6, 8, 8.6, 8);
  wall(root, colliders, 10.4, 8, 26, 8);
  // Laundry wing: route through the actual courtyard-side doorway, not
  // through an invisible missing front wall.
  wall(root, colliders, -2, 8, 2.35, 8, '#d3d7d1');
  wall(root, colliders, 3.95, 8, 10, 8, '#d3d7d1');
  wall(root, colliders, -2, 8, -2, 16);
  wall(root, colliders, -2, 16, 10, 16);
  wall(root, colliders, 10, 8, 10, 16);
  // Stairwell wall against the office.
  wall(root, colliders, 10, -14, 10, -8);

  // The brick skin, windows and entrance the block never had, on the outside
  // of exactly these rooms.
  exteriorEnvironment(root, colliders);

  // A continuous ceiling over each enclosed room, derived from its floor
  // footprint. Keep the open stairway and rooftop above the rain mask.
  const roofRooms = grounds.filter(g => ['lobby','office','hall','unit-2b','laundry'].includes(g.tag));
  const weatherExclusions = roofRooms.map(g => {
    const w = g.maxX-g.minX, d = g.maxZ-g.minZ;
    const x = (g.minX+g.maxX)/2, z = (g.minZ+g.maxZ)/2;
    const ceiling = box(w, 0.12, d, material('#e6e0d4'), [x, CEILING+0.06, z]);
    ceiling.name = 'apartment-ceiling-'+g.tag;
    root.add(ceiling);
    return roofVolume(g.tag, x, z, w, d, CEILING+0.12);
  });
  // The existing north roof deck also shelters the low stair approach.
  weatherExclusions.push(roofVolume('stairwell-under-deck', 13.5, -10, 7, 8, DECK-0.08));

  // 721 East public rooms: sage millwork, walnut and charcoal terrazzo.
  // Use a shared finish palette so the new details join the existing static batches.
  const publicOak = material('#76573c', { roughness: 0.72 });
  const publicSage = material('#40645b', { roughness: 0.80 });
  const publicIron = material('#292e30', { roughness: 0.66 });
  const publicStone = material('#b8b5a6', { roughness: 0.78 });
  const publicBrass = material('#a38655', { metalness: 0.52, roughness: 0.51 });
  const publicFabric = material('#878f77', { roughness: 0.94 });
  const publicLight = new THREE.MeshBasicMaterial({ color: '#ffe4b4', toneMapped: false });
  const fixture = (name, w, h, d, mat, x, y, z) => {
    const mesh = box(w, h, d, mat, [x, y, z]);
    mesh.name = 'apartment-public-' + name;
    root.add(mesh);
    return mesh;
  };
  const fixtureCollider = (tag, x, z, w, d, h) => {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y: 0, top: h, maxY: h, tag });
  };
  const publicSign = (name, title, subtitle, x, y, z, width, height, yaw = 0) => {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        map: typeof document === 'undefined' ? null : signTexture(title, { sub: subtitle, background: '#233b35', color: '#ffe7b5', width: 512, height: 192 }),
        color: typeof document === 'undefined' ? '#233b35' : '#ffffff',
        toneMapped: false,
      }));
    face.name = name;
    face.position.set(x, y, z);
    face.rotation.y = yaw;
    root.add(face);
  };

  // Keep the south entrance and east leasing corridor open, including the
  // original x=-12 spawn/exit line. Floor inlays are walk-through surface trim.
  fixture('entry-runner', 3.35, 0.018, 4.8, publicIron, -12, 0.049, -7);
  for (const x of [-13.46, -10.54]) fixture('runner-inlay', 0.035, 0.012, 4.4, publicBrass, x, 0.061, -7);
  for (const x of [-15.5, -8.8, -5.4]) fixture('lobby-floor-joint', 0.018, 0.012, 9.5, publicStone, x, 0.049, -9);
  fixture('mail-wall-cladding', 6.85, 2.35, 0.07, publicSage, -13.95, 1.18, -13.84);
  for (const y of [0.15, 2.3]) fixture('mail-wall-trim', 6.85, 0.075, 0.11, publicOak, -13.95, y, -13.79);
  fixture('mail-frame', 4.85, 1.14, 0.20, publicOak, -14.78, 1.45, -13.68);
  fixture('mail-recess', 4.69, 1.01, 0.07, publicIron, -14.78, 1.45, -13.55);
  for (let i = 0; i < 16; i += 1) {
    const x = -16.8 + (i % 8) * 0.58, y = 1.22 + Math.floor(i / 8) * 0.47;
    fixture('mailbox-door-' + (i + 1), 0.54, 0.413, 0.046, publicStone, x, y, -13.48);
    fixture('mailbox-slot', 0.24, 0.029, 0.026, publicIron, x - 0.08, y + 0.085, -13.44);
    fixture('mailbox-key', 0.051, 0.041, 0.026, publicBrass, x + 0.16, y - 0.083, -13.44);
  }
  // These low protrusions have colliders; their seats resolve on open floor.
  fixture('lobby-bench-base', 2.42, 0.35, 0.67, publicOak, -15.75, 0.175, -5.8);
  fixture('lobby-bench-back', 2.51, 0.64, 0.14, publicOak, -15.75, 0.68, -5.46);
  for (const x of [-16.31, -15.19]) fixture('lobby-bench-seat', 1.10, 0.15, 0.64, publicFabric, x, 0.405, -5.85);
  fixtureCollider('lobby-bench', -15.75, -5.8, 2.51, 0.83, 1);
  fixture('lobby-planter', 0.57, 0.58, 0.57, publicSage, -17.11, 0.29, -7.7);
  for (const [x, y, z, w] of [[-17.11, 1.11, -7.68, 0.31],[-16.94, 0.86, -7.66, 0.25],[-17.22, 0.93, -7.78, 0.22]]) {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(w, 0), publicFabric);
    leaf.name = 'apartment-lobby-plant-leaf';
    leaf.position.set(x, y, z);
    root.add(leaf);
  }
  fixtureCollider('lobby-planter', -17.11, -7.7, 0.60, 0.60, 0.72);
  publicSign('apartment-lobby-directory', '721 East', 'Leasing office →   ·   Resident mail', -13.5, 2.17, -13.76, 3.8, 0.41);
  publicSign('apartment-public-office-door-sign', 'Leasing', 'Enter at doorway', -2.14, 2.12, -12, 1.50, 0.45, -Math.PI / 2);
  for (const x of [-15.75, -10.5, -5.35]) {
    fixture('lobby-light-housing', 1.8, 0.095, 0.35, publicIron, x, 2.63, -8.9);
    fixture('lobby-light-diffuser', 1.72, 0.023, 0.28, publicLight, x, 2.575, -8.9);
  }
  ceilingLamp(root, -10, -9, '#ffe2b8', lights >= 2);

  // Refit the existing leasing desk without moving its quest or collision box.
  fixture('leasing-feature-wall', 4.2, 2.55, 0.06, publicSage, 5.25, 1.27, -13.84);
  for (const x of [3.38, 3.51, 3.64, 6.86, 6.99, 7.12]) fixture('leasing-wall-batten', 0.058, 2.38, 0.11, publicOak, x, 1.19, -13.78);
  publicSign('apartment-public-leasing-logo', '721 East', 'Leasing & resident services', 5.25, 1.95, -13.78, 2.34, 0.66);
  fixture('leasing-desk-body', 2.4, 0.79, 1.0, publicSage, 5.2, 0.395, -11);
  fixture('leasing-desk-kick', 2.32, 0.13, 0.05, publicIron, 5.2, 0.075, -10.48);
  for (let i = 0; i < 14; i += 1) fixture('leasing-desk-slat', 0.071, 0.61, 0.044, publicOak, 4.15 + i * 0.162, 0.43, -10.48);
  fixture('leasing-desk-counter', 2.48, 0.07, 1.08, publicOak, 5.2, 0.84, -11);
  fixture('leasing-signing-pad', 0.58, 0.015, 0.37, publicIron, 5.43, 0.88, -10.76);
  fixture('leasing-lease-paper', 0.40, 0.014, 0.28, publicStone, 5.43, 0.894, -10.76);
  fixture('leasing-monitor', 0.60, 0.35, 0.056, publicIron, 4.47, 1.13, -11.22);
  fixture('leasing-monitor-base', 0.25, 0.084, 0.19, publicIron, 4.47, 0.91, -11.22);
  fixture('leasing-sideboard', 1.18, 0.78, 0.46, publicOak, 8.9, 0.39, -13.48);
  fixture('leasing-sideboard-front', 1.10, 0.64, 0.025, publicSage, 8.9, 0.42, -13.235);
  for (let i = 0; i < 4; i += 1) fixture('leasing-binder', 0.075, 0.23 + i * 0.021, 0.22, i % 2 ? publicStone : publicIron, 8.57 + i * 0.13, 0.90 + i * 0.0105, -13.47);
  fixtureCollider('lease-desk', 5.2, -11, 2.48, 1.08, 0.88);
  fixtureCollider('leasing-sideboard', 8.9, -13.48, 1.18, 0.49, 0.78);
  ceilingLamp(root, 4, -11, '#ffe2b8', lights >= 3);
  // Hall: numbered doors, a lift that does not work, stairs sign, coat hooks
  // and the building notice board by the stairwell door.
  root.add(box(1.1, 0.8, 0.05, material('#5a4632'), [17.0, 1.65, -7.86]));
  root.add(box(0.98, 0.68, 0.02, material('#e8dfc9'), [17.0, 1.65, -7.83]));
  fixture('hall-office-return-trim', 0.58, 0.075, 0.045, publicOak, 7.21, 1.72, -7.858);
  for (const x of [7.04, 7.21, 7.38]) fixture('hall-wall-hook', 0.035, 0.085, 0.048, publicBrass, x, 1.70, -7.813);
  for (const [x, number] of [[0, '1A'], [3, '2A'], [17.2, '2C']]) {
    root.add(box(1.0, 2.05, 0.08, material('#5a3f2c'), [x, 1.02, -7.9]));
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.15),
      new THREE.MeshBasicMaterial({ map: typeof document !== 'undefined' ? signTexture(number, {background:'#29251e',color:'#f4e0a7',width:256,height:128}) : null, toneMapped:false }));
    plaque.name = 'apartment-door-number-'+number;
    plaque.position.set(x, 1.6, -7.84);
    root.add(plaque);
  }
  // Connect what the player reads in the hall with where they walk.
  // All overhead signs hang above the standing capsule. Flush thresholds
  // make the two open approaches readable without adding physics barriers.
  for (const [x, label, id] of [[11.08, '2B · KITCHEN', 'kitchen'], [14.88, '2B · STUDIO', 'studio']]) {
    fixture('hall-2b-' + id + '-threshold', 1.73, 0.008, 0.30, publicOak, x, 0.0445, -4.02);
    fixture('hall-2b-' + id + '-valance', 1.68, 0.24, 0.105, publicOak, x, 2.58, -4.03);
    publicSign(id === 'studio' ? 'apartment-door-number-2B' : 'apartment-2b-kitchen-approach',
      label, '', x, 2.57, -4.088, 1.58, 0.18, Math.PI);
  }
  root.add(box(1.6, 2.2, 0.12, material('#8a9098', { metalness: 0.6 }), [-1.2, 1.1, -7.9]));
  ceilingLamp(root, 6, -5.4, '#ffe9c8', lights >= 4);
  // Shared laundry: four front-load machines, a folding station and a
  // genuinely usable waiting bench. No dynamic lights are added.
  const laundryMetal = pbrMaterial('steel-brushed', { roughness: 0.62 });
  const laundryEnamel = material('#c7d0ce', { roughness: 0.58 });
  const laundryGraphite = material('#29383d', { roughness: 0.66 });
  const laundryLinen = material('#9eb4ab', { roughness: 0.94 });
  const laundryOak = material('#806242', { roughness: 0.8 });
  const laundryProp = (name, w, h, d, mat, x, y, z) => {
    const mesh = box(w, h, d, mat, [x, y, z]);
    mesh.name = 'apartment-laundry-' + name;
    root.add(mesh);
    return mesh;
  };
  const laundryDisplay = fitLaundryRoom({
    root, prop: laundryProp, solid: (fixture) => solid(root, colliders, fixture),
    metal: laundryMetal, enamel: laundryEnamel, graphite: laundryGraphite,
    linen: laundryLinen, oak: laundryOak,
  });

  colliders.push({ minX: 8.47, maxX: 9.29, minZ: 12.0, maxZ: 13.8, tag: 'laundry-bench', maxY: 0.94 });
  laundryProp('bench-seat', 0.81, 0.14, 1.8, laundryOak, 8.88, 0.43, 12.9);
  laundryProp('bench-back', 0.12, 0.50, 1.8, laundryOak, 9.24, 0.70, 12.9);
  for (const z of [12.17, 13.63]) laundryProp('bench-leg-' + z, 0.60, 0.36, 0.12, laundryGraphite, 8.93, 0.18, z);

  // Put a signed, flush (step-free) threshold on the path from the real
  // courtyard. Merge floor trim with the existing static geometry.
  floor(root, { x: 0.12, z: 6.96, w: 6.85, d: 1.55, y: 0.026, color: '#938976', name: 'laundry-courtyard-path' });
  laundryProp('entry-threshold', 1.52, 0.02, 0.30, laundryMetal, 3.15, 0.054, 8.0);
  for (const x of [2.35, 3.95]) laundryProp('entry-jamb-' + x, 0.07, 2.12, 0.26, laundryEnamel, x, 1.06, 8);
  laundryProp('entry-jamb-head', 1.68, 0.10, 0.26, laundryEnamel, 3.15, 2.17, 8);
  laundryProp('entry-lintel', 1.60, 0.48, 0.24, laundryEnamel, 3.15, 2.46, 8);
  const laundrySign = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.29),
    new THREE.MeshBasicMaterial({ map: typeof document !== 'undefined' ? signTexture('RESIDENT LAUNDRY', { width: 512, height: 128, background: '#253b3f', color: '#f7eac8' }) : null, toneMapped: false }));
  laundrySign.name = 'apartment-laundry-entrance-sign';
  laundrySign.position.set(3.15, 2.49, 7.87);
  laundrySign.rotation.y = Math.PI;
  root.add(laundrySign);
  ceilingLamp(root, 4, 12, '#e8f0ff', lights >= 5);
  // Unit 2B interior.
  unitInterior(root, colliders);
  ceilingLamp(root, 16, 2, '#ffe2b8', lights >= 1, '2b-main-room');
  // A second, softer bulb over the bedroom so the far corner is not one pool
  // of light; only on a profile with the light budget for it.
  ceilingLamp(root, 15.4, 4.4, '#ffe8c6', lights >= 3, '2b-bedroom');
  ceilingLamp(root, 8.27, 0.59, '#fff2dc', false); // fixture only; no extra dynamic light

  // Realistic hinged doors connected to the door-collision solver.
  const apartmentDoors = [
    buildPassageDoor({ id: 'front-entrance', x: -14, z: -4, width: 1.2 }),
    buildPassageDoor({ id: 'laundry-entrance', x: 2.35, z: 8, width: 1.60, hingeSide: -1, color: '#506860' }),
    buildPassageDoor({ id: 'unit-2b-entrance', x: 6, z: -1.2, heading: Math.PI / 2, width: 1.2, hingeSide: -1 }),
    buildPassageDoor({ id: 'unit-2b-bedroom', x: 18, z: -2.4, heading: Math.PI / 2, width: 1.2, hingeSide: -1 }),
  ];
  apartmentDoors.forEach(({ group }) => root.add(group));

  // The staircase: 16 x 0.23 m rises inside the stairwell, finishing exactly at
  // the 3.68 m roof deck. Twelve 0.30 m rises were inside the nominal step
  // height but each tread's centre advanced faster than the capsule could climb,
  // so a walker reached the landing at 3.0 m and could not mount the roof.
  const treads = [];
  for (let i = 0; i < 15; i += 1) {
    const top = STEP_RISE * (i + 1);
    const z = STAIR_START_Z - i * STAIR_TREAD;
    treads.push([14, top - 0.06, z]);
    grounds.push({ minX: 12.4, maxX: 15.6, minZ: z - 0.28, maxZ: z + 0.28, top, y: top, tag: 'stair' });
  }
  root.add(repeatedBoxes(3.2, 0.12, 0.56, material('#8a8378'), treads, 'roof-stair-treads'));
  // Roof deck over the north wing, with a railing and a view.
  root.add(box(30, 0.16, 8, material('#6b6560'), [2, DECK, -10]));
  grounds.push({ minX: -13, maxX: 17, minZ: -14, maxZ: -6, top: DECK + 0.08, y: DECK + 0.08, tag: 'roof' });
  root.add(repeatedBoxes(0.08, 1, 0.08, material('#5b6066'),
    Array.from({ length: 11 }, (_, i) => [-13 + i * 3, DECK + 0.5, -6.1]), 'roof-rail-posts'));
  root.add(box(30, 0.08, 0.08, material('#5b6066'), [2, DECK + 1.0, -6.1]));
  for (const [x, z] of [[-8, -11], [-2, -9], [6, -12], [12, -9]]) {
    root.add(box(1.6, 0.42, 0.6, material('#6b4f34'), [x, DECK + 0.3, z]));
  }
  root.add(box(0.8, 1.1, 0.8, material('#3d5a3d'), [-12, DECK + 0.6, -12]));

  // Courtyard-facing doors and windows, and the front entrance canopy.
  for (const [x, z] of [[-13, -3.9], [21, -3.9], [21, 7.9]]) {
    root.add(box(1.1, 2.1, 0.08, material('#6b4a30'), [x, 1.05, z]));
  }
  root.add(box(6, 0.2, 2.2, material('#4a4f55'), [-12, 2.6, -2.6]));
  root.add(box(0.14, 2.5, 0.14, material('#5b6066'), [-14.8, 1.25, -1.6]));
  root.add(box(0.14, 2.5, 0.14, material('#5b6066'), [-9.2, 1.25, -1.6]));

  // Neighbours at home.
  // The block around 721 East is real Charlotte: the extract's own streets,
  // buildings, waterways and elevation. Kept clear of the apartment footprint
  // and the courtyard, and flattened under the building pad.
  const geo = attachRealPlace(root, '721-east', {
    quality: settings.detail === 'ultra' ? 'high' : settings.detail === 'low' ? 'low' : 'balanced',
    radius: settings.detail === 'low' ? 460 : 800,
    transform: { x: 0, z: 0 },
    layers: {
      // Protect both signed parking-lot exits from coarse DEM triangles and
      // imported building footprints, not only the apartment's centre.
      flatten: [{ x: 0, z: 4, r: 140 }],
      clearings: [{ x: 0, z: 0, r: 46 }, { minX: -50, maxX: 50, minZ: 14, maxZ: 38 }],
    },
  });

  const placements = {
    'darius-cole': { x: 19.4, z: 2.2, heading: -1.4 },
    'marcus-vance': { x: 3.2, z: 10.6, heading: 0.2 },
    'tasha-monroe': { x: -10.5, z: 9.5, heading: 1.1 },
    'nia-brooks': { x: 7.2, z: -5.2, heading: 2.4 },
    'mr-henderson': { x: -14.5, z: -6.4, heading: 0.8 },
  };
  const npcs = NEIGHBORS.map((person) => {
    const at = placements[person.id] || { x: 0, z: 0, heading: 0 };
    return {
      id: person.id,
      castId: person.id === 'mr-henderson' ? 'harlan-voss' : person.id === 'nia-brooks' ? 'zara-kade' : 'nia-bellamy',
      position: { x: at.x, z: at.z },
      heading: at.heading,
      label: person.name,
      name: person.name,
      role: `${person.role} · ${person.unit}`,
      lines: { idle: person.lines.idle, near: person.lines.studio },
    };
  });

  const anchors = [
    { id: 'office', label: 'Leasing office', prompt: 'Speak to the leasing office', x: 5.2, z: -9.9, radius: 2.0 },
    { id: 'unit', label: 'Unit 2B', prompt: 'Open the door to 2B', x: 15.4, z: -6.8, radius: 1.8 },
    { id: 'boxes', label: 'Your boxes', prompt: 'Open the boxes', x: 8.8, z: -2.4, radius: 1.6 },
    { id: 'bed', label: 'Bedroom', prompt: 'Set up the bed', x: 15.4, z: 4.6, radius: 1.8 },
    // The old x=4 anchor stood outside 2B, in the hall/laundry side of the
    // building. The counter now sits on the unit's north wall and the prompt
    // stands in the clear aisle in front of it.
    { id: 'kitchen', label: 'Kitchen', prompt: 'Stock the kitchen', x: 10.3, z: -2.3, radius: 1.7 },
    // The desk owns x 13.7..15.9 / z -1.75..-1.05, so its own centre was not a
    // standable point. The prompt stands in the clear aisle in front of the chair.
    { id: 'studio', label: 'Recording corner', prompt: 'Set up the recording corner', x: 14.8, z: -0.4, radius: 1.8 },
    ...UNIT_2B_DETAIL_ANCHORS,
    FIRST_NIGHT_CLOSE_ANCHOR,
    { id: 'laundry', label: 'Laundry room', prompt: 'Use the laundry room', x: 4, z: 10.6, radius: 2.0 },
    { id: 'courtyard', label: 'Courtyard', prompt: 'Sit in the courtyard', x: -7, z: 10, radius: 2.2 },
    { id: 'roof', label: 'Rooftop', prompt: 'Look out over Charlotte', x: 2, z: -10, radius: 2.4 },
    { id: 'parking', label: 'Parking lot', prompt: 'Check the parking lot', x: 0, z: 22, radius: 2.2 },
    { id: 'exit', label: 'Travel', prompt: 'Choose where to travel', x: -12, z: -2.2, radius: 1.8 },
  ];

  // Front walk, parcel locker, courtyard pergola, lot edge and roof tank.
  const complexEdge = buildComplexEdge({ root, colliders, withLight: lights >= 3 });
  // The second floor above the laundry, its stair, units 2A/2C and floors 3-4.
  const apartmentFloors = buildApartmentFloors({ root, colliders });
  const apartmentUnits = buildApartmentUnits({ root, colliders });

  const wardrobe=buildSlidingHomeWardrobe(root,colliders,APARTMENT_2B_WARDROBE);
  const homePhysicalControls=buildHomePhysicalControls(root,APARTMENT_2B_SWITCHES,wardrobe);

  // Batch every static prop, named detail included: the apartment's cost was
  // mostly named furniture, and each prop is still addressable because the pass
  // leaves a zero-draw anchor at its own name and world box. Doors, glazing,
  // instanced repeats and the room ceilings (the weather mask names them) stay
  // real meshes, and a textured prop keeps its own mesh because its material
  // carries a map.
  const batching = batchStaticScene(root, {
    mergeNamed: true,
    keepNames: [/^apartment-ceiling-/, 'apartment-bed-duvet', 'apartment-television-screen'],
  });

  return {
    root,
    colliders,
    batching,
    homePhysicalControls,
    laundryDisplay,
    complexEdge,
    apartmentFloors,
    apartmentUnits,
    doors: apartmentDoors,
    npcs,
    geo,
    // Face the front door (south) so W walks out of the lobby rather than into
    // the mailboxes. Spawn in the middle of the opening, not beside its jamb.
    spawn: { x: -12, z: -8, heading: 0 },
    freeRoamSpawn: { x: -12, z: -8, heading: 0 },
    // Arriving from I-77 parks the selected car here; the player then walks in.
    // A bay on the east side of the lot, clear of the walking line from the
    // courtyard to the front door.
    vanSpawn: { x: 10.5, z: 24, heading: Math.PI / 2 },
    ceiling: CEILING,
    indoor: true,
    weatherExclusions,
    bounds: { minX: -32, maxX: 32, minZ: -24, maxZ: 30 },
    homeAnchors: anchors,
    // Facing toward the coffee table; approach from the open east side.
    furnitureSeats: [
      { id: 'lobby-bench-west', label: 'lobby bench', kind: 'sit', x: -16.31, z: -5.85, y: 0.48, heading: Math.PI, approachX: -16.31, approachZ: -6.9, colliderTag: 'lobby-bench' },
      { id: 'lobby-bench-east', label: 'lobby bench', kind: 'sit', x: -15.19, z: -5.85, y: 0.48, heading: Math.PI, approachX: -15.19, approachZ: -6.9, colliderTag: 'lobby-bench' },
      { id: 'laundry-bench-near', label: 'laundry bench', kind: 'sit', x: 8.82, z: 12.43, y: 0.50, heading: -Math.PI / 2, approachX: 7.68, approachZ: 12.43, colliderTag: 'laundry-bench' },
      { id: 'laundry-bench-far', label: 'laundry bench', kind: 'sit', x: 8.82, z: 13.36, y: 0.50, heading: -Math.PI / 2, approachX: 7.68, approachZ: 13.36, colliderTag: 'laundry-bench' },
      { id: '2b-sofa-right', label: 'sofa', kind: 'sit', x: 9.18, z: 4.9, y: 0.72, heading: Math.PI, approachX: 9.9, approachZ: 3.95, colliderTag: 'sofa' },
      { id: '2b-studio-chair', label: 'studio chair', kind: 'sit', x: 13.45, z: -0.05, y: 0.47, heading: Math.PI, approachX: 14.3, approachZ: 0.1, colliderTag: 'studio-chair' },
    ],
    grounds: [...grounds, ...apartmentFloors.grounds],
    unit,
    building: BUILDING,
    apartmentRooms: [
      { id: 'lobby', label: 'Lobby', minX: -18, maxX: -2, minZ: -14, maxZ: -4 },
      { id: 'office', label: 'Leasing office', minX: -2, maxX: 10, minZ: -14, maxZ: -8 },
      { id: 'hall', label: 'Second-floor hallway', minX: -2, maxX: 18, minZ: -8, maxZ: -4 },
      { id: 'unit-2b', label: `Unit ${unit.number}`, minX: 6, maxX: 26, minZ: -4, maxZ: 8 },
      { id: 'laundry', label: 'Laundry room', minX: -2, maxX: 10, minZ: 8, maxZ: 16 },
      { id: 'courtyard', label: 'Courtyard', minX: -16, maxX: 1, minZ: 4, maxZ: 16 },
      { id: 'stairs', label: 'Stairwell', minX: 10, maxX: 18, minZ: -14, maxZ: -8 },
      { id: 'roof', label: 'Rooftop terrace', minX: -13, maxX: 17, minZ: -14, maxZ: -6 },
      { id: 'parking', label: 'Parking lot', minX: -15, maxX: 15, minZ: 17, maxZ: 27 },
    ],
    map: {
      roads: [{ from: { x: -30, z: -1 }, to: { x: 30, z: -1 }, width: 7 }],
      buildings: [{ x: 2, z: -2, w: 44, d: 28, label: BUILDING.name }],
      zones: anchors.map((row) => ({ x: row.x, z: row.z, r: row.radius, label: row.label })),
    },
  };
}
