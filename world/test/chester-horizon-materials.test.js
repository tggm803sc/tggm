import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildFootprints } from '../src/world/geo/buildings.js';
import { buildRealPlace } from '../src/world/geo/district.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { chesterVisibility } from '../src/world/game/chester-visibility.js';

const source=JSON.parse(await readFile(new URL('../public/geo/chester.json',import.meta.url),'utf8'));

test('Chester horizon footprints carry bounded, spatially tiled roof and wall maps on Mobile Low',async()=>{
  const place=await buildRealPlace('chester',{dataset:source,quality:'mobile-low',radius:900});
  const group=place.root.getObjectByName('geo-buildings');
  const names=group.children.filter(m=>m.material.map).map(m=>m.material.map.name).sort();
  assert.deepEqual(names,[
    'chester-finish-brick','chester-finish-clapboard','chester-finish-limestone','chester-finish-shingles',
  ]);
  assert.equal(group.children.length,5);
  for(const child of group.children.filter(m=>m.material.map)){
    const values=child.geometry.getAttribute('uv').array;
    assert.ok(Array.from(values.slice(0,24)).some(n=>Math.abs(n)>1),'UVs tile across real metres');
  }
  assert.ok(group.getObjectByName('buildings:glazing'));
  place.dispose();
});

test('Material upgrade preserves the original Chester occupancy and never opts other slugs in',()=>{
  const a=buildFootprints(source,{quality:'low'});
  const b=buildFootprints({...source,slug:'charlotte'},{quality:'low'});
  assert.deepEqual(a.colliders,b.colliders);
  assert.equal(a.stats.buildings,b.stats.buildings);
  assert.equal(a.stats.triangles-b.stats.triangles,a.stats.glazingQuads*2);
  assert.ok(a.stats.glazingQuads<=192);
  assert.ok(b.group.children.every(m=>!m.material.map));
  a.dispose();b.dispose();
});

test('Chester Free Roam mounts the courthouse and textured downtown before background geo responds',()=>{
  const town=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
  const streets=town.root.getObjectByName('chester-historic-downtown');
  const storefronts=town.root.getObjectByName('chester-downtown-architecture');
  assert.ok(streets?.visible&&storefronts?.visible);
  const stone=storefronts.children.find(o=>o.name.endsWith('-limestone'));
  const brick=storefronts.children.find(o=>o.name.endsWith('-brick'));
  assert.equal(stone?.material.map.name,'chester-finish-limestone');
  assert.equal(brick?.material.map.name,'chester-finish-brick');
  assert.ok(chesterVisibility('scene-neighborhood',{near:10,far:60,clip:140}).near>800);
  town.geo?.dispose();
});
