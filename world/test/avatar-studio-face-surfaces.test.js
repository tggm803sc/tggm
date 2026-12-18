import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { buildStudioCharacter } from '../src/world/game/character-2026.js';
import { sculptSkinColor } from '../src/world/avatar/studio-face-surfaces.js';

test('optional face marks are retained as one bounded mesh on the sculpted skull',()=>{
  const neutral=buildStudioCharacter(defaultAvatarConfig(),{detail:'mobile'});
  assert.equal(neutral.getObjectByName('studio-face-marks'),undefined);
  const shaped=buildStudioCharacter({...defaultAvatarConfig(),faceRig:{
    browRidge:1.35, eyeAspect:1.2, freckles:.85, cheekScar:1, undertone:1.16,
  }},{detail:'mobile'});
  const marks=shaped.getObjectByName('studio-face-marks');
  assert.ok(marks?.isMesh);
  assert.ok(marks.geometry.attributes.position.count<=32*6*3);
  assert.ok(marks.geometry.attributes.position.count>100);
  assert.ok(shaped.getObjectByName('studio-eye-left').scale.y>neutral.getObjectByName('studio-eye-left').scale.y);
  assert.notEqual(shaped.getObjectByName('studio-skull').geometry.attributes.position.array.join(','),
    neutral.getObjectByName('studio-skull').geometry.attributes.position.array.join(','));
  assert.equal(sculptSkinColor('#a26a4f'), '#a26a4f');
  assert.notEqual(sculptSkinColor('#a26a4f',.8),sculptSkinColor('#a26a4f',1.2));
});
