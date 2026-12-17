import * as THREE from 'three';
import { box, material, objectiveRing, signBoard } from './meshes.js';
import { storefrontBusiness, storefrontDefinition } from '../storefront-empire.js';

export const STORE_SCENE_PREFIX = 'scene-storefront-';
const BOUNDS = Object.freeze({ minX: -5.85, maxX: 5.85, minZ: -5.85, maxZ: 5.85 });
const FLOOR = Object.freeze({ ...BOUNDS, top: 0, tag: 'storefront-floor' });
const DOOR = Object.freeze({ x: 0, z: 5.25, radius: 1.16 });
const DESK = Object.freeze({ x: 0, z: 1.6, radius: 1.3 });
export function storefrontSceneId(id) { return storefrontDefinition(id) ? STORE_SCENE_PREFIX + id : null; }
export function storefrontIdFromScene(scene) {
  if (typeof scene !== 'string' || !scene.startsWith(STORE_SCENE_PREFIX)) return null;
  const id = scene.slice(STORE_SCENE_PREFIX.length);
  return storefrontDefinition(id) ? id : null;
}

export function buildStorefront(id, type) {
  const shop = storefrontDefinition(id);
  const business = storefrontBusiness(type);
  if (!shop || !business) return null;
  const root = new THREE.Group();
  root.name = storefrontSceneId(id);
  const colliders = [];
  const paint = new Map();
  const tint = business.tint;
  function block(x, y, z, w, h, d, color, solid = false, glow = .16) {
    const key = color + ':' + glow;
    if (!paint.has(key)) paint.set(key, material(color, { roughness: .8, emissive: color, emissiveIntensity: glow }));
    const mesh=box(w, h, d, paint.get(key), [x, y, z]);
    if(y===-.1)mesh.userData.buildSurface='floor';
    else if(h===3.4 && solid)mesh.userData.buildSurface='wall';
    root.add(mesh);
    if (solid) colliders.push({ minX:x-w/2, maxX:x+w/2, minZ:z-d/2, maxZ:z+d/2,
      minY:y-h/2, maxY:y+h/2, tag:'storefront-fixture' });
  }
  block(0, -.1, 0, 12.12, .20, 12.12, '#363540');
  block(-5.9, 1.7, 0, .30, 3.4, 12.12, '#35334a', true);
  block(5.9, 1.7, 0, .30, 3.4, 12.12, '#35334a', true);
  block(0, 1.7, -5.9, 12.12, 3.4, .30, '#35334a', true);
  block(-3.4, 1.7, 5.9, 4.95, 3.4, .30, '#35334a', true);
  block(3.4, 1.7, 5.9, 4.95, 3.4, .30, '#35334a', true);
  block(0, 2.95, 5.88, 1.9, .45, .32, tint, false, .3);
  block(0, .006, 0, 2.1, .012, 11.4, '#4b4655');
  block(3.25, .014, -.75, 3.5, .01, 5.5, '#56505d');
  for (const x of [-4.7, -1.75, 1.75, 4.7]) block(x, 3.3, -.4, .08, .08, 9.9, tint, false, .85);
  const sign = signBoard(business.name, shop.name + ' · Owner floor', { width: 6.9, height: 1.32, color: tint });
  sign.position.set(0, 2.5, -5.68);
  root.add(sign);
  block(-3.8, .59, -3.7, 2.6, 1.18, 1.04, '#242837', true);
  if (type === 'boutique') {
    for (const x of [-4.7, -3.8, -2.9]) {
      block(x, 1.26, -3.7, .7, .16, .29, tint, false, .34);
      block(x - .13, 1.42, -3.7, .32, .17, .29, tint, false, .34);
    }
    for (const y of [1.55, 2.02]) block(-3.8, y, -5.57, 2.9, .08, .35, '#8e6f55');
  } else if (type === 'studio') {
    block(-3.8, 1.23, -3.65, 1.37, .12, .47, tint, false, .5);
    for (const x of [-4.67, -2.93]) block(x, 1.60, -4.1, .45, .7, .45, '#242837');
    for (const x of [-4.88, -4.3, -3.72, -3.14, -2.56]) block(x, 2, -5.6, .35, 1.9, .25, '#272535');
  } else {
    block(-3.8, 1.27, -3.75, 1.6, .18, .43, tint, false, .48);
    for (const x of [-4.78, -2.82]) block(x, 1.64, -4.12, .48, .75, .39, '#272535');
    for (const x of [-5, -3.8, -2.6]) block(x, .015, -.9, .67, .025, 3.32, tint, false, .45);
  }
  const deskSign = signBoard('Build / Buy Pro', 'Owner layout · review before paying', { width: 2.55, height: .66, color: tint });
  deskSign.position.set(-1.75, 1.65, .82);
  root.add(deskSign);
  for (const point of [DOOR, DESK]) {
    const marker = objectiveRing(.55);
    marker.position.set(point.x, .023, point.z);
    root.add(marker);
  }
  return {
    root, bounds:BOUNDS, grounds:[FLOOR], colliders, npcs:[], furnitureSeats:[],
    spawn:{ x:0, z:2.25, heading:Math.PI },
    map:{ roads:[], buildings:[{ ...BOUNDS, x:0, z:0, w:12, d:12, label:shop.name }] },
    storefront:{ shop, business, desk:DESK, exit:DOOR },
  };
}
