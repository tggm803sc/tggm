/** Original playable concept inspired by the track title, not a lyric adaptation. */
export const GOT_THE_TIME = 'got-the-time';
export const TIME_PLANS = Object.freeze({
  studio: Object.freeze({ label: 'Save the studio hour', response: 'Maya: You kept the hour for the mix. Let’s use it well.' }),
  callback: Object.freeze({ label: 'Schedule a callback after the session', response: 'Maya: Good. They know when you’ll call, and we still have the room.' }),
});
export const TIME_MIXES = Object.freeze({ raw: 'Keep the rough take', clean: 'Clean up the vocal' });

export const gotTimeState = save => save?.world?.musicMissions?.[GOT_THE_TIME] ?? { step: 'offer' };

export function advanceGotTime(save, { action, choice } = {}, place = {}) {
  if (!save?.profile?.id || save.world?.musicMissions?.['digital-mindset']?.step !== 'complete' ||
      place.inMission || place.onFoot !== true || place.atDesk !== true) return null;
  const state = gotTimeState(save);
  let next;
  if (action === 'time-plan' && state.step === 'offer' && Object.hasOwn(TIME_PLANS, choice)) {
    next = { step: 'mix', plan: choice };
  } else if (action === 'time-finish' && state.step === 'mix' &&
      Object.hasOwn(TIME_PLANS, state.plan) && Object.hasOwn(TIME_MIXES, choice)) {
    next = { step: 'complete', plan: state.plan, mix: choice };
  } else return null;
  return { ...save, world: { ...save.world, musicMissions: { ...save.world.musicMissions, [GOT_THE_TIME]: next } } };
}
