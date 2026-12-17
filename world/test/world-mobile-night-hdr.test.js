import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FloatType } from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

const asset = file => new URL('../src/world/assets/2026/' + file, import.meta.url);
const load = async file => {
  const bytes = await readFile(asset(file));
  return { size: bytes.length, tex: new RGBELoader().setDataType(FloatType).parse(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  ) };
};
function energy({ width, height, data }) {
  const rgb = [0,0,0];
  let weight = 0;
  for (let y=0;y<height;y++) {
    const solidAngle = Math.sin(Math.PI*(y+.5)/height);
    weight += solidAngle*width;
    for (let x=0;x<width;x++) for (let c=0;c<3;c++) rgb[c] += solidAngle*data[(y*width+x)*4+c];
  }
  return rgb.map(c=>c/weight);
}

test('mobile night probe remains real linear Radiance and preserves source ambient color and energy',async()=>{
  const original=await load('sky_night_1k.hdr');
  const mobile=await load('sky_night_512.hdr');
  assert.deepEqual([original.tex.width,original.tex.height],[1024,512]);
  assert.deepEqual([mobile.tex.width,mobile.tex.height],[512,256]);
  assert.ok(mobile.size<550000 && mobile.size/original.size<.32);
  const parent=energy(original.tex), child=energy(mobile.tex);
  for (const [i,l] of child.entries()) {
    assert.ok(l>0);
    assert.ok(Math.abs(l/parent[i]-1)<.015, 'linear channel '+i+' energy shift');
  }
});
