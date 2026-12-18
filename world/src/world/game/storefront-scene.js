import * as THREE from 'three';
import { box, material, objectiveRing, signBoard } from './meshes.js';
import { storefrontBusiness, storefrontDefinition } from '../storefront-empire.js';
import { HARBOR_LOFT_SCENE, HARBOR_LOFT_LABEL } from './harbor-loft-scene.js';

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
  const loft = id === 'harbor-row-loft';
  const shop = loft ? {id,name:HARBOR_LOFT_LABEL,residence:true} : storefrontDefinition(id);
  const business = storefrontBusiness(type);
  if (!shop || !business || Boolean(shop.residence) !== (type === 'residence')) return null;
  const root = new THREE.Group();
  root.name = loft ? HARBOR_LOFT_SCENE : storefrontSceneId(id);
  const colliders = [];
  const paint = new Map();
  const tint = loft ? '#d79b65' : business.tint;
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
  block(0, -.1, 0, 12.12, .20, 12.12, loft ? '#513d2e' : '#363540');
  if(loft)for(let i=0;i<16;i++){
    block(-5.62+i*.75,.002,0,.69,.004,11.56,i%3===0?'#705641':'#66513e');
  }
  block(-5.9, 1.7, 0, .30, 3.4, 12.12, '#35334a', true);
  block(5.9, 1.7, 0, .30, 3.4, 12.12, '#35334a', true);
  if (shop.residence) {
    block(0, .39, -5.9, 12.12, .78, .30, '#454050', true);
    block(0, 3.16, -5.9, 12.12, .48, .30, '#454050');
    colliders.push({minX:-6.06,maxX:6.06,minZ:-6.05,maxZ:-5.75,minY:.78,maxY:3.4,tag:'penthouse-window'});
    for (const x of [-5.75,-3.83,-1.92,0,1.92,3.83,5.75]) block(x,1.91,-5.89,.067,2.32,.17,'#454050');
    const pane = box(11.5,2.31,.025,material('#9db6d9',{transparent:true,opacity:.18,metalness:.02,roughness:.22}),[0,1.90,-5.89]);
    pane.name = loft ? 'harbor-row-loft-river-window' : 'uptown-penthouse-window';
    root.add(pane);
    const skyline = new THREE.Group();
    skyline.name = loft ? 'harbor-row-loft-river-view' : 'uptown-penthouse-skyline';
    root.add(skyline);
    const colors = ['#293043','#394156','#33384e'];
    if(loft){
      block(0,-2.7,-20,30,.10,31,'#365d62',false,.34);
      skyline.add(root.children.at(-1));
      block(0,-.7,-25,24,.26,1.8,'#625f57',false,.26);
      skyline.add(root.children.at(-1));
    }
    const structures = loft ? [[-8,-22,4.6,2.2],[-3,-25,4.1,2.7],[6,-27,5.7,2.1]] : [[-11,-22,2.7,2.8],[-8,-16,2.8,4.2],[-5,-24,3.6,4.7],[-1,-21,2.7,6.8],[2,-25,3.1,5.6],[5,-15,2.6,2.9],[8,-22,2.9,5.2],[11,-18,3,3.2]];
    const windows = [];
    for (const [i,[x,z,w,h]] of structures.entries()) {
      block(x,h/2-2.3,z,w,h,3.1,colors[i%3],false,.18);
      skyline.add(root.children.at(-1));
      for (let row=0;row<Math.floor(h/.55);row++) for (let column=0;column<3;column++) {
        if ((row*9+column*5+i)%7 > 3) continue;
        windows.push([x+(column-1)*w*.24,-1.9+row*.55,z+1.56]);
      }
    }
    if(!loft){
      block(-1,4.74,-21,.09,.54,.09,'#c1b082',false,.7);
      skyline.add(root.children.at(-1));
    }
    const lights = new THREE.InstancedMesh(new THREE.PlaneGeometry(.33,.13),
      new THREE.MeshBasicMaterial({color:'#ffe2ad'}),windows.length);
    const matrix = new THREE.Matrix4();
    windows.forEach(([x,y,z],i)=>lights.setMatrixAt(i,matrix.makeTranslation(x,y,z)));
    lights.computeBoundingSphere();
    skyline.add(lights);
  } else block(0, 1.7, -5.9, 12.12, 3.4, .30, '#35334a', true);
  block(-3.4, 1.7, 5.9, 4.95, 3.4, .30, '#35334a', true);
  block(3.4, 1.7, 5.9, 4.95, 3.4, .30, '#35334a', true);
  block(0, 2.95, 5.88, 1.9, .45, .32, tint, false, .3);
  block(0, .006, 0, 2.1, .012, 11.4, '#4b4655');
  block(3.25, .014, -.75, 3.5, .01, 5.5, '#56505d');
  for (const x of [-4.7, -1.75, 1.75, 4.7]) block(x, 3.3, -.4, .08, .08, 9.9, tint, false, .85);
  const sign = signBoard(shop.residence ? shop.name : business.name, shop.residence ? 'Private residence' : shop.name + ' · Owner floor', { width: 6.9, height: 1.32, color: tint });
  sign.position.set(0, shop.residence ? 2.85 : 2.5, -5.68);
  root.add(sign);
  if (shop.residence) {
    // Fixed living fixtures stay west of the central exit lane and east-side
    // Build / Buy area, so décor cannot overlap the bed or kitchen.
    block(-3.82,.28,-3.75,2.74,.56,2.34,'#624835',true);
    colliders.at(-1).tag='estate-residence-bed';
    block(-3.82,.63,-3.75,2.65,.16,2.29,'#dad4c4');
    block(-3.82,.74,-3.24,2.67,.085,1.30,'#44666b');
    for (const x of [-4.4,-3.25]) block(x,.78,-4.45,.85,.14,.46,'#f8eee4');
    block(-3.82,.68,-4.99,2.82,1.35,.16,'#725946',true);
    block(-4.82,.44,.74,1.04,.88,3.05,'#6d5549',true);
    block(-4.82,.905,.74,1.14,.06,3.18,'#a89b89');
    block(-4.82,.951,1.46,.56,.02,.63,'#252a2e');
    block(-4.82,1.04,2.87,1.06,2.08,.92,'#626976',true);
    block(-2.48,.36,3.21,1.24,.72,1.08,'#547279',true);
    block(-2.06,.66,3.21,.40,.60,1.04,'#547279');
    block(-3.84,.012,-3.35,3.04,.024,4.24,'#493b4c');
  } else block(-3.8, .59, -3.7, 2.6, 1.18, 1.04, '#242837', true);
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
  } else if (!shop.residence) {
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
    root, bounds:BOUNDS, grounds:[FLOOR], colliders, npcs:[],
    furnitureSeats:shop.residence?[{id:shop.id+'-bed-rest',label:'bed',kind:'sleep',
      x:-3.82,z:-3.75,y:.74,heading:Math.PI,approachX:-1.92,approachZ:-3.62,colliderTag:'estate-residence-bed'}]:[],
    spawn:{ x:0, z:2.25, heading:Math.PI },
    map:{ roads:[], buildings:[{ ...BOUNDS, x:0, z:0, w:12, d:12, label:shop.name }] },
    storefront:{ shop, business, desk:DESK, exit:DOOR },
  };
}
