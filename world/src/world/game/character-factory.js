/**
 * TGG Character Factory — deterministic, provider-neutral Batch A foundation.
 *
 * This module creates save-safe character specifications, not rendered
 * photorealistic meshes. A configured AI provider can later replace the
 * candidate-generation stage without changing the package contract.
 */
import {
  APPEARANCE,
  FACE_RIG_CONTROLS,
  STUDIO_APPEARANCE,
  defaultAvatarConfig,
  validateAvatarConfig,
} from '../avatar-config.js';

export const CHARACTER_PACKAGE_FORMAT = 'tgg-character-package:v1';
export const CHARACTER_FACTORY_VERSION = '1.0.0';
export const CHARACTER_FACTORY_LIMITS = Object.freeze({
  minBatch: 1,
  maxBatch: 12,
  maxNameLength: 24,
});

const pick = (list, random) => list[Math.floor(random() * list.length)];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function hashText(value) {
  let hash = 2166136261;
  for (const char of String(value)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Small deterministic PRNG; identical seed always yields identical output. */
export function characterRandom(seed) {
  let state = Number.parseInt(hashText(seed), 16) || 1;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function optionIds(group) {
  return (group || []).map((entry) => entry.id);
}

function makeFaceRig(random) {
  return Object.fromEntries(
    Object.entries(FACE_RIG_CONTROLS).map(([key, control]) => {
      const span = control.max - control.min;
      // Keep the first pass subtle: large random distortions read as caricature.
      const value = control.default + (random() - 0.5) * span * 0.42;
      return [key, Number(clamp(value, control.min, control.max).toFixed(3))];
    }),
  );
}

function normalizeName(value, fallback) {
  const name = String(value || fallback).trim().replace(/\s+/g, ' ');
  return name.slice(0, CHARACTER_FACTORY_LIMITS.maxNameLength) || fallback;
}

/**
 * Build one reproducible candidate. referenceId records which approved visual
 * reference informed the brief; it does not claim the reference pixels were
 * ingested or that a remote AI model was called.
 */
export function createCharacterCandidate({
  seed,
  name,
  referenceId = 'green-coat-master',
  role = 'city-resident',
  outfitId,
} = {}) {
  const stableSeed = String(seed ?? '').trim();
  if (!stableSeed) throw new Error('A non-empty character seed is required.');
  const random = characterRandom(stableSeed);
  const id = `char-${hashText(stableSeed)}`;
  const displayName = normalizeName(name, `Resident ${hashText(stableSeed).slice(0, 4)}`);
  const face = pick(optionIds(STUDIO_APPEARANCE.face), random);
  const eyes = pick(optionIds(STUDIO_APPEARANCE.eyes), random);
  const brow = pick(optionIds(STUDIO_APPEARANCE.brow), random);
  const facialHair = pick(optionIds(STUDIO_APPEARANCE.facialHair), random);
  const skinFinish = pick(optionIds(STUDIO_APPEARANCE.skinFinish), random);
  const hairStyles = optionIds(APPEARANCE.hairStyles);
  const hairColors = optionIds(APPEARANCE.hairColors);
  const bodyTypes = optionIds(APPEARANCE.bodyTypes);
  const skinTones = optionIds(APPEARANCE.skinTones);
  const defaultOutfit = APPEARANCE.outfits.find((entry) => entry.id === outfitId)
    || pick(APPEARANCE.outfits, random);

  const avatar = defaultAvatarConfig({
    name: displayName,
    identityId: 'studio-2026',
    bodySource: 'procedural',
    face,
    eyes,
    brow,
    facialHair,
    skinFinish,
    skin: pick(skinTones, random),
    hair: pick(hairStyles, random),
    hairColor: pick(hairColors, random),
    bodyType: pick(bodyTypes, random),
    outfit: defaultOutfit.id,
    faceRig: makeFaceRig(random),
    faceExpression: 'neutral',
    heightScale: Number((0.94 + random() * 0.12).toFixed(3)),
    buildScale: Number((0.9 + random() * 0.2).toFixed(3)),
  });

  const packageRecord = {
    format: CHARACTER_PACKAGE_FORMAT,
    factoryVersion: CHARACTER_FACTORY_VERSION,
    characterId: id,
    version: 1,
    seed: stableSeed,
    displayName,
    role: String(role || 'city-resident'),
    reference: {
      referenceId: String(referenceId || 'green-coat-master'),
      usage: 'style-and-quality-anchor',
    },
    identity: {
      avatar,
      identityId: avatar.identityId,
      bodySource: avatar.bodySource,
    },
    wardrobe: {
      outfitId: defaultOutfit.id,
      outfitLabel: defaultOutfit.label,
      palette: { top: defaultOutfit.top, bottom: defaultOutfit.bottom, shoes: defaultOutfit.shoes, accent: defaultOutfit.accent },
    },
    rig: {
      profile: 'studio-2026-procedural',
      facialRig: true,
      animationProfile: 'humanoid-standard-pending-retarget-validation',
      validated: false,
    },
    assets: {
      model: null,
      textures: [],
      thumbnail: null,
      generatedBy: 'tgg-deterministic-local-generator',
    },
    provenance: {
      kind: 'original-procedural-specification',
      sourceReference: String(referenceId || 'green-coat-master'),
      license: 'TGG-generated-parameters; no third-party mesh included',
    },
    budgets: {
      triangles: null,
      drawCalls: null,
      textureBytes: 0,
      packageBytes: null,
    },
    validation: {
      status: 'specification-only',
      errors: [],
      warnings: ['No rigged mesh, texture package or rendered preview has been generated yet.'],
    },
  };
  const validation = validateCharacterPackage(packageRecord);
  if (!validation.ok) throw new Error(validation.errors.join(' '));
  return packageRecord;
}

/** Generate a reproducible batch with distinct seeds and identities. */
export function generateCharacterBatch({
  seed,
  count = 4,
  referenceId = 'green-coat-master',
  role = 'city-resident',
} = {}) {
  const stableSeed = String(seed ?? '').trim();
  if (!stableSeed) throw new Error('A non-empty batch seed is required.');
  const size = Number(count);
  if (!Number.isInteger(size) || size < CHARACTER_FACTORY_LIMITS.minBatch || size > CHARACTER_FACTORY_LIMITS.maxBatch) {
    throw new RangeError(`Batch size must be between ${CHARACTER_FACTORY_LIMITS.minBatch} and ${CHARACTER_FACTORY_LIMITS.maxBatch}.`);
  }
  return Array.from({ length: size }, (_, index) => createCharacterCandidate({
    seed: `${stableSeed}:candidate:${index + 1}`,
    referenceId,
    role,
  }));
}

/** Change clothing only; identity, face and stable character ID are retained. */
export function changeCharacterWardrobe(character, outfitId) {
  // The character is checked before the outfit: a missing or malformed package
  // is the real problem, and reporting `unknown_outfit` for it would send the
  // caller looking for a wardrobe bug that is not there.
  if (!validateCharacterPackage(character).ok || character.version === Number.MAX_SAFE_INTEGER) {
    return { ok: false, error: 'invalid_character', message: 'A valid TGG character package is required.' };
  }
  const outfit = APPEARANCE.outfits.find((entry) => entry.id === outfitId);
  if (!outfit) return { ok: false, error: 'unknown_outfit', message: 'That outfit is not in the approved wardrobe catalogue.' };
  character = structuredClone(character);
  return {
    ok: true,
    character: {
      ...character,
      version: character.version + 1,
      identity: { ...character.identity, avatar: { ...character.identity.avatar, outfit: outfit.id } },
      wardrobe: { outfitId: outfit.id, outfitLabel: outfit.label, palette: { top: outfit.top, bottom: outfit.bottom, shoes: outfit.shoes, accent: outfit.accent } },
    },
  };
}

/** Validate metadata before any package can enter World Assets. */
export function validateCharacterPackage(character) {
  const errors = [];
  if (!character || typeof character !== 'object') return { ok: false, errors: ['Character package is missing.'] };
  if (character.format !== CHARACTER_PACKAGE_FORMAT) errors.push('Unsupported character package format.');
  if (!/^char-[a-f0-9]{8}$/.test(String(character.characterId || ''))) errors.push('Character ID is invalid.');
  if (typeof character.seed !== 'string' || !character.seed.trim()) {
    errors.push('Character seed is missing.');
  } else if (character.characterId !== `char-${hashText(character.seed.trim())}`) {
    errors.push('Character ID does not match its seed.');
  }
  if (!Number.isSafeInteger(character.version) || character.version < 1) {
    errors.push('Character version must be a positive safe integer.');
  }
  if (!String(character.displayName || '').trim() || String(character.displayName).length > CHARACTER_FACTORY_LIMITS.maxNameLength) errors.push('Character display name is invalid.');
  if (!character.identity?.avatar) errors.push('Character identity is missing its avatar specification.');
  else {
    const avatarCheck = validateAvatarConfig(character.identity.avatar);
    if (!avatarCheck.ok) errors.push(...avatarCheck.errors.map((error) => `Avatar: ${error}`));
    if (character.identity.avatar.identityId !== 'studio-2026' || character.identity.bodySource !== 'procedural') {
      errors.push('Batch A candidates must use the Studio 2026 procedural identity profile.');
    }
  }
  const outfit = APPEARANCE.outfits.find((entry) => entry.id === character.wardrobe?.outfitId);
  if (!outfit) errors.push('Wardrobe outfit is not in the approved catalogue.');
  if (outfit && character.identity?.avatar?.outfit !== outfit.id) errors.push('Wardrobe selection does not match the avatar outfit configuration.');
  if (character.provenance?.kind !== 'original-procedural-specification' || !character.provenance?.license) {
    errors.push('Character provenance and licence declaration are required.');
  }
  if (!character.reference?.referenceId) errors.push('Reference identity is missing.');
  return { ok: errors.length === 0, errors };
}
