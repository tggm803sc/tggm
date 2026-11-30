export const PLAYER_PROFILE_KEY = 'tgg.world.player-profile.v1';

export const CAREER_OPTIONS = [
  { value: 'artist', label: 'Recording Artist', focus: 'Build a sound, record a single, and earn a place on the bill.' },
  { value: 'producer', label: 'Music Producer', focus: 'Craft the master, find collaborators, and shape the city sound.' },
  { value: 'dj', label: 'DJ / Performer', focus: 'Own the room, build a set, and turn crowds into a following.' },
  { value: 'actor-filmmaker', label: 'Actor / Filmmaker', focus: 'Create scenes, land roles, and bring stories to the screen.' },
  { value: 'content-creator', label: 'Content Creator', focus: 'Publish consistently, grow an audience, and turn moments into culture.' },
  { value: 'entertainment-entrepreneur', label: 'Entertainment Entrepreneur', focus: 'Build a company, protect ownership, and connect the business.' },
  { value: 'event-promoter', label: 'Event Promoter', focus: 'Book talent, fill venues, and make the city show up.' },
];

export const BACKGROUND_OPTIONS = [
  { value: 'independent', label: 'Independent grind' },
  { value: 'local-scene', label: 'Local scene connections' },
  { value: 'music-family', label: 'Music family' },
  { value: 'film-school', label: 'Film school' },
  { value: 'self-made', label: 'Self-made creator' },
];

export const AVATAR_STYLE_OPTIONS = [
  { value: 'streetwear', label: 'Streetwear' },
  { value: 'studio', label: 'Studio creative' },
  { value: 'executive', label: 'Executive' },
  { value: 'cinematic', label: 'Cinematic' },
];

export const DEFAULT_PLAYER_PROFILE = Object.freeze({
  version: 1,
  displayName: 'The Getta',
  career: 'artist',
  background: 'independent',
  avatarStyle: 'streetwear',
});

const allowed = (options, value) => options.some((option) => option.value === value);

export function validatePlayerProfile(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, reason: 'invalid_profile' };
  const displayName = typeof value.displayName === 'string'
    ? value.displayName.trim().replace(/\s+/g, ' ').slice(0, 24)
    : '';
  if (displayName.length < 2) return { ok: false, reason: 'name_too_short' };
  if (!allowed(CAREER_OPTIONS, value.career)) return { ok: false, reason: 'invalid_career' };
  if (!allowed(BACKGROUND_OPTIONS, value.background)) return { ok: false, reason: 'invalid_background' };
  if (!allowed(AVATAR_STYLE_OPTIONS, value.avatarStyle)) return { ok: false, reason: 'invalid_avatar_style' };
  return {
    ok: true,
    profile: {
      version: 1,
      displayName,
      career: value.career,
      background: value.background,
      avatarStyle: value.avatarStyle,
    },
  };
}

export function loadPlayerProfile(storage) {
  let raw;
  try {
    raw = storage?.getItem(PLAYER_PROFILE_KEY);
  } catch {
    return { profile: { ...DEFAULT_PLAYER_PROFILE }, status: 'unavailable' };
  }
  if (!raw) return { profile: { ...DEFAULT_PLAYER_PROFILE }, status: 'empty' };
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return { profile: { ...DEFAULT_PLAYER_PROFILE }, status: 'invalid' };
  }
  const checked = validatePlayerProfile(value);
  return checked.ok
    ? { profile: checked.profile, status: 'ok' }
    : { profile: { ...DEFAULT_PLAYER_PROFILE }, status: 'invalid' };
}

export function savePlayerProfile(storage, value) {
  const checked = validatePlayerProfile(value);
  if (!checked.ok) return checked;
  try {
    if (!storage || typeof storage.setItem !== 'function') throw new Error('storage unavailable');
    storage.setItem(PLAYER_PROFILE_KEY, JSON.stringify(checked.profile));
    return { ok: true, profile: checked.profile };
  } catch {
    return { ok: false, reason: 'storage_unavailable' };
  }
}
