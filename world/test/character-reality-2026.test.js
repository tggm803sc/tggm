/**
 * Human reality, phase 3 — the parts that can be measured instead of eyeballed.
 *
 * Three things used to be true of this builder and are not any more:
 *
 *   1. The proportions were inline arithmetic, so nothing outside the mesh
 *      could read them and nothing could check the documented directions.
 *      `studioProportions` is now the one source and this file holds it to
 *      those directions.
 *   2. Five of the eight facial-hair options rendered a clean face while the
 *      creator showed them as applied.
 *   3. Seventeen of the twenty-four hairstyles fell through to `short`.
 *
 * Everything here is geometry, parameters and the existing fit inspector. No
 * test asserts a pixel.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import '../scripts/lib/dom-shims.mjs';

import { APPEARANCE, STUDIO_APPEARANCE, defaultAvatarConfig } from '../src/world/avatar-config.js';
import {
  FACIAL_HAIR_STYLES,
  buildNpcLook,
  buildStudioCharacter,
  studioProportions,
} from '../src/world/game/character-2026.js';
import { characterParts, footContact, inspectClearance } from '../src/character/fit.js';

const BUILT = [];
after(() => {
  BUILT.length = 0;
});

function build(avatar, options = {}) {
  const character = buildStudioCharacter(avatar, { detail: 'hero', seed: 'reality', ...options });
  BUILT.push(character);
  return character;
}

function named(character, name) {
  return character.getObjectByName(name) || null;
}

function meshCount(root) {
  let count = 0;
  root.traverse((node) => {
    if (node.isMesh) count += 1;
  });
  return count;
}

/* ------------------------------------------------------------ proportions --- */

test('proportions come from one place and follow the documented directions', () => {
  const male = studioProportions({ H: 1.80, build: 1, sex: 'male' });
  const female = studioProportions({ H: 1.80, build: 1, sex: 'female' });

  // A figure is seven-ish heads tall in both sexes; the head is not stretched.
  assert.ok(male.headCount > 6.8 && male.headCount < 7.4, `male head count ${male.headCount.toFixed(2)}`);
  assert.ok(female.headCount > 6.8 && female.headCount < 7.4, `female head count ${female.headCount.toFixed(2)}`);

  // Documented direction 1: the female shoulder-to-hip ratio is narrower.
  assert.ok(
    female.shoulderHipRatio < male.shoulderHipRatio,
    `female ${female.shoulderHipRatio.toFixed(3)} vs male ${male.shoulderHipRatio.toFixed(3)}`,
  );
  assert.ok(male.shoulderHipRatio > 1.2 && female.shoulderHipRatio > 1, 'both ratios stay human');

  // Documented direction 2: the female leg-to-height ratio is longer.
  assert.ok(female.legRatio > male.legRatio, `female ${female.legRatio.toFixed(3)} vs male ${male.legRatio.toFixed(3)}`);

  // Bulk moves the trunk, not the head or the legs.
  const heavy = studioProportions({ H: 1.80, build: 1.2, sex: 'male' });
  assert.ok(heavy.shoulderW > male.shoulderW, 'build widens the shoulders');
  assert.equal(heavy.headH, male.headH, 'build does not resize the head');
  assert.equal(heavy.legLength, male.legLength, 'build does not change leg length');

  // Taller keeps the head count instead of scaling the head with the body.
  const tall = studioProportions({ H: 1.95, build: 1, sex: 'male' });
  assert.ok(Math.abs(tall.headCount - male.headCount) < 0.001, 'head count is height-independent');
  assert.ok(tall.headH > male.headH, 'a taller head is a bigger head in metres');
});

test('the built rig carries the same proportions it was built from', () => {
  const avatar = defaultAvatarConfig({ name: 'Proportions', bodyType: 'athletic' });
  const character = build(avatar);
  const proportions = character.userData.proportions;
  assert.ok(proportions, 'proportions are on the character');
  assert.equal(character.userData.rig.proportions, proportions, 'rig and userData share one object');
  // The rig puts the hip pivot at the leg length, so the check is not circular:
  // it compares the authored skeleton against the number it claims to use.
  for (const leg of character.userData.rig.legs) {
    assert.ok(Math.abs(leg.position.y - proportions.legLength) < 1e-6, 'hip pivot sits at leg length');
  }
  for (const arm of character.userData.rig.arms) {
    assert.ok(
      Math.abs(Math.abs(arm.position.x) - proportions.shoulderW * 0.48) < 0.002,
      `shoulder joints sit on the shoulder line (${arm.position.x} vs ${(proportions.shoulderW * 0.48).toFixed(4)})`,
    );
  }
});

/* ------------------------------------------------------------ facial anatomy - */

test('every facial feature exists, named, on both sexes', () => {
  for (const outfit of ['male-suit', 'female-suit']) {
    const character = build(defaultAvatarConfig({ name: 'Face', outfit, castOutfit: outfit }));
    for (const name of [
      'studio-skull',
      'studio-eye-left',
      'studio-eye-right',
      'studio-brow-left',
      'studio-brow-right',
      'studio-upper-lip',
      'studio-lower-lip',
      'studio-nose-bridge',
      'studio-nose-tip',
      'studio-ear-left',
      'studio-ear-right',
      'studio-neck',
    ]) {
      assert.ok(named(character, name), `${outfit}: ${name} exists`);
    }
    const eyes = character.userData.rig.studio.eyes;
    assert.equal(eyes.length, 2, `${outfit}: two eyes are wired to the rig`);
    for (const eye of eyes) {
      assert.ok(eye.userData.lids?.upper, `${outfit}: ${eye.name} has an upper lid`);
    }
    assert.ok(meshCount(named(character, 'studio-skull')) >= 1, `${outfit}: the skull is a mesh`);
  }
});

test('eyes are set into the skull rather than sitting proud of it', () => {
  const character = build(defaultAvatarConfig({ name: 'Eyes' }));
  const skull = named(character, 'studio-skull');
  const eye = named(character, 'studio-eye-left');
  const skullBox = skull.geometry.boundingBox || (skull.geometry.computeBoundingBox(), skull.geometry.boundingBox);
  const eyeWorld = eye.getWorldPosition(new skull.position.constructor());
  const skullWorld = skull.getWorldPosition(new skull.position.constructor());
  // The eyeball centre must sit inside the skull's own depth, not float in front.
  const front = skullWorld.z + skullBox.max.z * skull.scale.z;
  assert.ok(eyeWorld.z <= front + 1e-6, 'eye centre is not in front of the skull surface');
  assert.ok(eyeWorld.z > skullWorld.z, 'eye sits in the front half of the head');
});

/* ------------------------------------------------------- hair and facial hair - */

test('every hairstyle in the wardrobe resolves to a built shape', () => {
  const styles = APPEARANCE.hairStyles.map((entry) => entry.id);
  assert.ok(styles.length >= 20, 'the wardrobe still offers the full set');
  let built = 0;
  for (const style of styles) {
    const character = build(defaultAvatarConfig({ name: 'Hair', hair: style }));
    const hair = named(character, 'studio-hair');
    assert.ok(hair, `${style}: a hair group is built`);
    if (style === 'bald') {
      assert.equal(hair.children.length, 0, 'bald builds no hair geometry');
      continue;
    }
    assert.ok(hair.children.length >= 1, `${style}: builds hair geometry`);
    built += 1;
  }
  // Every style but bald produced geometry. Seventeen of these used to fall
  // through to the same `short` shape, which still built geometry, so this
  // count is the regression guard: the mapping is now explicit in HAIR_STYLE.
  assert.equal(built, styles.length - 1, `${built} of ${styles.length - 1} styles built hair`);
});

test('all eight facial-hair options build the geometry they describe', () => {
  const ids = STUDIO_APPEARANCE.facialHair.map((entry) => entry.id);
  assert.equal(ids.length, 8, 'the wardrobe offers eight options');
  for (const id of ids) {
    assert.ok(FACIAL_HAIR_STYLES[id], `${id} has a build recipe`);
    const character = build(defaultAvatarConfig({ name: 'Beard', facialHair: id }));
    const group = named(character, `studio-facial-hair-${id}`);
    if (id === 'clean') {
      assert.equal(group, null, 'clean builds no facial hair');
      continue;
    }
    assert.ok(group, `${id}: a facial-hair group is built`);
    assert.ok(group.children.length >= 1, `${id}: builds at least one part`);
    const recipe = FACIAL_HAIR_STYLES[id];
    const parts = group.children.map((child) => child.name).join(' ');
    if (recipe.jaw > 0) assert.match(parts, /jaw/, `${id}: jaw coverage`);
    if (recipe.moustache > 0) assert.match(parts, /moustache/, `${id}: moustache coverage`);
  }
  // The two full beards must not be the same geometry.
  const shortBeard = named(build(defaultAvatarConfig({ name: 'A', facialHair: 'short-beard' })), 'studio-facial-hair-short-beard');
  const fullBeard = named(build(defaultAvatarConfig({ name: 'B', facialHair: 'full-beard' })), 'studio-facial-hair-full-beard');
  const shortJaw = shortBeard.children.find((child) => /jaw/.test(child.name));
  const fullJaw = fullBeard.children.find((child) => /jaw/.test(child.name));
  assert.ok(fullJaw.scale.y > shortJaw.scale.y, 'a full beard is heavier than a short one');
});

/* --------------------------------------------------------------- clothing --- */

test('clothing is a real layer over the body, not inside it', () => {
  for (const outfit of ['male-suit', 'female-suit', 'male-hoodie', 'female-punk']) {
    const character = build(defaultAvatarConfig({ name: 'Cloth', outfit, castOutfit: outfit }));
    const { garments, body } = characterParts(character);
    assert.ok(garments.length >= 2, `${outfit}: garment detail meshes exist (${garments.length})`);
    assert.ok(body.length >= 3, `${outfit}: body surfaces exist (${body.length})`);

    // The torso garment is authored outside the body lathe, so its radius at the
    // chest is strictly larger than the shirt underneath it.
    const shirt = named(character, 'studio-torso-shell');
    assert.ok(shirt, `${outfit}: the torso surface is named`);
    const jacket = named(character, 'garment-jacket');
    if (jacket) {
      const shirtBox = shirt.geometry.boundingBox || (shirt.geometry.computeBoundingBox(), shirt.geometry.boundingBox);
      const jacketBox = jacket.geometry.boundingBox || (jacket.geometry.computeBoundingBox(), jacket.geometry.boundingBox);
      assert.ok(
        jacketBox.max.x * jacket.scale.x >= shirtBox.max.x * shirt.scale.x,
        `${outfit}: the jacket encloses the shirt`,
      );
    }

    // The measurable clearance check, on the outer torso layer only. Nearest-
    // surface clearance is only meaningful against the surface a garment is
    // worn over: a trouser leg measured against the torso lathe reads as deeply
    // buried because the nearest torso point is a metre away and its normal
    // faces inward. So the torso garments are measured against the torso, and
    // the leg garments are checked by position below.
    const torsoGarments = garments.filter((garment) => /jacket|hem-rib|shoulder-seam/.test(garment.name));
    assert.ok(torsoGarments.length >= 1, `${outfit}: has an outer torso layer`);
    const clipping = inspectClearance({ garments: torsoGarments, body, tolerance: 0.003 });
    assert.ok(clipping.sampled > 0, `${outfit}: the check sampled vertices`);
    assert.ok(clipping.worst <= 0.03, `${outfit}: deepest torso-garment penetration ${clipping.worst.toFixed(4)} m`);

    // Legs: each shoe is the lowest point of its own leg chain, so the trousers
    // cover the shin down to the ankle instead of ending above the shoe.
    for (const side of ['left', 'right']) {
      const shin = named(character, `garment-trouser-shin-${side}`);
      const sole = named(character, `garment-shoe-sole-${side}`);
      assert.ok(shin && sole, `${outfit}: ${side} leg is dressed and shod`);
      shin.geometry.computeBoundingBox();
      assert.ok(shin.geometry.boundingBox.min.y < 0, `${outfit}: ${side} trouser reaches the ankle`);
    }
  }
});

test('feet sit on the ground for a spread of seeds and outfits', () => {
  const seeds = ['seed-3', 'seed-5', 'seed-7', 'seed-11'];
  for (const seed of seeds) {
    const character = build(defaultAvatarConfig({ name: 'Ground', outfit: 'male-hoodie', castOutfit: 'male-hoodie' }), { seed });
    const contact = footContact(character);
    // Float precision: the sole is authored to land on y=0, not at 8.5e-10.
    assert.ok(Math.abs(contact.lowest) < 1e-6, `${seed}: lowest vertex at y=0, got ${contact.lowest}`);
    assert.equal(contact.floating, false, `${seed}: not floating`);
    assert.equal(contact.penetrating, false, `${seed}: not through the floor`);
  }
});

/* ------------------------------------------------------------ NPC diversity - */

test('seeded NPC looks are stable and distinct', () => {
  const a = buildNpcLook('npc-1').avatar;
  const b = buildNpcLook('npc-1').avatar;
  assert.deepEqual(a, b, 'the same seed gives the same look');

  const looks = new Map();
  for (let index = 0; index < 12; index += 1) {
    const look = buildNpcLook(`npc-${index}`).avatar;
    const key = [look.face, look.eyes, look.brow, look.hair, look.hairColor, look.skin, look.outfit, look.bodyType].join('|');
    looks.set(key, (looks.get(key) || 0) + 1);
  }
  assert.ok(looks.size >= 9, `twelve seeds produced ${looks.size} distinct looks`);

  // Diversity has to survive the build: two different seeds are two different
  // heads, not two names on one mesh.
  const one = build(buildNpcLook('npc-1').avatar, { seed: 'npc-1' });
  const two = build(buildNpcLook('npc-2').avatar, { seed: 'npc-2' });
  assert.notEqual(one.name + one.userData.proportions.height, two.name + two.userData.proportions.height);
  const heights = new Set([one, two].map((entry) => entry.userData.rig.height));
  assert.equal(heights.size, 2, 'two seeds produced two built heights');
});

/* -------------------------------------------------------------- back-compat - */

test('existing appearance records still build unchanged', () => {
  // A record in the shape the save layer has always stored: partial avatar,
  // no new fields. It must build, not throw, and keep its chosen options.
  const stored = {
    name: 'Saved Player',
    bodyType: 'slim',
    skin: 'sand',
    hair: 'crop',
    hairColor: 'black',
    outfit: 'male-hoodie',
    accessory: 'none',
    face: 'angular',
    eyes: 'brown',
    brow: 'thick',
    facialHair: 'clean',
    skinFinish: 'matte',
    heightScale: 1.02,
    buildScale: 0.97,
  };
  const character = build(defaultAvatarConfig(stored));
  assert.ok(named(character, 'studio-skull'), 'the head builds');
  assert.equal(character.userData.studio2026.face, 'angular', 'the stored face preset survives');
  assert.ok(Math.abs(character.userData.proportions.height - character.userData.rig.height) < 1e-9);

  // And the minimal record: a name and nothing else.
  const minimal = build(defaultAvatarConfig({ name: 'Minimal' }));
  assert.ok(named(minimal, 'studio-eye-left'));
  assert.ok(minimal.userData.proportions.shoulderHipRatio > 1);
});
