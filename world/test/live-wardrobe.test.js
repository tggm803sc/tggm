import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { normalizeDrip, resolveDrip } from '../src/world/avatar/drip.js';
import { saveLook, loadLook } from '../src/world/avatar/wardrobe.js';
import { defaultAvatarConfig, applyAvatarToSave } from '../src/world/avatar-config.js';
import { mountPlayerDrip } from '../src/world/game/player-drip-mesh.js';
import { applyStarterWardrobe } from '../src/world/game/player-wardrobe.js';

describe('live wardrobe', () => {
  const look = { top:'chester-hoodie', chain:'gold-rope', sneakers:'uptown-hi', hair:'short-locs', hairColor:'copper' };
  it('accepts known IDs only and leaves old careers on the original look', () => {
    assert.deepEqual(normalizeDrip({ top: 'impostor', hair: 'short-locs', hall: 'bogus' }),
      {...normalizeDrip(), hair:'short-locs'});
    assert.equal(resolveDrip().top.color, undefined);
    assert.equal(resolveDrip(look).top.label, 'Chester hoodie');
  });
  it('keeps every layer in saved looks and the career without touching progression', () => {
    const avatar = defaultAvatarConfig();
    const original = { revision:3, profile:{ avatar, cash:100 }, world:{ entry:{stage:'family-home'} } };
    const outcome = applyAvatarToSave(original, { ...avatar, drip:look });
    assert.equal(outcome.ok, true);
    assert.equal(outcome.save.world, original.world);
    assert.equal(outcome.save.revision, 3);
    assert.equal(outcome.save.profile.cash, 100);
    assert.equal(original.profile.avatar.drip, undefined);
    const persisted = JSON.parse(JSON.stringify(outcome.save));
    assert.deepEqual(persisted.profile.avatar.drip, normalizeDrip(look));
    const wardrobe = JSON.parse(JSON.stringify(saveLook(null, 'look-1', persisted.profile.avatar)));
    assert.deepEqual(loadLook(wardrobe, 'look-1').appearance.drip, normalizeDrip(look));
  });
  it('packs private apparel and hair under bones without touching the shared model', () => {
    const model = new THREE.Group(), rig = new THREE.Group();
    const head = new THREE.Bone(), spine = new THREE.Bone();
    head.name = 'Head'; spine.name = 'Spine';
    head.position.set(0, 155, 0); spine.position.set(0, 110, 0);
    rig.scale.setScalar(.01); rig.add(head, spine); model.add(rig);
    assert.equal(mountPlayerDrip(model, resolveDrip()).meshes.length, 0);
    const kit = mountPlayerDrip(model, resolveDrip(look));
    assert.equal(kit.meshes.length, 4);
    const hair = kit.meshes.find(mesh => mesh.name.endsWith('hair'));
    const chain = kit.meshes.find(mesh => mesh.name.endsWith('chain'));
    assert.equal(hair.parent, head);
    assert.equal(chain.parent, spine);
    const b = new THREE.Box3().setFromObject(hair);
    assert.ok(b.max.y >= 1.8 && b.max.y < 1.86 && b.min.y >= 1.63);
    head.position.y += 10;
    model.updateMatrixWorld(true);
    const shifted = new THREE.Box3().setFromObject(hair);
    assert.ok(Math.abs(shifted.max.y-b.max.y-.1)<1e-6, 'hair must follow the head bone');
    const hatted = mountPlayerDrip(model, resolveDrip({...look,hat:'chester-cap'}));
    assert.ok(hatted.meshes.some(mesh => mesh.name === 'player-drip-hat'));
    assert.ok(!hatted.meshes.some(mesh => mesh.name === 'player-drip-hair'));
    kit.dispose(); hatted.dispose();
    assert.equal(head.children.length + spine.children.length, 0);
  });
  it('tints only a private copy of the licensed material using mutable-free uniforms', () => {
    const material = new THREE.MeshStandardMaterial({map:new THREE.Texture()});
    const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), material);
    const group = new THREE.Group(); group.add(mesh);
    const privateMaterial = applyStarterWardrobe(group, { top:'#2a2f3a', bottom:'#101015' },
      { sneakerColor:'#ffff00' }, resolveDrip(look))[0];
    assert.notEqual(mesh.material, material);
    assert.equal(privateMaterial.map, material.map);
    const shader = { vertexShader:'#include <common>\n#include <begin_vertex>', fragmentShader:'#include <common>\n#include <map_fragment>', uniforms:{} };
    privateMaterial.onBeforeCompile(shader);
    assert.equal(shader.uniforms.tggHasSneakers.value, 1);
    assert.equal(shader.uniforms.tggClipGroom.value, 1);
    assert.match(shader.vertexShader,/tggClipGroom \* crownMask/);
    assert.equal(shader.uniforms.tggHoodie.value, 1);
    assert.equal(shader.uniforms.tggSneaker.value.getHexString(), '7b3139');
    assert.equal(shader.uniforms.tggHairTint.value.getHexString(), 'bd693a');
    assert.match(shader.fragmentShader, /hairMask/);
    privateMaterial.dispose();
  });
});
