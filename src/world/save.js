/**
 * TGG World persistent career saves.
 *
 * Versioned, storage-adapter based and never destructive on a malformed read:
 * a corrupt slot is reported and skipped, other slots still load.
 */
import { levelForXp } from './avatar-config.js';

export const SAVE_FORMAT = 'tgg-world-save';
export const SAVE_VERSION = 1;
export const SAVE_KEY = 'tgg-world:saves:v1';
export const SLOT_LIMIT = 3;

function memoryStore() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

export function defaultStorage() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const probe = 'tgg-world:probe';
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      return localStorage;
    }
  } catch {
    // private mode or blocked storage
  }
  return memoryStore();
}

export function createCareerSave({ profile, now = Date.now() } = {}) {
  if (!profile?.id) return { ok: false, message: 'A profile is required to start a career.' };
  return {
    ok: true,
    save: {
      format: SAVE_FORMAT,
      version: SAVE_VERSION,
      slot: 'slot-1',
      profile,
      progress: {
        level: 1,
        xp: 0,
        missionsCompleted: [],
        missionsUnlocked: ['m1-01-deadline-gate-9'],
        districtsUnlocked: [profile.districtId || 'runway'],
        chapterId: 'ch1-arrival',
      },
      world: {
        timeOfDay: 'night',
        day: 1,
        hour: 23,
        weatherSeed: 17,
        venues: {},
        story: { decisions: {}, flags: {} },
        career: { careerId: null, xp: 0, gigs: 0, lastWorkDay: null, sideDay: {}, history: [] },
        // Careers the player is not working right now, banked with their own
        // XP and rank. The one being played stays in `career` above.
        careers: {},
        bookings: { day: 0, offers: [], history: [] },
        relationships: {},
        phone: { threads: [], calls: [], alerts: [], seeded: false, nav: null, lastReadAt: 0 },
        garage: {
          vehicles: [{ id: 'cargo-van', name: 'Meridian Cargo Van', plate: 'TGG 808', condition: 100, fuel: 82, paint: '#e6e2d6' }],
          activeVehicleId: 'cargo-van',
        },
      },
      session: null,
      releases: [],
      settings: {
        profile: 'auto',
        displayProfile: 'auto',
        uiScale: 0,
        weatherFx: true,
        reducedMotion: false,
        sound: true,
        subtitles: true,
        cameraShake: true,
        trafficLaws: true,
        lookSensitivity: 1,
        largeText: false,
      },
      createdAt: now,
      modified: now,
      playSeconds: 0,
    },
  };
}

export function readSaveSlots(storage = defaultStorage()) {
  const raw = storage?.getItem(SAVE_KEY);
  if (!raw) return { ok: true, saves: [], errors: [] };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, saves: [], errors: ['Save file is not valid JSON.'] };
  }
  const saves = [];
  const errors = [];
  (parsed.slots || []).forEach((slot) => {
    const check = validateSave(slot);
    if (check.ok) saves.push(slot);
    else errors.push(`${slot?.slot || 'slot'}: ${check.errors.join(' ')}`);
  });
  return { ok: errors.length === 0, saves, errors };
}

export function validateSave(save) {
  const errors = [];
  if (!save || save.format !== SAVE_FORMAT) return { ok: false, errors: ['Not a TGG World save.'] };
  if (save.version !== SAVE_VERSION) errors.push(`Unsupported save version ${save.version}.`);
  if (!save.profile?.name) errors.push('Save has no profile name.');
  if (!save.profile?.careerId) errors.push('Save has no career.');
  if (!Array.isArray(save.progress?.missionsCompleted)) errors.push('Save progress is incomplete.');
  return { ok: errors.length === 0, errors };
}

/** The per-slot write counter a save was last stamped with. */
function revisionOf(save) {
  return Math.max(0, Number(save?.revision) || 0);
}

/**
 * Insert or replace a save slot and persist the list.
 *
 * Every write stamps a per-slot revision. A write carrying an older revision
 * than the slot already holds is refused: it comes from a tab that loaded the
 * career before another tab saved newer progress, and writing it would roll
 * the career back. `force` is only for deliberate replacements, such as a new
 * career taking over slot-1.
 */
export function writeSave(save, storage = defaultStorage(), { force = false } = {}) {
  const check = validateSave(save);
  if (!check.ok) return { ok: false, message: check.errors.join(' ') };
  const current = readSaveSlots(storage);
  const stored = current.saves.find((slot) => slot.slot === save.slot);
  const storedRevision = revisionOf(stored);
  if (!force && storedRevision > revisionOf(save)) {
    return {
      ok: false,
      stale: true,
      message: 'Another tab saved newer progress for this career. Reload to continue it.',
    };
  }
  const revision = storedRevision + 1;
  const modified = Date.now();
  const slots = current.saves.filter((slot) => slot.slot !== save.slot);
  slots.push({ ...save, revision, modified });
  slots.sort((a, b) => (a.slot < b.slot ? -1 : 1));
  try {
    storage.setItem(SAVE_KEY, JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION, slots: slots.slice(0, SLOT_LIMIT) }));
    return { ok: true, save: { ...save, revision, modified }, message: 'Career saved.' };
  } catch (error) {
    return { ok: false, message: `Could not save career: ${error.message}` };
  }
}

export function deleteSave(slot, storage = defaultStorage()) {
  const current = readSaveSlots(storage);
  const slots = current.saves.filter((save) => save.slot !== slot);
  storage.setItem(SAVE_KEY, JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION, slots }));
  return { ok: true, saves: slots };
}

export function loadSave(slot = 'slot-1', storage = defaultStorage()) {
  const { saves, errors } = readSaveSlots(storage);
  const save = saves.find((entry) => entry.slot === slot) || saves[0] || null;
  return { ok: !!save, save, errors };
}

/** Apply a completed mission exactly once, including unlocks and level. */
export function applyMissionResult(save, { missionId, rewards } = {}) {
  if (!save?.progress) return { ok: false, message: 'No save to update.' };
  if (!missionId) return { ok: false, message: 'Missing mission id.' };
  const profile = save.profile;
  const already = save.progress.missionsCompleted.includes(missionId);
  // Replaying a mission is allowed; farming it for rewards is not.
  const cash = already ? profile.cash || 0 : Math.max(0, (profile.cash || 0) + (rewards?.cash || 0));
  const reputation = already ? profile.reputation || 0 : Math.max(0, (profile.reputation || 0) + (rewards?.reputation || 0));
  const xp = already ? profile.xp || 0 : Math.max(0, (profile.xp || 0) + (rewards?.xp || 0));
  const missionsCompleted = already ? save.progress.missionsCompleted : [...save.progress.missionsCompleted, missionId];
  const level = levelForXp(xp).level;
  const story = save.world?.story || {};
  const flags = { ...(story.flags || {}) };
  // Completion flags are first-clear consequences, like the pay.
  if (!already) (rewards?.flags || []).forEach((flag) => { flags[flag] = true; });
  const next = {
    ...save,
    profile: { ...profile, cash, reputation, xp },
    world: { ...(save.world || {}), story: { ...story, flags } },
    progress: {
      ...save.progress,
      level,
      xp,
      missionsCompleted,
      missionsUnlocked: Array.from(new Set([...save.progress.missionsUnlocked, ...(rewards?.unlocks || [])])),
      districtsUnlocked: Array.from(new Set([...save.progress.districtsUnlocked, ...(rewards?.districts || [])])),
    },
    modified: Date.now(),
  };
  return {
    ok: true,
    save: next,
    duplicate: already,
    granted: already ? { cash: 0, reputation: 0, xp: 0 } : { cash: rewards?.cash || 0, reputation: rewards?.reputation || 0, xp: rewards?.xp || 0 },
  };
}

/** Record a finished studio session as a release-ready master. */
export function addRelease(save, release) {
  if (!save) return { ok: false, message: 'No save.' };
  const record = {
    id: `release-${Date.now().toString(36)}`,
    title: release.title || 'Untitled',
    bpm: Number(release.bpm) || 92,
    pattern: release.pattern || null,
    notes: release.notes || '',
    status: 'master',
    createdAt: Date.now(),
  };
  return {
    ok: true,
    save: {
      ...save,
      releases: [...(save.releases || []), record],
      profile: { ...save.profile, reputation: (save.profile.reputation || 0) + 3, xp: (save.profile.xp || 0) + 120 },
      modified: Date.now(),
    },
    release: record,
  };
}

/**
 * Bank a bounced console session against the save.
 *
 * A session is a log entry, not a release: no cash, reputation or XP, so it
 * cannot be farmed, and the same take under the same name replaces its row
 * instead of stacking duplicates.
 */
export function addStudioSession(save, session) {
  if (!save || !session) return { ok: false, message: 'No session.' };
  const record = {
    ...session,
    id: session.id || `session-${Date.now().toString(36)}`,
    status: 'session',
    createdAt: session.createdAt || Date.now(),
  };
  const existing = (save.releases || []).find(
    (entry) => entry.status === 'session' && entry.title === record.title && entry.signature === record.signature,
  );
  const releases = existing
    ? save.releases.map((entry) => (entry.id === existing.id ? { ...record, id: existing.id } : entry))
    : [...(save.releases || []), record];
  return {
    ok: true,
    save: { ...save, releases, modified: Date.now() },
    record: existing ? { ...record, id: existing.id } : record,
    replaced: !!existing,
  };
}

export function careerSummary(save) {
  if (!save) return null;
  const level = levelForXp(save.profile?.xp || 0);
  return {
    name: save.profile?.name || 'Newcomer',
    career: save.profile?.careerLabel || save.profile?.careerId || 'Unknown',
    cash: save.profile?.cash || 0,
    reputation: save.profile?.reputation || 0,
    level: level.level,
    rank: level.title,
    xpPercent: level.percent,
    missions: save.progress?.missionsCompleted?.length || 0,
    releases: save.releases?.length || 0,
    playSeconds: save.playSeconds || 0,
  };
}

/** Accumulate play time without writing on every frame. */
export function addPlayTime(save, seconds) {
  if (!save) return save;
  return { ...save, playSeconds: Math.max(0, (save.playSeconds || 0) + Math.max(0, Number(seconds) || 0)) };
}
