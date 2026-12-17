import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyNextgenMaterialDetail, markNextgenMaterial, nextgenMaterialCacheStats,
  nextgenResolutionFor, releaseNextgenMaterialDetail,
} from '../src/world/reality/nextgen-materials.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { vehiclePaint } from '../src/world/game/vehicle-finish.js';
import { buildFootprintStream } from '../src/world/geo/footprint-stream.js';

const ghost = () => ({ tiles:0, textures:0, bytes:0, refs:0 });
const marker = material => material.userData.tggNextgenSurface;

test('desktop quality caps are isolated; the actual 721 East floor meshes have zero added Mobile Low textures', t => {
  assert.equal(nextgenResolutionFor('mobile-low'),0);
  assert.equal(nextgenResolutionFor('mobile-balanced'),0);
  assert.equal(nextgenResolutionFor({ id:'pc-ultra', mobile:true }),0);
  assert.equal(nextgenResolutionFor('pc-high',256),0);
  assert.equal(nextgenResolutionFor('pc-high',512),512);
  assert.equal(nextgenResolutionFor('pc-ultra',768),512);
  assert.equal(nextgenResolutionFor('pc-ultra',8192),1024);
  const room = buildApartments({ settings:{ detail:'low', id:'mobile-low', mobile:true, dynamicLights:0 } });
  const mats = new Map();
  let originalDraws = 0;
  room.root.traverse(node => {
    if (!node.isMesh) return;
    originalDraws++;
    if (marker(node.material)) mats.set(marker(node.material),node.material);
  });
  for (const name of ['oak-planks','marble-slabs','brick-facade']) {
    const material = mats.get(name);
    assert.ok(material, name + ' survives actual static batching');
    assert.equal(material.map,null);
    assert.equal(applyNextgenMaterialDetail(material,'mobile-low'),false);
  }
  assert.deepEqual(nextgenMaterialCacheStats(),ghost());
  t.after(() => mats.forEach(releaseNextgenMaterialDetail));
  for (const material of mats.values()) applyNextgenMaterialDetail(material,'pc-high');
  let highDraws = 0;
  room.root.traverse(node => { if (node.isMesh) highDraws++; });
  assert.equal(highDraws,originalDraws);
  for (const material of mats.values()) {
    assert.equal(material.map.image.width,512);
    assert.equal(material.bumpMap.image.width,512);
    assert.equal(material.map.colorSpace,THREE.SRGBColorSpace);
    assert.equal(material.roughnessMap,material.bumpMap);
    const sampled = Array.from({length:31},(_,i)=>material.map.image.data[4 * (i * 731)]);
    assert.ok(new Set(sampled).size > 6);
    applyNextgenMaterialDetail(material,'mobile-low');
    assert.equal(material.map,null);
  }
  assert.deepEqual(nextgenMaterialCacheStats(),ghost());
});

test('multiple live materials share deterministic detail and release only the final reference', () => {
  const mark = () => markNextgenMaterial(new THREE.MeshStandardMaterial(), 'oak-planks');
  const a = mark(), b = mark();
  assert.equal(applyNextgenMaterialDetail(a,'pc-high',{anisotropy:8}),true);
  assert.equal(applyNextgenMaterialDetail(b,'pc-high',{anisotropy:8}),true);
  assert.equal(a.map,b.map);
  assert.equal(a.bumpMap,b.bumpMap);
  assert.equal(a.map.anisotropy,8);
  const colors = a.map.image.data.slice(2500,2800);
  let disposed = 0;
  a.map.addEventListener('dispose',() => { disposed++; });
  assert.deepEqual(nextgenMaterialCacheStats(),{ tiles:1,textures:2,bytes:2*512*512*4,refs:2 });
  assert.equal(releaseNextgenMaterialDetail(a),true);
  assert.equal(disposed,0);
  assert.equal(releaseNextgenMaterialDetail(b),true);
  assert.equal(disposed,1);
  assert.equal(releaseNextgenMaterialDetail(b),false);
  assert.deepEqual(nextgenMaterialCacheStats(),ghost());
  applyNextgenMaterialDetail(a,'pc-high');
  assert.deepEqual(a.map.image.data.slice(2500,2800),colors);
  releaseNextgenMaterialDetail(a);
});

test('facade atlases keep their original colors and emissive windows; switching Ultra back frees desktop maps', () => {
  const wall = markNextgenMaterial(new THREE.MeshStandardMaterial({
    map:new THREE.Texture(), emissiveMap:new THREE.Texture(), roughness:0.8,
  }), 'city-atlas-masonry');
  const map = wall.map, lit = wall.emissiveMap;
  applyNextgenMaterialDetail(wall,'pc-ultra',{anisotropy:16});
  assert.equal(wall.map,map);
  assert.equal(wall.emissiveMap,lit);
  assert.equal(wall.bumpMap.image.width,1024);
  assert.equal(wall.bumpMap.anisotropy,16);
  assert.equal(nextgenMaterialCacheStats().textures,1);
  applyNextgenMaterialDetail(wall,'pc-high',{anisotropy:8});
  assert.equal(wall.bumpMap.image.width,512);
  assert.equal(nextgenMaterialCacheStats().tiles,1);
  applyNextgenMaterialDetail(wall,'mobile-low');
  assert.equal(wall.map,map);
  assert.equal(wall.emissiveMap,lit);
  assert.equal(wall.bumpMap,null);
  assert.deepEqual(nextgenMaterialCacheStats(),ghost());
});

test('metallic flake detail is small; base coat and current player paint survive a downgrade', () => {
  const car = vehiclePaint('#484b75',{roughness:0.24,metalness:0.58,clearcoat:0.9,clearcoatRoughness:0.12});
  const base = { roughness:car.roughness,metalness:car.metalness,clearcoat:car.clearcoat, clearcoatRoughness:car.clearcoatRoughness };
  applyNextgenMaterialDetail(car,'mobile-low');
  assert.equal(car.bumpMap,null);
  applyNextgenMaterialDetail(car,'pc-high',{anisotropy:8});
  assert.equal(car.bumpMap.image.width,128);
  assert.ok(car.roughness < base.roughness);
  assert.ok(car.metalness > base.metalness);
  assert.ok(car.clearcoatRoughness < base.clearcoatRoughness);
  car.color.set('#b23918');
  applyNextgenMaterialDetail(car,'mobile-low');
  assert.equal(car.color.getHexString(),'b23918');
  assert.equal(car.roughness,base.roughness);
  assert.equal(car.metalness,base.metalness);
  assert.equal(car.clearcoat,base.clearcoat);
  assert.equal(car.clearcoatRoughness,base.clearcoatRoughness);
  assert.equal(car.bumpMap,null);
  assert.deepEqual(nextgenMaterialCacheStats(),ghost());
});

test('newly streamed OSM facades can be remarked and dispose their own detail when the tile unloads', () => {
  const data = { buildings:[{ id:'tile-1', height:7, tags:{ height:'7' }, ring:[1,1,13,1,13,13,1,13] }] };
  let arrivals = 0;
  const stream = buildFootprintStream(data, {
    onBuildingsAdded(root) {
      arrivals++;
      root.traverse(node => { if (node.material) applyNextgenMaterialDetail(node.material,'pc-high'); });
    },
  });
  stream.update({ x:0,z:0 });
  assert.equal(arrivals,1);
  assert.equal(stream.stats.residentTiles,1);
  assert.equal(nextgenMaterialCacheStats().tiles,1);
  stream.update({ x:1800,z:1800 });
  assert.equal(stream.stats.residentTiles,0);
  assert.deepEqual(nextgenMaterialCacheStats(),ghost());
  stream.dispose();
});
