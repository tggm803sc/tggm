// Studio 808 interior state.
//
// The room is described as state, not art: which lights are on, who is standing
// in the live room, and which surfaces the player can use right now. Every
// surface maps to an operation the route already owns (the console, the booth,
// the door), so the interior can never advance a beat the story module would
// refuse.
//
// No character lines live here: figures carry their confirmed roles only.

import { evaluateArrangement } from './studio-session.js';

export const INTERIOR_SURFACES = Object.freeze([
  { id: 'console', label: 'TAKE CONSOLE' },
  { id: 'booth', label: 'LIVE BOOTH' },
  { id: 'door', label: 'STUDIO DOOR' },
]);

const PAST_MEET_MAYA = new Set(['meet-maya', 'maya-assignments', 'meet-dante', 'record-session', 'review', 'release', 'complete']);
const PAST_MEET_DANTE = new Set(['record-session', 'review', 'release', 'complete']);

/**
 * @param {object} view
 * @param {boolean} view.unlocked  airport cargo gate cleared
 * @param {string}  view.stage     the story stage the room is at
 * @param {object}  view.session   the live Studio 808 session
 * @param {boolean} view.hasTake   a take is captured in this visit
 */
export function studioInterior({ unlocked = false, stage = 'locked', session = null, hasTake = false } = {}) {
  const arrangement = evaluateArrangement(session);
  const inSession = stage === 'record-session';

  const surfaces = [
    {
      id: 'console',
      label: 'TAKE CONSOLE',
      enabled: unlocked,
      hint: arrangement.ready
        ? `${arrangement.tracksUsed} tracks · ${arrangement.totalSteps} hits`
        : `${arrangement.tracksUsed}/3 tracks · ${arrangement.totalSteps}/10 hits`,
    },
    {
      id: 'booth',
      label: 'LIVE BOOTH',
      enabled: unlocked && inSession && arrangement.ready && !hasTake,
      hint: !unlocked
        ? 'Sealed with the room'
        : hasTake
          ? 'The take is captured'
          : inSession
            ? 'Record the take'
            : 'Opens when the session starts',
    },
    {
      id: 'door',
      label: 'STUDIO DOOR',
      enabled: unlocked,
      hint: unlocked ? 'Step back out to TGG World' : 'Locked until the cargo van returns',
    },
  ];

  return {
    unlocked,
    // off while gated, the session light once open, the record light after a take
    lighting: !unlocked ? 'off' : hasTake ? 'record' : 'session',
    caption: !unlocked
      ? 'The room is dark.'
      : hasTake
        ? 'The booth is warm and the take is in the desk.'
        : 'House lights up. The desk is on.',
    cast: [
      { id: 'maya', present: unlocked && PAST_MEET_MAYA.has(stage) },
      { id: 'dante', present: unlocked && PAST_MEET_DANTE.has(stage) },
    ],
    surfaces,
  };
}
