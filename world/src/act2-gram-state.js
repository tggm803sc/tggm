export const GRAM_REACTIONS = Object.freeze([
  Object.freeze({ id: 'hype', label: '🔥 Hype' }),
  Object.freeze({ id: 'replay', label: '🔁 Run It Back' }),
  Object.freeze({ id: 'respect', label: '🙌 Respect' }),
]);

export const GRAM_FAN_POSTS = Object.freeze([
  Object.freeze({ id: 'fan-chester', title: 'Front Porch Freestyle', author: 'Laney on the Block', place: 'Chester', durationMs: 6400, style: 'chester', base: [24, 8, 12], caption: 'The whole porch caught the second verse.' }),
  Object.freeze({ id: 'fan-charlotte', title: 'Queen City After Dark', author: 'KJ Film Club', place: 'Charlotte', durationMs: 7200, style: 'charlotte', base: [31, 17, 20], caption: 'Caught the skyline right before the beat switched.' }),
  Object.freeze({ id: 'fan-808', title: 'From Booth to Block', author: 'Mila Makes Cuts', place: 'Studio 808', durationMs: 6000, style: 'studio', base: [18, 14, 9], caption: 'A little rehearsal footage from the 808 floor.' }),
]);

const MAX_CLIPS = 12;
const CLIP_ID = /^director-[a-z0-9][a-z0-9-]{0,63}$/;
const REACTION_IDS = new Set(GRAM_REACTIONS.map(({ id }) => id));
let nextClip = 0;

function normalizeDirectorClip(candidate, normalizeTake) {
  if (!candidate || typeof candidate.id !== 'string' || !CLIP_ID.test(candidate.id)) return null;
  const title = typeof candidate.title === 'string'
    ? candidate.title.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 72)
    : '';
  if (!title || !Number.isFinite(candidate.durationMs) || candidate.durationMs < 250) return null;
  const clip = { id: candidate.id, title, durationMs: Math.round(Math.min(candidate.durationMs, 30_000)) };
  const take = normalizeTake?.(candidate.take);
  if (take) {
    clip.take = take;
    if (Number.isFinite(take.durationMs)) clip.durationMs = Math.max(250, Math.min(30_000, Math.round(take.durationMs)));
  }
  return clip;
}

export function normalizeGramState(raw, normalizeTake = null) {
  const clips = [];
  const validIds = new Set(GRAM_FAN_POSTS.map(({ id }) => id));
  if (Array.isArray(raw?.clips)) {
    for (const candidate of raw.clips.slice(0, MAX_CLIPS * 2)) {
      if (clips.length >= MAX_CLIPS) break;
      const clip = normalizeDirectorClip(candidate, normalizeTake);
      if (!clip || validIds.has(clip.id)) continue;
      clips.push(clip);
      validIds.add(clip.id);
    }
  }
  const reactions = {};
  for (const id of validIds) {
    if (Object.hasOwn(raw?.reactions ?? {}, id) && REACTION_IDS.has(raw.reactions[id])) {
      reactions[id] = raw.reactions[id];
    }
  }
  return { clips, reactions };
}

export function setGramReaction(input, clipId, reactionId, normalizeTake = null) {
  const state = normalizeGramState(input, normalizeTake);
  if (!REACTION_IDS.has(reactionId) || !isPostId(state, clipId)) return state;
  if (state.reactions[clipId] === reactionId) delete state.reactions[clipId];
  else state.reactions[clipId] = reactionId;
  return state;
}

function isPostId(state, id) {
  return GRAM_FAN_POSTS.some((post) => post.id === id) || state.clips.some((clip) => clip.id === id);
}

export function publishGramDirectorClip(input, metadata, normalizeTake = null) {
  const state = normalizeGramState(input, normalizeTake);
  if (!metadata || typeof metadata !== 'object') return state;
  // Director identifiers may be stable take IDs. Do not retain URLs, file paths, or other fields.
  const id = typeof metadata.id === 'string' && /^[a-z0-9][a-z0-9-]{0,54}$/i.test(metadata.id)
    ? (metadata.id.startsWith('director-') ? metadata.id : `director-${metadata.id}`).toLowerCase()
    : `director-${Date.now().toString(36)}-${(++nextClip).toString(36)}`;
  const clip = normalizeDirectorClip({ id, title: metadata.title, durationMs: metadata.durationMs, take: metadata.take }, normalizeTake);
  if (!clip || state.clips.some((entry) => entry.id === id)) return state;
  return normalizeGramState({ ...state, clips: [clip, ...state.clips].slice(0, MAX_CLIPS) }, normalizeTake);
}
