/**
 * TGG World — Imani's second single, "Second Door".
 *
 * The first Northside release earns a second record with a brief of its own:
 * room tempo at 104, a dry vocal, and a take clean enough to play twice. This
 * module is the whole mission's state: when Imani offers it, what each objective
 * waits for, whether a take qualifies, the name the player gives the master, and
 * the moment it counts as finished.
 *
 * It is deliberately not a second mission engine. The objectives are the same
 * shape `mission-state.js` uses (id, label, detail, event), the HUD renders them
 * through `hud.setMission`, the phone reads them through the same `missions.active`
 * block, and the reward is paid by `applyMissionResult` — once, through the
 * existing career reward path. Nothing here touches the wallet, the label deal,
 * the ledger or another master's agreement.
 *
 * All state is `world.secondSingle`:
 *   { status: 'active' | 'complete', stepIndex, trackId, title,
 *     startedDay, completedDay, takePercent, at }
 * Every function is pure and returns the next save; the session and main.js own
 * persistence, exactly like the release ledger.
 */
import { readMusic } from './releases.js';

export const SECOND_SINGLE_ID = 'm2-06-second-door';

/** The production direction the brief asks for. */
export const SECOND_SINGLE_DIRECTION = {
  beatId: 'room-tempo',
  beatLabel: 'Room tempo · 104',
  mixId: 'dry',
  mixLabel: 'Keep it dry',
  minPercent: 78,
};

/** The names the console offers once the take is in the can. */
export const SECOND_SINGLE_TITLES = [
  { id: 'second-door', title: 'Second Door' },
  { id: 'open-late', title: 'Open Late' },
  { id: 'the-follow-up', title: 'The Follow-Up' },
];

const OBJECTIVES = [
  {
    id: 'ss-read-message',
    label: 'Read Imani’s message',
    detail: 'Northside has a brief for the next record. It is in Messages.',
    event: 'message-read',
  },
  {
    id: 'ss-reach-studio',
    label: 'Get to Studio 808',
    detail: 'The room on Studio Row, same door as the first single.',
    event: 'enter-studio',
  },
  {
    id: 'ss-book-room',
    label: 'Book the room at the desk',
    detail: 'Two hours or the night — the sheet is the same either way.',
    event: 'room-booked',
  },
  {
    id: 'ss-cut-take',
    label: 'Cut Room tempo, dry',
    detail: `${SECOND_SINGLE_DIRECTION.beatLabel}, ${SECOND_SINGLE_DIRECTION.mixLabel.toLowerCase()}, ${SECOND_SINGLE_DIRECTION.minPercent}% or better. Not the last single's direction.`,
    event: 'take-cut',
  },
  {
    id: 'ss-name-master',
    label: 'Name the master',
    detail: 'A record needs a name before it goes in the folder.',
    event: 'master-named',
  },
];

/** Ordered objectives for the HUD and the phone's active-mission line. */
export const SECOND_SINGLE_STEPS = OBJECTIVES.map((objective, index) => ({
  index,
  objectiveId: objective.id,
  label: objective.label,
  detail: objective.detail,
  event: objective.event,
  next: OBJECTIVES[index + 1]?.id || 'complete',
}));

/** The mission record itself, shaped like a story mission for the HUD. */
export const SECOND_SINGLE = {
  id: SECOND_SINGLE_ID,
  chapterId: 'ch2-signal',
  title: 'Second Door',
  logline:
    'The first record is out. Imani wants the next one from the same room with none of the same sound.',
  locationId: 'studio-row',
  giverId: 'imani-rowe',
  missionType: 'music creation',
  status: 'career',
  objectives: OBJECTIVES.map(({ id, label, detail }) => ({ id, label, type: 'music', detail })),
  rewards: {
    cash: 900,
    reputation: 6,
    xp: 260,
    flags: ['second-door-mastered'],
  },
};

const STEP_COUNT = SECOND_SINGLE_STEPS.length;
const EMPTY = {
  status: 'none',
  stepIndex: 0,
  trackId: null,
  title: null,
  startedDay: null,
  completedDay: null,
  takePercent: null,
  at: null,
};

/** Normalised mission state; never throws on a partial or legacy save. */
export function readSecondSingle(save) {
  const raw = save?.world?.secondSingle;
  if (!raw || typeof raw !== 'object') return { ...EMPTY };
  const complete = raw.status === 'complete';
  const stepIndex = complete ? STEP_COUNT : Math.min(Math.max(0, Number(raw.stepIndex) || 0), STEP_COUNT - 1);
  return {
    status: complete ? 'complete' : 'active',
    stepIndex,
    trackId: raw.trackId || null,
    title: raw.title || null,
    startedDay: Number(raw.startedDay) || null,
    completedDay: Number(raw.completedDay) || null,
    takePercent: Number.isFinite(Number(raw.takePercent)) && raw.takePercent !== null ? Number(raw.takePercent) : null,
    at: Number(raw.at) || null,
  };
}

export function secondSingleActive(save) {
  return readSecondSingle(save).status === 'active';
}

/** The step the mission is waiting on, or null when it is not running. */
export function currentSecondSingleStep(save) {
  const state = readSecondSingle(save);
  if (state.status !== 'active') return null;
  return SECOND_SINGLE_STEPS[state.stepIndex] || null;
}

export function secondSingleExpects(save, event) {
  return currentSecondSingleStep(save)?.event === event;
}

/** HUD/phone view: the mission with the run the objective panel expects. */
export function secondSingleRun(save) {
  const state = readSecondSingle(save);
  if (state.status === 'none') return null;
  return {
    missionId: SECOND_SINGLE_ID,
    title: SECOND_SINGLE.title,
    status: state.status,
    stepIndex: state.stepIndex,
    steps: SECOND_SINGLE_STEPS,
    completed: SECOND_SINGLE_STEPS.slice(0, state.stepIndex).map((step) => step.objectiveId),
    trackId: state.trackId,
    named: state.title,
  };
}

function withState(save, state, at = Date.now()) {
  return {
    ...save,
    world: { ...(save.world || {}), secondSingle: { ...state, at } },
    modified: at,
  };
}

/**
 * The master the brief is measured against: the previous released record, not
 * the last studio attempt. A failed take in the same direction must never make
 * the next attempt look like a repeat of itself.
 */
export function secondSingleReferenceMaster(save, trackId = null) {
  const tracks = readMusic(save).tracks.filter((track) => track.id !== trackId);
  return [...tracks].reverse().find((track) => track.status === 'released') || tracks.at(-1) || null;
}

function lastNorthsideMaster(save) {
  const tracks = readMusic(save).tracks;
  return (
    [...tracks].reverse().find((track) => track.status === 'released' && track.master === 'northside') || null
  );
}

/**
 * Imani only writes the brief once a Northside release has actually earned a
 * night: the mission follows the record, not the signature.
 */
export function secondSingleEligible(save) {
  if (readSecondSingle(save).status !== 'none') return false;
  if (save?.progress?.missionsCompleted?.includes(SECOND_SINGLE_ID)) return false;
  const last = lastNorthsideMaster(save);
  return !!last && (last.revenue?.days || 0) >= 1;
}

export function secondSingleIntroLine(track) {
  const name = track?.title || 'the first record';
  return `“${name}” is out and the room is asking what comes next. Same room, different record: Room tempo at 104, dry vocal, nothing that sounds like “${name}”. Bring me a take I can play twice.`;
}

export const SECOND_SINGLE_COMPLETE_LINE =
  'That is a single. I am putting it on the desk myself. PRESS HOUSE has been asking who made it — that conversation is yours when you want it.';

/** Write the brief and arm objective one. Called from the nightly settlement. */
export function startSecondSingle(save, { day = null, at = Date.now() } = {}) {
  const state = readSecondSingle(save);
  if (state.status !== 'none') return { ok: false, already: true, save, state };
  if (!secondSingleEligible(save)) {
    return { ok: false, save, reason: 'Northside has not heard a record that earned yet.' };
  }
  const track = lastNorthsideMaster(save);
  const next = withState(
    save,
    {
      status: 'active',
      stepIndex: 0,
      trackId: null,
      title: null,
      startedDay: Number(day ?? save?.world?.day) || 1,
      completedDay: null,
      takePercent: null,
    },
    at,
  );
  return { ok: true, save: next, line: secondSingleIntroLine(track), after: track?.title || null };
}

/** Two beats are the same direction when their ids — or, for legacy masters, labels — match. */
function sameDirection(a, b) {
  const idA = a?.id ?? a?.beatId;
  const idB = b?.id ?? b?.beatId;
  if (idA && idB) return idA === idB;
  const labelA = String(a?.label ?? a?.beatLabel ?? '').toLowerCase();
  const labelB = String(b?.label ?? b?.beatLabel ?? '').toLowerCase();
  return !!labelA && labelA === labelB;
}

function beatOf(track) {
  return { id: track?.beatId || null, label: track?.beatLabel || '' };
}

function mixOf(track) {
  return { id: track?.mixId || null, label: track?.mixLabel || '' };
}

/**
 * Whether a take can become the second single. The brief is a real gate: the
 * direction has to be the one Imani asked for, it has to differ from the master
 * that came before, and the pass has to clear the quality bar. A take that fails
 * still settles as a normal session master — it just does not finish the mission.
 */
export function qualifySecondSingleTake(take, previous = null) {
  if (!take) return { ok: false, reason: 'No take came back from the console.' };
  const beat = { id: take.beatId || null, label: take.beatLabel || '' };
  const mix = { id: take.mixId || null, label: take.mixLabel || '' };
  if (beat.id !== SECOND_SINGLE_DIRECTION.beatId) {
    return {
      ok: false,
      reason: `The brief is ${SECOND_SINGLE_DIRECTION.beatLabel}. That take was ${take.beatLabel || 'another tempo'}.`,
    };
  }
  if (mix.id !== SECOND_SINGLE_DIRECTION.mixId) {
    return {
      ok: false,
      reason: `Keep it dry for this one. That take was ${take.mixLabel || 'a different mix'}.`,
    };
  }
  if (previous && sameDirection(beatOf(previous), beat)) {
    return { ok: false, reason: `That is the same direction as “${previous.title}”. Cut a different record.` };
  }
  if (previous && sameDirection(mixOf(previous), mix)) {
    return { ok: false, reason: `“${previous.title}” already had that mix. Give this master its own finish.` };
  }
  const percent = Number(take.percent) || 0;
  if (percent < SECOND_SINGLE_DIRECTION.minPercent) {
    return {
      ok: false,
      percent,
      reason: `Not clean enough: ${percent}%. The desk needs ${SECOND_SINGLE_DIRECTION.minPercent}% or better on this brief.`,
    };
  }
  return { ok: true, percent };
}

/**
 * Advance one objective. Illegal events are refused with the step that is
 * actually waiting, so a stray booking or a second take cannot skip the brief.
 */
export function advanceSecondSingle(save, event, extra = {}) {
  const state = readSecondSingle(save);
  if (state.status === 'complete') {
    return { ok: false, already: true, reason: 'Second Door is already finished.', save };
  }
  if (state.status !== 'active') {
    return { ok: false, reason: 'Imani has not offered a second single yet.', save };
  }
  const step = SECOND_SINGLE_STEPS[state.stepIndex];
  if (!step) return { ok: false, reason: 'The mission has no current objective.', save };
  if (step.event !== event) {
    return { ok: false, reason: `Next up: ${step.label}.`, save, expected: step.event };
  }
  if (event === 'take-cut') {
    const gate = qualifySecondSingleTake(extra.take, extra.previous);
    if (!gate.ok) return { ok: false, reason: gate.reason, save, gate };
  }

  const at = Number(extra.at) || Date.now();
  const stepIndex = state.stepIndex + 1;
  const complete = stepIndex >= STEP_COUNT;
  const nextState = {
    ...state,
    status: complete ? 'complete' : 'active',
    stepIndex,
    trackId: event === 'take-cut' ? extra.trackId || state.trackId : state.trackId,
    takePercent: event === 'take-cut' ? Number(extra.take?.percent) || 0 : state.takePercent,
    completedDay: complete ? Number(extra.day ?? save?.world?.day) || null : null,
  };
  return {
    ok: true,
    changed: true,
    save: withState(save, nextState, at),
    stepIndex,
    stepLabel: complete ? 'Mission complete' : SECOND_SINGLE_STEPS[stepIndex].label,
    complete,
    state: nextState,
  };
}

function cleanTitle(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return text || SECOND_SINGLE_TITLES[0].title;
}

/**
 * Give the new master its name and close the mission. The track is renamed in
 * the portfolio the same save that records the objective, so Records, the
 * release desk and a reload all read one title from the beginning.
 */
export function nameSecondSingleTrack(save, { trackId = null, title = null, at = Date.now() } = {}) {
  const state = readSecondSingle(save);
  if (state.status !== 'active') return { ok: false, reason: 'Second Door is not running.', save };
  const step = SECOND_SINGLE_STEPS[state.stepIndex];
  if (step?.event !== 'master-named') {
    return { ok: false, reason: 'The master is not waiting for a name yet.', save };
  }
  const targetId = trackId || state.trackId;
  const music = readMusic(save);
  const track = music.tracks.find((entry) => entry.id === targetId);
  if (!track) return { ok: false, reason: 'That master is not in the folder.', save };
  const clean = cleanTitle(title);
  const raw = save.world?.music || {};
  const tracks = (Array.isArray(raw.tracks) ? raw.tracks : []).map((entry) =>
    entry?.id === targetId
      ? {
          ...entry,
          title: clean,
          history: [
            ...(Array.isArray(entry.history) ? entry.history : []),
            { kind: 'named', title: clean, day: Number(save.world?.day) || null, at },
          ].slice(-8),
        }
      : entry,
  );
  const renamed = {
    ...save,
    world: { ...save.world, music: { ...raw, tracks } },
    modified: at,
  };
  const advanced = advanceSecondSingle(renamed, 'master-named', { at });
  if (!advanced.ok) return advanced;
  const withTitle = {
    ...advanced.save,
    world: { ...advanced.save.world, secondSingle: { ...advanced.save.world.secondSingle, title: clean } },
  };
  return { ...advanced, save: withTitle, track: { ...track, title: clean }, title: clean };
}

/**
 * The phone's mission catalogue row. The mission is career state, not a
 * menu scene, so it has no Play button: it is listed to stay visible while it
 * runs and after it is complete, including across a reload.
 */
export function secondSingleCatalogue(save) {
  const state = readSecondSingle(save);
  const complete = state.status === 'complete' || save?.progress?.missionsCompleted?.includes(SECOND_SINGLE_ID);
  if (state.status === 'none' && !complete) return [];
  const step = SECOND_SINGLE_STEPS[state.stepIndex] || null;
  return [
    {
      id: SECOND_SINGLE_ID,
      title: SECOND_SINGLE.title,
      state: complete ? 'done' : 'active',
      detail: complete
        ? `Complete${state.title ? ` · “${state.title}” is in Records` : ' · the master is in Records'}`
        : `${state.stepIndex + 1}/${STEP_COUNT} · ${step?.label || 'In progress'}`,
      rewards: { ...SECOND_SINGLE.rewards },
      career: true,
    },
  ];
}

/** Debug/phone summary: the brief, the progress and the master it produced. */
export function secondSingleStatus(save) {
  const state = readSecondSingle(save);
  const step = SECOND_SINGLE_STEPS[state.stepIndex] || null;
  return {
    state,
    step: state.status === 'active' ? { objectiveId: step?.objectiveId, label: step?.label } : null,
    direction: { ...SECOND_SINGLE_DIRECTION },
    eligible: secondSingleEligible(save),
    track: state.trackId ? readMusic(save).tracks.find((entry) => entry.id === state.trackId) || null : null,
    rewards: { ...SECOND_SINGLE.rewards },
  };
}
