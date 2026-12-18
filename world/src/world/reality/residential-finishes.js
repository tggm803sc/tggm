/** Original residential finish maps and planted forms. No asset requests or DOM.
 * RGBA mipmaps keep the visible material on the mobile profile; no scene light,
 * post-processing pass, physics body or runtime generation tick is needed.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const RESIDENTIAL_FINISH_SIZE = 128;
const clamp = n => Math.max(0, Math.min(255, Math.round(n)));
const fract = n => n - Math.floor(n);
const noise = (x, y, salt = 0) => (Math.imul(x + 32771, 374761393) ^
  Math.imul(y + 1601, 668265263) ^ Math.imul(salt + 1, 2246822519)) >>> 0;
const rand = (x, y, salt) => ((noise(x,y,salt) ^ (noise(y,x,salt) >>> 13)) >>> 8) / 0xffffff;
const rgb = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const scale = (a, t) => a.map(x => x * t);
const palettes = {
  merlot: [[38,30,28], [181,141,108], [111,65,58], [137,115,87]],
  slate: [[37,45,48], [186,174,140], [76,97,99], [151,116,87]],
  tobacco: [[49,38,29], [191,164,117], [106,77,53], [123,137,109]],
};

function textile(x, y, u, v, variant) {
  const [dark, border, base, motif] = palettes[variant] ?? palettes.tobacco;
  const edge = Math.min(u,v,1-u,1-v);
  const lean = Math.abs(fract(u * 3 + (v > 0.5 ? 0.5 : 0)) - 0.5);
  const straight = Math.abs(fract(v * 3) - 0.5);
  const motifEdge = lean * 0.92 + straight;
  let color = edge < 0.012 ? dark : edge < 0.028 ? border : edge < 0.047 ? dark :
    edge < 0.087 ? rgb(motif, dark, (Math.sin((u + v) * Math.PI * 60) + 1) * 0.34) :
    edge < 0.105 ? border : motifEdge > 0.54 ? dark : motifEdge > 0.48 ? motif :
      motifEdge < 0.19 ? rgb(base, motif, 0.54) : base;
  const weave = ((x + y) % 2 === 0 ? 0.065 : -0.055) + (rand(x,y,7) - 0.5) * 0.16;
  color = scale(color, 1 + weave);
  return color;
}

const ellipse = (u, v, x, y, rx, ry) => ((u-x)/rx)**2 + ((v-y)/ry)**2;

function familyPortrait(u, v) {
  // Original stylized print of the four household figures. The foliage blur,
  // figure tones and window light are painted into pixels, not four flat
  // colored wall panels or pictured real people.
  let color = rgb([107,112,84], [203,187,146], v);
  color = scale(color, 0.91 + 0.13 * Math.cos(u * 12 + v * 9));
  const cast = [
    [0.35,0.62,0.105,[102,66,53],[128,163,172],[29,25,26]],
    [0.63,0.65,0.107,[150,96,72],[109,96,78],[42,30,26]],
    [0.47,0.44,0.086,[146,100,78],[205,161,94],[45,32,28]],
    [0.69,0.39,0.078,[139,89,66],[144,112,117],[37,25,25]],
  ];
  for (const [x,y,r,skin,shirt,hair] of cast) {
    const body = ellipse(u,v,x,y-0.22,r*1.60,0.165);
    if (body < 1) color = scale(shirt, 0.75 + 0.30*(1-body) + 0.14*Math.cos(u*49));
    if (ellipse(u,v,x-r*0.01,y-0.109,r*0.34,0.061) < 1) color = scale(skin,0.82);
    const hid = ellipse(u,v,x-0.009,y+0.024,r*0.80,r*0.98);
    if (hid < 1.04) color = scale(hair, 0.90 + (1-hid)*0.35);
    const face = ellipse(u,v,x+0.010,y-0.012,r*0.60,r*0.80);
    if (face < 1) {
      color = scale(skin, 0.78 + (1-face)*0.31 + (x-u)*1.2);
      if (Math.min(ellipse(u,v,x-r*.23,y,r*.12,r*.054), ellipse(u,v,x+r*.23,y,r*.12,r*.054)) < 1) color = hair;
      const smile = Math.abs(v - (y - r*.39 + 5*(u-x)**2));
      if (Math.abs(u-x) < r*.25 && smile < 0.006) color = scale(skin,0.49);
    }
  }
  return color;
}

function studioPrint(u, v) {
  // Stylized original concert print: converging light beams, crowd silhouettes
  // and a gold record, with a foil line above the date-block shapes.
  const r = Math.sqrt(ellipse(u,v,0.5,0.61,0.32,0.32));
  let color = rgb([40,33,47], [17,41,52], u);
  if (v > 0.30 && Math.abs((u-0.5)/(v+0.20)) < 0.08) color = [72,105,106];
  if (r < 0.93 && r > 0.61) color = scale([192,151,91], 0.76 + 0.18*Math.sin(r*240+u*9));
  if (r < 0.22) color = [201,165,103];
  if (r < 0.040) color = [32,37,46];
  if (v < 0.20 && v > 0.13 && u > 0.22 && u < 0.78 && Math.floor(u * 86) % 6 !== 0) {
    color = [210,170,113];
  }
  return color;
}

function picture(x, y, u, v, variant) {
  const margin = Math.min(u,v,1-u,1-v);
  const paper = [223, 211, 184];
  if (margin < 0.095) return scale(paper, 0.96 + rand(x,y,3) * 0.08);
  if (margin < 0.105) return [152, 133, 111];
  if (variant === 'family') return scale(familyPortrait(u,v), 0.94 + rand(x,y,9)*0.12);
  if (variant === 'studio') return scale(studioPrint(u,v), 0.96 + rand(x,y,9)*0.09);
  const evening = variant === 'hall';
  const cx = evening ? 0.74 : 0.29;
  const sun = (u-cx)**2 + (v-0.69)**2 < 0.048**2;
  const skyline = 0.43 + 0.065*Math.sin(u*7) + 0.044*Math.sin(19*u+1.7) + 0.014*Math.sin(48*u);
  const trees = 0.32 + 0.048*Math.sin(8*u+1.3) + 0.020*Math.sin(73*u) + 0.009*Math.sin(199*u);
  const near = 0.22 + 0.032*Math.cos(7*u) + 0.018*Math.sin(65*u);
  let c = rgb(evening ? [236,171,110] : [227,207,170], evening ? [92,100,128] : [128,160,164], v);
  if (sun) c = [245,218,151];
  if (v < skyline) c = rgb([77,103,104], [113,123,132], (Math.sin(u*8)+1)*0.35);
  if (v < trees) c = [67,87,78];
  if (v < near) c = rgb([49,62,55], [87,102,80], (Math.sin(19*u+9*v)+1)*0.20);
  return scale(c, 0.95 + rand(x,y,9)*0.10);
}

function display(x, y, u, v, variant) {
  const high = v > 0.88;
  if (high) return u < 0.24 ? [63,103,121] : [40,47,53];
  if (u < 0.18) return (Math.floor(v*16) % 3 === 0) ? [52,57,61] : [34,40,45];
  const track = Math.floor(v * 6);
  const stripe = fract(v * 6);
  const seed = variant === 'arrangement' ? 20 : 48;
  const clip = fract(u * 3.7 + rand(track, seed) * 1.5) < 0.76;
  const wave = Math.abs(stripe-0.5) < (0.05+0.30*rand(Math.floor(x/2), track, seed));
  if (stripe < 0.055 || Math.floor(x) % 16 < 1) return [50,57,63];
  if (!clip || stripe > 0.82) return [27,34,42];
  const c = [[117,152,147], [151,135,101], [80,125,146], [112,98,132]][track % 4];
  return scale(c, wave ? 0.82 : 0.48);
}

export function residentialAppearance(kind, variant) {
  const n = RESIDENTIAL_FINISH_SIZE;
  const rgba = new Uint8Array(n * n * 4);
  const recipe = { textile, picture, display }[kind];
  if (!Object.hasOwn({ textile, picture, display }, kind)) throw new Error('Unknown residential finish: ' + kind);
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    const tone = recipe(x,y,(x+0.5)/n,(y+0.5)/n,variant);
    rgba.set([clamp(tone[0]),clamp(tone[1]),clamp(tone[2]),255],(y*n+x)*4);
  }
  return rgba;
}

// One scene-owned atlas per recipe lets the existing UV-aware static batch
// combine distinct rug, print and screen variants without extra draw calls.
const atlasByRoot = new WeakMap();
const variants = {
  textile: ['merlot','slate','tobacco'],
  picture: ['bedroom','hall','family','studio'],
  display: ['arrangement','mix'],
};
const TILE = RESIDENTIAL_FINISH_SIZE;
const ATLAS = TILE*2;
const margin = 2;

function materialAtlas(root, kind) {
  let cache = atlasByRoot.get(root);
  if (!cache) { cache = new Map(); atlasByRoot.set(root, cache); }
  if (cache.has(kind)) return cache.get(kind);
  const rgba = new Uint8Array(ATLAS*ATLAS*4);
  const names = variants[kind];
  for (let i=0; i<4; i++) {
    const pixels = residentialAppearance(kind,names[i] ?? names[0]);
    for (let row=0; row<TILE; row++) {
      const offset = (((i>>1)*TILE+row)*ATLAS+(i%2)*TILE)*4;
      rgba.set(pixels.subarray(row*TILE*4,(row+1)*TILE*4),offset);
    }
  }
  const map = new THREE.DataTexture(rgba, ATLAS, ATLAS);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const opt = { name: 'residential-atlas-' + kind, map };
  const mat = kind === 'display' ? new THREE.MeshBasicMaterial(opt) :
    new THREE.MeshStandardMaterial({ ...opt, roughness: kind === 'textile' ? 0.99 : 0.82 });
  cache.set(kind, mat);
  return mat;
}

export function dressResidentialMesh(root, mesh, kind, variant) {
  mesh.material = materialAtlas(root, kind);
  const i = Math.max(0,variants[kind].indexOf(variant));
  const uv=mesh.geometry.getAttribute('uv');
  for (let k=0;k<uv.count;k++) {
    const u=(i%2)*TILE+margin+uv.getX(k)*(TILE-2*margin);
    const v=(i>>1)*TILE+margin+uv.getY(k)*(TILE-2*margin);
    uv.setXY(k,u/ATLAS,v/ATLAS);
  }
  uv.needsUpdate=true;
  return mesh;
}

/** Merge offset canopy lobes into one renderable mesh so the planted volume
 * reads as leaves and branches rather than a single green box. */
export function residentialCanopy({ tree = false, seed = 1 } = {}) {
  const parts = [];
  const a = new THREE.Color(tree ? '#31452f' : '#2c412b');
  const b = new THREE.Color(tree ? '#65704a' : '#63774c');
  const paint = new THREE.Color();
  const size = tree ? 1.10 : 0.53;
  const count = tree ? 16 : 8;
  for (let i=0; i<count; i++) {
    const angle = i * 2.399963 + seed * 0.8;
    const distance = Math.sqrt((i + 0.35) / count) * size * 0.78;
    const r = size * (0.30 + rand(i,seed,123) * 0.19);
    const y = (rand(i,seed,522)-0.48) * size * (tree ? 1.06 : 0.56);
    const g = new THREE.IcosahedronGeometry(r, 1);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let k=0;k<pos.count;k++) {
      paint.copy(a).lerp(b, THREE.MathUtils.clamp(0.43 + pos.getY(k)/r * 0.30 + rand(i,seed,14)*0.32,0,1));
      paint.toArray(colors, k*3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors,3));
    g.scale(0.89 + rand(i,seed,203)*0.28, tree ? 0.87 : 0.72, 0.87 + rand(i,seed,58)*0.31);
    g.translate(Math.cos(angle)*distance,y,Math.sin(angle)*distance);
    parts.push(g);
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 }));
  mesh.name = tree ? 'yard-deciduous-canopy' : 'porch-native-shrub';
  return mesh;
}

export function residentialShrubBed(positions) {
  const parts = positions.map(([x,z],i)=>{
    const shrub = residentialCanopy({ seed: 3+i });
    shrub.material.dispose();
    return shrub.geometry.translate(x,0.34,z);
  });
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.97}));
  mesh.name = 'porch-shrub-bed';
  return mesh;
}

const CONTACT_SIZE = 48;
const WALL_RADIUS = 0.62;
const PROP_RADIUS = 0.36;

/** Bake broad floor contact into a tiny room-local map; the actual authored
 * wall segments leave transitions and real door openings unshaded. */
export function residentialContactData(room, colliders, size = CONTACT_SIZE) {
  const spread = WALL_RADIUS;
  const source = colliders.filter(c => c.maxX >= room.minX - spread && c.minX <= room.maxX + spread &&
    c.maxZ >= room.minZ - spread && c.minZ <= room.maxZ + spread);
  const rgba = new Uint8Array(size * size * 4);
  for (let row=0; row<size; row++) for (let col=0; col<size; col++) {
    const x = room.minX + ((col+0.5)/size)*(room.maxX-room.minX);
    const z = room.maxZ - ((row+0.5)/size)*(room.maxZ-room.minZ);
    let shadow = 0;
    for (const c of source) {
      const dx = Math.max(c.minX-x,x-c.maxX,0);
      const dz = Math.max(c.minZ-z,z-c.maxZ,0);
      const wall = c.tag === 'wall';
      const r = wall ? WALL_RADIUS : PROP_RADIUS;
      const d = (dx*dx+dz*dz)/(r*r);
      if (d >= 1) continue;
      const t = 1 - Math.sqrt(d);
      shadow = Math.max(shadow,(wall ? 0.48 : 0.44)*t*t*(3-2*t));
    }
    const value = clamp((1-shadow)*255);
    const i = (row*size+col)*4;
    rgba.set([value,value,value,255],i);
  }
  return rgba;
}

export function groundResidentialFloor(floor, room, colliders) {
  const width = room.maxX-room.minX, depth = room.maxZ-room.minZ;
  const pos = floor.geometry.getAttribute('position');
  const uv = new Float32Array(pos.count*2);
  for (let i=0; i<pos.count; i++) {
    uv[2*i] = pos.getX(i)/width + 0.5;
    uv[2*i+1] = pos.getY(i)/depth + 0.5;
  }
  floor.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv,2));
  const texture = new THREE.DataTexture(residentialContactData(room, colliders),CONTACT_SIZE,CONTACT_SIZE);
  texture.channel = 1;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  floor.material.aoMap = texture;
  floor.material.aoMapIntensity = 1;
  floor.userData.keep = true;
}
