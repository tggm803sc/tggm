/**
 * TGG Avatar Studio — style presets.
 *
 * A preset is a curated set of parameters, not a claim of a different renderer.
 * "Anime" and "cinematic" change shape controls that already exist in the face
 * rig, the skin finish and the wardrobe; they do not turn the procedural body
 * into a different art style, and the UI says so. Every preset is validated
 * against the same save contract the game uses.
 */
import { resolveFaceRig, validateAvatarConfig } from '../avatar-config.js';

export const STYLE_PRESETS = Object.freeze([
  Object.freeze({
    id: 'realistic',
    label: 'Realistic',
    note: 'Balanced proportions, matte-satin skin and a neutral studio palette.',
    patch: {
      face: 'oval',
      skinFinish: 'satin',
      brow: 'straight',
      bodyType: 'athletic',
      outfit: 'studio',
      accessory: 'none',
      heightScale: 1,
      buildScale: 1,
      faceRig: { jawWidth: 1, cheek: 1, foreheadWidth: 1, foreheadHeight: 1, chinWidth: 1, chinHeight: 1, eyeSpacing: 1, eyeSize: 1, eyeAngle: 1, noseLength: 1, noseWidth: 1, noseBridgeWidth: 1, noseTipWidth: 1, noseTipHeight: 1, nostrilWidth: 1, mouthWidth: 1, lipThickness: 1, upperLipHeight: 1, lowerLipHeight: 1, smileWidth: 1, earSize: 1, earAngle: 1, earProtrusion: 1, hairline: 0.3 },
    },
  }),
  Object.freeze({
    id: 'stylized',
    label: 'Stylized',
    note: 'Rounded face, larger eyes, softer jaw and a graphic finish.',
    patch: {
      face: 'round',
      skinFinish: 'glow',
      brow: 'soft',
      bodyType: 'slim',
      outfit: 'stage',
      accessory: 'chain',
      faceRig: { jawWidth: 0.9, cheek: 1.12, chinWidth: 0.92, chinHeight: 0.94, eyeSize: 1.12, eyeSpacing: 1.02, noseLength: 0.94, noseWidth: 0.96, mouthWidth: 1.04, lipThickness: 1.12, smileWidth: 1.04 },
    },
  }),
  Object.freeze({
    id: 'anime',
    label: 'Anime',
    note: 'Wide eyes, small nose and a light chin — a stylised parameter set, not a cel shader.',
    patch: {
      face: 'heart',
      skinFinish: 'glow',
      brow: 'sharp',
      bodyType: 'lean',
      outfit: 'stage',
      accessory: 'none',
      hair: 'straight-long',
      hairColor: 'blue',
      faceRig: { jawWidth: 0.86, cheek: 0.94, chinWidth: 0.84, chinHeight: 0.9, eyeSize: 1.15, eyeSpacing: 1.03, eyeAngle: 1.06, noseLength: 0.9, noseWidth: 0.88, noseBridgeWidth: 0.9, nostrilWidth: 0.88, mouthWidth: 0.94, lipThickness: 0.9, upperLipHeight: 0.9, lowerLipHeight: 0.92, smileWidth: 1.02 },
    },
  }),
  Object.freeze({
    id: 'fantasy',
    label: 'Fantasy',
    note: 'Strong angular structure, long hair and a dramatic palette.',
    patch: {
      face: 'diamond',
      skinFinish: 'satin',
      brow: 'arched',
      bodyType: 'tall',
      outfit: 'stage',
      accessory: 'earrings',
      hair: 'straight-long',
      hairColor: 'platinum',
      eyes: 'violet',
      faceRig: { jawWidth: 1.04, cheek: 1.2, chinWidth: 1.02, chinHeight: 1.06, eyeSize: 1.03, eyeAngle: 1.05, noseLength: 1.04, noseWidth: 0.95, lipThickness: 1.04, earSize: 1.08, earAngle: 1.02, earProtrusion: 1.04 },
    },
  }),
  Object.freeze({
    id: 'cinematic',
    label: 'Cinematic',
    note: 'Long face, sculpted cheekbones, matte skin and a suit silhouette.',
    patch: {
      face: 'long',
      skinFinish: 'matte',
      brow: 'thick',
      bodyType: 'tall',
      outfit: 'suit',
      accessory: 'none',
      faceRig: { jawWidth: 1.03, cheek: 1.14, foreheadWidth: 1.04, chinWidth: 1.02, chinHeight: 1.06, eyeSpacing: 1.01, eyeAngle: 0.99, noseLength: 1.06, noseWidth: 0.97, noseBridgeWidth: 1.04, mouthWidth: 1.01, lipThickness: 0.98, hairline: 0.36 },
    },
  }),
  Object.freeze({
    id: 'tgg',
    label: 'TGG House Style',
    note: 'The studio signature: square jaw, fade, street layer and the house mint accent.',
    patch: {
      face: 'square',
      skinFinish: 'satin',
      brow: 'sharp',
      bodyType: 'broad',
      outfit: 'street',
      accessory: 'glasses',
      hair: 'fade',
      hairColor: 'black',
      eyes: 'brown',
      accent: '#7cf6c9',
      faceRig: { jawWidth: 1.08, cheek: 1.06, chinWidth: 1.06, chinHeight: 1.02, eyeSpacing: 1, eyeSize: 0.98, noseLength: 1.02, noseWidth: 1.04, mouthWidth: 1.02, lipThickness: 1.02, hairline: 0.4 },
    },
  }),
]);

export function presetById(id) {
  return STYLE_PRESETS.find((entry) => entry.id === id) || null;
}

/**
 * Apply a preset to an avatar. Identity and name are preserved; the preset only
 * changes appearance parameters, and the result must still pass the save
 * validator before it can be used.
 */
export function applyStylePreset(avatar, id) {
  const preset = presetById(id);
  if (!preset) return { ok: false, errors: [`Unknown style preset: ${id}`] };
  const { faceRig: rigPatch = {}, ...patch } = preset.patch;
  const next = {
    ...avatar,
    ...patch,
    faceRig: { ...resolveFaceRig(avatar), ...rigPatch },
    faceExpression: avatar?.faceExpression || 'neutral',
  };
  const check = validateAvatarConfig(next);
  if (!check.ok) return { ok: false, errors: check.errors };
  return { ok: true, avatar: next, preset };
}
