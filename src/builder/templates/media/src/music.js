/**
 * __PROJECT_NAME__ — sequencer and mix rules.
 */
export const SAVE_KEY = 'tgg-media-__PROJECT_SLUG__';
export const STEPS = 16;
export const TRACKS = [
  { id: 'kick', label: 'KICK', note: 48, color: '#f0a35e' },
  { id: 'bass', label: 'BASS', note: 36, color: '#7cf6c9' },
  { id: 'chord', label: 'CHORD', note: 60, color: '#8db9ff' },
  { id: 'lead', label: 'LEAD', note: 72, color: '#c7a6ff' },
];

const DEFAULT_PATTERN = {
  kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
  bass: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
  chord: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
  lead: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0],
};

export function createPattern(seed = 1) {
  const copy = Object.fromEntries(Object.entries(DEFAULT_PATTERN).map(([track, steps]) => [track, [...steps]]));
  if (Number(seed) % 2 === 0) copy.lead = copy.lead.map((value, index) => (index % 4 === 2 ? 1 : value));
  return copy;
}

export function toggleStep(pattern, trackId, step) {
  if (!pattern[trackId] || step < 0 || step >= STEPS) return pattern;
  return {
    ...pattern,
    [trackId]: pattern[trackId].map((value, index) => (index === step ? (value ? 0 : 1) : value)),
  };
}

export function activeTracks(pattern, step) {
  return TRACKS.filter((track) => pattern[track.id]?.[step]).map((track) => track.id);
}

export function density(pattern) {
  const total = TRACKS.length * STEPS;
  const active = TRACKS.reduce((sum, track) => sum + pattern[track.id].filter(Boolean).length, 0);
  return Math.round((active / total) * 100);
}

export function transportStep(current, deltaMs, bpm) {
  const stepMs = 60000 / Math.max(40, Math.min(220, Number(bpm) || 120)) / 4;
  return { step: (current + Math.floor(deltaMs / stepMs)) % STEPS, stepMs };
}

export function noteFrequency(note) {
  return 440 * 2 ** ((Number(note) - 69) / 12);
}

export function loadPattern(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(SAVE_KEY) || 'null');
    if (!parsed || !parsed.pattern || !Number.isFinite(parsed.bpm)) return null;
    for (const track of TRACKS) {
      if (!Array.isArray(parsed.pattern[track.id]) || parsed.pattern[track.id].length !== STEPS) return null;
    }
    return { pattern: parsed.pattern, bpm: Math.max(60, Math.min(180, parsed.bpm)) };
  } catch {
    return null;
  }
}

export function savePattern(storage, pattern, bpm) {
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify({ pattern, bpm }));
    return true;
  } catch {
    return false;
  }
}

export function mixReport(pattern, bpm) {
  return {
    density: density(pattern),
    bpm: Math.max(40, Math.min(220, Number(bpm) || 120)),
    bars: 1,
    active: TRACKS.reduce((sum, track) => sum + pattern[track.id].filter(Boolean).length, 0),
  };
}
