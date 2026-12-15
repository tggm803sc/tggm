import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { resolveCrowdPalette } from '../src/world/game/crowd-palette.js';
import { applyStarterWardrobe, starterClothWeights } from '../src/world/game/player-wardrobe.js';

test('clothing masks distinguish the starter jacket and denim from face, hair and sneakers', () => {
  const at=hex=>starterClothWeights(new THREE.Color(hex));
  assert.ok(at('#57543a').jacket>0.9);
  assert.ok(at('#26394f').denim>0.8);
  for (const hex of ['#b98265','#dda086','#5d3c24','#d1c9bb','#20201f']) {
    assert.ok(at(hex).jacket<0.05 && at(hex).denim<0.05, hex);
  }
});
test('the active player gets private colour uniforms without cloning the atlas or changing the source',()=>{
  const source=new THREE.MeshStandardMaterial({map:new THREE.Texture()});
  const build=()=>new THREE.SkinnedMesh(new THREE.BoxGeometry(),source);
  const a=build(),b=build();
  const [one]=applyStarterWardrobe(a,{top:'#223044',bottom:'#13181f'});
  const [two]=applyStarterWardrobe(b,{top:'#d9d4c6',bottom:'#262c35'});
  assert.equal(a.material,one);
  assert.notEqual(one,two);
  assert.equal(one.map,source.map);
  assert.equal(two.map,source.map);
  assert.equal(one.customProgramCacheKey(),two.customProgramCacheKey());
  assert.notEqual(one.customProgramCacheKey(),source.customProgramCacheKey());
  const template=()=>({uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <map_fragment>'});
  const aShader=template(),bShader=template();
  one.onBeforeCompile(aShader);
  two.onBeforeCompile(bShader);
  assert.match(aShader.fragmentShader,/uniform vec3 tggJacket/);
  assert.match(aShader.fragmentShader,/texture2D\( map, vMapUv \)/);
  assert.match(aShader.fragmentShader,/garmentDenim/);
  assert.match(aShader.fragmentShader,/float backJacket/);
  assert.ok(aShader.fragmentShader.includes('backJacket * seamCoverage'));
  assert.ok(aShader.fragmentShader.includes('fwidth(tggRest.x)'));
  assert.match(aShader.vertexShader,/tggRest = position/);
  assert.notEqual(aShader.uniforms.tggJacket.value.getHex(),bShader.uniforms.tggJacket.value.getHex());
});
test('untextured fallback and static assets are not retinted',()=>{
  const blank=new THREE.MeshStandardMaterial();
  const untextured=new THREE.SkinnedMesh(new THREE.BoxGeometry(),blank);
  const still=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({map:new THREE.Texture()}));
  const root=new THREE.Group().add(untextured,still);
  assert.deepEqual(applyStarterWardrobe(root,{top:'#ddd',bottom:'#122'}),[]);
  assert.equal(untextured.material,blank);
});

test('new starter looks reach the gameplay palette and old saves keep their fallback',()=>{
  const ids=['chester-canvas','studio-noir','green-room','night-drive'];
  const looks=ids.map(outfit=>resolveCrowdPalette({outfit}).outfit);
  assert.deepEqual(looks.map(look=>look.id),ids);
  assert.equal(new Set(looks.map(look=>look.top)).size,ids.length);
  assert.ok(looks.every(look=>/^#[0-9a-f]{6}$/.test(look.bottom)));
  assert.equal(resolveCrowdPalette({}).outfit.id,'street');
});
