// TGG World player avatar bridge. Keeps player identity and appearance separate,
// while allowing the active profile's look to survive reloads and world entry.
import {
  FACE_CONTROL_MAP,
  WARDROBE_CATEGORIES,
  WARDROBE_ITEMS,
} from './character-data.js';

export const PLAYER_AVATAR_KEY = 'tgg.world.avatar.appearance.v1';
export const PLAYER_AVATAR_VERSION = 1;

const STYLE_WARDROBE = Object.freeze({
  streetwear: { head: 'head.baseball-cap', upperBody: 'upperBody.hoodie', lowerBody: 'lowerBody.jeans', feet: 'feet.sneakers' },
  studio: { head: 'head.none', upperBody: 'upperBody.tshirt', lowerBody: 'lowerBody.jeans', feet: 'feet.sneakers' },
  executive: { head: 'head.none', upperBody: 'upperBody.suit', lowerBody: 'lowerBody.suit-pants', feet: 'feet.dress-shoes', outerwear: 'outerwear.trench' },
  creative: { head: 'head.beanie', upperBody: 'upperBody.jacket', lowerBody: 'lowerBody.cargo', feet: 'feet.sneakers', outerwear: 'outerwear.bomber' },
});

function validColor(value) {
  return Array.isArray(value) && value.length === 3 &&
    value.every((channel) => Number.isFinite(channel) && channel >= 0 && channel <= 1)
    ? [...value]
    : null;
}

export function normalizePlayerAvatar(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Avatar appearance must be an object.' };
  }
  if (input.version !== PLAYER_AVATAR_VERSION) {
    return { ok: false, error: 'Unsupported avatar appearance version.' };
  }

  const faceWeights = {};
  for (const [id, raw] of Object.entries(input.faceWeights ?? {})) {
    const control = FACE_CONTROL_MAP[id];
    if (!control || !Number.isFinite(raw)) continue;
    faceWeights[id] = Math.max(control.min, Math.min(control.max, raw));
  }

  const wardrobe = {};
  for (const category of WARDROBE_CATEGORIES) {
    const itemId = input.wardrobe?.[category];
    const item = WARDROBE_ITEMS[itemId];
    if (item && item.category === category) wardrobe[category] = itemId;
  }

  const options = input.options && typeof input.options === 'object' ? input.options : {};
  return {
    ok: true,
    appearance: {
      version: PLAYER_AVATAR_VERSION,
      faceWeights,
      wardrobe,
      options: {
        skinTone: validColor(options.skinTone),
        eyeColor: validColor(options.eyeColor),
        hairColor: validColor(options.hairColor),
        facialHair: typeof options.facialHair === 'boolean' ? options.facialHair : null,
      },
      updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : null,
    },
  };
}

export function capturePlayerAvatar(character) {
  if (!character || typeof character !== 'object') {
    throw new TypeError('A character runtime is required.');
  }
  return {
    version: PLAYER_AVATAR_VERSION,
    faceWeights: { ...(character.faceWeights ?? {}) },
    wardrobe: { ...(character.wardrobe ?? {}) },
    options: {
      skinTone: [...(character.options?.skinTone ?? [])],
      eyeColor: [...(character.options?.eyeColor ?? [])],
      hairColor: [...(character.options?.hairColor ?? [])],
      facialHair: Boolean(character.options?.facialHair),
    },
    updatedAt: new Date().toISOString(),
  };
}

export function applyPlayerAvatar(character, input) {
  if (!character || typeof character !== 'object') return { ok: false, error: 'Character runtime is unavailable.' };
  const result = normalizePlayerAvatar(input);
  if (!result.ok) return result;
  const { appearance } = result;
  for (const [id, weight] of Object.entries(appearance.faceWeights)) {
    character.faceWeights[id] = weight;
  }
  for (const [category, itemId] of Object.entries(appearance.wardrobe)) {
    character.wardrobe[category] = itemId;
  }
  for (const [key, value] of Object.entries(appearance.options)) {
    if (value !== null) character.options[key] = value;
  }
  character.applyWardrobe?.();
  character.rebuildAppearance?.();
  character.updateMorphTargets?.();
  return { ok: true, appearance };
}

export function applyAvatarStyle(character, style) {
  const wardrobe = STYLE_WARDROBE[style] ?? STYLE_WARDROBE.streetwear;
  for (const [category, itemId] of Object.entries(wardrobe)) {
    const item = WARDROBE_ITEMS[itemId];
    if (item?.category === category) character.wardrobe[category] = itemId;
  }
  character.applyWardrobe?.();
  return { ok: true, style: STYLE_WARDROBE[style] ? style : 'streetwear' };
}

export function loadPlayerAvatar(storage) {
  if (!storage || typeof storage.getItem !== 'function') return { status: 'unavailable', appearance: null };
  try {
    const raw = storage.getItem(PLAYER_AVATAR_KEY);
    if (!raw) return { status: 'empty', appearance: null };
    const parsed = JSON.parse(raw);
    const result = normalizePlayerAvatar(parsed);
    return result.ok
      ? { status: 'ok', appearance: result.appearance }
      : { status: 'corrupt', appearance: null, error: result.error };
  } catch {
    return { status: 'corrupt', appearance: null };
  }
}

export function savePlayerAvatar(storage, character) {
  if (!storage || typeof storage.setItem !== 'function') return { status: 'unavailable' };
  try {
    const result = normalizePlayerAvatar(capturePlayerAvatar(character));
    if (!result.ok) return { status: 'invalid', error: result.error };
    storage.setItem(PLAYER_AVATAR_KEY, JSON.stringify(result.appearance));
    return { status: 'saved', appearance: result.appearance };
  } catch {
    return { status: 'unavailable' };
  }
}
