import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyAvatarToSave,
  avatarOutfitId,
  createPlayerProfile,
  defaultAvatarConfig,
  validateAvatarConfig,
} from '../src/world/avatar-config.js';
import {
  AVATAR_OUTFITS,
  CAST_CLIP_LIBRARY,
  CAST_OUTFITS,
} from '../src/world/game/character-catalog.js';

const legacyAvatar = () => {
  const avatar = defaultAvatarConfig({ name: 'Nia Vale' });
  delete avatar.castOutfit;
  return avatar;
};

test('the creator offers exactly the outfits the district renders', () => {
  assert.deepEqual(AVATAR_OUTFITS.map((entry) => entry.id), CAST_OUTFITS);
  AVATAR_OUTFITS.forEach((entry) => {
    assert.ok(entry.label.length > 4);
    assert.ok(entry.wear.length > 5);
    assert.ok(entry.body === 'male' || entry.body === 'female');
  });
  // The inspector lists the real shared library, dance included.
  assert.ok(CAST_CLIP_LIBRARY.some((entry) => entry.clip === 'Dance_Loop'));
});

test('a default avatar is valid and names a catalogued outfit', () => {
  const avatar = defaultAvatarConfig();
  assert.ok(CAST_OUTFITS.includes(avatar.castOutfit));
  assert.equal(validateAvatarConfig(avatar).ok, true);
  assert.equal(avatarOutfitId(avatar), avatar.castOutfit);
});

test('saves from before the creator resolve to a real outfit', () => {
  const avatar = legacyAvatar();
  assert.equal(avatar.castOutfit, undefined);
  assert.ok(CAST_OUTFITS.includes(avatarOutfitId(avatar)));
  assert.equal(validateAvatarConfig(avatar).ok, true, 'legacy avatars stay loadable');
  const result = createPlayerProfile({ avatar, backgroundId: 'graft', careerId: 'artist' });
  assert.equal(result.ok, true);
  assert.ok(CAST_OUTFITS.includes(avatarOutfitId(result.profile.avatar)));
});

test('an unknown authored outfit is refused', () => {
  const avatar = defaultAvatarConfig({ name: 'Nia Vale', castOutfit: 'male-mech' });
  const check = validateAvatarConfig(avatar);
  assert.equal(check.ok, false);
  assert.match(check.errors.join(' '), /outfit/i);
});

test('saving a look touches only the player appearance', () => {
  const career = {
    profile: {
      id: 'profile-1',
      name: 'Old Name',
      careerId: 'producer',
      careerLabel: 'Music Producer',
      cash: 4820,
      reputation: 91,
      xp: 6400,
      energy: 63,
      skills: { production: 6, business: 3 },
      avatar: legacyAvatar(),
    },
    progress: {
      level: 9,
      xp: 6400,
      missionsCompleted: ['m1-01-deadline-gate-9', 'm1-02-the-room'],
      missionsUnlocked: ['m1-03-play-it-for-the-city'],
      districtsUnlocked: ['runway', 'studio-row'],
      chapterId: 'ch1-arrival',
    },
    world: {
      day: 12,
      hour: 3,
      bookings: { day: 11, offers: [{ id: 'offer-1' }], history: [{ id: 'gig-1', paid: 1200 }] },
      relationships: { maya: { trust: 42 } },
      career: { careerId: 'producer', gigs: 17, history: [{ day: 9 }] },
    },
    releases: [{ id: 'release-1', title: 'Signal' }],
    revision: 7,
    modified: 100,
  };

  const next = defaultAvatarConfig({
    name: 'Nia Vale',
    castOutfit: 'female-punk',
    heightScale: 1.04,
    buildScale: 0.94,
  });
  const result = applyAvatarToSave(career, next);
  assert.equal(result.ok, true);

  assert.equal(result.save.profile.avatar.castOutfit, 'female-punk');
  assert.equal(result.save.profile.name, 'Nia Vale');
  assert.deepEqual(result.save.progress, career.progress);
  assert.deepEqual(result.save.world, career.world);
  assert.deepEqual(result.save.releases, career.releases);
  assert.equal(result.save.profile.cash, 4820);
  assert.equal(result.save.profile.xp, 6400);
  assert.equal(result.save.profile.reputation, 91);
  assert.deepEqual(result.save.profile.skills, career.profile.skills);
  assert.equal(result.save.revision, 7, 'the slot revision is the writer’s business');
  assert.notEqual(result.save.modified, career.modified);
});

test('an invalid look cannot reach the save', () => {
  const save = { profile: { name: 'Nia', avatar: defaultAvatarConfig() } };
  const result = applyAvatarToSave(save, defaultAvatarConfig({ name: '' }));
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /name/i);
  assert.equal(applyAvatarToSave(null, defaultAvatarConfig()).ok, false);
});
