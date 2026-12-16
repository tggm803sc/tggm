// Local-only original story prototype. The song title is a reference, not a
// soundtrack or a transcript. The production game and Digital Mindset are independent.
export const BOOTH_MISSION = 'trippin-booth-check';
export const BOOTH_TITLE = 'Trippin’ · Booth Check';
export const BOOTH_SAVE_KEY = 'tgg-world:qa:trippin-booth-check:saves:v1';
export const CAMPAIGN_MISSION = 'studio-808-story';
export const CAMPAIGN_SAVE_KEY = 'tgg-world:qa:music-campaign:saves:v1';
export const BOOTH_CUES = Object.freeze([
  { id: 'input', label: 'Check the input', note: 'Input line clear' },
  { id: 'headphones', label: 'Send to headphones', note: 'Headphones routed' },
  { id: 'ready', label: 'Call the booth ready', note: 'Ready light on' },
]);
export const BOOTH_INVITE = 'Maya locked the room for a late session, but the booth feed is down. Get the artist a clean headphone line before they walk in.';

function localPrototype(value,here) {
  return Boolean(here && ['127.0.0.1', 'localhost', '[::1]'].includes(here.hostname) &&
    ['http:', 'https:'].includes(here.protocol) &&
    new URLSearchParams(here.search).get('music-prototype') === value);
}
export function boothPreviewEnabled(here = globalThis.location) {
  return localPrototype(BOOTH_MISSION,here);
}
export function musicCampaignEnabled(here = globalThis.location) {
  return localPrototype(CAMPAIGN_MISSION,here);
}

export function readBooth(save) {
  const state = save?.world?.musicMissions?.[BOOTH_MISSION];
  if (!state) return { step: 'invite', cues: [] };
  const allowed = { travel: 0, check: 2, review: 3, complete: 3 };
  const min = ['review', 'complete'].includes(state.step) ? 3 : 0;
  if (!Object.hasOwn(allowed,state.step) || !Array.isArray(state.cues) || state.cues.length < min ||
      state.cues.length > allowed[state.step] || !state.cues.every((cue,i) => cue === BOOTH_CUES[i].id)) {
    return { step: 'invite', cues: [] };
  }
  return { step: state.step, cues: state.cues.slice() };
}

export function hasBoothAppointment(save) {
  return ['travel','check','review'].includes(readBooth(save).step);
}

export function advanceBooth(save, { action, cue } = {}, place = {}) {
  const state = readBooth(save);
  const fail = reason => ({ ok: false, reason });
  const atDesk = Boolean(place.insideStudio && place.atDesk);
  if (!save?.profile?.id || place.inMission || !place.onFoot) return fail('Stand on foot in the prototype career.');
  let next;
  if (action === 'accept' && state.step === 'invite' && (place.inChester || (place.campaignFollowOn && atDesk))) {
    next = { step: 'travel', cues: [] };
  } else if (action === 'arrive' && state.step === 'travel' && atDesk) {
    next = { step: 'check', cues: [] };
  } else if (action === 'cue' && state.step === 'check' && atDesk) {
    if (cue === 'speakers') return fail('Keep the room speakers off. Route the check to the artist’s headphones.');
    if (state.cues.includes(cue)) return fail('That cue is already checked.');
    const expected = BOOTH_CUES[state.cues.length];
    if (cue !== expected.id) return fail('Not yet. Next cue: ' + expected.label + '.');
    const cues = [...state.cues, cue];
    next = { step: cues.length === BOOTH_CUES.length ? 'review' : 'check', cues };
  } else if (action === 'file' && state.step === 'review' && atDesk) {
    next = { step: 'complete', cues: state.cues };
  }
  if (!next) return fail('That step isn’t available here. Your run sheet is unchanged.');
  return { ok: true, save: {...save, world: {...save.world, musicMissions: {...save.world?.musicMissions, [BOOTH_MISSION]: next}}} };
}
