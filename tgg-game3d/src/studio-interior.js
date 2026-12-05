// Studio 808 interior state.
//
// The room is described as state, not art: which lights are on and who is
// standing in it. It owns no controls — recording lives on RECORD TAKE, leaving
// lives on the header link, review and release on the beat panel — so nothing
// here can duplicate a control or advance a beat the story module would refuse.
//
// No character lines live here: figures carry presence only.

const PAST_MEET_MAYA = new Set(['meet-maya', 'maya-assignments', 'meet-dante', 'record-session', 'review', 'release', 'complete']);
const PAST_MEET_DANTE = new Set(['record-session', 'review', 'release', 'complete']);

/**
 * @param {object} view
 * @param {boolean} view.unlocked  airport cargo gate cleared
 * @param {string}  view.stage     the story stage the room is at
 * @param {boolean} view.hasTake   a take is captured on this visit or save
 */
export function studioInterior({ unlocked = false, stage = 'locked', hasTake = false } = {}) {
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
  };
}
