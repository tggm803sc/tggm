import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createCrowd, CROWD_HAIRS, CROWD_SKINS } from '../src/world/game/crowd-figures.js';

function originalStyle(index, seed) {
  const raw = Math.sin((index + 1) * 12.9898 + (seed + 31) * 78.233) * 43758.5453;
  return Math.floor((raw - Math.floor(raw)) * 3);
}

test('one original hairstyle per actor is submitted at the original pose and color', () => {
  const count = 24, seed = 23;
  const crowd = createCrowd({ count, seed });
  for (let i=0;i<count;i++) crowd.place(i,{ x:12+i, z:-7+i, heading: i/4, lift: i/16 });
  crowd.flush();
  const hair = crowd.meshes.filter(m => m.name.startsWith('crowd-hair-'));
  const [body] = crowd.meshes;
  const actorMatrix = new THREE.Matrix4(), hairMatrix = new THREE.Matrix4();
  const hairColor = new THREE.Color();
  assert.equal(hair.length,3);
  assert.equal(hair.reduce((n,m)=>n+m.instanceMatrix.count,0),count);
  for (const visible of [count, 7, 1, 0, 13, count]) {
    crowd.setVisible(visible);
    assert.equal(body.count,visible);
    assert.equal(hair.reduce((n,m)=>n+m.count,0),visible);
    const slots = [0,0,0];
    for (let i=0;i<visible;i++) {
      const style = originalStyle(i,seed);
      const slot = slots[style]++;
      body.getMatrixAt(i,actorMatrix);
      hair[style].getMatrixAt(slot,hairMatrix);
      assert.deepEqual(hairMatrix.elements,actorMatrix.elements);
      hair[style].getColorAt(slot,hairColor);
      const exact = new THREE.Color(CROWD_HAIRS[(i*5+2)%CROWD_HAIRS.length]);
      assert.ok(hairColor.toArray().every((v,k)=>Math.abs(v-exact.toArray()[k])<1e-6));
    }
    hair.forEach((m,i)=>{
      assert.equal(m.count,slots[i]);
      assert.equal(m.visible,m.count>0);
    });
  }
  crowd.place(2,{x:81,z:5,heading:0.8,lift:0.4});
  crowd.flush();
  const style = originalStyle(2,seed);
  const slot = [0,1].filter(i=>originalStyle(i,seed)===style).length;
  hair[style].getMatrixAt(slot,hairMatrix);
  body.getMatrixAt(2,actorMatrix);
  assert.deepEqual(hairMatrix.elements,actorMatrix.elements);
});

test('single-character proxies do not submit unassigned hair buffers', () => {
  const crowd = createCrowd({ count: 1, seed: 24 });
  crowd.place(0,{x:0,z:0});
  crowd.setVisible(1);
  const hair = crowd.meshes.filter(m => m.name.startsWith('crowd-hair-'));
  assert.equal(hair.filter(m=>m.visible).length,1);
  assert.equal(hair.reduce((n,m)=>n+m.instanceMatrix.count,0),1);
});

test('default crowds cycle all skin tones deterministically; a single-tone proxy stays unchanged', () => {
  const seed = 23;
  const count = CROWD_SKINS.length;
  const colorsOf = (crowd) => {
    const head = crowd.meshes[3];
    const color = new THREE.Color();
    return Array.from({ length: crowd.count }, (_, index) => {
      head.getColorAt(index, color);
      return '#' + color.getHexString();
    });
  };
  const crowd = createCrowd({ count, seed });
  const sameCrowd = createCrowd({ count, seed });
  const palette = colorsOf(crowd);
  assert.deepEqual(new Set(palette), new Set(CROWD_SKINS));
  assert.deepEqual(colorsOf(sameCrowd), palette);
  const override = '#b98265';
  const singleTone = createCrowd({ count, seed, skins: [override] });
  assert.deepEqual(colorsOf(singleTone), Array(count).fill(override));
  assert.equal(singleTone.meshes.length, crowd.meshes.length);
});
