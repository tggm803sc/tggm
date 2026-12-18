/**
 * TGG Avatar Studio — motion and talking-avatar timelines.
 *
 * A timeline is a list of manual viseme cues over a duration. Nothing here
 * analyses audio, recognises phonemes or clones a voice: the user places the
 * mouth shapes and previews them, and the 3D rig or the SVG portrait samples the
 * same timeline. That is why the format is plain data and testable in Node.
 */

export const VISEMES = Object.freeze([
  Object.freeze({ id: 'rest', label: 'Rest', jaw: 0, wide: 0.32, round: 0.18 }),
  Object.freeze({ id: 'AA', label: 'Ah (father)', jaw: 0.62, wide: 0.56, round: 0.2 }),
  Object.freeze({ id: 'E', label: 'Eh (bed)', jaw: 0.34, wide: 0.62, round: 0.14 }),
  Object.freeze({ id: 'I', label: 'Ee (see)', jaw: 0.2, wide: 0.56, round: 0.1 }),
  Object.freeze({ id: 'O', label: 'Oh (go)', jaw: 0.52, wide: 0.28, round: 0.74 }),
  Object.freeze({ id: 'U', label: 'Oo (food)', jaw: 0.36, wide: 0.2, round: 0.62 }),
  Object.freeze({ id: 'MBP', label: 'M / B / P', jaw: 0, wide: 0.3, round: 0.1 }),
  Object.freeze({ id: 'FV', label: 'F / V', jaw: 0.12, wide: 0.4, round: 0.12 }),
  Object.freeze({ id: 'L', label: 'L / N / D', jaw: 0.28, wide: 0.4, round: 0.2 }),
  Object.freeze({ id: 'WQ', label: 'W / Q', jaw: 0.26, wide: 0.22, round: 0.56 }),
]);

export const EXPRESSION_POSES = Object.freeze({
  neutral: { brow: 0, browTilt: 0, smile: 0, lid: 0 },
  smile: { brow: 0.14, browTilt: -0.1, smile: 1, lid: 0.16 },
  frown: { brow: -0.2, browTilt: 0.24, smile: -1, lid: 0.06 },
  surprised: { brow: 0.36, browTilt: 0, smile: 0, lid: -0.04 },
  thinking: { brow: -0.06, browTilt: 0.3, smile: -0.3, lid: 0.1 },
  listen: { brow: 0.18, browTilt: -0.04, smile: 0.3, lid: 0.04 },
  angry: { brow: -0.32, browTilt: 0.48, smile: -0.9, lid: 0.04 },
  sad: { brow: -0.18, browTilt: -0.22, smile: -0.8, lid: 0.2 },
  confident: { brow: 0.22, browTilt: -0.14, smile: 0.75, lid: 0.1 },
  tired: { brow: -0.12, browTilt: 0.06, smile: 0.06, lid: 0.5 },
});

export const DEFAULT_DURATION = 4;
const CROSSFADE = 0.09;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const time = (value) => Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0);

export function visemeById(id) {
  return VISEMES.find((entry) => entry.id === id) || VISEMES[0];
}

export function createTimeline({ duration = DEFAULT_DURATION, expression = 'neutral', cues = [] } = {}) {
  return normalizeTimeline({
    version: 1,
    duration: Math.max(0.5, Math.min(120, Number(duration) || DEFAULT_DURATION)),
    expression: EXPRESSION_POSES[expression] ? expression : 'neutral',
    cues,
  });
}

/** Sort, clamp and drop malformed cues. The timeline is always renderable. */
export function normalizeTimeline(raw) {
  if (!raw || typeof raw !== 'object') return createTimeline();
  const duration = Math.max(0.5, Math.min(120, Number(raw.duration) || DEFAULT_DURATION));
  const cues = (Array.isArray(raw.cues) ? raw.cues : [])
    .filter((cue) => cue && VISEMES.some((entry) => entry.id === cue.viseme))
    .map((cue) => ({
      at: Math.round(clamp(time(cue.at), 0, duration) * 1000) / 1000,
      viseme: cue.viseme,
      ...(cue.label ? { label: String(cue.label).slice(0, 24) } : {}),
    }))
    .sort((a, b) => a.at - b.at)
    .slice(0, 240);
  return {
    version: 1,
    duration,
    expression: EXPRESSION_POSES[raw.expression] ? raw.expression : 'neutral',
    cues,
  };
}

export function addCue(timeline, { at, viseme, label } = {}) {
  const base = normalizeTimeline(timeline);
  if (!VISEMES.some((entry) => entry.id === viseme)) {
    return { ok: false, errors: [`Unknown viseme: ${viseme}`] };
  }
  if (base.cues.length >= 240) return { ok: false, errors: ['This timeline is full.'] };
  return {
    ok: true,
    timeline: normalizeTimeline({
      ...base,
      cues: [...base.cues, { at: time(at), viseme, label }],
    }),
  };
}

export function removeCue(timeline, index) {
  const base = normalizeTimeline(timeline);
  if (!base.cues[index]) return { ok: false, errors: ['That cue is not in the timeline.'] };
  return { ok: true, timeline: normalizeTimeline({ ...base, cues: base.cues.filter((_, i) => i !== index) }) };
}

export function moveCue(timeline, index, at) {
  const base = normalizeTimeline(timeline);
  if (!base.cues[index]) return { ok: false, errors: ['That cue is not in the timeline.'] };
  return {
    ok: true,
    timeline: normalizeTimeline({
      ...base,
      cues: base.cues.map((cue, i) => (i === index ? { ...cue, at } : cue)),
    }),
  };
}

export function timelineErrors(timeline) {
  const errors = [];
  if (!timeline || typeof timeline !== 'object') return ['A timeline is required.'];
  if (!(Number(timeline.duration) > 0)) errors.push('Duration must be greater than zero.');
  (timeline.cues || []).forEach((cue, index) => {
    if (!VISEMES.some((entry) => entry.id === cue.viseme)) errors.push(`Cue ${index + 1} uses an unknown viseme.`);
    if (Number(cue.at) < 0 || Number(cue.at) > Number(timeline.duration)) errors.push(`Cue ${index + 1} is outside the timeline.`);
  });
  return errors;
}

/**
 * Sample the mouth at `t` seconds. Consecutive cues crossfade over 90 ms so a
 * preview does not snap between shapes.
 */
export function sampleTimeline(timeline, t) {
  const base = normalizeTimeline(timeline);
  const at = clamp(time(t), 0, base.duration);
  const cues = base.cues;
  if (!cues.length) {
    const rest = visemeById('rest');
    return { ...rest, index: -1, expression: base.expression, next: null, progress: 0 };
  }
  let index = -1;
  for (let i = 0; i < cues.length; i += 1) {
    if (cues[i].at <= at) index = i;
    else break;
  }
  const current = index >= 0 ? visemeById(cues[index].viseme) : visemeById('rest');
  const nextCue = cues[index + 1] || null;
  let jaw = current.jaw;
  let wide = current.wide;
  let round = current.round;
  let progress = 0;
  if (nextCue) {
    const gap = nextCue.at - (index >= 0 ? cues[index].at : 0);
    const into = at - (index >= 0 ? cues[index].at : 0);
    progress = gap > 0 ? clamp(into / gap, 0, 1) : 1;
    if (gap > 0 && gap - into <= CROSSFADE) {
      const next = visemeById(nextCue.viseme);
      const blend = 1 - (gap - into) / CROSSFADE;
      jaw = current.jaw + (next.jaw - current.jaw) * blend;
      wide = current.wide + (next.wide - current.wide) * blend;
      round = current.round + (next.round - current.round) * blend;
    }
  }
  return {
    id: current.id,
    label: current.label,
    jaw: Math.round(jaw * 1000) / 1000,
    wide: Math.round(wide * 1000) / 1000,
    round: Math.round(round * 1000) / 1000,
    index,
    expression: base.expression,
    next: nextCue ? nextCue.viseme : null,
    progress: Math.round(progress * 1000) / 1000,
  };
}

/** Ready-made performances, so the studio is useful before anything is placed. */
export const MOTION_SCENES = Object.freeze([
  Object.freeze({
    id: 'intro',
    label: 'Intro line',
    note: 'A short neutral introduction with natural mouth shapes.',
    expression: 'confident',
    duration: 4,
    cues: [
      { at: 0.2, viseme: 'MBP', label: 'Hi' },
      { at: 0.45, viseme: 'AA', label: 'I am' },
      { at: 1.05, viseme: 'I', label: 'in' },
      { at: 1.35, viseme: 'rest' },
      { at: 1.9, viseme: 'E', label: 'Meridian' },
      { at: 2.2, viseme: 'I', label: 'di' },
      { at: 2.5, viseme: 'AA', label: 'an' },
      { at: 2.8, viseme: 'rest' },
      { at: 3.2, viseme: 'L', label: 'tonight' },
      { at: 3.55, viseme: 'rest' },
    ],
  }),
  Object.freeze({
    id: 'idle-talk',
    label: 'Idle conversation',
    note: 'Looser shapes with pauses, for a background performance.',
    expression: 'listen',
    duration: 6,
    cues: [
      { at: 0.3, viseme: 'AA' },
      { at: 0.7, viseme: 'U' },
      { at: 1.2, viseme: 'rest' },
      { at: 1.7, viseme: 'E' },
      { at: 2.1, viseme: 'O' },
      { at: 2.5, viseme: 'rest' },
      { at: 3.1, viseme: 'MBP' },
      { at: 3.5, viseme: 'AA' },
      { at: 4.2, viseme: 'rest' },
      { at: 5.0, viseme: 'FV' },
      { at: 5.4, viseme: 'I' },
      { at: 5.8, viseme: 'rest' },
    ],
  }),
  Object.freeze({
    id: 'performance',
    label: 'Stage performance',
    note: 'A bolder expression with wider shapes for a stage capture.',
    expression: 'smile',
    duration: 5,
    cues: [
      { at: 0.2, viseme: 'O' },
      { at: 0.6, viseme: 'AA' },
      { at: 1.1, viseme: 'I' },
      { at: 1.4, viseme: 'rest' },
      { at: 1.9, viseme: 'WQ' },
      { at: 2.3, viseme: 'E' },
      { at: 2.8, viseme: 'AA' },
      { at: 3.2, viseme: 'rest' },
      { at: 3.8, viseme: 'U' },
      { at: 4.2, viseme: 'O' },
      { at: 4.7, viseme: 'rest' },
    ],
  }),
]);

export function sceneTimeline(id) {
  const scene = MOTION_SCENES.find((entry) => entry.id === id) || MOTION_SCENES[0];
  return createTimeline({ duration: scene.duration, expression: scene.expression, cues: scene.cues });
}

/** Describe a timeline for the UI without exposing internals. */
export function timelineSummary(timeline) {
  const base = normalizeTimeline(timeline);
  return {
    duration: base.duration,
    expression: base.expression,
    cues: base.cues.length,
    visemes: [...new Set(base.cues.map((cue) => cue.viseme))],
    valid: timelineErrors(base).length === 0,
  };
}
