// Versioned player identity save, intentionally separate from the legacy Act I run record.
export const PROFILE_KEY = 'tgg.world.profile.v1';
export const PROFILE_VERSION = 1;

export const CAREER_OPTIONS = Object.freeze([
  { id: 'artist', label: 'Recording Artist', focus: 'Record music, build a catalog, grow your fanbase and headline your own releases.' },
  { id: 'producer', label: 'Music Producer', focus: 'Create records, work with artists, develop a signature sound and earn production credits.' },
  { id: 'dj', label: 'DJ', focus: 'Build sets, earn bookings, move crowds and grow your name through live performances.' },
  { id: 'actor-filmmaker', label: 'Actor / Filmmaker', focus: 'Audition, act, direct and produce projects across the entertainment industry.' },
  { id: 'content-creator', label: 'Content Creator', focus: 'Publish content, grow an audience, collaborate and turn attention into opportunity.' },
  { id: 'entertainment-entrepreneur', label: 'Entertainment Entrepreneur', focus: 'Build companies, manage talent, fund projects and expand your entertainment business.' },
  { id: 'event-promoter', label: 'Event Promoter', focus: 'Book talent, organize events, build venues and grow a live entertainment network.' },
]);

export const BACKGROUND_OPTIONS = Object.freeze([
  { id: 'independent', label: 'Independent — building from the ground up' },
  { id: 'studio', label: 'Studio — learning the music business' },
  { id: 'nightlife', label: 'Nightlife — connected to the local scene' },
  { id: 'film', label: 'Film Set — starting behind the camera' },
  { id: 'creator', label: 'Digital — growing an online audience' },
  { id: 'business', label: 'Business — ready to build a company' },
]);

export const AVATAR_OPTIONS = Object.freeze([
  { id: 'streetwear', label: 'Streetwear' },
  { id: 'studio', label: 'Studio casual' },
  { id: 'executive', label: 'Executive' },
  { id: 'creative', label: 'Creative' },
]);

const CAREER_ALIASES = Object.freeze({
  filmmaker: 'actor-filmmaker',
  creator: 'content-creator',
  entrepreneur: 'entertainment-entrepreneur',
  promoter: 'event-promoter',
});

const includesId = (items, value) => items.some((item) => item.id === value);

export function createPlayerProfile(input = {}) {
  const alias = typeof input.alias === 'string' ? input.alias.trim().replace(/\s+/g, ' ') : '';
  const errors = [];
  if (!alias) errors.push('Enter a player name.');
  else if (alias.length > 24) errors.push('Player name must be 24 characters or fewer.');
  else if (!/^[\p{L}\p{N} _'-]+$/u.test(alias)) errors.push('Use letters, numbers, spaces, apostrophes or hyphens in the player name.');

  const rawCareer = typeof input.career === 'string' ? input.career : '';
  const career = CAREER_ALIASES[rawCareer] ?? rawCareer;
  const validCareer = includesId(CAREER_OPTIONS, career) ? career : null;
  const background = includesId(BACKGROUND_OPTIONS, input.background) ? input.background : null;
  const avatar = includesId(AVATAR_OPTIONS, input.avatar) ? input.avatar : null;
  if (!validCareer) errors.push('Choose a career.');
  if (!background) errors.push('Choose a background.');
  if (!avatar) errors.push('Choose an avatar style.');

  if (errors.length) return { ok: false, errors };

  const id = typeof input.id === 'string' && input.id.trim() ? input.id.trim().slice(0, 80) : 'local-player';
  const createdAt = typeof input.createdAt === 'string' && !Number.isNaN(Date.parse(input.createdAt))
    ? input.createdAt
    : new Date(0).toISOString();
  return {
    ok: true,
    profile: {
      version: PROFILE_VERSION,
      id,
      alias,
      career: validCareer,
      background,
      avatar,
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
  const result = createPlayerProfile(data);
  return result.ok ? { status: 'ok', profile: result.profile } : { status: 'corrupt', profile: null };
}

export function serializePlayerProfile(profile) {
  const result = createPlayerProfile(profile);
  if (!result.ok) throw new TypeError(result.errors.join(' '));
  return JSON.stringify(result.profile);
}

export function loadPlayerProfile(storage) {
  if (!storage || typeof storage.getItem !== 'function') return { status: 'unavailable', profile: null };
  try {
    const raw = storage.getItem(PROFILE_KEY);
    const parsed = parsePlayerProfile(raw);
    if (parsed.status === 'ok' && raw !== JSON.stringify(parsed.profile)) {
      // Migrate legacy career IDs without touching the separate Act I mission save.
      try { storage.setItem(PROFILE_KEY, JSON.stringify(parsed.profile)); } catch {}
    }
    return parsed;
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
