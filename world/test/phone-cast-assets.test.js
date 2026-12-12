import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PLAYER_IDENTITIES } from '../src/world/game/identity-library.js';
import { CAST_CLIP_LIBRARY } from '../src/world/game/character-catalog.js';
const files = new URL('../src/world/assets/characters/cast/', import.meta.url);
const loader = new GLTFLoader();
const load = async name => {
  const data = await readFile(new URL(name+'.glb',files));
  const gltf = await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
  return { data, gltf };
};
test('all cast outfits retain their real skinned bodies and listed shipped bytes', async () => {
  const outfits = PLAYER_IDENTITIES.filter(e=>e.id==='quaternius-male'||e.id==='quaternius-female').flatMap(e=>e.outfits);
  assert.equal(outfits.length,4);
  for(const outfit of outfits){
    const {data,gltf}=await load(outfit.id);
    assert.equal(data.length,outfit.bytes);
    assert.equal(createHash('sha256').update(data).digest('hex'),outfit.sha256);
    const meshes=[];
    gltf.scene.traverse(node=>{if(node.isSkinnedMesh)meshes.push(node);});
    assert.ok(meshes.length>=4);
    assert.ok(meshes.every(node=>node.skeleton.bones.length===62&&node.geometry.attributes.skinWeight.count>0));
  }
});
test('the complete clip library still plays and household assets fit the download budget', async () => {
  const {data,gltf}=await load('cast-clips');
  assert.deepEqual(gltf.animations.map(a=>a.name).sort(),CAST_CLIP_LIBRARY.map(a=>a.clip).sort());
  assert.ok(gltf.animations.every(a=>a.tracks.length>0&&a.duration>0));
  const familyBytes=data.length+(await Promise.all(['female-suit','male-hoodie','female-punk']
    .map(n=>readFile(new URL(n+'.glb',files))))).reduce((sum,f)=>sum+f.length,0);
  assert.ok(familyBytes<1_700_000, 'household outfit and clip payload: '+familyBytes);
});
