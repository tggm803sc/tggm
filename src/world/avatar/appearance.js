/**
 * TGG Avatar Studio — appearance schema (Phase 1/2).
 *
 * One description of every field a player character is made of, derived from
 * the live constants in `avatar-config.js` rather than a second hand-written
 * list. The studio UI renders its controls from `appearanceSchema()`; the save
 * layer keeps writing the same flat `profile.avatar` object it always has, so
 * existing identities, old saves and the city renderer are untouched.
 *
 * Deliberately pure: no three.js, no DOM, no storage. Numbers come in as
 * numbers and go out clamped, options come in as ids and go out resolved, and
 * nothing here can throw on a malformed save.
 */

import {
  APPEARANCE,
  FACE_EXPRESSIONS,
  FACE_RIG_CONTROLS,
  FACE_RIG_DEFAULTS,
  STUDIO_APPEARANCE,
  defaultAvatarConfig,
} from '../avatar-config.js';
import { CAST_OUTFITS } from '../game/character-catalog.js';
import { PLAYER_IDENTITY_IDS } from '../game/identity-library.js';

/** Bumped when the shape of a saved appearance changes, not when options change. */
export const APPEARANCE_SCHEMA_VERSION = 2;

const HEX = /^#[0-9a-f]{6}$/i;
const IDENTITY_SOURCE = [
  { id: 'licensed', label: 'Licensed rig' },
  { id: 'procedural', label: 'Studio 2026' },
];

/** Which studio tab every continuous face control belongs to. */
const RIG_GROUPS = Object.freeze({
  jawWidth: 'structure',
  cheek: 'structure',
  foreheadWidth: 'structure',
  foreheadHeight: 'structure',
  chinWidth: 'structure',
  chinHeight: 'structure',
  eyeSpacing: 'eyes',
  eyeSize: 'eyes',
  eyeAngle: 'eyes',
  noseLength: 'nose',
  noseWidth: 'nose',
  noseBridgeWidth: 'nose',
  noseTipWidth: 'nose',
  noseTipHeight: 'nose',
  nostrilWidth: 'nose',
  mouthWidth: 'mouth',
  lipThickness: 'mouth',
  upperLipHeight: 'mouth',
  lowerLipHeight: 'mouth',
  smileWidth: 'mouth',
  earSize: 'ears',
  earAngle: 'ears',
  earProtrusion: 'ears',
  hairline: 'grooming',
});

const pickField = (id, label, group, options, fallback) => {
  // The schema default is the value a save actually has when the field was
  // never set — not simply the first option, which differs for hair and skin.
  const configured = defaultAvatarConfig()[id];
  const fallbackId = fallback ?? (options.some((entry) => entry.id === configured) ? configured : options[0]?.id);
  return {
    id,
    label,
    group,
    type: 'pick',
    options: options.map((entry) => ({ id: entry.id, label: entry.label })),
    default: fallbackId,
    path: [id],
  };
};

const rangeField = (id, label, group, { min, max, step, default: fallback }, path = [id]) => ({
  id: path.join('.'),
  field: id,
  label,
  group,
  type: 'range',
  min,
  max,
  step,
  default: fallback,
  path,
});

let cachedSchema = null;

/**
 * Every editable field, in the order the studio shows them: identity, body,
 * the six face groups, grooming, then style. `path` is how the value is stored
 * on the saved avatar (`faceRig.jawWidth` lives at `avatar.faceRig.jawWidth`).
 */
export function appearanceSchema() {
  if (cachedSchema) return cachedSchema;
  const rig = Object.entries(FACE_RIG_CONTROLS).map(([key, control]) =>
    rangeField(key, control.label, RIG_GROUPS[key] || 'structure', control, ['faceRig', key]),
  );
  const byGroup = {};
  rig.forEach((field) => {
    (byGroup[field.group] ||= []).push(field);
  });

  cachedSchema = Object.freeze([
    pickField('identityId', 'Identity', 'identity', PLAYER_IDENTITY_IDS.map((id) => ({ id, label: id }))),
    pickField('castOutfit', 'Authored outfit', 'identity', CAST_OUTFITS.map((id) => ({ id, label: id }))),
    pickField('bodySource', 'Body source', 'identity', IDENTITY_SOURCE),
    pickField('bodyType', 'Build', 'body', APPEARANCE.bodyTypes),
    rangeField('heightScale', 'Height', 'body', { min: 0.85, max: 1.15, step: 0.01, default: 1 }),
    rangeField('buildScale', 'Frame', 'body', { min: 0.85, max: 1.15, step: 0.01, default: 1 }),
    pickField('face', 'Face shape', 'structure', STUDIO_APPEARANCE.face),
    ...(byGroup.structure || []),
    pickField('brow', 'Brow shape', 'eyes', STUDIO_APPEARANCE.brow),
    ...(byGroup.eyes || []),
    ...(byGroup.nose || []),
    ...(byGroup.mouth || []),
    pickField('faceExpression', 'Expression', 'mouth', FACE_EXPRESSIONS),
    ...(byGroup.ears || []),
    pickField('skin', 'Skin tone', 'complexion', APPEARANCE.skinTones),
    pickField('skinFinish', 'Skin finish', 'complexion', STUDIO_APPEARANCE.skinFinish),
    pickField('eyes', 'Eye colour', 'complexion', STUDIO_APPEARANCE.eyes),
    pickField('hair', 'Hair style', 'grooming', APPEARANCE.hairStyles),
    pickField('hairColor', 'Hair colour', 'grooming', APPEARANCE.hairColors),
    pickField('facialHair', 'Facial hair', 'grooming', STUDIO_APPEARANCE.facialHair),
    ...(byGroup.grooming || []),
    pickField('outfit', 'Outfit', 'style', APPEARANCE.outfits),
    pickField('accessory', 'Accessory', 'style', APPEARANCE.accessories),
    {
      id: 'accent',
      field: 'accent',
      label: 'Accent colour',
      group: 'style',
      type: 'color',
      default: defaultAvatarConfig().accent,
      path: ['accent'],
    },
  ]);
  return cachedSchema;
}

const readPath = (source, path) => {
  let value = source;
  for (const key of path) {
    if (value == null || typeof value !== 'object') return undefined;
    value = value[key];
  }
  return value;
};

const snap = (value, step) => {
  if (!(step > 0)) return value;
  const snapped = Math.round(value / step) * step;
  return Number(snapped.toFixed(4));
};

const cleanName = (value) => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < 2) return defaultAvatarConfig().name;
  return text.slice(0, 24);
};

/** Deterministic 32-bit PRNG so a seed reproduces a look exactly. */
const mulberry32 = (seed) => {
  let state = Math.trunc(Number(seed) || 0) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

/** The look an avatar has when nothing was ever chosen — identical to old saves. */
export function defaultAppearance() {
  const base = defaultAvatarConfig();
  return {
    ...base,
    name: cleanName(base.name),
    faceRig: { ...FACE_RIG_DEFAULTS },
    schemaVersion: APPEARANCE_SCHEMA_VERSION,
  };
}

const cleanOption = (field, value) => {
  const id = typeof value === 'string' ? value.trim() : '';
  if (!id) return field.default;
  const known = field.options?.length ? field.options.some((entry) => entry.id === id) : true;
  // An identity a newer build wrote is kept rather than silently replaced; the
  // alternative is deleting the player's character on a version skew.
  if (field.id === 'identityId' && id.length <= 64) return id;
  return known ? id : field.default;
};

const cleanValue = (field, raw) => {
  switch (field.type) {
    case 'range': {
      const value = Number(raw);
      if (!Number.isFinite(value)) return field.default;
      return Math.min(field.max, Math.max(field.min, snap(value, field.step)));
    }
    case 'color':
      return typeof raw === 'string' && HEX.test(raw.trim()) ? raw.trim().toLowerCase() : field.default;
    case 'pick':
    default:
      return cleanOption(field, raw);
  }
};

/**
 * Turn anything into a complete, in-range appearance. Never throws, drops keys
 * the schema does not own, and is round-trip stable: normalising twice gives
 * the same object as normalising once.
 */
export function normaliseAppearance(input = {}) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const output = defaultAppearance();
  for (const field of appearanceSchema()) {
    const raw = readPath(source, field.path);
    if (raw === undefined || raw === null || raw === '') continue;
    const value = cleanValue(field, raw);
    if (field.path.length === 1) output[field.path[0]] = value;
    else output[field.path[0]] = { ...output[field.path[0]], [field.path[1]]: value };
  }
  if (source.name !== undefined) output.name = cleanName(source.name);
  output.schemaVersion = APPEARANCE_SCHEMA_VERSION;
  return output;
}

/**
 * Bring a stored avatar up to the current schema.
 *
 * A v1 save has no `schemaVersion`; everything it recognises is carried over
 * exactly — most importantly `identityId`, which decides which body a player
 * has been living in. `migrated` is false only when the save was already v2.
 */
export function migrateAppearance(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const version = Number(source.schemaVersion);
  const appearance = normaliseAppearance(source);
  return {
    appearance,
    schemaVersion: APPEARANCE_SCHEMA_VERSION,
    migrated: version !== APPEARANCE_SCHEMA_VERSION,
  };
}

/** A seeded look. Same seed always produces the same character. */
export function randomAppearance(seed = 1) {
  const random = mulberry32(seed);
  const base = defaultAppearance();
  const pick = (list) => list[Math.floor(random() * list.length) % list.length];
  const next = { ...base, faceRig: { ...base.faceRig } };
  for (const field of appearanceSchema()) {
    if (field.type === 'pick' && field.id !== 'identityId' && field.id !== 'castOutfit') {
      const value = pick(field.options).id;
      if (field.path.length === 1) next[field.path[0]] = value;
      else next.faceRig[field.path[1]] = value;
      continue;
    }
    if (field.type === 'range') {
      const steps = Math.max(1, Math.round((field.max - field.min) / field.step));
      const value = snap(field.min + Math.floor(random() * (steps + 1)) * field.step, field.step);
      const clamped = Math.min(field.max, Math.max(field.min, value));
      if (field.path.length === 1) next[field.path[0]] = clamped;
      else next.faceRig[field.path[1]] = clamped;
    }
  }
  return normaliseAppearance(next);
}

/** Stable fingerprint of a look; key order in the input does not change it. */
export function appearanceKey(input = {}) {
  const appearance = normaliseAppearance(input);
  const values = appearanceSchema().map((field) => [field.id, readPath(appearance, field.path)]);
  values.push(['name', appearance.name]);
  values.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return JSON.stringify(values);
}

/** Sparse patches over the defaults. Each one is a look, not a mood. */
export const LOOK_PRESETS = Object.freeze({
  Default: {},
  'Studio Executive': {
    outfit: 'suit',
    accessory: 'watch',
    hair: 'side-part',
    face: 'angular',
    brow: 'sharp',
    skinFinish: 'matte',
    facialHair: 'clean',
    faceRig: { jawWidth: 1.06, chinWidth: 1.05, eyeSize: 0.95 },
    heightScale: 1.02,
    accent: '#8fb6ff',
  },
  'Rising Artist': {
    outfit: 'street',
    accessory: 'chain',
    hair: 'textured-crop',
    face: 'heart',
    brow: 'soft',
    skinFinish: 'glow',
    facialHair: 'designer-stubble',
    faceRig: { cheek: 1.08, jawWidth: 0.96, lipThickness: 1.06 },
    buildScale: 0.96,
    accent: '#7cf6c9',
  },
  'Radio Host': {
    outfit: 'studio',
    accessory: 'phones',
    hair: 'fade',
    face: 'oval',
    brow: 'straight',
    skinFinish: 'satin',
    facialHair: 'stubble',
    faceRig: { noseWidth: 1.05, mouthWidth: 1.04 },
    accent: '#f0a35e',
  },
  Nightlife: {
    outfit: 'stage',
    accessory: 'sunglasses',
    hair: 'locs',
    face: 'diamond',
    brow: 'arched',
    skinFinish: 'satin',
    facialHair: 'goatee',
    faceRig: { cheek: 1.12, jawWidth: 1.04, eyeAngle: 1.05 },
    heightScale: 1.03,
    accent: '#d94f8a',
  },
  'Session Player': {
    outfit: 'workwear',
    accessory: 'beanie',
    hair: 'cornrows',
    face: 'square',
    brow: 'thick',
    skinFinish: 'matte',
    facialHair: 'short-beard',
    faceRig: { earSize: 1.04, nostrilWidth: 1.06 },
    buildScale: 1.03,
    accent: '#e8c76a',
  },
});

export const LOOK_PRESET_NAMES = Object.freeze(Object.keys(LOOK_PRESETS));

/** Resolve one preset name to a complete look (unknown names give the defaults). */
export function applyPreset(name) {
  const patch = LOOK_PRESETS[name] || LOOK_PRESETS.Default;
  const base = defaultAppearance();
  return normaliseAppearance({
    ...base,
    ...patch,
    faceRig: { ...base.faceRig, ...(patch.faceRig || {}) },
  });
}
