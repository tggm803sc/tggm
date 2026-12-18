import { BODY_SCULPT_CONTROLS, resolveBodySculpt } from './avatar/body-sculpt.js';
/**
 * Player identity: appearance, background, career and the derived career start.
 *
 * The avatar is stored as parameters, never a baked mesh, so the same profile
 * rebuilds the character across PC and mobile profiles and survives a save.
 */
import {
  APPEARANCE_OPTIONS,
  BACKGROUNDS,
  CAREERS,
  backgroundById,
  careerById,
} from './data/bible.js';
import { CAST_OUTFITS } from './game/character-catalog.js';
import { PLAYER_IDENTITY_IDS, identityById, resolvePlayerIdentity } from './game/identity-library.js';
import { normalizeDrip } from './avatar/drip.js';

const find = (list, id) => list.find((entry) => entry.id === id) || null;

/**
 * Studio 2026 face controls. Kept here rather than in the mesh builder so the
 * save layer, the creator and the city all read one list, and so the character
 * module can import it without a cycle.
 */
export const STUDIO_APPEARANCE = {
  face: [
    { id: 'oval', label: 'Oval' },
    { id: 'angular', label: 'Angular' },
    { id: 'round', label: 'Round' },
    { id: 'long', label: 'Long' },
    { id: 'square', label: 'Square' },
    { id: 'heart', label: 'Heart' },
    { id: 'diamond', label: 'Diamond' },
  ],
  eyes: [
    { id: 'brown', label: 'Brown', color: '#4a2c18' },
    { id: 'dark-brown', label: 'Dark Brown', color: '#2d1b14' },
    { id: 'hazel', label: 'Hazel', color: '#7a6b32' },
    { id: 'green', label: 'Green', color: '#3f6b45' },
    { id: 'blue', label: 'Blue', color: '#5d87a8' },
    { id: 'grey', label: 'Grey', color: '#7d8b94' },
    { id: 'amber', label: 'Amber', color: '#c47d2e' },
    { id: 'violet', label: 'Violet', color: '#7a4aa3' },
  ],
  brow: [
    { id: 'straight', label: 'Straight', arch: 0.2, thick: 1 },
    { id: 'arched', label: 'Arched', arch: 0.62, thick: 0.9 },
    { id: 'thick', label: 'Thick', arch: 0.24, thick: 1.45 },
    { id: 'soft', label: 'Soft', arch: 0.16, thick: 0.72 },
    { id: 'sharp', label: 'Sharp', arch: 0.8, thick: 1.1 },
    { id: 'bushy', label: 'Bushy', arch: 0.3, thick: 1.6 },
  ],
  facialHair: [
    { id: 'clean', label: 'Clean Shaven' },
    { id: 'stubble', label: 'Stubble' },
    { id: 'short-beard', label: 'Short Beard' },
    { id: 'full-beard', label: 'Full Beard' },
    { id: 'goatee', label: 'Goatee' },
    { id: 'mustache', label: 'Mustache' },
    { id: 'chin-strap', label: 'Chin Strap' },
    { id: 'designer-stubble', label: 'Designer Stubble' },
  ],
  skinFinish: [
    { id: 'matte', label: 'Matte' },
    { id: 'satin', label: 'Satin' },
    { id: 'glow', label: 'Glow' },
  ],
};

/** Defaults for saves written before Studio 2026 existed. */
export const STUDIO_DEFAULTS = {
  face: 'oval',
  eyes: 'brown',
  brow: 'straight',
  facialHair: 'clean',
  skinFinish: 'satin',
};

/**
 * Continuous shape controls for the Studio 2026 face rig. These are real
 * geometry controls (jaw, cheek, eye spacing/size, nose, mouth, hairline); the
 * runtime pivots are described in character-2026.js. They are not blendshapes.
 */
export const FACE_RIG_CONTROLS = Object.freeze({
  // Face structure
  jawWidth: { label: 'Jaw width', min: 0.8, max: 1.2, step: 0.01, default: 1 },
  cheek: { label: 'Cheekbones', min: 0.7, max: 1.3, step: 0.01, default: 1 },
  browRidge: { label: 'Brow ridge', min: 0.65, max: 1.35, step: 0.01, default: 1 },
  foreheadWidth: { label: 'Forehead width', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  foreheadHeight: { label: 'Forehead height', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  chinWidth: { label: 'Chin width', min: 0.8, max: 1.2, step: 0.01, default: 1 },
  chinHeight: { label: 'Chin height', min: 0.8, max: 1.2, step: 0.01, default: 1 },
  // Eyes
  eyeSpacing: { label: 'Eye spacing', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  eyeSize: { label: 'Eye size', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  eyeAspect: { label: 'Eye shape', min: 0.8, max: 1.2, step: 0.01, default: 1 },
  eyeAngle: { label: 'Eye angle', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  // Nose
  noseLength: { label: 'Nose length', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  noseWidth: { label: 'Nose width', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  noseBridgeWidth: { label: 'Nose bridge', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  noseTipWidth: { label: 'Nose tip width', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  noseTipHeight: { label: 'Nose tip height', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  nostrilWidth: { label: 'Nostril width', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  // Mouth
  mouthWidth: { label: 'Mouth width', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  lipThickness: { label: 'Lip thickness', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  upperLipHeight: { label: 'Upper lip height', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  lowerLipHeight: { label: 'Lower lip height', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  smileWidth: { label: 'Smile width', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  // Ears
  earSize: { label: 'Ear size', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  earAngle: { label: 'Ear angle', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  earProtrusion: { label: 'Ear protrusion', min: 0.85, max: 1.15, step: 0.01, default: 1 },
  // Hairline
  hairline: { label: 'Hairline', min: 0, max: 1, step: 0.01, default: 0 },
  undertone: { label: 'Skin undertone (cool to warm)', min: 0.8, max: 1.2, step: 0.01, default: 1 },
  freckles: { label: 'Freckles', min: 0, max: 1, step: 0.01, default: 0 },
  cheekScar: { label: 'Cheek scar', min: 0, max: 1, step: 0.01, default: 0 },
});

export const FACE_RIG_DEFAULTS = Object.freeze(
  Object.fromEntries(Object.entries(FACE_RIG_CONTROLS).map(([key, control]) => [key, control.default])),
);

export const FACE_EXPRESSIONS = Object.freeze([
  { id: 'neutral', label: 'Neutral' },
  { id: 'smile', label: 'Smile' },
  { id: 'frown', label: 'Frown' },
  { id: 'surprised', label: 'Surprised' },
  { id: 'thinking', label: 'Thinking' },
  { id: 'listen', label: 'Listening' },
  { id: 'angry', label: 'Angry' },
  { id: 'sad', label: 'Sad' },
  { id: 'confident', label: 'Confident' },
  { id: 'tired', label: 'Tired' },
]);

export function resolveFaceRig(avatar = {}) {
  const raw = avatar?.faceRig && typeof avatar.faceRig === 'object' ? avatar.faceRig : {};
  return Object.fromEntries(
    Object.entries(FACE_RIG_CONTROLS).map(([key, control]) => [
      key,
      Math.min(control.max, Math.max(control.min, Number(raw[key]) || control.default)),
    ]),
  );
}

export function resolveFaceExpression(avatar = {}) {
  return FACE_EXPRESSIONS.some((entry) => entry.id === avatar?.faceExpression)
    ? avatar.faceExpression
    : 'neutral';
}

/** Resolve the face controls, tolerating old or partial saves. */
export function resolveStudioLook(avatar = {}) {
  const pick = (key) =>
    (STUDIO_APPEARANCE[key].some((entry) => entry.id === avatar[key]) ? avatar[key] : STUDIO_DEFAULTS[key]);
  return {
    face: pick('face'),
    eyes: pick('eyes'),
    brow: pick('brow'),
    facialHair: pick('facialHair'),
    skinFinish: pick('skinFinish'),
  };
}

export function defaultAvatarConfig(overrides = {}) {
  return {
    name: 'Newcomer',
    bodyType: 'athletic',
    skin: 'umber',
    hair: 'fade',
    hairColor: 'black',
    outfit: 'street',
    accessory: 'none',
    ...STUDIO_DEFAULTS,
    // The authored modular outfit the district renders for this player. Absent
    // from saves written before the avatar creator existed; `avatarOutfitId`
    // resolves those to the first catalogue outfit.
    castOutfit: CAST_OUTFITS[0],
    // Which body the world renders. The licensed CC0 rig is the default; the
    // Studio 2026 procedural body remains the editable fallback.
    bodySource: 'licensed',
    // Character Identity 2.0: the selectable real asset. Older saves have no
    // id and resolve to Casual Man without a migration.
    identityId: 'casual-man-cc0',
    faceRig: { ...FACE_RIG_DEFAULTS },
    faceExpression: 'neutral',
    heightScale: 1,
    buildScale: 1,
    wingspanScale: 1,
    muscleDefinition: .5,
    accent: '#7cf6c9',
    ...overrides,
  };
}

export function validateAvatarConfig(avatar) {
  const errors = [];
  if (!avatar || typeof avatar !== 'object') return { ok: false, errors: ['Avatar settings are missing.'] };
  const name = String(avatar.name || '').trim();
  if (name.length < 2) errors.push('Name needs at least two characters.');
  if (name.length > 24) errors.push('Name must be 24 characters or fewer.');
  if (!find(APPEARANCE_OPTIONS.bodyTypes, avatar.bodyType)) errors.push('Choose a body type.');
  if (!find(APPEARANCE_OPTIONS.skinTones, avatar.skin)) errors.push('Choose a skin tone.');
  if (!find(APPEARANCE_OPTIONS.hairStyles, avatar.hair)) errors.push('Choose a hair style.');
  if (!find(APPEARANCE_OPTIONS.hairColors, avatar.hairColor)) errors.push('Choose a hair colour.');
  if (!find(APPEARANCE_OPTIONS.outfits, avatar.outfit)) errors.push('Choose an outfit.');
  if (!find(APPEARANCE_OPTIONS.accessories, avatar.accessory)) errors.push('Choose an accessory option.');
  if (avatar.castOutfit != null && !CAST_OUTFITS.includes(avatar.castOutfit)) errors.push('Choose an authored outfit.');
  if (avatar.bodySource != null && !['licensed', 'procedural'].includes(avatar.bodySource)) {
    errors.push('Choose a valid body source.');
  }
  if (avatar.identityId != null && !PLAYER_IDENTITY_IDS.includes(avatar.identityId)) {
    errors.push('Choose a valid identity.');
  }
  if (avatar.faceRig != null) {
    if (typeof avatar.faceRig !== 'object') {
      errors.push('Face rig controls must be an object.');
    } else {
      Object.entries(FACE_RIG_CONTROLS).forEach(([key, control]) => {
        if (avatar.faceRig[key] == null) return;
        const value = Number(avatar.faceRig[key]);
        if (!Number.isFinite(value) || value < control.min || value > control.max) {
          errors.push(`${control.label} must be between ${control.min} and ${control.max}.`);
        }
      });
    }
  }
  if (avatar.faceExpression != null && !FACE_EXPRESSIONS.some((entry) => entry.id === avatar.faceExpression)) {
    errors.push('Choose a valid expression.');
  }
  const identity = identityById(avatar.identityId);
  if (identity?.kind === 'authored' && avatar.castOutfit != null && !identity.outfits.some((entry) => entry.id === avatar.castOutfit)) {
    errors.push(`${identity.label} does not include that outfit.`);
  }
  // Studio 2026 fields are optional so pre-2026 saves stay valid; when present
  // they must name a real option rather than silently rendering something else.
  Object.entries(STUDIO_APPEARANCE).forEach(([key, options]) => {
    if (avatar[key] == null) return;
    if (!find(options, avatar[key])) errors.push(`Choose a valid ${key.replace(/([A-Z])/g, ' $1').toLowerCase()}.`);
  });
  if (!(Number(avatar.heightScale) >= 0.85 && Number(avatar.heightScale) <= 1.15)) errors.push('Height scale must be 0.85–1.15.');
  if (!(Number(avatar.buildScale) >= 0.85 && Number(avatar.buildScale) <= 1.15)) errors.push('Build scale must be 0.85–1.15.');
  for (const key of ['wingspanScale','muscleDefinition']) {
    if (avatar[key] == null) continue; // Older careers keep the neutral defaults.
    const {label,min,max}=BODY_SCULPT_CONTROLS[key];
    const value=avatar[key];
    if ((typeof value!=='number'&&(typeof value!=='string'||!value.trim()))||
      !Number.isFinite(Number(value))||Number(value)<min||Number(value)>max)
      errors.push(`${label} must be between ${min} and ${max}.`);
  }
  return { ok: errors.length === 0, errors };
}

/** The authored outfit the player figure wears; legacy saves fall back cleanly. */
export function avatarOutfitId(avatar) {
  return CAST_OUTFITS.includes(avatar?.castOutfit) ? avatar.castOutfit : CAST_OUTFITS[0];
}

/**
 * Replace only the player's look in a save.
 *
 * The avatar lives at `profile.avatar`, so an edit carries cash, xp, skill,
 * reputation, bookings, relationships and progression through untouched. The
 * revision stays with the slot: the caller's normal `writeSave` guard still
 * decides whether this tab may write.
 */
export function applyAvatarToSave(save, avatar) {
  if (!save?.profile) return { ok: false, errors: ['No career to update.'] };
  const check = validateAvatarConfig(avatar);
  if (!check.ok) return { ok: false, errors: check.errors };
  const name = String(avatar.name).trim();
  const identity = resolvePlayerIdentity(avatar);
  const nextAvatar = {
    ...(save.profile.avatar || {}),
    ...avatar,
    name,
    castOutfit: identity.kind === 'authored' ? identity.assetId : avatarOutfitId(avatar),
    identityId: identity.id,
    bodySource: identity.kind === 'procedural' ? 'procedural' : 'licensed',
    faceRig: resolveFaceRig(avatar),
    faceExpression: resolveFaceExpression(avatar),
    ...resolveBodySculpt({...save.profile.avatar,...avatar}),
    ...(avatar.drip != null ? { drip: normalizeDrip(avatar.drip) } : {}),
  };
  return {
    ok: true,
    save: {
      ...save,
      profile: { ...save.profile, name, avatar: nextAvatar },
      modified: Date.now(),
    },
  };
}

/** Resolve the raw palette the 3D avatar builder needs. */
export function resolveAvatarPalette(avatar) {
  const body = find(APPEARANCE_OPTIONS.bodyTypes, avatar.bodyType) || APPEARANCE_OPTIONS.bodyTypes[0];
  const skin = find(APPEARANCE_OPTIONS.skinTones, avatar.skin) || APPEARANCE_OPTIONS.skinTones[0];
  const hair = find(APPEARANCE_OPTIONS.hairStyles, avatar.hair) || APPEARANCE_OPTIONS.hairStyles[0];
  const hairColor = find(APPEARANCE_OPTIONS.hairColors, avatar.hairColor) || APPEARANCE_OPTIONS.hairColors[0];
  const outfit = find(APPEARANCE_OPTIONS.outfits, avatar.outfit) || APPEARANCE_OPTIONS.outfits[0];
  const accessory = find(APPEARANCE_OPTIONS.accessories, avatar.accessory) || APPEARANCE_OPTIONS.accessories[0];
  return {
    body,
    skin,
    hair,
    hairColor,
    outfit,
    accessory,
    studio: resolveStudioLook(avatar),
    faceRig: resolveFaceRig(avatar),
    faceExpression: resolveFaceExpression(avatar),
    identity: resolvePlayerIdentity(avatar),
    height: Number(body.height) * resolveBodySculpt(avatar).heightScale,
    build: Number(body.build) * resolveBodySculpt(avatar).buildScale,
    bodySculpt: resolveBodySculpt(avatar),
    accent: avatar.accent || outfit.accent,
  };
}

/**
 * Create the career-start profile. Background effects are applied exactly once
 * and clamped so no combination can start with negative cash or energy.
 */
export function createPlayerProfile({ avatar, backgroundId, careerId, now = Date.now() } = {}) {
  const check = validateAvatarConfig(avatar);
  if (!check.ok) return { ok: false, errors: check.errors };
  const career = careerById(careerId);
  if (!career) return { ok: false, errors: ['Choose a career.'] };
  const background = backgroundById(backgroundId);
  if (!background) return { ok: false, errors: ['Choose a background.'] };

  const effects = background.effects || {};
  const skills = { ...career.startingSkills };
  if (effects.skill && skills[effects.skill] != null) skills[effects.skill] += 2;

  const profile = {
    id: `profile-${now.toString(36)}`,
    name: String(avatar.name).trim(),
    avatar: { ...avatar, ...resolveBodySculpt(avatar), name: String(avatar.name).trim() },
    backgroundId: background.id,
    careerId: career.id,
    careerLabel: career.label,
    districtId: background.district,
    cash: Math.max(0, career.startingCash + (effects.cash || 0)),
    energy: Math.min(100, 70 + (effects.energy || 0)),
    reputation: Math.max(0, career.startingReputation + (effects.reputation || 0)),
    xp: 0,
    skills,
    contacts: 2 + (effects.contacts || 0),
    vehicles: [],
    ownedProperty: null,
    releases: [],
    createdAt: now,
    day: 1,
    hour: 23,
  };
  return { ok: true, profile, career, background };
}

export const LEVEL_THRESHOLDS = [0, 300, 700, 1200, 1800, 2500, 3400, 4400, 5600, 7000, 8600];

export function levelForXp(xp) {
  const value = Math.max(0, Number(xp) || 0);
  let level = 1;
  for (let index = 0; index < LEVEL_THRESHOLDS.length; index += 1) {
    if (value >= LEVEL_THRESHOLDS[index]) level = index + 1;
  }
  const floor = LEVEL_THRESHOLDS[level - 1];
  const ceiling = LEVEL_THRESHOLDS[level] ?? floor + 2000;
  return {
    level,
    title: careerRank(level),
    xp: value,
    floor,
    ceiling,
    intoLevel: value - floor,
    needed: ceiling - floor,
    percent: Math.min(100, Math.round(((value - floor) / Math.max(ceiling - floor, 1)) * 100)),
  };
}

export function careerRank(level) {
  const ranks = ['Unknown', 'Open Mic', 'Local Feature', 'Session Player', 'Room Holder', 'Headliner', 'City Sound', 'Name in Lights', 'Meridian Signature'];
  return ranks[Math.min(Math.max(level - 1, 0), ranks.length - 1)];
}

export const CAREER_OPTIONS = CAREERS;
export const BACKGROUND_OPTIONS = BACKGROUNDS;
export const APPEARANCE = APPEARANCE_OPTIONS;
/** The creator and the street share these; a look cannot be saved unseen. */
export const STUDIO_OPTIONS = STUDIO_APPEARANCE;
