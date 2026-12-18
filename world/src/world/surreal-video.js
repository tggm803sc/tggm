/** Studio 808's optional in-game video take. The existing music portfolio
 * owns the master and the save: no audio, uploads, purchases or payout here. */
import { readMusic } from './releases.js';

export const VIDEO_MIN_TAKE_PERCENT = 82;
export const VIDEO_OUTFIT_SCORE = 75;
export const VIDEO_MAX_HYPE = 40;
export const VIDEO_CUE_POINTS = Object.freeze({ locked: 2, good: 1 });
export const VIDEO_STAGES = Object.freeze([
  Object.freeze({
    id: 'neon-highway', label: 'Floating Neon Highway', kicker: 'CUT 01 / NIGHT DRIVE',
    description: 'Take the turns in midair, then hit the beat at the horizon.',
    rewardId: 'neon-highway-bomber', rewardLabel: 'Neon Highway Bomber',
    cueMs: 920, windowMs: 230,
    cues: Object.freeze(['left', 'beat', 'right', 'beat', 'right', 'left', 'beat', 'right']),
  }),
  Object.freeze({
    id: 'zero-gravity-turntable', label: 'Zero-Gravity Turntable Arena', kicker: 'CUT 02 / ORBITAL BOOTH',
    description: 'Catch the drops and ride the orbital fader over a floating record.',
    rewardId: 'zero-gravity-high-tops', rewardLabel: 'Zero-Gravity High Tops',
    cueMs: 820, windowMs: 210,
    cues: Object.freeze(['beat', 'right', 'beat', 'left', 'beat', 'right', 'left', 'beat']),
  }),
]);

export const VIDEO_LEAD_MS = 1300;
export const videoStage = (id) => VIDEO_STAGES.find((stage) => stage.id === id) || null;
export const qualifiesForVideo = (take) => {
  const percent = Number(take?.percent);
  return (take?.grade === 'A' || take?.grade === 'S') && percent >= VIDEO_MIN_TAKE_PERCENT && percent <= 100;
};

export function videoCueAt(stage, index) {
  return VIDEO_LEAD_MS + stage.cueMs * index;
}

/** Judging is timestamp-based; low rendering speed does not shrink the window. */
export function judgeVideoCue(stage, index, action, elapsedMs) {
  if (!stage?.cues[index] || !Number.isFinite(elapsedMs)) return null;
  const delta = Math.abs(elapsedMs - videoCueAt(stage, index));
  if (delta > stage.windowMs || action !== stage.cues[index]) return null;
  return delta <= stage.windowMs * 0.42 ? VIDEO_CUE_POINTS.locked : VIDEO_CUE_POINTS.good;
}

/** A saved result needs a complete set of bounded cue marks. Derived numbers
 * are recomputed instead of trusting UI counts, art IDs or press repetitions. */
export function scoreSurrealVideo(result) {
  const { stageId, hits } = result || {};
  const stage = videoStage(stageId);
  if (!stage || !Array.isArray(hits) || hits.length !== stage.cues.length) return null;
  let points = 0;
  for (const value of hits) {
    if (!Number.isInteger(value) || value < 0 || value > VIDEO_CUE_POINTS.locked) return null;
    points += value;
  }
  const score = Math.round(points * 100 / (stage.cues.length * VIDEO_CUE_POINTS.locked));
  const hype = score >= 25 ? Math.round(VIDEO_MAX_HYPE * score / 100) : 0;
  return { stageId, score, hype, dropId: score >= VIDEO_OUTFIT_SCORE ? stage.rewardId : null };
}

function savedVideo(track) {
  if (!qualifiesForVideo(track) || !track.video) return null;
  const scored = scoreSurrealVideo(track.video);
  // Don't accept arbitrary imported hype, score or item identifiers.
  return scored?.hype ? scored : null;
}

export function readTrackVideoHype(track) {
  return savedVideo(track)?.hype || 0;
}

export function readVideoHype(save, trackId) {
  return readTrackVideoHype(readMusic(save).tracks.find((track) => track.id === trackId));
}

export function readVideoDrops(save) {
  return new Set(readMusic(save).tracks.map((track) => savedVideo(track)?.dropId).filter(Boolean));
}

export function settleSurrealVideo(save, { trackId, result, at = Date.now() } = {}) {
  const tracks = save?.world?.music?.tracks;
  const index = trackId && Array.isArray(tracks) ? tracks.findIndex((entry) => entry?.id === trackId) : -1;
  const track = index >= 0 ? tracks[index] : null;
  if (!track || !qualifiesForVideo(track)) {
    return { ok: false, save, message: 'Only a qualified Studio 808 take can keep a music video.' };
  }
  if (savedVideo(track)) {
    return { ok: false, duplicate: true, save, message: 'This master already has its music-video cut.' };
  }
  const scored = result && scoreSurrealVideo(result);
  if (!scored?.hype) {
    return { ok: false, save, message: 'No video saved. Your original take is still in the folder.' };
  }
  const stage = videoStage(scored.stageId);
  return {
    ok: true,
    hype: scored.hype,
    dropId: scored.dropId,
    message: `“${track.title}” · +${scored.hype} video hype${scored.dropId ? ` · ${stage.rewardLabel} unlocked at the TGG Boutique` : ''}.`,
    save: {
      ...save,
      world: { ...save.world, music: {
        ...save.world?.music,
        tracks: tracks.map((entry, row) => row === index
          ? { ...entry, video: { ...scored, hits: [...result.hits], at } }
          : entry),
      } },
      modified: at,
    },
  };
}
