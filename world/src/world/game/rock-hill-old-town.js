// Original, compressed Old Town block for the Exit 82 playable corridor.
// References: https://www.nationalregister.sc.gov/york/S10817746024/index.htm
// and https://www.cityofrockhill.com/Home/Components/FacilityDirectory/FacilityDirectory/61/151
import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';

export const OLD_TOWN_ROCK_HILL = Object.freeze({
  grading: Object.freeze({ minX: -89.5, maxX: -65, minZ: 610, maxZ: 632.5 }),
  road: Object.freeze({
    from: Object.freeze({ x: -42, z: 621 }),
    to: Object.freeze({ x: -86.5, z: 621 }),
    width: 5.6,
    label: 'East Main Street · Old Town Rock Hill',
  }),
  courthouse: Object.freeze({ x: -79.2, z: 613.8, w: 14.5, d: 6.8, label: 'U.S. Post Office and Courthouse' }),
  park: Object.freeze({ x: -79.5, z: 628.3, r: 4, label: 'Fountain Park' }),
  parking: Object.freeze({ x: -69.2, z: 625.4 }),
});

export function mountRockHillOldTown(root, colliders, grounds, { roadMat, low = false } = {}) {
  const { road, courthouse: b, park, parking, grading } = OLD_TOWN_ROCK_HILL;
  const structure = new THREE.Group();
  structure.name = 'rock-hill-old-town-east-main';
  root.add(structure);
  const stone = material('#d8c5a8', { roughness: .87 });
  const brick = material('#884e3d', { roughness: .93 });
  const mortar = material('#aa7060', { roughness: .98 });
  const inset = material('#373636', { roughness: .75 });
  const glass = material('#42636f', { metalness: .16, roughness: .36 });
  const pavement = material('#aaa396', { roughness: .93 });
  const lawn = material('#4e643a', { roughness: 1 });
  const water = material('#3a7f85', { roughness: .26, metalness: .12 });
  const waterLight = material('#bcebef', { roughness: .28, emissive: '#35666b', emissiveIntensity: .32 });
  const bench = material('#60392d', { roughness: .77 });
  const lanePaint = material('#ede2c3', { roughness: .95 });
  const surfaceMat = roadMat || material('#3c3937', { roughness: .98 });

  function solid(name, x, y, z, w, h, d, mat) {
    const mesh = box(w, h, d, mat, [x, y, z]);
    mesh.name = name;
    structure.add(mesh);
    return mesh;
  }
  function patch(name, minX, maxX, minZ, maxZ, top, mat) {
    solid(name, (minX + maxX) / 2, top - .045, (minZ + maxZ) / 2, maxX - minX, .09, maxZ - minZ, mat);
    grounds.push({ minX, maxX, minZ, maxZ, y: top, top, tag: name });
  }
  function obstacle(tag, x, z, w, d, maxY) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, maxY, tag });
  }
  function freestandingSign(name, label, x, z, w) {
    const face = readableSignMaterial(label, { bg: '#263e3b' });
    solid(name, x, 1.25, z, w, .55, .07, [stone, stone, stone, stone, face, face]);
    solid(name + '-post', x, .54, z, .075, 1.07, .075, inset);
  }
  function round(name, x, y, z, r0, r1, h, mat) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, low ? 12 : 24), mat);
    mesh.name = name;
    mesh.position.set(x, y, z);
    structure.add(mesh);
    return mesh;
  }

  patch('old-town-east-main-pavement', road.to.x - .3, road.from.x, road.to.z - road.width / 2,
    road.to.z + road.width / 2, .073, surfaceMat);
  patch('old-town-civic-sidewalk', -89, -65, 616.65, 618.44, .112, pavement);
  patch('old-town-fountain-sidewalk', -89, -65, 623.74, 625.13, .105, pavement);
  patch('old-town-park-plaza', -88.9, -72.2, 625.13, grading.maxZ, .108, pavement);
  patch('old-town-visitor-parking', -72.2, -65, 625.13, 629.7, .073, surfaceMat);
  for (let i = 0; i < 5; i++) {
    solid('old-town-crosswalk-stripe', -76.1, .077, 618.8 + i * 1.08, 2, .009, .31, lanePaint);
  }
  for (const x of [-71.9, -69.25, -66.6]) {
    solid('old-town-parking-stripe', x, .077, 627.21, .08, .009, 3.7, lanePaint);
  }
  freestandingSign('old-town-wayfinder', 'OLD TOWN\nEAST MAIN ST ←', -62.4, 624.4, 2.3);
  freestandingSign('old-town-caldwell-marker', 'E. MAIN ST\nCALDWELL ST', -86.1, 618.0, 1.33);

  // Civic building: brick mass, limestone base and cornice, parapet and recessed three-story window rhythm.
  solid('rock-hill-federal-building', b.x, 4.03, b.z, b.w, 8.05, b.d, brick);
  obstacle('rock-hill-federal-building', b.x, b.z, b.w, b.d, 8.1);
  const front = b.z + b.d / 2;
  solid('federal-plinth', b.x, .42, front + .05, b.w + .11, .68, .17, stone);
  for (const h of [2.72, 5.21, 7.49, 8.05]) {
    solid('federal-limestone-band', b.x, h, front + .08, b.w + .24, .12, .22, stone);
  }
  for (let row = 0; row < 3; row++) {
    for (let col = -3; col <= 3; col++) {
      const x = b.x + col * 1.88, y = 1.64 + row * 2.35;
      if (!row && !col) continue;
      solid('federal-window-inset', x, y, front + .035, 1.21, 1.53, .09, inset);
      solid('federal-window-pane', x, y, front + .084, 1.01, 1.3, .035, glass);
      solid('federal-window-sill', x, y - .74, front + .1, 1.28, .1, .17, stone);
      solid('federal-window-mullion', x, y, front + .11, .055, 1.29, .033, stone);
    }
  }
  for (let i = -4; i <= 4; i++) {
    const x = b.x + i * 1.66;
    solid('federal-pilaster', x, 3.87, front + .13, .16, 6.64, .16, i % 2 ? stone : mortar);
    solid('federal-parapet-pier', x, 8.28, front, .29, .53, .28, stone);
    if (i < 4) solid('federal-parapet-rail', x + .83, 8.37, front, 1.65, .075, .16, stone);
  }
  solid('federal-entrance-surround', b.x, 1.34, front + .13, 1.79, 2.48, .28, stone);
  solid('federal-entrance-double-door', b.x, 1.34, front + .29, 1.39, 2.10, .05, glass);
  const plaque = readableSignMaterial('U.S. POST OFFICE\nAND COURTHOUSE · 1932', { bg: '#494338' });
  solid('federal-entrance-plaque', b.x, 2.55, front + .32, 2.5, .40, .07, [stone, stone, stone, stone, plaque, plaque]);

  // Park paths leave a continuous aisle behind the crosswalk and beside the fountain.
  solid('fountain-park-lawn-west', -86, .115, 629.1, 4.8, .018, 4.4, lawn);
  solid('fountain-park-lawn-east', -74.7, .115, 629.1, 3.8, .018, 4.4, lawn);
  round('fountain-granite-coping', park.x, .31, park.z, 1.63, 1.74, .4, stone);
  round('fountain-pool', park.x, .52, park.z, 1.45, 1.49, .055, water);
  round('fountain-center-plinth', park.x, .66, park.z, .28, .43, .36, stone);
  round('fountain-center-jet', park.x, 1.05, park.z, .012, .085, .57, waterLight);
  obstacle('fountain-granite-coping', park.x, park.z, 3.45, 3.45, .53);
  for (const x of [-84.7, -75.0]) {
    solid('fountain-park-bench-seat', x, .51, 631.8, 1.65, .1, .39, bench);
    solid('fountain-park-bench-back', x, .79, 631.98, 1.65, .45, .09, bench);
    for (const offset of [-.6, .6]) solid('fountain-park-bench-leg', x + offset, .27, 631.8, .09, .34, .24, inset);
    obstacle('fountain-park-bench', x, 631.8, 1.65, .49, 1.02);
  }
  freestandingSign('fountain-park-marker', 'FOUNTAIN PARK', parking.x - 3.9, 625.8, 1.35);
  return { root: structure, road, courthouse: b, park };
}
