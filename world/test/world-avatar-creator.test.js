import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyAvatarToSave,
  avatarOutfitId,
  createPlayerProfile,
  defaultAvatarConfig,
  validateAvatarConfig,
  FACE_RIG_CONTROLS,
  FACE_RIG_DEFAULTS,
  STUDIO_APPEARANCE,
  STUDIO_DEFAULTS,
  FACE_EXPRESSIONS,
  resolveFaceRig,
  resolveStudioLook,
  resolveFaceExpression,
} from '../src/world/avatar-config.js';
import {
  AVATAR_OUTFITS,
  CAST_CLIP_LIBRARY,
  CAST_OUTFITS,
} from '../src/world/game/character-catalog.js';
import { APPEARANCE_OPTIONS } from '../src/world/data/bible.js';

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

test('face rig controls are fully defined with min/max/step/default', () => {
  Object.entries(FACE_RIG_CONTROLS).forEach(([key, control]) => {
    assert.ok(typeof control.min === 'number', `${key} has min`);
    assert.ok(typeof control.max === 'number', `${key} has max`);
    assert.ok(typeof control.step === 'number', `${key} has step`);
    assert.ok(typeof control.default === 'number', `${key} has default`);
    assert.ok(control.default >= control.min && control.default <= control.max, `${key} default in range`);
    assert.ok(typeof control.label === 'string' && control.label.length > 0, `${key} has label`);
  });
  // Check we have the expected number of controls (24)
  assert.equal(Object.keys(FACE_RIG_CONTROLS).length, 24);
});

test('face rig defaults match control defaults', () => {
  Object.entries(FACE_RIG_CONTROLS).forEach(([key, control]) => {
    assert.equal(FACE_RIG_DEFAULTS[key], control.default);
  });
});

test('resolveFaceRig clamps values to control ranges', () => {
  const avatar = { faceRig: { jawWidth: 2.0, cheek: -0.5, eyeSpacing: 1.0 } };
  const resolved = resolveFaceRig(avatar);
  const jawControl = FACE_RIG_CONTROLS.jawWidth;
  const cheekControl = FACE_RIG_CONTROLS.cheek;
  assert.equal(resolved.jawWidth, jawControl.max);
  assert.equal(resolved.cheek, cheekControl.min);
  assert.equal(resolved.eyeSpacing, 1.0);
  // Unspecified controls get defaults
  Object.keys(FACE_RIG_CONTROLS).forEach(key => {
    assert.ok(Number.isFinite(resolved[key]), `${key} is finite`);
  });
});

test('resolveStudioLook falls back to defaults for unknown values', () => {
  const avatar = { face: 'unknown', eyes: 'invalid', brow: 'nope', facialHair: 'fake', skinFinish: 'bad' };
  const look = resolveStudioLook(avatar);
  assert.equal(look.face, STUDIO_DEFAULTS.face);
  assert.equal(look.eyes, STUDIO_DEFAULTS.eyes);
  assert.equal(look.brow, STUDIO_DEFAULTS.brow);
  assert.equal(look.facialHair, STUDIO_DEFAULTS.facialHair);
  assert.equal(look.skinFinish, STUDIO_DEFAULTS.skinFinish);
});

test('resolveFaceExpression accepts valid expressions and falls back', () => {
  assert.equal(resolveFaceExpression({ faceExpression: 'smile' }), 'smile');
  assert.equal(resolveFaceExpression({ faceExpression: 'neutral' }), 'neutral');
  assert.equal(resolveFaceExpression({ faceExpression: 'invalid' }), 'neutral');
  assert.equal(resolveFaceExpression({}), 'neutral');
});

test('expanded hair styles are available in appearance options', () => {
  const hairIds = APPEARANCE_OPTIONS.hairStyles.map(h => h.id);
  // Original styles
  assert.ok(hairIds.includes('crop'));
  assert.ok(hairIds.includes('fade'));
  assert.ok(hairIds.includes('curls'));
  assert.ok(hairIds.includes('locs'));
  assert.ok(hairIds.includes('bun'));
  assert.ok(hairIds.includes('waves'));
  assert.ok(hairIds.includes('bald'));
  // New styles
  assert.ok(hairIds.includes('buzz'));
  assert.ok(hairIds.includes('crew'));
  assert.ok(hairIds.includes('pixie'));
  assert.ok(hairIds.includes('undercut'));
  assert.ok(hairIds.includes('bob'));
  assert.ok(hairIds.includes('lob'));
  assert.ok(hairIds.includes('textured-crop'));
  assert.ok(hairIds.includes('side-part'));
  assert.ok(hairIds.includes('shag'));
  assert.ok(hairIds.includes('straight-long'));
  assert.ok(hairIds.includes('wavy-long'));
  assert.ok(hairIds.includes('curly-long'));
  assert.ok(hairIds.includes('braids'));
  assert.ok(hairIds.includes('cornrows'));
  assert.ok(hairIds.includes('twist-out'));
  assert.ok(hairIds.includes('frohawk'));
  assert.ok(hairIds.includes('ponytail'));
  // Total count
  assert.ok(hairIds.length >= 22);
});

test('expanded hair colors are available', () => {
  const colorIds = APPEARANCE_OPTIONS.hairColors.map(c => c.id);
  assert.ok(colorIds.includes('black'));
  assert.ok(colorIds.includes('dark-brown'));
  assert.ok(colorIds.includes('brown'));
  assert.ok(colorIds.includes('light-brown'));
  assert.ok(colorIds.includes('auburn'));
  assert.ok(colorIds.includes('copper'));
  assert.ok(colorIds.includes('blonde'));
  assert.ok(colorIds.includes('dark-blonde'));
  assert.ok(colorIds.includes('platinum'));
  assert.ok(colorIds.includes('silver'));
  assert.ok(colorIds.includes('white'));
  assert.ok(colorIds.includes('red'));
  assert.ok(colorIds.includes('strawberry'));
  assert.ok(colorIds.includes('teal'));
  assert.ok(colorIds.includes('blue'));
  assert.ok(colorIds.includes('pink'));
  assert.ok(colorIds.includes('purple'));
  assert.ok(colorIds.includes('green'));
  assert.ok(colorIds.length >= 18);
});

test('expanded skin tones are available', () => {
  const skinIds = APPEARANCE_OPTIONS.skinTones.map(s => s.id);
  assert.ok(skinIds.includes('porcelain'));
  assert.ok(skinIds.includes('pale'));
  assert.ok(skinIds.includes('sand'));
  assert.ok(skinIds.includes('light'));
  assert.ok(skinIds.includes('amber'));
  assert.ok(skinIds.includes('olive'));
  assert.ok(skinIds.includes('tan'));
  assert.ok(skinIds.includes('umber'));
  assert.ok(skinIds.includes('mahogany'));
  assert.ok(skinIds.includes('espresso'));
  assert.ok(skinIds.includes('deep-brown'));
  assert.ok(skinIds.includes('dark'));
  assert.ok(skinIds.length >= 12);
});

test('expanded body types are available', () => {
  const bodyIds = APPEARANCE_OPTIONS.bodyTypes.map(b => b.id);
  assert.ok(bodyIds.includes('slim'));
  assert.ok(bodyIds.includes('athletic'));
  assert.ok(bodyIds.includes('broad'));
  assert.ok(bodyIds.includes('compact'));
  assert.ok(bodyIds.includes('lean'));
  assert.ok(bodyIds.includes('curvy'));
  assert.ok(bodyIds.includes('tall'));
  assert.ok(bodyIds.includes('stocky'));
  assert.ok(bodyIds.length >= 8);
});

test('expanded accessories are available', () => {
  const accessoryIds = APPEARANCE_OPTIONS.accessories.map(a => a.id);
  assert.ok(accessoryIds.includes('none'));
  assert.ok(accessoryIds.includes('chain'));
  assert.ok(accessoryIds.includes('glasses'));
  assert.ok(accessoryIds.includes('sunglasses'));
  assert.ok(accessoryIds.includes('cap'));
  assert.ok(accessoryIds.includes('beanie'));
  assert.ok(accessoryIds.includes('phones'));
  assert.ok(accessoryIds.includes('watch'));
  assert.ok(accessoryIds.includes('necklace'));
  assert.ok(accessoryIds.includes('earrings'));
  assert.ok(accessoryIds.includes('backpack'));
  assert.ok(accessoryIds.length >= 11);
});

test('studio appearance has expanded face shapes', () => {
  const faceIds = STUDIO_APPEARANCE.face.map(f => f.id);
  assert.ok(faceIds.includes('oval'));
  assert.ok(faceIds.includes('angular'));
  assert.ok(faceIds.includes('round'));
  assert.ok(faceIds.includes('long'));
  assert.ok(faceIds.includes('square'));
  assert.ok(faceIds.includes('heart'));
  assert.ok(faceIds.includes('diamond'));
  assert.ok(faceIds.length === 7);
});

test('studio appearance has expanded eye colors', () => {
  const eyeIds = STUDIO_APPEARANCE.eyes.map(e => e.id);
  assert.ok(eyeIds.includes('brown'));
  assert.ok(eyeIds.includes('dark-brown'));
  assert.ok(eyeIds.includes('hazel'));
  assert.ok(eyeIds.includes('green'));
  assert.ok(eyeIds.includes('blue'));
  assert.ok(eyeIds.includes('grey'));
  assert.ok(eyeIds.includes('amber'));
  assert.ok(eyeIds.includes('violet'));
  assert.ok(eyeIds.length === 8);
});

test('studio appearance has expanded facial hair options', () => {
  const facialHairIds = STUDIO_APPEARANCE.facialHair.map(f => f.id);
  assert.ok(facialHairIds.includes('clean'));
  assert.ok(facialHairIds.includes('stubble'));
  assert.ok(facialHairIds.includes('short-beard'));
  assert.ok(facialHairIds.includes('full-beard'));
  assert.ok(facialHairIds.includes('goatee'));
  assert.ok(facialHairIds.includes('mustache'));
  assert.ok(facialHairIds.includes('chin-strap'));
  assert.ok(facialHairIds.includes('designer-stubble'));
  assert.ok(facialHairIds.length === 8);
});

test('studio appearance has expanded brow types', () => {
  const browIds = STUDIO_APPEARANCE.brow.map(b => b.id);
  assert.ok(browIds.includes('straight'));
  assert.ok(browIds.includes('arched'));
  assert.ok(browIds.includes('thick'));
  assert.ok(browIds.includes('soft'));
  assert.ok(browIds.includes('sharp'));
  assert.ok(browIds.includes('bushy'));
  assert.ok(browIds.length === 6);
});

test('face expressions expanded', () => {
  const exprIds = FACE_EXPRESSIONS.map(e => e.id);
  assert.ok(exprIds.includes('neutral'));
  assert.ok(exprIds.includes('smile'));
  assert.ok(exprIds.includes('frown'));
  assert.ok(exprIds.includes('surprised'));
  assert.ok(exprIds.includes('thinking'));
  assert.ok(exprIds.includes('listen'));
  assert.ok(exprIds.includes('angry'));
  assert.ok(exprIds.includes('sad'));
  assert.ok(exprIds.includes('confident'));
  assert.ok(exprIds.includes('tired'));
  assert.ok(exprIds.length === 10);
});

test('applyAvatarToSave preserves all save data when updating avatar', () => {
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
      avatar: defaultAvatarConfig({ name: 'Old Name' }),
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
    bodyType: 'curvy',
    skin: 'olive',
    hair: 'braids',
    hairColor: 'copper',
    outfit: 'stage',
    accessory: 'necklace',
    face: 'heart',
    eyes: 'green',
    brow: 'arched',
    facialHair: 'clean',
    skinFinish: 'glow',
    faceRig: { jawWidth: 1.1, cheek: 1.2, eyeSpacing: 1.05 },
    heightScale: 1.08,
    buildScale: 0.98,
  });

  const result = applyAvatarToSave(career, next);
  assert.equal(result.ok, true);

  // Avatar fields updated
  assert.equal(result.save.profile.avatar.name, 'Nia Vale');
  assert.equal(result.save.profile.avatar.bodyType, 'curvy');
  assert.equal(result.save.profile.avatar.skin, 'olive');
  assert.equal(result.save.profile.avatar.hair, 'braids');
  assert.equal(result.save.profile.avatar.hairColor, 'copper');
  assert.equal(result.save.profile.avatar.outfit, 'stage');
  assert.equal(result.save.profile.avatar.accessory, 'necklace');
  assert.equal(result.save.profile.avatar.face, 'heart');
  assert.equal(result.save.profile.avatar.eyes, 'green');
  assert.equal(result.save.profile.avatar.brow, 'arched');
  assert.equal(result.save.profile.avatar.facialHair, 'clean');
  assert.equal(result.save.profile.avatar.skinFinish, 'glow');
  assert.equal(result.save.profile.avatar.faceRig.jawWidth, 1.1);
  assert.equal(result.save.profile.avatar.faceRig.cheek, 1.2);
  assert.equal(result.save.profile.avatar.heightScale, 1.08);
  assert.equal(result.save.profile.avatar.buildScale, 0.98);

  // Career data preserved
  assert.deepEqual(result.save.progress, career.progress);
  assert.deepEqual(result.save.world, career.world);
  assert.deepEqual(result.save.releases, career.releases);
  assert.equal(result.save.profile.cash, 4820);
  assert.equal(result.save.profile.xp, 6400);
  assert.equal(result.save.profile.reputation, 91);
  assert.deepEqual(result.save.profile.skills, career.profile.skills);
});
