import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildStudioCharacter, updateStudioFace } from '../src/world/game/character-2026.js';
import { animateAvatar } from '../src/world/game/meshes.js';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';

test('both quality tiers draw genuine curved eyes, contoured sleeves and rounded soles', () => {
  const avatar = defaultAvatarConfig({ name: 'Jordan' });
  const hero = buildStudioCharacter(avatar);
  const mobile = buildStudioCharacter(avatar, { detail: 'mobile' });
  for (const person of [hero, mobile]) {
    const rig = person.userData.rig;
    assert.equal(rig.ankles.length, 2);
    for (const eye of rig.studio.eyes) {
      const iris = eye.getObjectByName('studio-eye-iris');
      assert.ok(iris?.isMesh, 'a named curved iris is present on each eye');
      iris.geometry.computeBoundingBox();
      assert.ok(iris.geometry.boundingBox.max.z - iris.geometry.boundingBox.min.z > .003);
      assert.ok(iris.material.isMeshStandardMaterial);
    }
    assert.equal(person.getObjectByName('garment-trouser-thigh-left').geometry.type, 'LatheGeometry');
    assert.equal(person.getObjectByName('garment-shoe-sole-left').geometry.type, 'BoxGeometry');
    assert.ok(person.getObjectByName('garment-shoe-sole-left').geometry.attributes.normal.count > 24);
  }
  const triangles = (person) => {
    let total = 0;
    person.traverse(node => { if (node.isMesh) total += (node.geometry.index?.count || node.geometry.attributes.position.count) / 3; });
    return total;
  };
  assert.ok(triangles(mobile) < triangles(hero));
  const material = (person) => person.getObjectByName('garment-trouser-thigh-left').material;
  assert.match(material(hero).customProgramCacheKey(), /chester-opening-pbr/);
  assert.doesNotMatch(material(mobile).customProgramCacheKey(), /chester-opening-pbr/);
});

test('gait bends opposite knees and ankles and speaking settles back to neutral', () => {
  const figure = buildStudioCharacter(defaultAvatarConfig());
  const rig = figure.userData.rig;
  animateAvatar(figure, { speed: 2.5, time: .18, delta: .18 });
  assert.notEqual(rig.ankles[0].rotation.x, rig.ankles[1].rotation.x);
  assert.notEqual(rig.knees[0].rotation.x, rig.knees[1].rotation.x);
  animateAvatar(figure, { speed: 0, pose: 'sit', time: 1 });
  assert.ok(rig.ankles.every(ankle => ankle.rotation.x === 0));
  animateAvatar(figure, { talking: true, time: .5 });
  assert.ok(rig.elbows[1].rotation.x > .4);
  updateStudioFace(figure, { talking: true, time: 1 });
  assert.ok(rig.studio.face.jawPivot.rotation.x > 0);
  animateAvatar(figure, { time: .55 });
  updateStudioFace(figure, { time: 1.05 });
  assert.ok(rig.elbows[1].rotation.x < .2);
  assert.equal(rig.studio.face.jawPivot.rotation.x, 0);
});
