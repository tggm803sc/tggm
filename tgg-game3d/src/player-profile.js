// Versioned player identity save, intentionally separate from the legacy Act I run record.
// Extended with next-gen avatar creator support (v2).
import { validateAvatar, createDefaultAvatar, serializeAvatar, deserializeAvatar, AVATAR_VERSION } from './avatar-data.js';

export const PROFILE_KEY = 'tgg.world.profile.v2';
export const PROFILE_VERSION = 2;

export const CAREER_OPTIONS = Object.freeze([
  { id: 'artist', label: 'Recording Artist' },
  { id: 'producer', label: 'Music Producer' },
  { id: 'dj', label: 'DJ' },
  { id: 'filmmaker', label: 'Actor / Filmmaker' },
  { id: 'creator', label: 'Content Creator' },
  { id: 'entrepreneur', label: 'Entertainment Entrepreneur' },
  { id: 'promoter', label: 'Event Promoter' },
]);

export const BACKGROUND_OPTIONS = Object.freeze([
  { id: 'independent', label: 'Independent — building from the ground up' },
  { id: 'studio', label: 'Studio — learning the music business' },
  { id: 'nightlife', label: 'Nightlife — connected to the local scene' },
  { id: 'film', label: 'Film Set — starting behind the camera' },
  { id: 'creator', label: 'Digital — growing an online audience' },
  { id: 'business', label: 'Business — ready to build a company' },
]);

// Legacy avatar styles (kept for backward compatibility)
export const AVATAR_OPTIONS = Object.freeze([
  { id: 'streetwear', label: 'Streetwear' },
  { id: 'studio', label: 'Studio casual' },
  { id: 'executive', label: 'Executive' },
  { id: 'creative', label: 'Creative' },
]);

const includesId = (items, value) => items.some((item) => item.id === value);

export function createPlayerProfile(input = {}) {
  const alias = typeof input.alias === 'string' ? input.alias.trim().replace(/\s+/g, ' ') : '';
  const errors = [];
  if (!alias) errors.push('Enter a player name.');
  else if (alias.length > 24) errors.push('Player name must be 24 characters or fewer.');
  else if (!/^[\p{L}\p{N} _'-]+$/u.test(alias)) errors.push('Use letters, numbers, spaces, apostrophes or hyphens in the player name.');

  const career = includesId(CAREER_OPTIONS, input.career) ? input.career : null;
  const background = includesId(BACKGROUND_OPTIONS, input.background) ? input.background : null;
  const avatarStyle = includesId(AVATAR_OPTIONS, input.avatar) ? input.avatar : null;
  if (!career) errors.push('Choose a career.');
  if (!background) errors.push('Choose a background.');
  if (!avatarStyle) errors.push('Choose an avatar style.');

  if (errors.length) return { ok: false, errors };

  const id = typeof input.id === 'string' && input.id.trim() ? input.id.trim().slice(0, 80) : 'local-player';
  const createdAt = typeof input.createdAt === 'string' && !Number.isNaN(Date.parse(input.createdAt))
    ? input.createdAt
    : new Date(0).toISOString();

  // Include detailed avatar data if provided
  const avatarData = input.avatarData && validateAvatar(input.avatarData)
    ? input.avatarData
    : createDefaultAvatar();

  return {
    ok: true,
    profile: {
      version: PROFILE_VERSION,
      id,
      alias,
      career,
      background,
      avatar: avatarStyle, // Legacy avatar style for backward compat
      avatarData, // Detailed avatar customization
      createdAt,
      updatedAt: typeof input.updatedAt === 'string' && !Number.isNaN(Date.parse(input.updatedAt))
        ? input.updatedAt
        : createdAt,
    },
  };
}

export function parsePlayerProfile(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return { status: 'empty', profile: null };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { status: 'corrupt', profile: null };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { status: 'corrupt', profile: null };
  if (Number.isFinite(data.version) && data.version > PROFILE_VERSION) return { status: 'newer', profile: null };

  // Handle legacy v1 profiles
  if (data.version === 1) {
    return migrateLegacyProfile(data);
  }

  const result = createPlayerProfile(data);
  return result.ok ? { status: 'ok', profile: result.profile } : { status: 'corrupt', profile: null };
}

function migrateLegacyProfile(data) {
  // Migrate v1 profile to v2 with default avatar
  const baseAvatar = createDefaultAvatar();
  const migrated = {
    ...data,
    version: PROFILE_VERSION,
    avatarData: {
      ...baseAvatar,
      clothing: getLegacyAvatarClothing(data.avatar),
    },
  };
  return { status: 'ok', profile: migrated };
}

function getLegacyAvatarClothing(legacyAvatar) {
  const mapping = {
    'streetwear': { top: 'hoodie', topColor: 'black', bottom: 'joggers', bottomColor: 'gray', shoes: 'sneakers', shoesColor: 'white', outerwear: 'bomber', outerwearColor: 'black', accessories: ['cap', 'backpack'] },
    'studio': { top: 'tshirt', topColor: 'white', bottom: 'jeans', bottomColor: 'medium-blue', shoes: 'sneakers', shoesColor: 'white', outerwear: 'denim-jacket', outerwearColor: 'medium-blue', accessories: ['headphones'] },
    'executive': { top: 'buttonup', topColor: 'white', bottom: 'dress-pants', bottomColor: 'black', shoes: 'dress-shoes', shoesColor: 'black', outerwear: 'blazer', outerwearColor: 'navy', accessories: ['watch', 'glasses'] },
    'creative': { top: 'graphic-tee', topColor: 'black', bottom: 'jeans', bottomColor: 'dark-blue', shoes: 'high-tops', shoesColor: 'black', outerwear: 'leather-jacket', outerwearColor: 'black', accessories: ['necklace', 'sunglasses'] },
  };
  return mapping[legacyAvatar] || mapping['streetwear'];
}

export function serializePlayerProfile(profile) {
  const result = createPlayerProfile(profile);
  if (!result.ok) throw new TypeError(result.errors.join(' '));
  return JSON.stringify(result.profile);
}

export function loadPlayerProfile(storage) {
  if (!storage || typeof storage.getItem !== 'function') return { status: 'unavailable', profile: null };
  try {
    return parsePlayerProfile(storage.getItem(PROFILE_KEY));
  } catch {
    return { status: 'unavailable', profile: null };
  }
}

export function savePlayerProfile(storage, profile) {
  if (!storage || typeof storage.setItem !== 'function') return { status: 'unavailable' };
  const result = createPlayerProfile(profile);
  if (!result.ok) return { status: 'invalid', errors: result.errors };
  try {
    storage.setItem(PROFILE_KEY, JSON.stringify(result.profile));
    return { status: 'saved', profile: result.profile };
  } catch {
    return { status: 'unavailable' };
  }
}

// Avatar-specific functions
export function loadAvatarData(storage) {
  const result = loadPlayerProfile(storage);
  if (result.status === 'ok' && result.profile?.avatarData) {
    return { status: 'ok', avatarData: result.profile.avatarData };
  }
  return { status: 'empty', avatarData: createDefaultAvatar() };
}

export function saveAvatarData(storage, avatarData) {
  const result = loadPlayerProfile(storage);
  if (result.status !== 'ok' || !result.profile) {
    return { status: 'unavailable' };
  }
  const updatedProfile = {
    ...result.profile,
    avatarData: { ...avatarData, metadata: { ...avatarData.metadata, updatedAt: new Date().toISOString() } },
    updatedAt: new Date().toISOString(),
  };
  return savePlayerProfile(storage, updatedProfile);
}

export function updateAvatarFromCreator(storage, creatorAvatarData) {
  const result = loadPlayerProfile(storage);
  if (result.status !== 'ok' || !result.profile) {
    return { status: 'unavailable' };
  }

  // Merge creator data with existing profile
  const updatedProfile = {
    ...result.profile,
    avatarData: creatorAvatarData,
    updatedAt: new Date().toISOString(),
  };

  return savePlayerProfile(storage, updatedProfile);
}