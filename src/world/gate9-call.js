/**
 * Act 1.5.3 — Tariq's Gate 9 call (`sc-a1-25`).
 *
 * The handoff between Act 1 and `m1-01-deadline-gate-9`: the player hears the
 * offer and answers it, so the mission starts on a decision instead of a
 * side effect. Accepting records `gate9-called`; deferring records
 * `gate9-called` and `gate9-deferred` (D3), which keeps the job on the board
 * while telling Act 2 the player said not tonight.
 *
 * The decision is final. Answering twice cannot flip or duplicate it, and the
 * runtime scene is mounted by `session.start()` — not by a flag write alone.
 */
import { GATE9_CALLED, GATE9_DEFERRED, gate9State, recordGate9Call } from './progression.js';

export const GATE9_CALL_SCENE_ID = 'sc-a1-25';
export const GATE9_ACCEPT = 'gate9-accept';
export const GATE9_DEFER = 'gate9-defer';

/** The call as it plays: Tariq on the phone, the player in the Rowe back room. */
export const GATE9_CALL = {
  id: GATE9_CALL_SCENE_ID,
  chapterId: 'ch-a1-05',
  number: '1.5.3',
  slug: 'INT. ROWE BACK ROOM — LATE',
  locationId: 'old-meridian',
  timeOfDay: 'night',
  cast: ['tariq-vaughn'],
  duration: 56,
  lines: [
    { speakerId: 'tariq-vaughn', line: 'Boss. Crate 808 came off the late freighter and it needs to be at Studio 808 before Maya kills the session.' },
    { speakerId: null, line: 'It’s two in the morning.' },
    { speakerId: 'tariq-vaughn', line: 'That’s why it’s a favour and not a job. Van’s at the terminal. I’m not asking you to save the night. I’m asking you to drive.' },
    { speakerId: null, line: 'What’s it pay?' },
    { speakerId: 'tariq-vaughn', line: 'Twelve hundred and a coffee. The coffee’s the real money. Come back to the terminal. Five years and I’ll still be here.' },
  ],
  prompt: 'Do you take the call?',
  options: [
    {
      id: GATE9_ACCEPT,
      label: 'Go now',
      response: 'You are already reaching for the jacket. Tariq: “That’s the answer I had money on.”',
    },
    {
      id: GATE9_DEFER,
      label: 'Not tonight',
      response: 'Tariq: “Then sleep. I’ll call at six.” The crate waits. The job stays on the board.',
    },
  ],
  sound: { ambience: 'row-house-night', music: 'score-call-bed', sfx: ['phone-vibrate', 'stage-door-creak', 'distant-freight'] },
};

/** An unanswered call: no flag yet and no decision recorded anywhere. */
export function gate9DecisionPending(save) {
  return gate9State(save) === 'unset';
}

/**
 * Apply the player's answer. Returns the updated save and the resulting state,
 * or a refusal when the call was already answered (or the choice is unknown).
 * Never mutates the input save.
 */
export function decideGate9(save, choice, { at = Date.now() } = {}) {
  const state = gate9State(save);
  if (state !== 'unset') {
    return { ok: false, reason: 'You already answered Tariq’s call.', state, save };
  }
  if (choice !== GATE9_ACCEPT && choice !== GATE9_DEFER) {
    return { ok: false, reason: 'That is not an answer to the call.', state, save };
  }
  const deferred = choice === GATE9_DEFER;
  const next = recordGate9Call(save, { deferred, at });
  return {
    ok: true,
    reason: '',
    choice,
    deferred,
    state: deferred ? 'deferred' : 'called',
    save: next,
    // The D3 ledger: accepting writes the called flag; deferring writes both,
    // because the player did take the call and then pushed the job.
    flags: deferred ? [GATE9_CALLED, GATE9_DEFERRED] : [GATE9_CALLED],
  };
}
