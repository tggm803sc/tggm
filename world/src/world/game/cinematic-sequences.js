/**
 * Authored cinematic sequences for TGG World.
 *
 * These are not videos: every sequence is a list of timed shots that the
 * session plays with its own camera, actors, audio and save. Positions are in
 * the same metres the scenes already use, so a shot that frames the bed in
 * `family-home.js` frames the actual bed the player woke up in.
 *
 * A shot may use absolute `camera` coordinates or `relative` coordinates
 * measured from the player (`+z` is forward, `+x` is right). Mission intros and
 * endings use relative shots so they work in any room without a bespoke camera
 * per venue.
 */

const shot = (duration, camera, extra = {}) => ({ duration, camera, ...extra });

/** A camera that pushes in from `camera` to `cameraEnd` over the shot. */
const push = (duration, camera, cameraEnd, extra = {}) => ({ duration, camera, cameraEnd, ...extra });

// Authored root motion for the family-home bed exit. Coordinates follow the
// real bed footprint. This is a presentation-only transition, not a physics
// teleport or a completed Moving Day objective.
export const BED_EXIT_KEYS = Object.freeze([
  // Starts where the lying shots leave the body: feet pivot on the bed cover,
  // head toward the pillow. From there it folds up, swings the legs over the
  // foot of the bed and plants the feet on the floor.
  Object.freeze({ t: 0, x: -6, y: 0.91, z: -4.39, heading: 0, pitch: Math.PI / 2 }),
  Object.freeze({ t: 0.36, x: -6, y: 0.80, z: -4.05, heading: 0, pitch: 0.85 }),
  Object.freeze({ t: 0.65, x: -6, y: 0.42, z: -3.65, heading: 0, pitch: 0.20 }),
  Object.freeze({ t: 0.84, x: -6, y: 0, z: -3.20, heading: 0.7, pitch: 0 }),
  Object.freeze({ t: 1, x: -5.6, y: 0, z: -3, heading: Math.PI / 2, pitch: 0 }),
]);

export function bedExitPose(progress, reducedMotion = false) {
  const t = reducedMotion ? 1 : Math.min(1, Math.max(0, Number(progress) || 0));
  const end = BED_EXIT_KEYS.findIndex((key) => key.t >= t);
  if (end <= 0) return { ...BED_EXIT_KEYS[0] };
  const a = BED_EXIT_KEYS[end - 1];
  const b = BED_EXIT_KEYS[end];
  const u = (t - a.t) / (b.t - a.t);
  const ease = u * u * (3 - 2 * u);
  const pose = { t };
  for (const field of ['x', 'y', 'z', 'heading', 'pitch']) {
    pose[field] = a[field] + (b[field] - a[field]) * ease;
  }
  return pose;
}

/**
 * Limb articulation for the wake-up, in radians, keyed to the same progress
 * the root motion uses.
 *
 * The root motion above only moves the whole body. A body that slides out of
 * bed with straight legs and straight arms reads as a mannequin on rails, so
 * each phase also drives the authored limbs:
 *
 *   lie      knees drawn up slightly, arms resting along the body
 *   sit      thighs fold up to clear the mattress, spine lifts, hands push
 *   swing    shins drop over the edge while the shins clear the bed frame
 *   stand    legs straighten under the hips, arms settle
 *
 * Values are deltas applied on top of the pose the rig is already in, and are
 * eased between phases so a dropped frame cannot snap a bone.
 *
 * Reduced motion returns the final standing rest pose only: no articulation
 * is animated, but the limbs still end neutral rather than mid-fold.
 */
export const WAKE_LIMB_KEYS = Object.freeze([
  // t, thigh (hip flexion), shin (knee flexion), spine (sit-up), arm (shoulder)
  Object.freeze({ t: 0, thigh: 0.20, shin: 0.34, spine: 0.00, arm: 0.06, head: 0.00 }),
  Object.freeze({ t: 0.36, thigh: 1.15, shin: 1.45, spine: 0.62, arm: 0.55, head: -0.30 }),
  // Legs swing over the edge: the hip opens gradually while the shin drops,
  // so the foot clears the frame instead of the whole leg snapping straight.
  Object.freeze({ t: 0.65, thigh: 1.30, shin: 0.35, spine: 0.30, arm: 0.30, head: -0.10 }),
  Object.freeze({ t: 0.75, thigh: 0.95, shin: 0.20, spine: 0.20, arm: 0.22, head: -0.05 }),
  Object.freeze({ t: 0.85, thigh: 0.60, shin: 0.12, spine: 0.12, arm: 0.14, head: 0.00 }),
  Object.freeze({ t: 0.93, thigh: 0.28, shin: 0.06, spine: 0.05, arm: 0.06, head: 0.00 }),
  Object.freeze({ t: 1, thigh: 0, shin: 0, spine: 0, arm: 0, head: 0 }),
]);

/** The rest angles a limb sits at once the character is standing again. */
export const WAKE_REST = Object.freeze(Object.freeze({ thigh: 0, shin: 0, spine: 0, arm: 0, head: 0 }));

export function wakeLimbPose(progress, reducedMotion = false) {
  if (reducedMotion) return { ...WAKE_REST };
  const t = Math.min(1, Math.max(0, Number(progress) || 0));
  const end = WAKE_LIMB_KEYS.findIndex((key) => key.t >= t);
  if (end <= 0) return { ...WAKE_LIMB_KEYS[0] };
  const a = WAKE_LIMB_KEYS[end - 1];
  const b = WAKE_LIMB_KEYS[end];
  const u = (t - a.t) / (b.t - a.t);
  const ease = u * u * (3 - 2 * u);
  const pose = {};
  for (const field of ['thigh', 'shin', 'spine', 'arm', 'head']) {
    pose[field] = a[field] + (b[field] - a[field]) * ease;
  }
  return pose;
}

/**
 * Every bone the wake-up drives, with the axis its angle belongs on.
 *
 * Names are matched after lower-casing and stripping the Mixamo prefix, which
 * is what `fitSleepingRig` already does, so a rig exported either way works.
 */
export const WAKE_BONES = Object.freeze({
  hipL: Object.freeze({ names: ['leftupleg', 'upperlegl'], axis: 'x', field: 'thigh', sign: 1 }),
  hipR: Object.freeze({ names: ['rightupleg', 'upperlegr'], axis: 'x', field: 'thigh', sign: 1 }),
  kneeL: Object.freeze({ names: ['leftleg', 'lowerlegl'], axis: 'x', field: 'shin', sign: -1 }),
  kneeR: Object.freeze({ names: ['rightleg', 'lowerlegr'], axis: 'x', field: 'shin', sign: -1 }),
  spine: Object.freeze({ names: ['spine', 'spine1'], axis: 'x', field: 'spine', sign: -1 }),
  armL: Object.freeze({ names: ['leftarm', 'upperarml'], axis: 'z', field: 'arm', sign: -1 }),
  armR: Object.freeze({ names: ['rightarm', 'upperarmr'], axis: 'z', field: 'arm', sign: 1 }),
  head: Object.freeze({ names: ['head'], axis: 'x', field: 'head', sign: -1 }),
});

export const CINEMATIC_SEQUENCES = Object.freeze({
  'tgg-ident': {
    id: 'tgg-ident',
    kind: 'ident',
    title: 'TGG WORLD',
    subtitle: 'A Tru Go Getta Production',
    score: 'intro',
    skippable: true,
    shots: [
      shot(3.0, { pos: [0, 3.4, 15.5], target: [0, 2.2, 4] }, {
        title: 'TRU GO GETTA PRODUCTIONS',
        chapter: 'A TGG PRODUCTION',
        logo: true,
      }),
      shot(2.8, { pos: [1.6, 3.0, 14.2], target: [0, 2.0, 4] }, {
        title: 'TGG WORLD',
        chapter: '2027',
        logo: true,
      }),
      shot(2.6, { pos: [0, 2.6, 13.4], target: [0, 1.8, 4] }, {
        title: 'CHESTER, NORTH CAROLINA',
        chapter: 'MOVING DAY',
      }),
      shot(2.4, { pos: [-1.4, 2.2, 12.0], target: [0, 1.7, 4] }, {
        title: 'YOUR LIFE. YOUR CITY. YOUR LEGACY.',
        chapter: 'CHAPTER ONE',
        fade: true,
      }),
    ],
  },

  awakening: {
    id: 'awakening',
    kind: 'story',
    title: '6:12 AM',
    subtitle: 'Moving Day',
    score: 'home',
    skippable: true,
    shots: [
      shot(3.4, { pos: [-6, 2.47, -1.85], target: [-6, 0.98, -5.35], fov: 62 }, {
        title: '6:12 AM',
        chapter: 'CHESTER · MOVING DAY',
        stage: { actor: 'player', x: -6, y: 0.91, z: -4.39, heading: 0, pose: 'lie' },
        cue: { kind: 'clock' },
      }),
      push(3.6, { pos: [-7.9, 2.24, -2.2], target: [-6, 0.98, -5.35], fov: 65 },
        { pos: [-7.6, 2.16, -2.65], target: [-6, 0.98, -5.35], fov: 65 }, {
        line: { speaker: 'Denise', text: 'Six twelve. You said you would be on the road by seven.' },
        stage: { actor: 'player', x: -6, y: 0.91, z: -4.39, heading: 0, pose: 'lie' },
      }),
      shot(3.2, { pos: [-4.65, 2.32, -2.15], target: [-6, 0.98, -5.35], fov: 65 }, {
        line: { speaker: 'You', text: 'Seven. Right.' },
        stage: { actor: 'player', x: -6, y: 0.91, z: -4.39, heading: 0, pose: 'lie' },
      }),
      shot(3.0, { pos: [-4.2, 2.35, -1.5], target: [-6, 1.1, -4.3], fov: 65 }, {
        line: { speaker: 'Denise', text: 'Coffee is on. Do not make me come up there.' },
        stage: { actor: 'player', x: -6, y: 0.91, z: -4.39, heading: 0, pose: 'lie' },
        motion: 'bed-exit',
        cue: { kind: 'door', pan: -0.2 },
      }),
      shot(2.6, { pos: [-4.6, 1.72, -1.9], target: [-5.6, 1.3, -3.1], fov: 50 }, {
        title: 'MOVING DAY',
        chapter: 'THE LAST MORNING',
        gesture: { actor: 'player', kind: 'stretch' },
      }),
    ],
  },

  'family-goodbye': {
    id: 'family-goodbye',
    kind: 'story',
    title: 'The Goodbye',
    subtitle: 'Chester',
    score: 'tender',
    skippable: true,
    shots: [
      shot(3.4, { pos: [4.4, 1.7, 5.4], target: [5.2, 1.32, 3.4], fov: 52 }, {
        title: 'THE KITCHEN',
        chapter: 'CHESTER · 6:48 AM',
        line: { speaker: 'Denise', text: 'You packed the speakers?' },
        expression: { actor: 'denise-stackhouse', value: 'smile' },
      }),
      shot(3.6, { pos: [4.9, 1.55, 5.5], target: [5.2, 1.5, 3.4], fov: 38 }, {
        line: { speaker: 'Denise', text: 'Then eat something before you drive.' },
        gesture: { actor: 'denise-stackhouse', kind: 'hands' },
        expression: { actor: 'denise-stackhouse', value: 'smile' },
      }),
      shot(3.4, { pos: [-1.2, 1.7, 2.4], target: [-3.2, 1.35, 5.4], fov: 46 }, {
        line: { speaker: 'Ray', text: 'Charlotte is two hours. Take the spare key and call when you get there.' },
        gesture: { actor: 'ray-stackhouse', kind: 'nod' },
        expression: { actor: 'ray-stackhouse', value: 'listen' },
      }),
      shot(3.4, { pos: [1.0, 1.55, 3.0], target: [0.4, 1.35, 0.2], fov: 45 }, {
        line: { speaker: 'Nia', text: 'Send the first one to me before anyone else hears it.' },
        gesture: { actor: 'nia-stackhouse', kind: 'point' },
        expression: { actor: 'nia-stackhouse', value: 'listen' },
      }),
      shot(3.8, { pos: [7.8, 1.8, 5.7], target: [5.0, 1.25, 3.2], fov: 55 }, {
        line: { speaker: 'You', text: 'I will call when I get there.' },
        title: 'THE GOODBYE',
        chapter: 'CHESTER · 6:52 AM',
      }),
      shot(2.8, { pos: [4.9, 1.6, 5.8], target: [5.2, 1.42, 3.4], fov: 40 }, {
        line: { speaker: 'Denise', text: 'Go on, then.' },
        gesture: { actor: 'denise-stackhouse', kind: 'wave' },
        expression: { actor: 'denise-stackhouse', value: 'smile' },
        fade: true,
      }),
    ],
  },

  departure: {
    id: 'departure',
    kind: 'story',
    title: 'Leaving Chester',
    subtitle: '7:04 AM',
    score: 'road',
    skippable: true,
    shots: [
      shot(3.2, { pos: [3.2, 1.7, 13.6], target: [-1.0, 1.6, 8.2], fov: 48 }, {
        title: 'CHESTER · 7:04 AM',
        chapter: 'MOVING DAY',
        line: { speaker: 'Denise', text: 'Drive safe.' },
        cue: { kind: 'birds', pan: 0.6 },
      }),
      shot(3.4, { pos: [-2.4, 1.4, 12.8], target: [-5.6, 1.05, 9.6], fov: 44 }, {
        line: { speaker: 'You', text: 'Two hours. Then Charlotte.' },
        cue: { kind: 'latch' },
      }),
      push(3.0, { pos: [-9.0, 1.8, 12.6], target: [-5.6, 1.1, 9.6], fov: 40 },
        { pos: [-8.2, 1.65, 11.4], target: [-5.6, 1.1, 9.6], fov: 38 }, {
        gesture: { actor: 'player', kind: 'wave' },
        cue: { kind: 'traffic', pan: -0.4 },
      }),
      shot(2.6, { pos: [0.8, 2.3, 14.0], target: [-4.0, 1.4, 9.0], fov: 50 }, {
        title: 'NEXT STOP · CHARLOTTE',
        chapter: 'I-77 NORTH',
        fade: true,
      }),
    ],
  },

  interstate: {
    id: 'interstate',
    kind: 'travel',
    title: 'I-77 North',
    subtitle: 'Chester → Charlotte',
    score: 'road',
    skippable: true,
    shots: [
      shot(3.0, { relative: { pos: [3.4, 2.4, -7.0], target: [0, 1.25, 32] }, fov: 48 }, {
        title: 'I-77 NORTH',
        chapter: 'LEAVING CHESTER',
        cue: { kind: 'traffic', pan: -0.5 },
      }),
      shot(3.2, { relative: { pos: [-3.6, 2.3, 8.0], target: [0, 1.3, 42] }, fov: 46 }, {
        line: { speaker: 'Radio', text: 'Rock Hill next. Then the state line. Charlotte after that.' },
        cue: { kind: 'traffic', pan: 0.7 },
      }),
      shot(3.0, { relative: { pos: [0, 1.7, 10.0], target: [0, 1.35, 46] }, fov: 50 }, {
        line: { speaker: 'You', text: 'Two hours of road and a room I have never seen.' },
        title: 'EXIT 82 · ROCK HILL',
        cue: { kind: 'horn', pan: -0.3 },
      }),
      shot(2.8, { relative: { pos: [4.2, 5.0, -12.0], target: [0, 0.9, 12] }, fov: 52 }, {
        title: 'NORTH CAROLINA',
        chapter: 'STATE LINE',
        shake: 0.2,
        cue: { kind: 'whoosh' },
        fade: true,
      }),
    ],
  },

  'charlotte-arrival': {
    id: 'charlotte-arrival',
    kind: 'arrival',
    title: 'Charlotte',
    subtitle: '721 East Apartments',
    score: 'city',
    skippable: true,
    shots: [
      shot(3.2, { pos: [12, 4.5, 26], target: [-6, 1.8, 4], fov: 50 }, {
        title: 'CHARLOTTE, NORTH CAROLINA',
        chapter: '721 EAST APARTMENTS',
        line: { speaker: 'You', text: 'The building arrives before the exit sign does.' },
        cue: { kind: 'traffic', pan: 0.4 },
      }),
      shot(3.4, { pos: [-14, 2.2, 16], target: [-7, 1.45, 2], fov: 48 }, {
        title: '721 EAST',
        chapter: 'COURTYARD',
        line: { speaker: 'You', text: 'Courtyard. Key code. Second floor.' },
        cue: { kind: 'birds', pan: -0.4 },
      }),
      shot(3.2, { pos: [-14.5, 1.95, -6.5], target: [-10, 1.4, -11], fov: 46 }, {
        line: { speaker: 'You', text: 'Lobby lights are still on.' },
        cue: { kind: 'door', pan: 0.1 },
      }),
      shot(3.0, { pos: [5, 1.8, -8.4], target: [5.2, 1.25, -11], fov: 44 }, {
        title: 'UNIT 2B · FIRST KEY',
        chapter: 'LEASING OFFICE',
        line: { speaker: 'You', text: 'Leasing office. Unit 2B. My name on a lease.' },
      }),
      shot(3.0, { pos: [12, 1.8, -0.6], target: [15.4, 1.2, 4.6], fov: 48 }, {
        line: { speaker: 'You', text: 'Boxes by the wall. A room with a window. It is mine.' },
        gesture: { actor: 'player', kind: 'stretch' },
        fade: true,
      }),
    ],
  },

  'apartment-intro': {
    id: 'apartment-intro',
    kind: 'arrival',
    title: 'Unit 2B',
    subtitle: 'The first night',
    score: 'home',
    skippable: true,
    shots: [
      shot(3.2, { pos: [10.8, 1.7, 0.8], target: [8.8, 1.1, -2.2], fov: 50 }, {
        title: 'UNIT 2B',
        chapter: '721 EAST · FIRST NIGHT',
        line: { speaker: 'You', text: 'Kitchen on the left. Boxes where the table should be.' },
      }),
      shot(3.2, { pos: [13.4, 1.6, 0.9], target: [14.8, 1.15, -1.4], fov: 50 }, {
        line: { speaker: 'You', text: 'The recording corner fits. Barely.' },
        cue: { kind: 'keys', pan: 0.2 },
      }),
      // Folded from #310's authoring: the neighbour hears the lift before the
      // player has unpacked a single box. The wall is the framing.
      shot(3.0, { pos: [12.6, 1.62, 0.4], target: [9.4, 1.4, -2.8], fov: 46 }, {
        line: {
          speaker: 'Maya',
          text: "I heard the lift stop on two. That means you're either the new tenant or a very lost delivery.",
        },
        cue: { kind: 'door', pan: -0.8 },
      }),
      shot(3.4, { pos: [13.0, 1.65, 2.4], target: [15.4, 1.0, 4.6], fov: 48 }, {
        line: { speaker: 'You', text: 'Tomorrow the city. Tonight, sleep.' },
        title: 'A ROOM OF YOUR OWN',
        fade: true,
      }),
    ],
  },
});

/**
 * The production ident with the life the player actually created. #290's
 * opening cards supplied the name, career and origin; this keeps that content
 * inside the one authoritative cinematic timeline instead of a second overlay.
 */
export function identSequenceFor(save) {
  const base = CINEMATIC_SEQUENCES['tgg-ident'];
  if (!save?.profile) return base;
  const profile = save.profile || {};
  const origin = save.origin || {};
  const name = String(profile.name || 'Newcomer').trim() || 'Newcomer';
  const career = profile.careerLabel || profile.career || 'Independent';
  const level = profile.level || 1;
  const hometown = origin.hometown
    ? `${origin.hometown}${origin.state ? `, ${origin.state}` : ''}`
    : 'Chester, NC';
  const destination = origin.destination || 'Charlotte, NC';
  return {
    ...base,
    shots: [
      ...base.shots.slice(0, 2),
      shot(2.6, { pos: [1.2, 2.8, 14.0], target: [0, 1.9, 4] }, {
        title: name.toUpperCase(),
        chapter: `${career} · LEVEL ${level}`,
      }),
      shot(2.4, { pos: [0, 2.7, 13.6], target: [0, 1.8, 4] }, {
        title: hometown,
        chapter: `→ ${destination}`,
      }),
      ...base.shots.slice(2),
    ],
  };
}

/** Which story cinematic belongs to a scene the first time it is entered. */
export function arrivalSequencesFor(sceneId) {
  if (sceneId === 'scene-apartments') return ['charlotte-arrival', 'apartment-intro'];
  return [];
}

/**
 * Mission briefing in the room the mission actually starts in. The camera is
 * measured from the player so no mission needs its own camera authoring.
 */
export function missionIntroSequence(mission) {
  if (!mission?.title) return null;
  const objective = mission.objectives?.[0];
  const logline = String(mission.logline || '').replace(/\s+/g, ' ').trim();
  return {
    id: `intro-${mission.id}`,
    kind: 'mission',
    missionId: mission.id,
    title: mission.title,
    subtitle: objective?.title || 'Mission briefing',
    score: 'mission',
    skippable: true,
    shots: [
      shot(2.8, { relative: { pos: [3.4, 1.8, 5.2], target: [0, 1.2, 0] }, fov: 46 }, {
        title: String(mission.title || '').toUpperCase(),
        chapter: 'MISSION BRIEF',
        line: logline ? { speaker: 'Brief', text: logline } : null,
      }),
      shot(2.6, { relative: { pos: [-2.6, 1.65, 3.6], target: [0, 1.25, 0] }, fov: 42 }, {
        line: objective ? { speaker: 'Objective', text: `${objective.title}. ${objective.detail || ''}`.trim() } : null,
      }),
      shot(2.4, { relative: { pos: [0, 2.5, -6.0], target: [0, 1.2, 2.5] }, fov: 50 }, {
        title: 'GO',
        chapter: 'THE CITY IS MOVING',
        fade: true,
      }),
    ],
  };
}

/** Mission ending: a short held beat before the results card takes over. */
export function missionOutroSequence(mission, rewards = {}) {
  if (!mission?.title) return null;
  const cash = Number(rewards.cash) || 0;
  const xp = Number(rewards.xp) || 0;
  const rep = Number(rewards.reputation) || 0;
  const payout = [
    cash ? `$${Math.round(cash).toLocaleString('en-US')}` : '',
    xp ? `+${xp} XP` : '',
    rep ? `+${rep} REP` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    id: `outro-${mission.id}`,
    kind: 'mission',
    missionId: mission.id,
    title: mission.title,
    subtitle: 'Chapter clear',
    score: 'resolve',
    skippable: true,
    shots: [
      shot(2.6, { relative: { pos: [3.0, 1.7, 4.6], target: [0, 1.2, 0] }, fov: 44 }, {
        title: 'CHAPTER CLEAR',
        chapter: String(mission.title || '').toUpperCase(),
        line: { speaker: 'You', text: 'Done. The city keeps moving.' },
      }),
      shot(2.4, { relative: { pos: [0, 2.7, -5.2], target: [0, 1.1, 2.4] }, fov: 50 }, {
        title: payout || 'PROGRESS SAVED',
        chapter: 'PAYOUT',
        fade: true,
      }),
    ],
  };
}

/** Total seconds, used by the skip bar and by tests. */
export function sequenceDuration(sequence) {
  return (sequence?.shots || []).reduce((total, entry) => total + (Number(entry.duration) || 0), 0);
}

/**
 * Structural checks used by the acceptance test. A sequence that fails these
 * would play a dead frame or leave the player without a camera.
 */
export function validateSequence(sequence) {
  const problems = [];
  if (!sequence?.id) problems.push('sequence is missing an id');
  if (!Array.isArray(sequence?.shots) || sequence.shots.length === 0) problems.push(`${sequence?.id || '?'} has no shots`);
  (sequence?.shots || []).forEach((entry, index) => {
    if (!(Number(entry.duration) > 0)) problems.push(`${sequence.id} shot ${index} has no duration`);
    const camera = entry.camera?.relative || entry.relative || entry.camera;
    if (!camera?.pos || camera.pos.length !== 3) problems.push(`${sequence.id} shot ${index} has no camera position`);
    const target = camera?.target || camera?.targetRelative;
    if (!target || target.length !== 3) problems.push(`${sequence.id} shot ${index} has no camera target`);
  });
  return problems;
}
