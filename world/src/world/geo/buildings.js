/**
 * Real building footprints, extruded to the heights OSM reports.
 *
 * Footprints come from OSM building ways (ODbL). Where a height or level count
 * is tagged we use it; where it is not, `buildingHeight` estimates from the
 * footprint area and records that it did. Geometry is merged into three height
 * bands so thousands of real buildings cost three draw calls instead of
 * thousands.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chesterFinish, projectChesterUV } from '../game/chester-residential-materials.js';
import { buildingBounds, buildingCentre, buildingHeight, ringOf } from './dataset.js';
import { markNextgenMaterial, releaseNextgenMaterialDetail } from '../reality/nextgen-materials.js';

const QUALITY = {
  high: { max: 1400, cap: 600, glazing: true, parapet: true, maxWindows: 900 },
  balanced: { max: 700, cap: 320, glazing: true, parapet: false, maxWindows: 320 },
  low: { max: 260, cap: 120, glazing: false, parapet: false, maxWindows: 0 },
};

const CHESTER_PALETTE=Object.freeze({
  brick:Object.freeze(['#f0d5c8','#decfc0','#edc1a8']),
  clapboard:Object.freeze(['#d7cfad','#bbc7b3','#b4c4ce','#d8bca6']),
  limestone:Object.freeze(['#ded7c7','#d4c6ae','#e4dccc']),
  shingles:Object.freeze(['#6e7470','#8d7774','#a2a09a']),
});
const BAND_MATERIALS = {
  low: ['#b3ac9e', '#a8a196', '#9d978c'],
  mid: ['#9aa0a2', '#8f979b', '#a3a7a5'],
  tall: ['#8c98a2', '#7f8d99', '#95a1aa'],
};

function shapeFromRing(ring, originX, originZ) {
  const shape = new THREE.Shape();
  ring.forEach(([x, z], index) => {
    const px = x - originX;
    const pz = -(z - originZ);
    if (index === 0) shape.moveTo(px, pz);
    else shape.lineTo(px, pz);
  });
  shape.closePath();
  return shape;
}

function footprintHash(id){
  let h=0;
  const text=String(id);
  for(let i=0;i<text.length;i++)h=(h*31+text.charCodeAt(i))%100000;
  return h;
}
function chesterWallFinish(building,height,hash){
  const home=['house','detached','semidetached_house','apartments','residential','bungalow'].includes(building.kind);
  if(home||height<4.9)return hash%4?'clapboard':'brick';
  return hash%4===0?'limestone':'brick';
}
function sliceExtrusion(source,materialIndex,color){
  const groups=source.groups.filter(g=>g.materialIndex===materialIndex);
  const n=groups.reduce((sum,g)=>sum+g.count,0);
  if(!n)return null;
  const g=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(source.attributes)){
    const stride=attribute.itemSize,contents=new Float32Array(n*stride);
    let offset=0;
    for(const group of groups){
      contents.set(attribute.array.subarray(group.start*stride,(group.start+group.count)*stride),offset);
      offset+=group.count*stride;
    }
    g.setAttribute(name,new THREE.Float32BufferAttribute(contents,stride));
  }
  const colors=new Float32Array(n*3);
  for(let i=0;i<n;i++)color.toArray(colors,i*3);
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return g;
}

export function buildFootprints(data, {
  transform = {},
  quality = 'balanced',
  radius = 900,
  heightAt = null,
  skip = null,
} = {}) {
  const preset = QUALITY[quality] || QUALITY.balanced;
  const chester=data.slug==='chester';
  const scale = transform.scale ?? 1;
  const rotation = transform.rotation ?? 0;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const toScene = (x, z) => {
    const sx = x * scale;
    const sz = z * scale;
    return {
      x: (transform.x ?? 0) + sx * cos - sz * sin,
      z: (transform.z ?? 0) + sx * sin + sz * cos,
    };
  };

  const candidates = [];
  for (const building of data.buildings) {
    const centre = buildingCentre(building);
    const distance = Math.hypot(centre.x, centre.z);
    if (distance > radius) continue;
    if (skip && skip(building, centre)) continue;
    candidates.push({ building, centre, distance });
  }
  candidates.sort((a, b) => a.distance - b.distance);
  const chosen = candidates.slice(0, preset.max);

  const buckets = chester?{brick:[],clapboard:[],limestone:[],shingles:[]}:{low:[],mid:[],tall:[]};
  const colliders = [];
  const glazing = [];
  let heightSum = 0;
  let tallest = 0;

  // A deterministic tone per building. Without it every footprint is the same
  // flat pale mass, which is exactly the look the brief asked to avoid.
  const tone = (id) => {
    const hash=footprintHash(id);
    return { warm: 0.86 + (hash % 11) / 100, cool: 0.9 + (hash % 7) / 100 };
  };
  const paint = (geometry, id, height) => {
    const position = geometry.attributes.position;
    const count = position.count;
    const colors = new Float32Array(count * 3);
    const { warm, cool } = tone(id);
    // Taller buildings lean cooler and greyer, low ones warmer and browner.
    const mix = Math.min(1, height / 40);
    const base = new THREE.Color('#b0a695').lerp(new THREE.Color('#8e99a3'), mix);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = base.r * warm * 0.92;
      colors[i * 3 + 1] = base.g * (warm + cool) / 2 * 0.93;
      colors[i * 3 + 2] = base.b * cool * 0.95;
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  };

  for (const { building } of chosen) {
    const ring = ringOf(building);
    if (ring.length < 3) continue;
    const height = buildingHeight(building) * scale;
    const origin = ring[0];
    const shape = shapeFromRing(ring, origin[0], origin[1]);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 1 });
    geometry.rotateX(-Math.PI / 2);
    // The shape is built in a frame anchored at the ring origin and mirrored in z,
    // so re-anchoring here keeps the extrusion on top of its own footprint.
    const world = toScene(origin[0], origin[1]);
    geometry.translate(world.x, 0, world.z);
    const groundY = heightAt ? heightAt(world.x, world.z) : 0;
    geometry.translate(0, groundY, 0);
    if(chester){
      // Use roof and wall-specific surface batches. Preserve the original
      // extruded positions and AABB; cladding adds no navigation obstacle.
      const hash=footprintHash(building.id);
      const wall=chesterWallFinish(building,height,hash);
      for(const [face,kind] of [[0,'shingles'],[1,wall]]){
        const palette=CHESTER_PALETTE[kind];
        const piece=sliceExtrusion(geometry,face,new THREE.Color(palette[hash%palette.length]));
        if(!piece)continue;
        projectChesterUV(piece,kind==='brick'?1.2:kind==='limestone'?1.55:1.75,kind==='brick'?.47:kind==='limestone'?.91:1.23);
        buckets[kind].push(piece);
      }
      geometry.dispose();
    }else{
      paint(geometry, building.id, height);
      buckets[height > 42 ? 'tall' : height > 16 ? 'mid' : 'low'].push(geometry);
    }
    heightSum += height;
    tallest = Math.max(tallest, height);

    const bounds = buildingBounds(building);
    if (colliders.length < preset.cap) {
      const a = toScene(bounds.minX, bounds.minZ);
      const b = toScene(bounds.maxX, bounds.maxZ);
      colliders.push({
        minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x),
        minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z),
        tag: building.kind === 'house' ? 'house' : 'building',
        maxY: groundY + height,
      });
    }

    // Glazing strips on the two longest walls of anything tall enough to read.
    const maxGlazing=chester&&quality==='low'?192:preset.maxWindows;
    if ((preset.glazing||chester) && glazing.length / 18 < maxGlazing && height > (chester?3:6)) {
      let best = [-1, -1, 0];
      for (let i = 1; i < ring.length; i++) {
        const len = Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]);
        if (len > best[2]) best = [i - 1, i, len];
      }
      if (best[2] > 4) {
        const [ax, az] = ring[best[0]];
        const [bx, bz] = ring[best[1]];
        const len = best[2];
        const ux = (bx - ax) / len;
        const uz = (bz - az) / len;
        const nx = -uz;
        const nz = ux;
        for (let y = chester?1.25:3.0; y + 1.6 < height && (!chester||glazing.length / 18 < maxGlazing); y += 3.4) {
          for (let d = 1.6; d + 1.8 < len && (!chester||glazing.length / 18 < maxGlazing); d += 3.4) {
            const px = ax + ux * d + nx * 0.06;
            const pz = az + uz * d + nz * 0.06;
            const q = toScene(px, pz);
            const ex = ux * 1.9 * scale;
            const ez = uz * 1.9 * scale;
            const y0 = groundY + y * scale;
            const y1 = y0 + 1.5 * scale;
            glazing.push(
              q.x, y0, q.z, q.x + ex, y0, q.z + ez, q.x, y1, q.z,
              q.x + ex, y0, q.z + ez, q.x + ex, y1, q.z + ez, q.x, y1, q.z,
            );
          }
        }
      }
    }
  }

  const group = new THREE.Group();
  group.name = 'geo-buildings';
  const materials = [];
  const geometries = [];
  let draws = 0;
  let triangles = 0;
  for (const [band, list] of Object.entries(buckets)) {
    if (!list.length) continue;
    const merged = mergeGeometries(list, false);
    for (const geometry of list) geometry.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const material = chester?new THREE.MeshStandardMaterial({
      color:0xffffff,map:chesterFinish(band),vertexColors:true,roughness:.87,
    }):markNextgenMaterial(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: band === 'tall' ? 0.62 : 0.88,
      metalness: band === 'tall' ? 0.18 : 0.04,
    }), band === 'low' ? 'osm-brick' : 'osm-panel');
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = `buildings:${band}`;
    mesh.castShadow = quality === 'high';
    mesh.receiveShadow = true;
    group.add(mesh);
    materials.push(material);
    geometries.push(merged);
    draws += 1;
    triangles += merged.index ? merged.index.count / 3 : merged.attributes.position.count / 3;
  }

  if (glazing.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(glazing, 3));
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ color: chester?'#46646d':'#2b3d4c', roughness: 0.22, metalness: 0.45, side:chester?THREE.DoubleSide:THREE.FrontSide });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'buildings:glazing';
    group.add(mesh);
    materials.push(material);
    geometries.push(geometry);
    draws += 1;
    triangles += glazing.length / 9;
  }

  return {
    group,
    colliders,
    buildings: chosen.map(c => c.building),
    stats: {
      draws,
      triangles: Math.round(triangles),
      buildings: chosen.length,
      considered: candidates.length,
      tallest: Math.round(tallest),
      meanHeight: chosen.length ? Math.round((heightSum / chosen.length) * 10) / 10 : 0,
      glazingQuads: glazing.length / 18,
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) {
        releaseNextgenMaterialDetail(material);
        material.dispose();
      }
    },
  };
}
