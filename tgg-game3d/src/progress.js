// Engine-neutral, device-local TGG World save v2.
// Act I run records, UI restore state and the append-only mission journal share
// one versioned document. The airport campaign extends this save; it does not
// create a parallel save key or reinterpret the existing Act I records.

export const SAVE_KEY = 'tgg.world.act1.v1';
export const BACKUP_KEY = 'tgg.world.act1.v1.corrupt';
export const SAVE_VERSION = 2;
export const JOURNAL_LIMIT = 1024;
export const SCREEN_COUNT = 12;

function positiveNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function countNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

function normalizeJournal(value) {
  const source = value && typeof value === 'object' && Array.isArray(value.completed)
    ? value.completed
    : [];
  const completed = [...new Set(source
    .filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128)
    .map((id) => id.trim()))];
  return { completed: completed.slice(-JOURNAL_LIMIT) };
}

function studioText(value, max) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function studioInteger(value, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.min(max, Math.floor(value));
}

const STUDIO_TRACK_IDS = Object.freeze(['drums', 'bass', 'keys', 'vocal']);
const STUDIO_STEP_COUNT = 16;

export function normalizeStudioSession(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (!value.steps || typeof value.steps !== 'object' || Array.isArray(value.steps)) return null;
  const tempo = typeof value.tempo === 'number' && Number.isFinite(value.tempo)
    ? Math.min(104, Math.max(84, Math.round(value.tempo)))
    : null;
  const leadTrack = STUDIO_TRACK_IDS.includes(value.leadTrack) ? value.leadTrack : null;
  const steps = {};
  for (const id of STUDIO_TRACK_IDS) {
    const row = value.steps[id];
    if (!Array.isArray(row) || row.length !== STUDIO_STEP_COUNT) return null;
    steps[id] = row.map((step) => step === true);
  }
  return {
    tempo,
    leadTrack,
    steps,
    updatedAt: studioText(value.updatedAt, 40),
  };
}

/**
 * The released Studio 808 take. Studio 808 releases one record, so the save
 * holds one release summary; the in-progress arrangement is stored separately
 * as a bounded, normalized `studioSession` so it can be resumed after reload.
 */
export function normalizeRelease(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const title = studioText(value.title, 60);
  if (!title) return null;
  const tempo = typeof value.tempo === 'number' && Number.isFinite(value.tempo)
    ? Math.min(240, Math.max(40, Math.round(value.tempo)))
    : null;
  return {
    title,
    tempo,
    leadTrack: studioText(value.leadTrack, 16),
    score: studioInteger(value.score, 100),
    tracksUsed: studioInteger(value.tracksUsed, 4),
    totalSteps: studioInteger(value.totalSteps, 64),
    releasedAt: studioText(value.releasedAt, 40),
  };
}


function normalizeUi(value) {
  const lastScreen = Number.isInteger(value?.lastScreen)
    ? Math.min(SCREEN_COUNT, Math.max(1, value.lastScreen))
    : 1;
  return { lastScreen };
}

export function defaultProgress() {
  return {
    version: SAVE_VERSION,
    best: null,
    runs: 0,
    lastRun: null,
    ui: { lastScreen: 1 },
    journal: { completed: [] },
  };
}

/** A save carries `studio` only once a take has been released; it is the record. */
function withStudio(progress, release) {
  if (!release) return progress;
  return { ...progress, studio: release };
}

export function parseProgress(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return { progress: defaultProgress(), status: 'empty' };
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { progress: defaultProgress(), status: 'corrupt' };
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { progress: defaultProgress(), status: 'corrupt' };
  }

  const version = typeof data.version === 'number' && Number.isFinite(data.version) ? data.version : 1;
  const progress = {
    version: SAVE_VERSION,
    best: positiveNumber(data.best),
    runs: countNumber(data.runs),
    lastRun: positiveNumber(data.lastRun),
    ui: normalizeUi(data.ui),
    journal: normalizeJournal(data.journal),
  };

  const saved = withStudio(progress, normalizeRelease(data.studio));
  const savedSession = normalizeStudioSession(data.studioSession);
  if (savedSession) saved.studioSession = savedSession;
  if (version > SAVE_VERSION) return { progress: saved, status: 'newer' };
  return { progress: saved, status: version === SAVE_VERSION ? 'ok' : 'migrated' };
}

export function serializeProgress(progress) {
  const payload = withStudio({
    version: SAVE_VERSION,
    best: positiveNumber(progress?.best),
    runs: countNumber(progress?.runs),
    lastRun: positiveNumber(progress?.lastRun),
    ui: normalizeUi(progress?.ui),
    journal: normalizeJournal(progress?.journal),
  }, normalizeRelease(progress?.studio));
  const session = normalizeStudioSession(progress?.studioSession);
  if (session) payload.studioSession = session;
  return JSON.stringify(payload);
}
 Engine-neutral, device-local TGG World save v2.
// Act I run records, UI restore state and the append-only mission journal share
// one versioned document. The airport campaign extends this save; it does not
// create a parallel save key or reinterpret the existing Act I records.

export const SAVE_KEY = 'tgg.world.act1.v1';
export const BACKUP_KEY = 'tgg.world.act1.v1.corrupt';
export const SAVE_VERSION = 2;
export const JOURNAL_LIMIT = 1024;
export const SCREEN_COUNT = 12;

function positiveNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function countNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

function normalizeJournal(value) {
  const source = value && typeof value === 'object' && Array.isArray(value.completed)
    ? value.completed
    : [];
  const completed = [...new Set(source
    .filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128)
    .map((id) => id.trim()))];
  return { completed: completed.slice(-JOURNAL_LIMIT) };
}

function studioText(value, max) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function studioInteger(value, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.min(max, Math.floor(value));
}

const STUDIO_TRACK_IDS = Object.freeze(['drums', 'bass', 'keys', 'vocal']);
const STUDIO_STEP_COUNT = 16;

export function normalizeStudioSession(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (!value.steps || typeof value.steps !== 'object' || Array.isArray(value.steps)) return null;
  const tempo = typeof value.tempo === 'number' && Number.isFinite(value.tempo)
    ? Math.min(104, Math.max(84, Math.round(value.tempo)))
    : null;
  const leadTrack = STUDIO_TRACK_IDS.includes(value.leadTrack) ? value.leadTrack : null;
  const steps = {};
  for (const id of STUDIO_TRACK_IDS) {
    const row = value.steps[id];
    if (!Array.isArray(row) || row.length !== STUDIO_STEP_COUNT) return null;
    steps[id] = row.map((step) => step === true);
  }
  return {
    tempo,
    leadTrack,
    steps,
    updatedAt: studioText(value.updatedAt, 40),
  };
}

/**
 * The released Studio 808 take. Studio 808 releases one record, so the save
 * holds one: only the numbers the review already produced are stored, and the
 * step grid itself stays in the session and is never persisted.
 */
export function normalizeRelease(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const title = studioText(value.title, 60);
  if (!title) return null;
  const tempo = typeof value.tempo === 'number' && Number.isFinite(value.tempo)
    ? Math.min(240, Math.max(40, Math.round(value.tempo)))
    : null;
  return {
    title,
    tempo,
    leadTrack: studioText(value.leadTrack, 16),
    score: studioInteger(value.score, 100),
    tracksUsed: studioInteger(value.tracksUsed, 4),
    totalSteps: studioInteger(value.totalSteps, 64),
    releasedAt: studioText(value.releasedAt, 40),
  };
}


function normalizeUi(value) {
  const lastScreen = Number.isInteger(value?.lastScreen)
    ? Math.min(SCREEN_COUNT, Math.max(1, value.lastScreen))
    : 1;
  return { lastScreen };
}

export function defaultProgress() {
  return {
    version: SAVE_VERSION,
    best: null,
    runs: 0,
    lastRun: null,
    ui: { lastScreen: 1 },
    journal: { completed: [] },
  };
}

/** A save carries `studio` only once a take has been released; it is the record. */
function withStudio(progress, release) {
  if (!release) return progress;
  return { ...progress, studio: release };
}

export function parseProgress(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return { progress: defaultProgress(), status: 'empty' };
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { progress: defaultProgress(), status: 'corrupt' };
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { progress: defaultProgress(), status: 'corrupt' };
  }

  const version = typeof data.version === 'number' && Number.isFinite(data.version) ? data.version : 1;
  const progress = {
    version: SAVE_VERSION,
    best: positiveNumber(data.best),
    runs: countNumber(data.runs),
    lastRun: positiveNumber(data.lastRun),
    ui: normalizeUi(data.ui),
    journal: normalizeJournal(data.journal),
  };

  const saved = withStudio(progress, normalizeRelease(data.studio));
  const savedSession = normalizeStudioSession(data.studioSession);
  if (savedSession) saved.studioSession = savedSession;
  if (version > SAVE_VERSION) return { progress: saved, status: 'newer' };
  return { progress: saved, status: version === SAVE_VERSION ? 'ok' : 'migrated' };
}

export function serializeProgress(progress) {
  return JSON.stringify(withStudio({
    version: SAVE_VERSION,
    best: positiveNumber(progress?.best),
    runs: countNumber(progress?.runs),
    lastRun: positiveNumber(progress?.lastRun),
    ui: normalizeUi(progress?.ui),
    journal: normalizeJournal(progress?.journal),
  }, normalizeRelease(progress?.studio));
  const session = normalizeStudioSession(progress?.studioSession);
  if (session) payload.studioSession = session;
  return JSON.stringify(payload);
}

/** Record the released take. Studio 808 releases one record, so this replaces it. */
export function setStudioRelease(progress, release) {
  const base = progress && typeof progress === 'object' ? progress : defaultProgress();
  return withStudio(base, normalizeRelease(release));
}

/** The released take stored on this save, or null. */
export function studioRelease(progress) {
  return normalizeRelease(progress?.studio);
}

/** The resumable Studio 808 arrangement stored on this save, or null. */
export function studioSession(progress) {
  return normalizeStudioSession(progress?.studioSession);
}

/** Replace only the resumable arrangement, preserving release and campaign state. */
export function setStudioSession(progress, session) {
  const base = progress && typeof progress === 'object' ? progress : defaultProgress();
  const normalized = normalizeStudioSession(session);
  if (!normalized) return base;
  return { ...base, studioSession: normalized };
}

export function appendJournalCompletion(progress, missionId) {
  if (typeof missionId !== 'string' || missionId.trim().length === 0 || missionId.length > 128) {
    return {
      ...(progress && typeof progress === 'object' ? progress : defaultProgress()),
      journal: normalizeJournal(progress?.journal),
    };
  }
  const base = progress && typeof progress === 'object' ? progress : defaultProgress();
  const journal = normalizeJournal(base.journal);
  if (journal.completed.includes(missionId.trim())) return { ...base, journal };
  return {
    ...base,
    journal: normalizeJournal({ completed: [...journal.completed, missionId.trim()] }),
  };
}

export function hasJournalCompletion(progress, missionId) {
  return normalizeJournal(progress?.journal).completed.includes(missionId);
}

/** Fold a finished run into save v2 without dropping UI or journal state. */
export function mergeRunProgress(progress, runTime) {
  const base = progress && typeof progress === 'object' ? progress : defaultProgress();
  const time = positiveNumber(runTime);
  const runs = countNumber(base.runs) + 1;
  const previousBest = positiveNumber(base.best);
  const best = time === null ? previousBest : previousBest === null || time < previousBest ? time : previousBest;
  return {
    version: SAVE_VERSION,
    best,
    runs,
    lastRun: time === null ? positiveNumber(base.lastRun) : time,
    ui: normalizeUi(base.ui),
    journal: normalizeJournal(base.journal),
    ...(studioRelease(base) ? { studio: base.studio } : {}),
    ...(studioSession(base) ? { studioSession: studioSession(base) } : {}),
  };
}

export const CAREER_FILE_KIND = 'tgg-world-career';
export const CAREER_FILE_FORMAT = 1;

export function exportCareer(progress, exportedAt = new Date().toISOString()) {
  return `${JSON.stringify(
    {
      kind: CAREER_FILE_KIND,
      format: CAREER_FILE_FORMAT,
      exportedAt,
      save: {
        version: SAVE_VERSION,
        best: positiveNumber(progress?.best),
        runs: countNumber(progress?.runs),
        lastRun: positiveNumber(progress?.lastRun),
        ui: normalizeUi(progress?.ui),
        journal: normalizeJournal(progress?.journal),
        ...(studioRelease(progress) ? { studio: studioRelease(progress) } : {}),
        ...(studioSession(progress) ? { studioSession: studioSession(progress) } : {}),
      },
    },
    null,
    2,
  )}\n`;
}

export function importCareer(text, options = {}) {
  const current = options.current && typeof options.current === 'object' ? options.current : null;
  const merge = options.merge !== false;

  if (typeof text !== 'string' || text.trim() === '') return { status: 'empty' };

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { status: 'invalid', reason: 'not_json' };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { status: 'invalid', reason: 'not_an_object' };
  }
  if (data.kind !== CAREER_FILE_KIND) return { status: 'invalid', reason: 'wrong_kind' };
  const save = data.save;
  if (!save || typeof save !== 'object' || Array.isArray(save)) {
    return { status: 'invalid', reason: 'missing_save' };
  }
  const notANumber = (value) => value !== undefined && value !== null && typeof value !== 'number';
  if (notANumber(save.best) || notANumber(save.runs) || notANumber(save.lastRun)) {
    return { status: 'invalid', reason: 'invalid_save' };
  }

  const parsed = parseProgress(JSON.stringify(save));
  if (parsed.status === 'corrupt') return { status: 'invalid', reason: 'invalid_save' };
  if (parsed.status === 'newer') return { status: 'newer', progress: parsed.progress };
  if (parsed.status === 'empty') return { status: 'empty' };

  const incoming = parsed.progress;
  if (
    incoming.best === null && incoming.runs === 0 && incoming.lastRun === null
    && incoming.journal.completed.length === 0 && !studioRelease(incoming) && !studioSession(incoming)
  ) return { status: 'empty' };
  if (!merge || !current) return { status: 'ok', progress: incoming };

  const release = laterRelease(current, incoming);
  const savedSession = laterStudioSession(current, incoming);

  const best =
    current.best === null || current.best === undefined
      ? incoming.best
      : incoming.best === null
        ? current.best
        : Math.min(current.best, incoming.best);
  return {
    status: 'ok',
    progress: {
      version: SAVE_VERSION,
      best,
      runs: Math.max(countNumber(current.runs), incoming.runs),
      lastRun: incoming.lastRun ?? current.lastRun ?? null,
      ui: normalizeUi(current.ui ?? incoming.ui),
      journal: normalizeJournal({
        completed: [
          ...normalizeJournal(current.journal).completed,
          ...incoming.journal.completed,
        ],
      }),
      // Keep whichever career has the later release; a tie keeps this device's.
      ...(release ? { studio: release } : {}),
      ...(savedSession ? { studioSession: savedSession } : {}),
    },
  };
}

function laterStudioSession(current, incoming) {
  const mine = studioSession(current);
  const theirs = studioSession(incoming);
  if (!mine) return theirs;
  if (!theirs) return mine;
  return (theirs.updatedAt ?? '') > (mine.updatedAt ?? '') ? theirs : mine;
}

function laterRelease(current, incoming) {
  const mine = studioRelease(current);
  const theirs = studioRelease(incoming);
  if (!mine) return theirs;
  if (!theirs) return mine;
  return (theirs.releasedAt ?? '') > (mine.releasedAt ?? '') ? theirs : mine;
}

export function formatTime(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(total / 60);
  const rest = total - mins * 60;
  return `${mins}:${rest.toFixed(1).padStart(4, '0')}`;
}
