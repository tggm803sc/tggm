import { advanceGotTime } from './got-the-time.js';
import { receiveMessage, threadFor, readPhone } from './phone.js';

export const MISSION = 'digital-mindset';
export const ARTIST_CREDIT = 'Yung Superstar';
const STORY_FOLLOW_UP = {
  tell: 'You chose where to go next. I saved your number for another session.',
  keep: 'You showed me what you kept. I saved your number for another session.',
};
export const PRODUCER = 'maya-osei';
export const TRACK_HASHES = new Set([
  '345ef7a6db326fab392e722aacb9731ca8e3c290ca62ade8ed0038e8b6f56c44',
  'bf82dff4fe33802c2f89c36224befe310fb06b76ad2c4e8d3eb264cd5b3dab4d',
]);
export const INVITE = 'I got a room at Studio 808. Bring one record.';
export const FOLLOW_UP = {
  tell: 'Bring that same honesty to the next session. I saved your number.',
  play: 'That record said enough. I saved your number for the next session.',
};
export function missionState(save) {
  return save?.world?.musicMissions?.[MISSION] || { step: 'invite' };
}
/** Maya's invite is a story appointment, not an after-hours public booking. */
export function studioInviteDoorActive(save, { venueId, onFoot, inMission } = {}) {
  return Boolean(save?.profile?.id && venueId === 'studio-808' && onFoot === true &&
    inMission === false && missionState(save).step === 'drive');
}

export function advanceMindset(save, { action, choice, mix, heard = false } = {}, place = {}, at = Date.now()) {
  if (action === 'time-plan' || action === 'time-finish') return advanceGotTime(save, { action, choice }, place);
  const state = missionState(save);
  if (!save?.profile?.id || place.inMission) return null;
  let next = null, note = null;
  if (action === 'accept' && state.step === 'invite' && place.inChester && place.onFoot) {
    next = { step: 'drive' };
    note = INVITE;
  } else if (action === 'arrive' && state.step === 'drive' && place.atDesk) {
    next = { step: 'listen' };
  } else if (action === 'story-answer' && state.step === 'listen' && place.onFoot && place.atDesk &&
    Object.hasOwn(STORY_FOLLOW_UP, choice)) {
    next = { step: 'arrange', choice };
  } else if (action === 'save-session' && state.step === 'arrange' && place.onFoot && place.atDesk &&
    Object.hasOwn(STORY_FOLLOW_UP, state.choice) && ['raw', 'clean'].includes(mix?.direction) &&
    Number.isInteger(mix?.cue) && mix.cue >= 0 && mix.cue <= 197) {
    const player = String(save.profile.name || '').trim().slice(0, 80) || 'Jordan';
    next = { step: 'complete', choice: state.choice, session: {
      title: player + ' · Digital Mindset', artist: ARTIST_CREDIT, cue: mix.cue, direction: mix.direction,
    }, producer: PRODUCER };
    note = STORY_FOLLOW_UP[state.choice];
  } else if (action === 'answer' && state.step === 'listen' && place.atDesk && heard && Object.hasOwn(FOLLOW_UP, choice)) {
    next = { step: 'mix', choice };
  } else if (action === 'save' && state.step === 'mix' && place.atDesk && heard &&
    TRACK_HASHES.has(mix?.track) && Number.isFinite(mix.cue) && mix.cue >= 0 && mix.cue <= 900 &&
    Number.isFinite(mix.lowDb) && Math.abs(mix.lowDb) <= 9 &&
    Number.isFinite(mix.highDb) && Math.abs(mix.highDb) <= 9) {
    next = { step: 'complete', choice: state.choice, mix: { ...mix }, producer: PRODUCER };
    note = FOLLOW_UP[state.choice];
  }
  if (!next) return null;
  const updated = {
    ...save,
    world: { ...save.world, musicMissions: { ...save.world?.musicMissions, [MISSION]: next } },
  };
  if (!note || threadFor(readPhone(updated), PRODUCER)?.messages?.some(m => m.text === note)) return updated;
  return receiveMessage(updated, PRODUCER, note, at);
}
