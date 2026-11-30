export const PLAYER_PROFILE_KEY = 'tgg.world.player-profile.v1';
export const CAREERS = Object.freeze(['artist', 'producer', 'dj', 'actor-filmmaker', 'content-creator', 'entertainment-entrepreneur', 'event-promoter']);
export const BACKGROUNDS = Object.freeze(['independent', 'local-scene', 'music-family', 'film-school', 'self-made']);
export const AVATAR_STYLES = Object.freeze(['streetwear', 'studio', 'executive', 'cinematic']);

export function defaultPlayerCareer() {
  return { version: 1, displayName: 'New Player', career: 'artist', background: 'independent', avatarStyle: 'streetwear' };
}

export function validatePlayerCareer(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, reason: 'invalid_profile' };
  const displayName = typeof value.displayName === 'string' ? value.displayName.trim().replace(/\s+/g, ' ').slice(0, 24) : '';
  if (displayName.length < 2) return { ok: false, reason: 'name_too_short' };
  if (!CAREERS.includes(value.career)) return { ok: false, reason: 'invalid_career' };
  if (!BACKGROUNDS.includes(value.background)) return { ok: false, reason: 'invalid_background' };
  if (!AVATAR_STYLES.includes(value.avatarStyle)) return { ok: false, reason: 'invalid_avatar_style' };
  return { ok: true, profile: { version: 1, displayName, career: value.career, background: value.background, avatarStyle: value.avatarStyle } };
}

export function loadPlayerCareer(storage) {
  let raw;
  try {
    raw = storage?.getItem(PLAYER_PROFILE_KEY);
  } catch {
    return { profile: defaultPlayerCareer(), status: 'unavailable' };
  }
  if (!raw) return { profile: defaultPlayerCareer(), status: 'empty' };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { profile: defaultPlayerCareer(), status: 'invalid' };
  }
  const checked = validatePlayerCareer(parsed);
  return checked.ok
    ? { profile: checked.profile, status: 'ok' }
    : { profile: defaultPlayerCareer(), status: 'invalid' };
}

export function savePlayerCareer(storage, value) {
  const checked = validatePlayerCareer(value);
  if (!checked.ok) return checked;
  try {
    storage?.setItem(PLAYER_PROFILE_KEY, JSON.stringify(checked.profile));
    return { ok: true, profile: checked.profile, status: 'saved' };
  } catch {
    return { ok: false, reason: 'storage_unavailable' };
  }
}

const labels = {
  career: {
    artist: 'Recording Artist', producer: 'Music Producer', dj: 'DJ / Performer',
    'actor-filmmaker': 'Actor / Filmmaker', 'content-creator': 'Content Creator',
    'entertainment-entrepreneur': 'Entertainment Entrepreneur', 'event-promoter': 'Event Promoter',
  },
  background: {
    independent: 'Independent grind', 'local-scene': 'Local scene connections',
    'music-family': 'Music family', 'film-school': 'Film school', 'self-made': 'Self-made creator',
  },
  avatarStyle: { streetwear: 'Streetwear', studio: 'Studio creative', executive: 'Executive', cinematic: 'Cinematic' },
};

export function initPlayerCareerSetup(doc = document, storage = window.localStorage) {
  const form = doc.getElementById('playerCareerForm');
  const start = doc.getElementById('btnStart');
  if (!form || !start) return;
  const fields = ['displayName', 'career', 'background', 'avatarStyle'];
  const loaded = loadPlayerCareer(storage);
  for (const key of fields) {
    const field = form.elements.namedItem(key);
    if (field) field.value = loaded.profile[key];
  }
  const note = doc.getElementById('playerCareerStatus');
  const preview = doc.getElementById('playerCareerPreview');
  const identity = doc.getElementById('playerIdentity');
  const readForm = () => Object.fromEntries(fields.map((key) => [key, form.elements.namedItem(key)?.value ?? '']));
  const updatePreview = () => {
    const checked = validatePlayerCareer(readForm());
    if (preview) {
      preview.textContent = checked.ok
        ? `${checked.profile.displayName} · ${labels.career[checked.profile.career]} · ${labels.background[checked.profile.background]} · ${labels.avatarStyle[checked.profile.avatarStyle]}`
        : 'Enter a name and choose your career path';
    }
    if (identity && checked.ok) identity.textContent = `${checked.profile.displayName} · ${labels.career[checked.profile.career]}`;
  };
  form.addEventListener('input', updatePreview);
  form.addEventListener('change', updatePreview);
  updatePreview();
  start.addEventListener('click', (event) => {
    const saved = savePlayerCareer(storage, readForm());
    if (!saved.ok) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (note) note.textContent = saved.reason === 'name_too_short' ? 'Enter at least 2 characters for your player name.' : 'Your player profile could not be saved. Check browser storage and try again.';
      form.elements.namedItem('displayName')?.focus();
      return;
    }
    if (note) note.textContent = `Profile saved on this device · ${labels.career[saved.profile.career]}`;
  }, true);
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  let storage = null;
  try { storage = window.localStorage; } catch { /* profile remains editable but cannot persist */ }
  initPlayerCareerSetup(document, storage);
}
