import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, Group, MeshStandardMaterial, SkinnedMesh, Texture, BoxGeometry } from 'three';
import { createCareerSave, defaultStorage, loadSave, writeSave } from '../src/world/save.js';
import { equipStreetballGear, readStreetballMerch, streetballLabelClout,
  unequipStreetballGear, withStreetballGearAppearance } from '../src/world/streetball-merch.js';
import { applyStarterWardrobe } from '../src/world/game/player-wardrobe.js';

const starters = ['chester-court-lows', 'west-end-crew-jacket'];
const highTops = 'eighty-eight-ones';
const jacket = 'tgg-headliner-jacket';
const publicTrack = (id) => ({ id, status: 'released', release: { channel: 'independent' } });
function career(rep = 0, tracks = []) {
  const { save } = createCareerSave({ now: 1, profile: {
    id: 'local-merch-test', name: 'Jordan', cash: 200, careerId: 'artist', avatar: { outfit: 'streetwear' },
  } });
  return { ...save, world: { ...save.world, streetball: { rep }, music: { tracks } } };
}

test('starter drops require court rep; headliner drops require both rep and distinct releases', () => {
  assert.equal(equipStreetballGear(career(), starters[0]).ok, false);
  assert.equal(equipStreetballGear(career(2), starters[0]).ok, true);
  assert.equal(equipStreetballGear(career(2), starters[1]).ok, false);
  assert.equal(equipStreetballGear(career(3), starters[1]).ok, true);
  const tracks = [publicTrack('a'), publicTrack('a'), { id: 'b', status: 'unreleased' }, { id: 'c', status: 'released' }];
  assert.equal(streetballLabelClout(career(12, tracks)), 1);
  assert.equal(equipStreetballGear(career(0, tracks), highTops).ok, false);
  assert.equal(equipStreetballGear(career(12), highTops).ok, false);
  assert.equal(equipStreetballGear(career(12, tracks), highTops).ok, true);
  assert.equal(equipStreetballGear(career(12, tracks), jacket).ok, false);
  assert.equal(equipStreetballGear(career(12, [...tracks, publicTrack('d')]), jacket).ok, true);
});

test('equipment survives real save-slot roundtrip without charging or modifying base looks', () => {
  const initial = career(12, [publicTrack('a'), publicTrack('b')]);
  const sneakers = equipStreetballGear(initial, highTops);
  assert.equal(sneakers.ok, true);
  const both = equipStreetballGear(sneakers.save, jacket);
  assert.equal(both.ok, true);
  assert.deepEqual(initial.profile, both.save.profile);
  assert.deepEqual(initial.progress, both.save.progress);
  assert.equal(initial.world.streetballMerch, undefined);
  const duplicate = equipStreetballGear(both.save, jacket);
  assert.equal(duplicate.save, both.save);
  const storage = defaultStorage();
  assert.equal(writeSave(both.save, storage).ok, true);
  const restored = loadSave('slot-1', storage);
  assert.equal(restored.ok, true);
  assert.deepEqual(readStreetballMerch(restored.save).equipped, { sneakers: highTops, apparel: jacket });
  assert.equal(withStreetballGearAppearance(restored.save.profile.avatar, restored.save).streetballGear.sneakerColor, '#6037af');
  const removed = unequipStreetballGear(restored.save, 'sneakers');
  assert.deepEqual(readStreetballMerch(removed.save).equipped, { sneakers: null, apparel: jacket });
  assert.equal(unequipStreetballGear(removed.save, 'sneakers').save, removed.save);
  assert.equal(unequipStreetballGear(removed.save, '__proto__').ok, false);
});

test('corrupt or unearned equipment is not applied to a figure', () => {
  const save = career(8);
  save.world.streetballMerch = { equipped: { sneakers: jacket, apparel: jacket } };
  assert.deepEqual(readStreetballMerch(save).equipped, { sneakers: null, apparel: null });
  assert.deepEqual(withStreetballGearAppearance({ streetballGear: { jacketColor: '#ffffff' } }, save), {});
  assert.equal(equipStreetballGear(save, '__proto__').ok, false);
  assert.deepEqual(readStreetballMerch().equipped, { sneakers: null, apparel: null });
});

test('approved rig tint uses private materials and an opt-in bind-pose sneaker mask', () => {
  const root = new Group();
  const shared = new MeshStandardMaterial({ map: new Texture() });
  const wearer = new SkinnedMesh(new BoxGeometry(), shared);
  const other = new SkinnedMesh(wearer.geometry, shared);
  root.add(wearer);
  const [privateMaterial] = applyStarterWardrobe(root, { top: '#414141', bottom: '#334455' }, {
    sneakerColor: '#087d73', soleColor: '#dbff98', jacketColor: '#ad3621', jacketTrim: '#ffd39a',
  });
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader: '#include <common>\n#include <map_fragment>' };
  privateMaterial.onBeforeCompile(shader);
  assert.equal(wearer.material, privateMaterial);
  assert.equal(other.material, shared);
  assert.equal(privateMaterial.map, shared.map);
  assert.equal(shader.uniforms.tggHasSneakers.value, 1);
  assert.equal(shader.uniforms.tggHasCrew.value, 1);
  assert.ok(new Color('#087d73').equals(shader.uniforms.tggSneaker.value));
  assert.match(shader.vertexShader, /tggRest = position/);
  assert.match(shader.fragmentShader, /float shoe.*tggRest\.y/);
});
