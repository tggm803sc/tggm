/** Export the actual authored browser home layout without generating replacement geometry. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { installDom } from '../test/fixtures/headless-dom.js';
import { buildFamilyHome,HOME_ROOMS,HOME_ANCHORS } from '../src/world/game/family-home.js';

installDom();
const out=process.argv[2];
assert.ok(out,'an explicit disposable output directory is required');
await mkdir(out,{recursive:true});
const home=buildFamilyHome({settings:{dynamicLights:0},includeThresholdView:false});
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const shape=(c,i)=>{
  const item={id:i,tag:typeof c.tag==='string'?c.tag:'untagged'};
  for(const k of ['minX','maxX','minZ','maxZ']){
    assert.ok(finite(c[k]),'invalid authored collider '+i+' '+k);
    item[k]=c[k];
  }
  assert.ok(item.maxX>=item.minX&&item.maxZ>=item.minZ);
  for(const k of ['minY','maxY','top'])if(finite(c[k]))item[k]=c[k];
  return item;
};
const colliders=home.colliders.map(shape);
assert.ok(colliders.length>25);
assert.ok(HOME_ROOMS.some(x=>x.id==='bedroom')&&HOME_ROOMS.some(x=>x.id==='garage'));
assert.ok(HOME_ANCHORS.some(x=>x.id==='bed')&&HOME_ANCHORS.some(x=>x.id==='door'));
const manifest={schema:1,commit:process.env.GITHUB_SHA??null,source:'world/src/world/game/family-home.js: buildFamilyHome + HOME_ROOMS + HOME_ANCHORS',
  units:'metres',axes:{x:'east',y:'up',z:'south'},nativeCoordinateConversion:'UNTESTED',
  rooms:HOME_ROOMS,anchors:HOME_ANCHORS,spawn:home.spawn,bounds:home.bounds,
  colliders,cameraBlockers:(home.cameraBlockers??[]).map(shape),
  note:'Browser collision rectangles are reference data, not Unreal collision or navmesh proof. Dynamic door state, vertical extents absent in source, lights, NPCs and interaction bindings require separate native work.',
  nativeMap:'NOT_GENERATED',nativeGameplay:'UNTESTED'};
await writeFile(join(out,'chester-family-house-layout.json'),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({rooms:manifest.rooms.length,anchors:manifest.anchors.length,colliders:colliders.length,cameraBlockers:manifest.cameraBlockers.length,spawn:manifest.spawn,nativeGameplay:manifest.nativeGameplay}));
