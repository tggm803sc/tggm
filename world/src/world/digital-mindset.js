import { receiveMessage, threadFor, readPhone } from './phone.js';

export const MISSION = 'digital-mindset';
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
export function advanceMindset(save, { action, choice, mix, heard = false } = {}, place = {}, at = Date.now()) {
  const state = missionState(save);
  if (!save?.profile?.id || place.inMission) return null;
  let next = null, note = null;
  if (action === 'accept' && state.step === 'invite' && place.inChester && place.onFoot) {
    next = { step: 'drive' };
    note = INVITE;
  } else if (action === 'arrive' && state.step === 'drive' && place.atDesk) {
    next = { step: 'listen' };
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

// Venue-scoped playback only. Entering the room never advances the mission.
export function studioEntranceMusicAllowed(step, place = {}) {
  return place.insideStudio === true && place.onFoot === true && !place.inMission &&
    ['drive', 'listen', 'mix'].includes(step);
}
