import assert from 'node:assert/strict';
import { createPlayerProfile, defaultAvatarConfig } from '../../src/world/avatar-config.js';
import { writeApartment } from '../../src/world/life/apartments.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../../src/world/save.js';
import { withWorldPosition } from '../../src/world/world-position.js';

/** Disposable saved checkpoint for a focused browser test. */
export function worldStorageState(base, { stage, scene, player, apartment }) {
  const avatar = defaultAvatarConfig({ name: 'Checkpoint QA' });
  const { profile } = createPlayerProfile({ avatar, backgroundId: 'graft', careerId: 'producer' });
  const { save } = createCareerSave({ profile, stage });
  const career = apartment ? writeApartment(save, apartment, 'browser-fixture') : save;
  const checkpoint = withWorldPosition(career, {
    version: 1, sceneId: `scene-${scene}`, mode: 'foot', player, vehicle: null,
  });
  const saved = new Map();
  assert.equal(writeSave(checkpoint, {
    getItem: key => saved.get(key),
    setItem: (key, value) => saved.set(key, value),
  }).ok, true);
  return { cookies: [], origins: [{ origin: new URL(base).origin, localStorage: [{ name: SAVE_KEY, value: saved.get(SAVE_KEY) }] }] };
}
