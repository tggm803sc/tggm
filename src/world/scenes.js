/**
 * TGG World — district music scenes.
 *
 * A room is not just a payout table: the Neon Room floor, the Vault members and
 * the festival field want different things from a set, and they remember. This
 * module gives each existing live venue an identity and a small amount of
 * persistent memory (reputation, recognition, streak, recent nights) that the
 * Live Circuit reads when it scores a set and decides who gets an opening slot.
 *
 * THE CROWN keeps its own records (`world.performances`); its scene is derived
 * from them and never written here, so Ivy's doors and settlement are untouched.
 */
import { readFlags } from './careers.js';
import { venueById } from './venues.js';

export const SCENES = {
  'neon-room': {
    venueId: 'neon-room',
    name: 'The Neon Room',
    tag: 'Underground',
    identity: 'A basement that trusts the floor before the poster.',
    expects: 'Movement, new material and a set nobody has heard on the radio.',
    prefers: 'energy',
    line: 'The floor decides whether the night was real.',
  },
  'the-vault': {
    venueId: 'the-vault',
    name: 'The Vault',
    tag: 'Members room',
    identity: 'No phones, no backing track, people who have heard everything.',
    expects: 'A tight set, consistent takes and a room held without gimmicks.',
    prefers: 'consistency',
    line: 'The corner booth listens for the mistakes.',
  },
  'meridian-festival': {
    venueId: 'meridian-festival',
    name: 'Meridian Festival',
    tag: 'Open field',
    identity: 'Four thousand people who came for somebody else and stayed for the field.',
    expects: 'Crowd control, a set that travels and a name they can repeat.',
    prefers: 'control',
    line: 'The field gives you twenty minutes and takes the rest.',
  },
  'the-crown': {
    venueId: 'the-crown',
    name: 'THE CROWN',
    tag: 'Flagship',
    identity: 'Ivy Sloane’s room, where a night is a season of its own.',
    expects: 'Presence, a room on your side and a set worth the doors.',
    prefers: 'presence',
    line: 'The Crown keeps its own books; the scene keeps the name.',
  },
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const amount = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

export function sceneFor(venueId) {
  return SCENES[venueId] || null;
}

export function sceneVenueIds() {
  return Object.keys(SCENES);
}

function readRawScenes(save) {
  const raw = save?.world?.scenes;
  return raw && typeof raw === 'object' ? raw : {};
}

function blankScene(venueId) {
  return {
    venueId,
    reputation: 0,
    recognition: 0,
    nights: 0,
    streak: 0,
    best: 0,
    lastNight: null,
    lastScore: null,
    lastSuccess: null,
    lastMomentum: 0,
    history: [],
  };
}

function normalizeScene(venueId, raw) {
  const blank = blankScene(venueId);
  if (!raw || typeof raw !== 'object') return blank;
  return {
    venueId,
    reputation: clamp(Math.round(amount(raw.reputation)), 0, 100),
    recognition: clamp(Math.round(amount(raw.recognition)), 0, 5),
    nights: Math.max(0, Math.round(amount(raw.nights))),
    streak: Math.max(0, Math.round(amount(raw.streak))),
    best: clamp(Math.round(amount(raw.best)), 0, 100),
    lastNight: Number(raw.lastNight) || null,
    lastScore: raw.lastScore == null ? null : Math.round(amount(raw.lastScore)),
    lastSuccess: typeof raw.lastSuccess === 'boolean' ? raw.lastSuccess : null,
    lastMomentum: clamp(Math.round(amount(raw.lastMomentum)), 0, 100),
    history: Array.isArray(raw.history) ? raw.history.slice(-6) : [],
  };
}

/**
 * THE CROWN's scene is read from the records Ivy's settlement already writes.
 * Nothing is stored twice: a new Crown night moves the scene because the room
 * history moved.
 */
export function crownScene(save) {
  const records = Array.isArray(save?.world?.performances?.records)
    ? save.world.performances.records
    : [];
  const nights = records.length;
  const scores = records.map((record) => amount(record.quality ?? record.score));
  const best = scores.length ? Math.max(...scores) : 0;
  const average = scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0;
  const headliner = !!readFlags(save)['crown-headliner'];
  const scene = blankScene('the-crown');
  return {
    ...scene,
    reputation: clamp(Math.round(nights * 8 + average * 0.5), 0, 100),
    recognition: clamp(headliner ? 2 + Math.floor(nights / 2) : Math.floor(nights / 2), 0, 5),
    nights,
    streak: 0,
    best: Math.round(best),
    lastNight: records.length ? Number(records.at(-1)?.day) || null : null,
    lastScore: records.length ? Math.round(amount(records.at(-1)?.quality ?? records.at(-1)?.score)) : null,
    lastSuccess: records.length ? true : null,
    lastMomentum: records.length ? Math.round(amount(records.at(-1)?.crowd?.momentum)) : 0,
    history: records.slice(-6).map((record) => ({
      night: Number(record.day) || null,
      quality: Math.round(amount(record.quality ?? record.score)),
      success: true,
      momentum: Math.round(amount(record.crowd?.momentum)),
      setlist: (record.setlist || []).map((song) => song.title).slice(0, 3),
    })),
  };
}

export function readScene(save, venueId) {
  if (venueId === 'the-crown') return crownScene(save);
  if (!SCENES[venueId]) return null;
  return normalizeScene(venueId, readRawScenes(save)[venueId]);
}

export function readScenes(save) {
  return sceneVenueIds().map((venueId) => readScene(save, venueId));
}

/**
 * How much this room's crowd takes to the set. The Crown engine still produces
 * the score; this is a small, bounded bonus (-3..+4) for playing to the room's
 * own taste, and it is reported to the player rather than hidden.
 */
export function sceneFit(save, venueId, { songs = [], energy = 0, accuracy = 0, quality = 0 } = {}) {
  const scene = SCENES[venueId];
  const blank = { fit: 55, bonus: 0, label: 'The room is still deciding', line: '', prefers: scene?.prefers || null };
  if (!scene) return blank;
  const percents = songs.map((song) => amount(song.percent));
  const averagePercent = percents.length
    ? percents.reduce((sum, value) => sum + value, 0) / percents.length
    : amount(quality);
  const spread = percents.length > 1 ? Math.max(...percents) - Math.min(...percents) : 0;
  const consistency = clamp(100 - spread, 0, 100);
  const audiences = songs.map((song) => amount(song.audience));
  const averageAudience = audiences.length
    ? audiences.reduce((sum, value) => sum + value, 0) / audiences.length
    : 0;
  const freshness = clamp(100 - averageAudience / 4, 0, 100);
  const momentum = clamp(amount(energy), 0, 100);
  const timing = clamp(amount(accuracy) * 100, 0, 100);
  const recognition = readScene(save, venueId)?.recognition || 0;

  let fit = 55;
  if (scene.prefers === 'energy') {
    fit = momentum * 0.5 + freshness * 0.3 + averagePercent * 0.2;
  } else if (scene.prefers === 'consistency') {
    fit = consistency * 0.4 + timing * 0.35 + averagePercent * 0.25;
  } else if (scene.prefers === 'control') {
    fit = momentum * 0.4 + amount(quality) * 0.4 + (recognition / 5) * 100 * 0.2;
  }
  fit = clamp(Math.round(fit), 0, 100);
  const bonus = clamp(Math.round((fit - 55) / 14), -3, 4);
  const label =
    fit >= 75 ? 'The room is with you' : fit >= 55 ? 'The room is listening' : 'The room is still deciding';
  const line =
    scene.prefers === 'energy'
      ? 'The floor reads movement before it reads a name.'
      : scene.prefers === 'consistency'
        ? 'The booth hears the gaps between takes.'
        : 'The field answers whoever holds it.';
  return { fit, bonus, label, line, prefers: scene.prefers, scene };
}

/** Write one played night into the room's scene. THE CROWN is derived, never written. */
export function applySceneNight(
  save,
  { venueId, night = null, quality = 0, threshold = 0, success = false, momentum = 0, setlist = [], at = Date.now() } = {},
) {
  if (!SCENES[venueId] || venueId === 'the-crown') return save;
  const scenes = readRawScenes(save);
  const scene = readScene(save, venueId);
  const score = Math.round(amount(quality));
  const reputation = clamp(scene.reputation + (success ? 4 + Math.round(score / 14) : -2), 0, 100);
  const recognition = clamp(scene.recognition + (success && score >= amount(threshold) + 10 ? 1 : 0), 0, 5);
  const next = {
    venueId,
    reputation,
    recognition,
    nights: scene.nights + 1,
    streak: success ? scene.streak + 1 : 0,
    best: Math.max(scene.best, score),
    lastNight: Number(night) || null,
    lastScore: score,
    lastSuccess: !!success,
    lastMomentum: Math.round(amount(momentum)),
    history: [
      ...scene.history,
      {
        night: Number(night) || null,
        quality: score,
        success: !!success,
        momentum: Math.round(amount(momentum)),
        setlist: (Array.isArray(setlist) ? setlist : []).map((song) => song.title || song).slice(0, 3),
      },
    ].slice(-6),
  };
  return {
    ...save,
    world: { ...(save.world || {}), scenes: { ...scenes, [venueId]: next } },
    modified: at,
  };
}

/** What the phone shows for the scene, plus what it would take to open for somebody. */
export function sceneSummary(save) {
  return sceneVenueIds().map((venueId) => {
    const scene = SCENES[venueId];
    const stats = readScene(save, venueId);
    const venue = venueById(venueId);
    return {
      venueId,
      venueName: venue?.name || scene.name,
      tag: scene.tag,
      identity: scene.identity,
      expects: scene.expects,
      line: scene.line,
      reputation: stats.reputation,
      recognition: stats.recognition,
      nights: stats.nights,
      streak: stats.streak,
      best: stats.best,
      lastNight: stats.lastNight,
      lastScore: stats.lastScore,
      lastSuccess: stats.lastSuccess,
      lastMomentum: stats.lastMomentum,
      history: stats.history.slice(-3).reverse(),
      next: stats.recognition >= 5
        ? 'Full recognition. Headliners ask for you by name.'
        : stats.lastSuccess === false
          ? 'One weak night. The room will take another.'
          : stats.nights === 0
            ? 'No nights here yet. Play the room once.'
            : `Two more strong nights here build recognition ${stats.recognition}/5.`,
    };
  });
}
