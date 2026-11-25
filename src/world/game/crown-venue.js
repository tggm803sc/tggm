/**
 * THE CROWN — Midtown's signature entertainment venue.
 *
 * This is deliberately authored rather than generated from the district's
 * standard building kit: a stepped tower with a crown of brass fins, a glass
 * podium, a projecting entrance canopy and a marquee that reads from the top of
 * Meridian. The interior is one continuous, walkable room divided into foyer,
 * main floor, stage, backstage and VIP lounge, with solid walls, doors and
 * furniture.
 */
import * as THREE from 'three';
import { box, material, objectiveRing, signBoard } from './meshes.js';

const STONE = '#121418';
const STONE_LIGHT = '#1c2026';
const BRASS = '#b98a4a';
const WARM = '#ffd7a0';
const PINK = '#ff3f7f';
const GLASS = '#1b303c';
const VELVET = '#5a1428';

function solid(root, colliders, w, h, d, mat, position, tag, rotationY = 0) {
  const mesh = box(w, h, d, mat, position);
  mesh.rotation.y = rotationY;
  root.add(mesh);
  if (tag) {
    // Corners of a rotated box, kept axis-aligned. All venue furniture here is
    // placed on the axes except the stage masking, which is a thin panel.
    const halfX = Math.abs(Math.cos(rotationY)) * w / 2 + Math.abs(Math.sin(rotationY)) * d / 2;
    const halfZ = Math.abs(Math.sin(rotationY)) * w / 2 + Math.abs(Math.cos(rotationY)) * d / 2;
    colliders.push({
      minX: position[0] - halfX,
      maxX: position[0] + halfX,
      minZ: position[2] - halfZ,
      maxZ: position[2] + halfZ,
      tag,
    });
  }
  return mesh;
}

function glow(color, intensity = 0.9, options = {}) {
  return material(color, { emissive: color, emissiveIntensity: intensity, roughness: 0.38, ...options });
}

function canvasBeam() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 128);
  gradient.addColorStop(0, 'rgba(255,120,190,0.55)');
  gradient.addColorStop(0.5, 'rgba(180,90,255,0.16)');
  gradient.addColorStop(1, 'rgba(120,60,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* -------------------------------------------------------------------------- */
/* Exterior                                                                    */
/* -------------------------------------------------------------------------- */

export function buildCrownExterior(building, { withPracticals = false } = {}) {
  const group = new THREE.Group();
  group.name = 'the-crown-exterior';
  const animated = { fins: [], bulbs: [], beams: [], marquee: null };
  const stone = material(STONE, { roughness: 0.62, metalness: 0.2 });
  const stoneLight = material(STONE_LIGHT, { roughness: 0.55, metalness: 0.25 });
  const brass = material(BRASS, { metalness: 0.88, roughness: 0.25 });
  const velvet = material(VELVET, { roughness: 0.9 });
  const darkGlass = new THREE.MeshStandardMaterial({
    color: '#31505e',
    emissive: '#10262f',
    emissiveIntensity: 0.5,
    metalness: 0.42,
    roughness: 0.1,
    transparent: true,
    opacity: 0.42,
  });
  const carpet = material('#4a0d1c', { roughness: 0.94 });

  // Podium: a solid stone base with a full-height glass frontage on the avenue.
  group.add(box(44, 10, 40, stone, [0, 5, 0]));
  group.add(box(44.6, 0.5, 40.6, brass, [0, 10.1, 0]));
  group.add(box(44.4, 0.22, 40.4, stoneLight, [0, 9.7, 0]));

  // Glass bays, mullions and warm foyer light behind them.
  for (let i = 0; i < 8; i += 1) {
    const z = -15.4 + i * 4.4;
    group.add(box(0.24, 7.6, 3.7, darkGlass, [-22.08, 4.5, z]));
    group.add(box(0.34, 8.2, 0.22, brass, [-22.15, 4.3, z - 1.95]));
    group.add(box(0.14, 7.0, 0.14, glow(WARM, 0.9), [-22.16, 4.6, z - 1.95]));
    group.add(box(0.2, 7.0, 3.4, glow(WARM, 0.78, { transparent: true, opacity: 0.82 }), [-21.9, 4.4, z]));
    group.add(box(0.2, 1.0, 3.5, glow('#ffe9c8', 1.15), [-21.86, 7.2, z]));
  }
  group.add(box(0.34, 0.35, 39.8, brass, [-22.2, 8.45, 0]));
  group.add(box(0.1, 0.22, 39.6, glow(WARM, 0.8), [-22.26, 0.24, 0]));

  // The avenue approaches from the south, so the podium's south wall is a
  // second frontage rather than a blank flank. Lit bays and a large marquee
  // carry THE CROWN around the corner.
  for (let i = 0; i < 7; i += 1) {
    const x = -18 + i * 6;
    group.add(box(4.6, 7.2, 0.24, darkGlass, [x, 4.3, -20.08]));
    group.add(box(0.2, 6.8, 4.4, glow(WARM, 0.8, { transparent: true, opacity: 0.8 }), [x, 4.3, -19.88]));
    group.add(box(0.22, 8.2, 0.34, brass, [x - 2.35, 4.3, -20.15]));
  }
  group.add(box(43.8, 0.35, 0.34, brass, [0, 8.45, -20.18]));
  group.add(box(43.6, 0.22, 0.12, glow(WARM, 0.8), [0, 0.24, -20.2]));
  const southSign = signBoard('THE CROWN', 'MAIN ROOM · DOORS 8 · MERIDIAN', {
    width: 24, height: 2.4, color: WARM, background: '#090b0e',
  });
  southSign.position.set(0, 7.2, -20.3);
  southSign.rotation.y = Math.PI;
  group.add(southSign);
  const southBlade = signBoard('THE CROWN', 'MIDTOWN', {
    width: 8.2, height: 2.3, color: WARM, background: '#08090c',
  });
  southBlade.position.set(-23.3, 10.8, -13.5);
  southBlade.rotation.y = Math.PI;
  group.add(southBlade);
  group.add(box(8.6, 2.7, 0.22, brass, [-23.3, 10.8, -13.36]));
  group.add(box(1.6, 0.18, 0.18, brass, [-22.1, 10.8, -13.5]));
  group.add(box(0.18, 10.6, 0.18, brass, [-22.6, 5.3, -13.5]));

  // A lit crown crest sits at a height the street camera can actually frame.
  // It carries the silhouette down the avenue even when fog swallows the tower.
  const buildCrest = (facing) => {
    const crest = new THREE.Group();
    crest.add(box(28, 1.0, 0.8, brass, [0, 0, 0]));
    const heights = [6, 9.5, 13, 9.5, 6];
    heights.forEach((height, index) => {
      const x = -10 + index * 5;
      crest.add(box(1.7, height, 0.8, index === 2 ? brass : stoneLight, [x, height / 2, 0]));
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.2, 4), glow(index % 2 ? PINK : WARM, 1.15));
      cap.position.set(x, height + 1.1, 0);
      cap.rotation.y = Math.PI / 4;
      crest.add(cap);
      const edge = box(0.3, height * 0.72, 0.14, glow(index % 2 ? PINK : WARM, 1.3), [x + 0.6, height * 0.44, 0.46]);
      crest.add(edge);
      animated.fins.push(edge);
    });
    crest.add(box(26, 0.16, 0.16, glow(WARM, 1.1), [0, -0.55, 0.45]));
    if (facing === 'south') {
      crest.position.set(0, 11.2, -20.4);
      crest.rotation.y = Math.PI;
    } else {
      crest.position.set(-22.45, 11.2, 0);
      crest.rotation.y = -Math.PI / 2;
    }
    return crest;
  };
  group.add(buildCrest('south'));
  group.add(buildCrest('west'));

  // Tower: three stepped volumes, offset to the north so the silhouette is not
  // a symmetrical slab from the avenue.
  group.add(box(34, 22, 30, stone, [2, 21, -3]));
  group.add(box(30, 13, 26, stoneLight, [4, 38.5, -4]));
  group.add(box(23, 9, 20, stone, [6, 49.5, -5]));
  [
    [30, 21, -3, 1.2],
    [26, 38.5, -4, 0.9],
    [20, 49.5, -5, 0.7],
  ].forEach(([w, y, z, lip]) => {
    group.add(box(w + lip, 0.32, (z === -3 ? 30 : z === -4 ? 26 : 20) + lip, brass, [w === 30 ? 2 : w === 26 ? 4 : 6, y + 0.3, z]));
  });

  // Uplight slots between the tower bands.
  [-1, 1].forEach((side) => {
    group.add(box(0.12, 11.5, 0.4, glow(WARM, 0.75), [side * 17.05 + 2, 22, 11.9]));
  });

  // The crown: nine brass fins of unequal height. This is the silhouette that
  // reads from down the avenue, so it sits above every other Midtown roof.
  const finData = [
    [-9.5, 5.2], [-7.1, 7.8], [-4.7, 9.4], [-2.2, 11.8], [0.4, 13.2],
    [3.1, 11.2], [5.6, 9.0], [8.1, 6.6], [10.4, 4.4],
  ];
  finData.forEach(([x, height], index) => {
    const z = -5 + (index % 2 ? 0.7 : -0.7);
    const fin = box(0.95, height, 2.6, index % 3 === 1 ? brass : stoneLight, [x + 6, 54 + height / 2, z]);
    group.add(fin);
    const strip = box(0.32, height * 0.82, 0.28, glow(index % 2 ? PINK : WARM, 1.25), [x + 6 + 0.61, 54 + height / 2, z + 1.34]);
    group.add(strip);
    animated.fins.push(strip);
  });
  group.add(box(23, 0.7, 3.4, brass, [6, 54, -5]));
  group.add(box(23.2, 0.18, 0.24, glow(WARM, 1.15), [6, 53.65, -3.28]));
  group.add(box(23.2, 0.1, 0.2, glow(PINK, 1.1), [6, 54.42, -3.28]));
  group.add(box(0.16, 9, 0.16, brass, [6, 63.8, -5]));
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshBasicMaterial({ color: PINK, toneMapped: false }));
  beacon.position.set(6, 68.4, -5);
  group.add(beacon);
  animated.beacon = beacon;

  // Marquee on the tower, facing the avenue.
  const towerSign = signBoard('THE CROWN', 'MIDTOWN · MAIN ROOM · 1,800', {
    width: 20,
    height: 3.6,
    color: WARM,
    background: '#090b0e',
  });
  towerSign.position.set(-15.3, 26.5, -3);
  towerSign.rotation.y = -Math.PI / 2;
  group.add(towerSign);
  const towerSignFrame = box(0.3, 4.4, 21.2, brass, [-15.1, 26.5, -3]);
  group.add(towerSignFrame);

  // The tower's south face is the sign that actually reads down the avenue.
  // The west marquee is for the pavement; this one carries the name over the
  // rooftops from 10th Street and the Crown approach.
  const towerSouthFrame = box(25, 5.4, 0.3, brass, [2, 26.5, -18.2]);
  group.add(towerSouthFrame);
  const towerSouthSign = signBoard('THE CROWN', 'MAIN ROOM · TONIGHT · MERIDIAN', {
    width: 24,
    height: 4.6,
    color: WARM,
    background: '#090b0e',
  });
  towerSouthSign.position.set(2, 26.5, -18.38);
  towerSouthSign.rotation.y = Math.PI;
  group.add(towerSouthSign);
  group.add(box(24.4, 0.16, 0.16, glow(WARM, 1.2), [2, 23.8, -18.42]));
  group.add(box(24.4, 0.12, 0.12, glow(PINK, 1.1), [2, 29.2, -18.42]));

  // Entrance: a projecting canopy, brass portal, red carpet and queue rails.
  const canopy = box(8, 0.5, 13, stoneLight, [-26, 7.0, 0]);
  group.add(canopy);
  group.add(box(8, 0.08, 13, glow(WARM, 0.7), [-26, 6.72, 0]));
  group.add(box(0.4, 0.9, 13.2, brass, [-30, 6.9, 0]));
  [-5.8, 5.8].forEach((z) => {
    group.add(box(0.34, 6.7, 0.34, brass, [-29.6, 3.35, z]));
    group.add(box(0.55, 0.25, 0.55, brass, [-29.6, 0.12, z]));
  });
  group.add(box(0.4, 9.4, 0.42, brass, [-22.2, 4.7, -5.8]));
  group.add(box(0.4, 9.4, 0.42, brass, [-22.2, 4.7, 5.8]));
  group.add(box(0.45, 0.55, 11.8, brass, [-22.2, 9.1, 0]));
  // Pocket doors, open for the night.
  [-3.1, 3.1].forEach((z) => {
    const door = box(0.18, 4.8, 2.7, darkGlass, [-22.05, 2.4, z]);
    group.add(door);
    group.add(box(0.22, 5.1, 0.14, brass, [-22.0, 2.55, z + (z < 0 ? -1.4 : 1.4)]));
  });
  const entranceSign = signBoard('THE CROWN', 'MAIN ROOM · DOORS 8 · MEMBERS AND GUESTS', {
    width: 13,
    height: 2.1,
    color: WARM,
    background: '#090b0e',
  });
  entranceSign.position.set(-22.45, 8.1, 0);
  entranceSign.rotation.y = -Math.PI / 2;
  group.add(entranceSign);
  animated.marquee = entranceSign;

  // A projecting blade sign reads down the avenue even when the tower is above
  // the camera's frame.
  const blade = signBoard('THE CROWN', 'MAIN ROOM · MIDTOWN', {
    width: 9,
    height: 2.4,
    color: WARM,
    background: '#08090c',
  });
  blade.position.set(-23.4, 12.2, 10.3);
  group.add(blade);
  group.add(box(9.4, 2.8, 0.22, brass, [-23.4, 12.2, 10.16]));
  const bladeBack = signBoard('THE CROWN', 'MAIN ROOM · MIDTOWN', {
    width: 9,
    height: 2.4,
    color: WARM,
    background: '#08090c',
  });
  bladeBack.position.set(-23.4, 12.2, 10.14);
  bladeBack.rotation.y = Math.PI;
  group.add(bladeBack);
  group.add(box(0.18, 12.2, 0.18, brass, [-22.5, 6.1, 10.2]));
  group.add(box(7.2, 0.16, 0.16, brass, [-26.0, 13.9, 10.2]));

  const carpetMat = carpet;

  // The immediate block: a stone apron with brass inlays, queue rails, kerb
  // bollards, planters and two house lamps. Without this the tower sat on a
  // generic pavement slab; with it, the entrance has a forecourt.
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(9.2, 38.4),
    material('#34302f', { roughness: 0.9, metalness: 0.08 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(-26.9, 0.235, 0);
  group.add(apron);
  for (let z = -18; z <= 18; z += 4) {
    group.add(box(8.8, 0.025, 0.12, brass, [-26.9, 0.252, z]));
  }
  group.add(box(0.16, 0.03, 37.8, glow(WARM, 0.5), [-31.1, 0.252, 0]));
  group.add(box(0.16, 0.03, 37.8, glow(WARM, 0.32), [-22.7, 0.252, 0]));
  [-18, 18].forEach((z) => {
    group.add(box(8.8, 0.025, 0.18, brass, [-26.9, 0.252, z]));
  });

  // Kerb bollards and low planters keep the forecourt reading as a room edge.
  for (let z = -18; z <= 18; z += 4) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.9, 8), material('#1e2227', { metalness: 0.5 }));
    post.position.set(-31.0, 0.45, z);
    group.add(post);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), glow(z % 8 === 0 ? PINK : WARM, 0.9));
    cap.position.set(-31.0, 0.94, z);
    group.add(cap);
  }
  [-16.4, 16.4].forEach((z) => {
    const planter = box(1.8, 0.62, 1.8, material('#302c2b', { roughness: 0.9 }), [-29.4, 0.31, z]);
    group.add(planter);
    group.add(box(1.5, 0.1, 1.5, material('#1d1917'), [-29.4, 0.64, z]));
    const shrub = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.15, 7), material('#2f4a34', { roughness: 0.95 }));
    shrub.position.set(-29.4, 1.2, z);
    group.add(shrub);
  });

  // Two bespoke house lamps, warmer and lower than the avenue's standard rig.
  [-13, 13].forEach((z) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.4, 8), material('#23272d', { metalness: 0.6 }));
    pole.position.set(-30.4, 3.2, z);
    group.add(pole);
    const arm = box(2.0, 0.1, 0.1, material('#23272d', { metalness: 0.6 }), [-29.4, 6.3, z]);
    group.add(arm);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), glow(WARM, 1.1));
    lamp.position.set(-28.4, 6.2, z);
    group.add(lamp);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(2.5, 6.2, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: WARM,
        transparent: true,
        opacity: 0.055,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    cone.position.set(-28.4, 3.2, z);
    group.add(cone);
  });

  // Ticket queue: bodies and heads in two instanced meshes, so a queue of
  // twelve costs two draw calls and still sways in the canopy light.
  const queueCount = 12;
  const queueBody = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.22, 0.92, 5),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }),
    queueCount,
  );
  const queueHead = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.15, 6, 5),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
    queueCount,
  );
  queueBody.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  queueHead.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const queueDummy = new THREE.Object3D();
  const queueData = [];
  const queueCoats = ['#4a2632', '#28333d', '#5c4730', '#2e2938', '#243a34'];
  const queueSkins = ['#b9825d', '#8a5a3f', '#d9a47a', '#5e3c2b'];
  for (let i = 0; i < queueCount; i += 1) {
    const x = -26.8 + (i % 2) * 0.85;
    const z = 6.4 + i * 0.95;
    queueData.push({ x, z, phase: i * 0.7, heading: Math.PI * 0.9 });
    queueBody.setColorAt(i, new THREE.Color(queueCoats[i % queueCoats.length]));
    queueHead.setColorAt(i, new THREE.Color(queueSkins[i % queueSkins.length]));
    queueDummy.position.set(x, 0.48, z);
    queueDummy.rotation.y = Math.PI * 0.9;
    queueDummy.updateMatrix();
    queueBody.setMatrixAt(i, queueDummy.matrix);
    queueDummy.position.y = 1.04;
    queueDummy.updateMatrix();
    queueHead.setMatrixAt(i, queueDummy.matrix);
  }
  queueBody.frustumCulled = false;
  queueHead.frustumCulled = false;
  group.add(queueBody, queueHead);
  animated.queue = { body: queueBody, head: queueHead, data: queueData, dummy: queueDummy };

  // Queue rope, podium and a lit board that names the night.
  [6.2, 18.2].forEach((z) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.1, 8), brass);
    post.position.set(-28.4, 0.55, z);
    group.add(post);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), brass);
    cap.position.set(-28.4, 1.12, z);
    group.add(cap);
  });
  group.add(box(0.05, 0.05, 12, velvet, [-28.4, 0.96, 12.2]));
  const podium = box(1.5, 1.05, 1.0, material('#1b1b20', { metalness: 0.3 }), [-28.7, 0.53, 5.2]);
  group.add(podium);
  group.add(box(1.6, 0.1, 1.1, brass, [-28.7, 1.08, 5.2]));
  const queueSign = signBoard('QUEUE', 'DOORS 8 · MAIN ROOM · GUEST LIST', {
    width: 4.6,
    height: 1.3,
    color: WARM,
    background: '#090b0e',
  });
  queueSign.position.set(-29.8, 2.8, 5.2);
  queueSign.rotation.y = -Math.PI / 2;
  group.add(queueSign);

  // Box office is part of the frontage, not a kiosk dropped on the pavement.
  group.add(box(0.22, 2.2, 4.6, material('#0e1419', { metalness: 0.4 }), [-22.18, 2.4, -14.6]));
  group.add(box(0.08, 1.5, 3.8, glow(WARM, 0.8), [-22.05, 2.4, -14.6]));
  group.add(box(0.28, 0.22, 4.9, brass, [-22.16, 3.6, -14.6]));
  const boxOfficeSign = signBoard('BOX OFFICE', 'TONIGHT · CASH AND LIST', {
    width: 4.8,
    height: 1.2,
    color: WARM,
    background: '#090b0e',
  });
  boxOfficeSign.position.set(-22.3, 4.5, -14.6);
  boxOfficeSign.rotation.y = -Math.PI / 2;
  group.add(boxOfficeSign);

  // A service wing on the east flank gives the block a working back-of-house
  // frontage facing Pier 12 instead of a blank wall.
  group.add(box(0.5, 5.2, 9.2, material('#1a1c20', { roughness: 0.85 }), [21.85, 2.6, -8.5]));
  group.add(box(0.12, 3.1, 2.6, material('#0a0d10'), [22.12, 1.55, -7.2]));
  group.add(box(0.16, 0.22, 3.2, glow('#7cf6c9', 0.7), [22.16, 3.25, -7.2]));
  const stageDoorSign = signBoard('STAGE DOOR', 'CREW · LOAD-IN · THE CROWN', {
    width: 5.2,
    height: 1.3,
    color: '#7cf6c9',
    background: '#090d10',
  });
  stageDoorSign.position.set(22.15, 4.1, -8.5);
  stageDoorSign.rotation.y = Math.PI / 2;
  group.add(stageDoorSign);
  group.add(box(0.7, 0.35, 2.8, material('#2b2f33', { metalness: 0.3 }), [22.0, 0.18, -12.0]));
  [-11.2, -12.4].forEach((z) => {
    group.add(box(0.7, 0.9, 0.75, material('#26352f', { roughness: 0.9 }), [21.9, 0.45, z]));
  });

  const walk = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 9.4), carpetMat);
  walk.rotation.x = -Math.PI / 2;
  walk.position.set(-26, 0.035, 0);
  group.add(walk);
  for (let x = -29.2; x <= -22.8; x += 1.6) {
    [-3.5, 3.5].forEach((z) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.1, 8), brass);
      post.position.set(x, 0.55, z);
      group.add(post);
    });
  }
  [-3.5, 3.5].forEach((z) => group.add(box(6.6, 0.05, 0.05, velvet, [-26, 0.98, z])));

  // Canopy bulbs: a chase along both edges.
  for (let i = 0; i < 7; i += 1) {
    [-6.4, 6.4].forEach((z) => {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: WARM, toneMapped: false }));
      bulb.position.set(-29.8 + i * 0.01, 6.6, z);
      group.add(bulb);
      animated.bulbs.push({ mesh: bulb, phase: i * 0.7 + (z > 0 ? 1.1 : 0) });
    });
  }

  // Searchlight cones from the crown, swept across the sky.
  const beamTexture = canvasBeam();
  [-1, 1].forEach((side, index) => {
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(4.5, 24, 12, 1, true),
      new THREE.MeshBasicMaterial({
        map: beamTexture,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    beam.position.set(side * 6 + 6, 66, -5);
    beam.rotation.z = side * 0.34;
    group.add(beam);
    animated.beams.push({ mesh: beam, phase: index * Math.PI });
  });

  if (withPracticals) {
    const entranceLight = new THREE.PointLight(WARM, 90, 24, 2);
    entranceLight.position.set(-28, 5.4, 0);
    group.add(entranceLight);
  }

  // The building is placed by the district builder; collision comes from the
  // footprint data so the tower, canopy and plaza all stop the van.
  group.position.set(building.x, 0, building.z);

  function animate(time, { reducedMotion = false } = {}) {
    const pulse = reducedMotion ? 0.8 : 0.72 + Math.sin(time * 1.35) * 0.18;
    animated.fins.forEach((strip, index) => {
      strip.material.color.set(0xffffff).multiplyScalar(0.72 + Math.sin(time * 1.7 + index * 0.55) * 0.22);
    });
    animated.bulbs.forEach(({ mesh, phase }) => {
      const on = reducedMotion ? 1 : 0.45 + Math.abs(Math.sin(time * 2.2 + phase)) * 0.55;
      mesh.material.color.set(WARM).multiplyScalar(on);
    });
    animated.beams.forEach(({ mesh, phase }) => {
      if (reducedMotion) {
        mesh.material.opacity = 0.08;
        return;
      }
      mesh.rotation.z = 0.22 + Math.sin(time * 0.22 + phase) * 0.34;
      mesh.material.opacity = 0.14 + (0.5 + Math.sin(time * 0.4 + phase)) * 0.12;
    });
    animated.beacon.material.color.set(PINK).multiplyScalar(pulse);
    if (animated.marquee) animated.marquee.material.color.setScalar(reducedMotion ? 1 : 0.94 + Math.sin(time * 2.4) * 0.06);
    if (animated.queue && !reducedMotion) {
      const { body, head, data, dummy } = animated.queue;
      data.forEach((person, index) => {
        const sway = Math.sin(time * 0.8 + person.phase) * 0.035;
        dummy.position.set(person.x, 0.48 + Math.abs(sway) * 0.3, person.z);
        dummy.rotation.y = person.heading + sway;
        dummy.updateMatrix();
        body.setMatrixAt(index, dummy.matrix);
        dummy.position.y = 1.04 + Math.abs(sway) * 0.3;
        dummy.updateMatrix();
        head.setMatrixAt(index, dummy.matrix);
      });
      body.instanceMatrix.needsUpdate = true;
      head.instanceMatrix.needsUpdate = true;
    }
  }

  return { group, animate };
}

/* -------------------------------------------------------------------------- */
/* Interior                                                                    */
/* -------------------------------------------------------------------------- */

export function buildCrownInterior(venue) {
  const W = 46;
  const D = 34;
  const H = 12;
  const HW = W / 2;
  const HD = D / 2;
  const root = new THREE.Group();
  root.name = `venue-${venue.id}`;
  const colliders = [];
  const lights = [];
  const beams = [];
  const bulbs = [];
  const screenGlow = [];

  const floorMat = material('#17161a', { roughness: 0.34, metalness: 0.25 });
  const wallMat = material('#131519', { roughness: 0.8, metalness: 0.12 });
  const wallTrim = material(STONE_LIGHT, { roughness: 0.6, metalness: 0.2 });
  const brass = material(BRASS, { metalness: 0.86, roughness: 0.28 });
  const velvet = material(VELVET, { roughness: 0.88 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  root.add(floor);
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 30), material('#3c0c19', { roughness: 0.96 }));
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.025, 1.5);
  root.add(carpet);

  // Shell. The south wall is split around a real six-metre doorway.
  solid(root, colliders, W, H, 0.6, wallMat, [0, H / 2, -HD], 'wall-north');
  solid(root, colliders, HW - 3, H, 0.6, wallMat, [-(HW + 3) / 2, H / 2, HD], 'wall-south-west');
  solid(root, colliders, HW - 3, H, 0.6, wallMat, [(HW + 3) / 2, H / 2, HD], 'wall-south-east');
  solid(root, colliders, 0.6, H, D, wallMat, [-HW, H / 2, 0], 'wall-west');
  solid(root, colliders, 0.6, H, D, wallMat, [HW, H / 2, 0], 'wall-east');
  // Lintel above the doors, no collider so the camera can pass.
  panelLintel();
  function panelLintel() {
    root.add(box(6.2, 1.8, 0.6, wallTrim, [0, H - 0.9, HD]));
    root.add(box(6.2, 0.3, 0.9, brass, [0, 4.55, HD - 0.1]));
  }

  // Doors: two glass leaves, held open.
  const doorGlass = new THREE.MeshStandardMaterial({
    color: '#a8c6d2', metalness: 0.4, roughness: 0.1, transparent: true, opacity: 0.32,
  });
  [-1.5, 1.5].forEach((x) => {
    root.add(box(0.16, 4.3, 2.7, doorGlass, [x, 2.15, HD - 0.2]));
    root.add(box(0.24, 4.4, 0.14, brass, [x, 2.2, HD - 1.55]));
  });
  const exitSign = signBoard('THE CROWN', 'EXIT · MERIDIAN AVENUE', {
    width: 7.2, height: 1.5, color: WARM, background: '#0a0b0f',
  });
  exitSign.position.set(0, 5.6, HD - 0.4);
  exitSign.rotation.y = Math.PI;
  root.add(exitSign);

  // Foyer: ticketing, coat check and the house marquee.
  solid(root, colliders, 8.4, 1.15, 2.2, material('#1b1b20', { metalness: 0.3 }), [-13.4, 0.57, 11.2], 'ticket-desk');
  root.add(box(8.8, 0.16, 2.5, brass, [-13.4, 1.2, 11.2]));
  const terminal = box(0.7, 0.55, 0.5, glow(WARM, 0.5), [-15.4, 1.5, 11.1]);
  root.add(terminal);
  const ticketSign = signBoard('TICKETS', 'MAIN ROOM · TONIGHT', { width: 4.6, height: 1.3, color: WARM, background: '#0b0d11' });
  ticketSign.position.set(-13.4, 3.1, 10.1);
  ticketSign.rotation.y = Math.PI;
  root.add(ticketSign);

  solid(root, colliders, 7.2, 2.3, 1.8, material('#191a1f'), [13.6, 1.15, 11.2], 'coat-check');
  root.add(box(7.4, 0.16, 1.9, brass, [13.6, 2.34, 11.2]));
  const coatSign = signBoard('COAT CHECK', 'THE CROWN', { width: 3.4, height: 1, color: '#d9c9a8', background: '#0b0d11' });
  coatSign.position.set(13.6, 3.4, 10.2);
  coatSign.rotation.y = Math.PI;
  root.add(coatSign);

  const houseSign = signBoard('THE CROWN', 'MAIN ROOM · 1,800 CAP · TONIGHT', {
    width: 13.4, height: 2.5, color: WARM, background: '#090b0e',
  });
  houseSign.position.set(0, 7.4, HD - 0.5);
  houseSign.rotation.y = Math.PI;
  root.add(houseSign);

  // Main floor bars on both sides, with bottle shelves that emit a little light.
  [-1, 1].forEach((side) => {
    solid(root, colliders, 4.2, 1.2, 13, material('#1d1719', { roughness: 0.6 }), [side * 19.6, 0.6, 2.4], side < 0 ? 'bar-west' : 'bar-east');
    root.add(box(4.4, 0.14, 13.2, brass, [side * 19.6, 1.27, 2.4]));
    root.add(box(0.2, 2.6, 12.6, glow(WARM, 0.28), [side * 21.7, 3.0, 2.4]));
    for (let i = 0; i < 7; i += 1) {
      const bottle = box(0.16, 0.55 + (i % 3) * 0.1, 0.16, glow(i % 2 ? PINK : WARM, 0.45), [side * 21.5, 4.35, -3.2 + i * 1.7]);
      root.add(bottle);
    }
  });

  // High tables on the floor.
  [[-9.5, 0.5], [9.5, 0.5], [-9.5, 6.2], [9.5, 6.2]].forEach(([x, z]) => {
    const table = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.1, 0.16, 18), brass);
    table.position.set(x, 1.18, z);
    root.add(table);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.1, 10), material('#2a2528'));
    stem.position.set(x, 0.58, z);
    root.add(stem);
    colliders.push({ minX: x - 1.2, maxX: x + 1.2, minZ: z - 1.2, maxZ: z + 1.2, tag: 'table' });
  });

  // Stage: a low deck, LED backdrop, masking and a working lighting truss.
  const stageDeck = new THREE.Mesh(new THREE.PlaneGeometry(24, 5.0), material('#201b20', { roughness: 0.7 }));
  stageDeck.rotation.x = -Math.PI / 2;
  stageDeck.position.set(0, 0.04, -11.2);
  root.add(stageDeck);
  root.add(box(24, 0.16, 0.3, glow(PINK, 0.55), [0, 0.08, -8.75]));
  const led = signBoard('THE CROWN', 'TONIGHT · IVY SLOANE PRESENTS · THE MAIN ROOM', {
    width: 17, height: 5.4, color: PINK, background: '#08090d',
  });
  led.position.set(0, 6.2, -13.74);
  root.add(led);
  screenGlow.push(led);
  const ledFrame = box(18, 6.2, 0.4, material('#08090b', { metalness: 0.4 }), [0, 6.2, -13.98]);
  root.add(ledFrame);
  solid(root, colliders, 17, 3.1, 0.3, material('#08090b', { metalness: 0.4 }), [0, 1.55, -13.95], 'stage-backdrop');
  [-1, 1].forEach((side) => {
    solid(root, colliders, 0.55, 11, 4.5, material('#0c0e12'), [side * 12.7, 5.5, -11.25], 'stage-mask');
    root.add(box(1.1, 11.4, 0.2, brass, [side * 12.7, 5.7, -13.5]));
  });
  root.add(box(12, 0.22, 0.5, material('#171318'), [0, 0.11, -8.9]));
  // Stage monitors and a piano silhouette.
  [-5.4, 5.4].forEach((x) => {
    const monitor = box(1.8, 0.75, 1.1, material('#121014'), [x, 0.38, -8.6]);
    monitor.rotation.x = -0.22;
    root.add(monitor);
  });
  root.add(box(3.4, 1.2, 1.9, material('#0d0e12', { metalness: 0.3 }), [-9.4, 0.6, -11.6]));
  root.add(box(3.4, 0.1, 1.6, brass, [-9.4, 1.23, -11.6]));

  // The working stage: a centre mic, a setlist on a stand and a guitar rack.
  // These are the props the player stands between when the set starts.
  const micStand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.45, 8), material('#2a2e34', { metalness: 0.6 }));
  micStand.position.set(0, 0.73, -9.2);
  root.add(micStand);
  const micBoom = box(0.035, 0.035, 0.55, material('#2a2e34', { metalness: 0.6 }), [0.18, 1.42, -9.0]);
  micBoom.rotation.y = -0.5;
  micBoom.rotation.z = -0.16;
  root.add(micBoom);
  const mic = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), material('#111417', { roughness: 0.55 }));
  mic.position.set(0.32, 1.47, -8.82);
  root.add(mic);
  root.add(box(0.55, 0.06, 0.42, material('#cbb27b', { roughness: 0.8 }), [2.2, 1.24, -9.3]));
  root.add(box(0.08, 1.18, 0.08, material('#2a2e34', { metalness: 0.6 }), [2.2, 0.6, -9.3]));
  root.add(box(0.08, 0.08, 0.65, material('#2a2e34', { metalness: 0.6 }), [2.2, 0.06, -9.3]));
  const setlist = box(0.34, 0.02, 0.5, material('#e8dfc8', { roughness: 0.9 }), [2.2, 1.27, -9.3]);
  setlist.rotation.y = 0.12;
  root.add(setlist);
  [-7.7, -7.0].forEach((x, index) => {
    const guitar = box(0.34, 1.0, 0.14, material(index ? '#5a1428' : '#1b2a30', { roughness: 0.55 }), [x, 0.58, -12.4]);
    guitar.rotation.z = index ? 0.15 : -0.12;
    root.add(guitar);
    root.add(box(0.1, 0.55, 0.1, brass, [x, 1.3, -12.4]));
  });

  const truss = box(27, 0.5, 0.5, brass, [0, 10.2, -7.6]);
  root.add(truss);
  root.add(box(27, 0.16, 0.16, glow(PINK, 0.5), [0, 9.94, -7.6]));
  [-13.2, 13.2].forEach((x) => {
    solid(root, colliders, 0.6, 10.2, 0.6, material('#25282d', { metalness: 0.6 }), [x, 5.1, -7.6], 'truss-tower');
  });
  const beamTexture = canvasBeam();
  for (let i = 0; i < 8; i += 1) {
    const x = -10.5 + i * 3;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.9, 10), material('#111216', { metalness: 0.5 }));
    head.position.set(x, 9.65, -7.6);
    root.add(head);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.24, 12), new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? WARM : PINK, toneMapped: false }));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(x, 9.14, -7.6);
    root.add(lens);
    bulbs.push({ mesh: lens, phase: i * 0.8, base: new THREE.Color(i % 3 === 0 ? WARM : PINK) });
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(2.3, 12, 10, 1, true),
      new THREE.MeshBasicMaterial({
        map: beamTexture, transparent: true, opacity: 0.16, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      }),
    );
    beam.position.set(x, 3.4, -3.3);
    beam.rotation.x = 0.28;
    beam.rotation.z = (i - 3.5) * 0.035;
    root.add(beam);
    beams.push({ mesh: beam, phase: i * 0.7 });
  }

  // Backstage: pass the stage masking on the east side, then a working wing.
  root.add(box(14, 0.14, 0.2, glow('#7cf6c9', 0.35), [0, 4.9, -16.1]));
  const backstageSign = signBoard('BACKSTAGE', 'STAGE RIGHT · CREW ONLY', { width: 4.2, height: 1.1, color: '#7cf6c9', background: '#0a0f10' });
  backstageSign.position.set(10.4, 3.1, -16.8);
  root.add(backstageSign);
  solid(root, colliders, 5.2, 1.1, 0.9, material('#2a2119', { roughness: 0.85 }), [8, 0.55, -16.5], 'wardrobe-rack');
  root.add(box(5.0, 0.1, 0.1, brass, [8, 2.3, -16.5]));
  [-1.6, 0, 1.6].forEach((z) => {
    const hanger = box(0.08, 0.85, 0.5, material(z === 0 ? '#5a1428' : '#1b2a30', { roughness: 0.9 }), [8 + z, 1.85, -16.5]);
    root.add(hanger);
  });
  root.add(box(18, 0.08, 0.5, glow('#7cf6c9', 0.38), [0, 6.6, -14.2]));
  [-6.8, -5.2].forEach((x, index) => {
    solid(root, colliders, 1.5, 0.9, 1.0, material(index ? '#2e2a24' : '#24282c'), [x, 0.45, -16.4], 'flight-case');
    root.add(box(1.3, 0.08, 0.9, brass, [x, 0.94, -16.4]));
  });
  const mirror = box(4.2, 2.8, 0.12, material('#8fb6c9', { metalness: 0.7, roughness: 0.12 }), [-11.5, 2.4, -16.6]);
  root.add(mirror);
  root.add(box(4.5, 3.1, 0.16, brass, [-11.5, 2.4, -16.72]));
  solid(root, colliders, 4.4, 0.9, 0.6, material('#201b1c', { roughness: 0.7 }), [-11.5, 0.45, -16.2], 'makeup-desk');
  for (let i = 0; i < 5; i += 1) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: WARM, toneMapped: false }));
    bulb.position.set(-13.3 + i * 0.9, 3.95, -16.45);
    root.add(bulb);
    bulbs.push({ mesh: bulb, phase: 1.4 + i * 0.4, base: new THREE.Color(WARM) });
  }
  const backstageLight = new THREE.PointLight('#ffd7a0', 95, 9, 2);
  backstageLight.position.set(-10.5, 3.2, -14.8);
  root.add(backstageLight);
  lights.push(backstageLight);

  // VIP: a roped lounge at stage left with its own bar, sofas and host table.
  const vipRug = new THREE.Mesh(new THREE.PlaneGeometry(9, 12), material('#2a1018', { roughness: 0.95 }));
  vipRug.rotation.x = -Math.PI / 2;
  vipRug.position.set(-17.7, 0.03, -1.6);
  root.add(vipRug);
  [[-20.6, -4.6], [-20.6, 1.6]].forEach(([x, z], index) => {
    solid(root, colliders, 2.3, 0.85, 4.6, velvet, [x, 0.42, z], 'vip-sofa');
    const back = box(0.45, 1.15, 4.6, velvet, [x - 0.95, 0.85, z]);
    root.add(back);
    root.add(box(0.3, 0.2, 3.8, brass, [x + 1.16, 0.42, z]));
    root.add(box(0.12, 0.5, 0.12, glow(index ? PINK : WARM, 0.4), [x - 0.95, 1.55, z]));
  });
  solid(root, colliders, 3.0, 0.7, 3.0, material('#1c1618'), [-16.6, 0.35, 2.4], 'vip-table');
  root.add(box(3.2, 0.12, 3.2, brass, [-16.6, 0.74, 2.4]));
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.7, 10), glow('#d9c9a8', 0.35));
  bottle.position.set(-16.6, 1.2, 2.4);
  root.add(bottle);
  // Rope line with a deliberate 2.4 m opening at z = -1.4.
  [-6.2, -4.4, 2.8, 4.6].forEach((z) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.1, 8), brass);
    post.position.set(-12.7, 0.55, z);
    root.add(post);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), brass);
    cap.position.set(-12.7, 1.14, z);
    root.add(cap);
  });
  [-5.3, 3.7].forEach((z) => {
    const rope = box(0.06, 0.06, 1.5, velvet, [-12.7, 0.94, z]);
    root.add(rope);
  });
  const vipSign = signBoard('VIP', 'THE ROYAL BOX · MEMBERS', { width: 3.6, height: 1.1, color: '#d9c9a8', background: '#140d12' });
  vipSign.position.set(-13.0, 4.2, -6.7);
  vipSign.rotation.y = Math.PI / 2;
  root.add(vipSign);
  // A velvet partition makes the box a room rather than a roped-off corner of
  // the main floor, and blocks the sightline into the working wing.
  solid(root, colliders, 10.2, 6.0, 0.4, velvet, [-18, 3, -7.2], 'vip-partition');
  root.add(box(10.4, 0.2, 0.55, brass, [-18, 6.1, -7.2]));
  root.add(box(10.0, 0.08, 0.16, glow(WARM, 0.6), [-18, 5.4, -7.0]));
  const vipBar = box(0.3, 2.6, 4.4, glow(PINK, 0.3, { transparent: true, opacity: 0.72 }), [-22.6, 2.0, 3.6]);
  root.add(vipBar);

  // Small practical light rig. Three lights, each with a job.
  const addLight = (color, intensity, position, range) => {
    const light = new THREE.PointLight(color, intensity, range, 2);
    light.position.set(...position);
    root.add(light);
    lights.push(light);
    return light;
  };
  const stageLight = addLight(PINK, 260, [0, 8.4, -10]);
  addLight(WARM, 170, [0, 7.2, 4]);
  addLight('#d9a24a', 90, [-17, 4, -1.4]);

  // A living crowd. Two instanced meshes carry the bodies and heads, so the
  // room can fill to 72 silhouettes without adding draw calls. The session
  // sets the target attendance and energy; the builder does the animation.
  const CROWD_MAX = 72;
  const crowdBody = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.15, 0.21, 0.9, 5),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 }),
    CROWD_MAX,
  );
  const crowdHead = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.16, 6, 5),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }),
    CROWD_MAX,
  );
  crowdBody.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  crowdHead.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const crowdDummy = new THREE.Object3D();
  const crowdData = [];
  const crowdCoats = ['#5a2c39', '#2c3b4a', '#6a4a2c', '#3a2d50', '#283b35', '#4a2424'];
  const crowdSkins = ['#b9825d', '#8a5a3f', '#d9a47a', '#5e3c2b'];
  for (let i = 0; i < CROWD_MAX; i += 1) {
    let x;
    let z;
    if (i < 40) {
      const row = Math.floor(i / 10);
      const col = i % 10;
      x = -8.6 + col * 1.9;
      z = -6.4 + row * 2.2;
    } else if (i < 56) {
      const col = i - 40;
      x = -7.4 + (col % 8) * 2.1;
      z = -3.8 + Math.floor(col / 8) * 1.5;
    } else {
      const col = i - 56;
      x = -6.6 + (col % 8) * 1.9;
      z = -7.7 + Math.floor(col / 8) * 0.8;
    }
    const jitter = Math.sin(i * 17.13) * 0.28;
    crowdData.push({ x: x + jitter, z: z + Math.cos(i * 7.7) * 0.2, phase: i * 0.6 });
    crowdBody.setColorAt(i, new THREE.Color(crowdCoats[i % crowdCoats.length]));
    crowdHead.setColorAt(i, new THREE.Color(crowdSkins[i % crowdSkins.length]));
  }
  crowdBody.frustumCulled = false;
  crowdHead.frustumCulled = false;
  crowdBody.count = 10;
  crowdHead.count = 10;
  root.add(crowdBody, crowdHead);
  const crowdLight = new THREE.PointLight(PINK, 60, 16, 2);
  crowdLight.position.set(0, 2.2, 1.5);
  root.add(crowdLight);

  const showState = { phase: 'ambient', attendance: 0, energy: 18, cue: 0 };
  let crowdTarget = 10;
  let crowdCurrent = 10;
  let lastCrowdTime = 0;

  function writeCrowd(time, reducedMotion) {
    const visible = Math.max(0, Math.min(CROWD_MAX, Math.round(crowdCurrent)));
    crowdBody.count = visible;
    crowdHead.count = visible;
    const energy = Math.max(0, Math.min(1, (showState.energy || 0) / 100));
    const bounce = reducedMotion ? 0 : showState.phase === 'playing' ? 0.05 + energy * 0.16 : 0.02 + energy * 0.03;
    for (let i = 0; i < visible; i += 1) {
      const person = crowdData[i];
      const lift = Math.abs(Math.sin(time * (2.6 + energy * 3.2) + person.phase)) * bounce;
      crowdDummy.position.set(person.x, 0.48 + lift, person.z);
      crowdDummy.rotation.y = Math.PI + Math.sin(time * 1.2 + person.phase) * 0.14;
      crowdDummy.updateMatrix();
      crowdBody.setMatrixAt(i, crowdDummy.matrix);
      crowdDummy.position.y = 1.04 + lift;
      crowdDummy.updateMatrix();
      crowdHead.setMatrixAt(i, crowdDummy.matrix);
    }
    crowdBody.instanceMatrix.needsUpdate = true;
    crowdHead.instanceMatrix.needsUpdate = true;
  }
  writeCrowd(0, false);

  function setShowState(next = {}) {
    Object.assign(showState, next);
    const wanted = showState.phase === 'closed' ? 0 : Math.round((showState.attendance || 0) / 26);
    crowdTarget = showState.phase === 'ambient' ? 10 : Math.max(6, Math.min(CROWD_MAX, wanted));
  }

  // Rings and zones.
  const activityRing = objectiveRing(2.2);
  activityRing.position.set(venue.activity.x, 0, venue.activity.z);
  root.add(activityRing);
  const shiftRing = objectiveRing(1.7);
  shiftRing.position.set(venue.shift.x, 0, venue.shift.z);
  root.add(shiftRing);
  const shiftSign = signBoard('STAFF ONLY', venue.shift.label, { width: 2.8, height: 1, color: '#7cf6c9', background: '#0b0e14' });
  shiftSign.position.set(venue.shift.x, 2.4, venue.shift.z - 1.5);
  shiftSign.rotation.y = Math.PI;
  root.add(shiftSign);
  const exitRing = objectiveRing(1.6);
  exitRing.position.set(venue.exit.x, 0, venue.exit.z);
  root.add(exitRing);
  // FOH only appears when the doors phase owns the room.
  const showRing = objectiveRing(1.45);
  showRing.position.set(-9.2, 0, 9.2);
  showRing.visible = false;
  root.add(showRing);

  const npc = { ...venue.npc, position: venue.npc.position, barks: venue.npc.barks };
  const extraNpcs = (venue.extraNpcs || []).map((extra) => ({ ...extra, position: extra.position, barks: extra.barks || [] }));

  function animate(time, { reducedMotion = false } = {}) {
    const delta = Math.min(0.12, Math.max(0, time - lastCrowdTime));
    lastCrowdTime = time;
    crowdCurrent += (crowdTarget - crowdCurrent) * Math.min(1, delta * (showState.phase === 'doors' ? 0.55 : 1.6));
    writeCrowd(time, reducedMotion);
    const energy = Math.max(0, Math.min(1, (showState.energy || 0) / 100));
    stageLight.intensity = 220 + energy * 260;
    crowdLight.intensity = 40 + energy * 90;
    if (!reducedMotion) {
      beams.forEach(({ mesh, phase }) => {
        mesh.rotation.z = Math.sin(time * (0.3 + energy * 1.1) + phase) * (0.24 + energy * 0.24);
        mesh.material.opacity = 0.08 + energy * 0.18 + (0.5 + Math.sin(time * 0.55 + phase)) * 0.06;
      });
      bulbs.forEach(({ mesh, phase, base }) => {
        if (mesh.material?.color) {
          mesh.material.color.copy(base).multiplyScalar(0.72 + energy * 0.25 + Math.sin(time * (1.8 + energy * 2.2) + phase) * 0.16);
        }
      });
      screenGlow.forEach((screen) => {
        const tint = showState.phase === 'playing' ? 1.08 : 0.92;
        screen.material.color.setScalar((0.9 + Math.sin(time * 0.9) * 0.1) * tint);
      });
    } else {
      beams.forEach(({ mesh }) => { mesh.material.opacity = 0.06; });
    }
  }

  return {
    root,
    colliders,
    npcs: [npc, ...extraNpcs],
    venue,
    spawn: venue.spawn,
    exit: venue.exit,
    activity: venue.activity,
    shift: venue.shift,
    showPoints: {
      foh: { x: -9.2, z: 9.2, radius: 2.4, label: 'FOH desk' },
      stage: { x: venue.activity.x, z: venue.activity.z, radius: venue.activity.radius, label: 'Stage mark' },
    },
    setShowState,
    showState,
    bounds: { minX: -HW + 1.2, maxX: HW - 1.2, minZ: -HD + 1.2, maxZ: HD - 1.2 },
    rings: { exit: exitRing, activity: activityRing, shift: shiftRing, show: showRing },
    map: {
      roads: [],
      buildings: [{ x: 0, z: 0, w: W, d: D, label: 'The Crown' }],
      zones: [
        { x: 0, z: -11, r: 7, label: 'Main stage' },
        { x: -18, z: -1.5, r: 5, label: 'VIP' },
        { x: 3, z: -16, r: 4, label: 'Backstage' },
      ],
      district: venue.name,
      markers: [
        { x: venue.activity.x, z: venue.activity.z, label: venue.activity.prompt, kind: 'activity', color: '#ff3f7f' },
        { x: venue.shift.x, z: venue.shift.z, label: venue.shift.label, kind: 'shift', color: '#7cf6c9' },
      ],
    },
    lights,
    animate,
  };
}
