import { APPEARANCE } from '../avatar-config.js';

// Each quick look selects an existing, complete playable palette: coat,
// trousers, shoes and trim. It never swaps the person's identity or rig.
export const CREATION_STYLE_PRESETS = Object.freeze([
  Object.freeze({ id: 'casual', label: 'Casual', outfit: 'street' }),
  Object.freeze({ id: 'stage-studio', label: 'Stage / Studio', outfit: 'stage-cream' }),
  Object.freeze({ id: 'executive', label: 'Executive', outfit: 'suit' }),
]);

export function creationStyleFor(outfit) {
  return CREATION_STYLE_PRESETS.find(preset => preset.outfit === outfit)?.id ?? 'custom';
}

export function withCreationColourway(avatar, outfitId) {
  const palette = APPEARANCE.outfits.find(item => item.id === outfitId);
  return palette ? { ...avatar, outfit: palette.id, accent: palette.accent } : avatar;
}

export function withCreationStyle(avatar, presetId) {
  const preset = CREATION_STYLE_PRESETS.find(item => item.id === presetId);
  return preset ? withCreationColourway(avatar, preset.outfit) : avatar;
}
