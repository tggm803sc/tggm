import { Group } from 'three';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { sc9PointAt, SC9_WIDTH } from '../life/chester-sc9-route.js';

const x = 950;
const edge = sc9PointAt(x).z + SC9_WIDTH / 2 - .55;
const z = edge + 24;
const rect = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
export const CHESTER_MEDICAL_CENTER = Object.freeze({
  id: 'chester-medical-center',
  label: 'MUSC Health Chester Medical Center',
  x, z,
  approach: { x, z: edge + 1.25 },
  lobby: { x, z: z + 1.8 },
  visitorDesk: { x: x - 4.2, z: z + 1.9 },
  road: { from: { x, z: edge }, to: { x, z: edge + 14 }, width: 6.3, label: 'Chester medical center visitor drive' },
});

export function buildChesterMedicalCenter() {
  const site = CHESTER_MEDICAL_CENTER;
  const root = new Group();
  root.name = site.id;
  const parts = new Group();
  const colliders = [], grounds = [];
  const brick = material('#8e6050', { map: chesterFinish('brick'), roughness: .9 });
  const stone = material('#c7bcab', { roughness: .86 });
  const dark = material('#313942', { roughness: .88 });
  const asphalt = material('#48494a', { roughness: .96 });
  const glass = material('#487487', { metalness: .26, roughness: .27 });
  const navy = material('#203954', { roughness: .68 });
  const warm = material('#ffe3b6', { emissive: '#ffe1b6', emissiveIntensity: .55 });
  const white = material('#f3f0e1', { roughness: .86 });
  const amber = material('#dfad58', { roughness: .8 });
  function piece(name, x, y, z, w, h, d, m, scene = parts) {
    const o = box(w, h, d, m, [x, y, z]);
    o.name = 'chester-medical-' + name;
    if (m.map) projectChesterUV(o.geometry, 2.1);
    scene.add(o);
  }
  function solid(name, x, y, z, w, h, d, m) {
    piece(name, x, y, z, w, h, d, m);
    colliders.push({ ...rect(x, z, w, d), minY: y - h / 2, maxY: y + h / 2, tag: 'chester-medical-' + name });
  }
  function floor(name, x, z, w, d, y, m) {
    piece(name, x, y - .025, z, w, .05, d, m);
    grounds.push({ ...rect(x, z, w, d), top: y, y, tag: 'chester-medical-' + name });
  }
  function sign(name, text, x, y, z, w, h) {
    const face = readableSignMaterial(text, { bg: '#203954', fg: '#fff6e6' });
    piece(name, x, y, z, w, h, .06, [navy, navy, navy, navy, face, face], root);
  }
  floor('drive', x, edge + 7, 6.3, 14.6, .066, asphalt);
  floor('apron', x, edge + 13, 32, 8.2, .069, asphalt);
  floor('walk', x, z - 6.25, 32.3, 3.3, .099, stone);
  floor('lobby-floor', x, z, 22, 10, .14, stone);
  for (const k of [-13, -10.2, -7.4, 7.4, 10.2, 13]) piece('parking-line', x + k, .075, edge + 13.2, .075, .009, 4.2, white);
  for (let k = -3; k <= 3; k++) piece('crosswalk', x + k * .37, .075, edge + 16.2, .19, .009, 1.45, white);
  solid('rear-wall', x, 2.08, z + 5, 22, 3.9, .28, brick);
  for (const s of [-1, 1]) {
    solid('side-wall', x + s * 11, 2.08, z, .28, 3.9, 10, brick);
    solid('front-wall', x + s * 6.35, 2.08, z - 5, 9.3, 3.9, .28, brick);
    for (const k of [3.3, 5.55, 7.8, 10]) {
      piece('window-frame', x + s * k, 2.1, z - 5.163, 1.64, 1.55, .08, stone);
      piece('window', x + s * k, 2.1, z - 5.22, 1.47, 1.37, .04, glass);
    }
    solid('canopy-post', x + s * 2.65, 1.6, z - 7.2, .22, 3, .22, navy);
    solid('lobby-bench', x + s * 8, .42, z - 1, 2.8, .57, .74, navy);
    piece('ceiling-panel', x + s * 5, 3.8, z, 3.4, .09, .26, warm);
  }
  piece('roof', x, 4.11, z, 22.6, .28, 10.6, dark);
  piece('front-parapet', x, 4.26, z - 4.96, 22.6, .46, .25, stone);
  piece('entry-canopy', x, 3.16, z - 6.15, 5.75, .25, 2.7, navy);
  piece('entry-underlight', x, 3.01, z - 6.7, 3.1, .06, .29, warm);
  sign('front-sign', 'CHESTER MEDICAL CENTER', x, 3.69, z - 5.22, 9.3, .55);
  sign('visitor-sign', 'PUBLIC LOBBY', x, 2.85, z - 7.56, 3.1, .35);
  solid('visitor-desk', x - 4.25, .67, z + 3.05, 3.25, 1.06, .76, navy);
  piece('desk-top', x - 4.25, 1.235, z + 3.05, 3.4, .13, .84, stone);
  sign('desk-sign', 'VISITOR INFORMATION', x - 4.25, 2.28, z + 4.82, 3.8, .45);
  const bayX = x + 15.75;
  floor('ambulance-bay', bayX, z - .5, 8.2, 12, .093, asphalt);
  for (const dx of [-3.55, 3.55]) for (const dz of [-4.8, 3.7]) solid('bay-post', bayX + dx, 1.79, z + dz, .23, 3.36, .23, navy);
  piece('bay-canopy', bayX, 3.57, z -.56, 8.05, .23, 10, navy);
  piece('bay-underlight', bayX, 3.42, z - 2.2, 2.5, .07, .22, warm);
  sign('bay-sign', 'AMBULANCE BAY', bayX, 3.68, z - 5.65, 5.6, .54);
  solid('parked-ambulance', bayX, 1.26, z + .7, 2.35, 2.04, 5.2, white);
  piece('ambulance-stripe', bayX, 1.16, z - 1.914, 2.18, .25, .027, amber);
  piece('ambulance-windscreen', bayX, 1.78, z - 1.92, 1.98, .59, .03, glass);
  for (const dx of [-1.05, 1.05]) for (const dz of [-1.7, 2]) piece('ambulance-wheel', bayX + dx, .41, z + dz, .29, .62, .63, dark);
  root.add(parts);
  mergeGroupByMaterial(parts);
  return {
    root, colliders, grounds, roads: [site.road],
    rooms: [{ ...rect(x, z, 22, 10), ceiling: 3.8 }],
    buildings: [{ x, z, w: 22, d: 10, label: site.label }, { x: bayX, z, w: 8.2, d: 12, label: 'Ambulance Bay' }],
    clearings: [rect(x + 1.9, edge + 19, 39, 30)],
    places: [{ id: site.id, ...site.visitorDesk, radius: 1.45, action: 'Read the medical center visitor board',
      text: 'Chester Medical Center · Visitor Information. Explore the public lobby and entrance plaza. The ambulance bay is reserved for staff in this fictionalized map.' }],
  };
}
