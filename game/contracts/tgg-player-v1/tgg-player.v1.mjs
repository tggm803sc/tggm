// Pure QA profile contract. No persistence, live-save reads, or engine side effects.
export const CANONICAL_PROTAGONIST = 'Local';
export const ENTRY_FLOWS = Object.freeze(['main_campaign', 'moving_day', 'lost_heir']);
export const CAREER_IDS = Object.freeze([
  'artist', 'producer', 'dj', 'actor', 'creator', 'entrepreneur', 'promoter',
]);
export const GAMEPLAY_MODE_IDS = Object.freeze([
  'living_city', 'life_simulator', 'basketball', 'world_collide', 'street_racing',
  'taxi_hustle', 'street_fighting', 'dj_rhythm', 'studio_808', 'hollywood',
  'mystic_realms', 'tgg_online',
]);
export const LINKED_CONTRACTS = Object.freeze(['tgg.life.v1', 'tgg.wrestling.v1', 'tgg.bridge.v1']);
export const CARGO_JOURNAL = Object.freeze([
  'airport-cargo:van-collected',
  'airport-cargo:cargo-loaded',
  'airport-cargo:cargo-delivered',
  'airport-cargo:van-returned',
]);

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const isNonnegative = (v) => Number.isFinite(v) && v >= 0;
const isRank = (v) => Number.isSafeInteger(v) && v >= 0;
const exactKeys = (obj, ids) => isRecord(obj) &&
  Object.keys(obj).length === ids.length && ids.every((id) => Object.hasOwn(obj, id));
const slotKey = (flow, id) => `isolated_qa/${flow}/${id}`;

function cargoReady(story) {
  const completed = story.completed_missions.includes('deadline-at-gate-9') ||
    story.completed_missions.includes('deadline_at_gate_9');
  // A completion flag alone must never substitute for the canon journal.
  const cargoEvents = story.journal_events.filter((event) => event.startsWith('airport-cargo:'));
  return completed && story.flags.airport_cargo_van_returned === true &&
    cargoEvents.length === CARGO_JOURNAL.length &&
    CARGO_JOURNAL.every((event, index) => cargoEvents[index] === event);
}

export function validateUnifiedPlayerProfile(profile) {
  if (!isRecord(profile) || profile.schema_version !== 'tgg.player.v1') {
    throw new Error('Invalid schema_version: expected tgg.player.v1.');
  }
  if (!ENTRY_FLOWS.includes(profile.entry_flow)) {
    throw new Error('Invalid entry_flow.');
  }
  if (profile.save_meta?.slot_type !== 'isolated_qa') {
    throw new Error('Security violation: QA runs must use slot_type "isolated_qa".');
  }
  const id = profile.identity?.character_id;
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(id) ||
      !isText(profile.identity?.display_name)) {
    throw new Error('Invalid player identity fields.');
  }
  if (profile.save_meta.slot_key !== slotKey(profile.entry_flow, id)) {
    throw new Error('Security violation: invalid isolated_qa slot key for identity and entry flow.');
  }
  const links = profile.save_meta.linked_contracts;
  if (!Array.isArray(links) || links.length !== LINKED_CONTRACTS.length ||
      !LINKED_CONTRACTS.every((id) => links.includes(id))) {
    throw new Error('Invalid linked_contracts.');
  }
  for (const field of ['cr', 'rep', 'xp']) {
    if (!isNonnegative(profile.economy?.[field])) {
      throw new Error(`Invalid economy.${field}: expected a finite non-negative number.`);
    }
  }
  if (!Array.isArray(profile.inventory)) throw new Error('Invalid inventory: expected an array.');
  if (!CAREER_IDS.includes(profile.active_career)) throw new Error('Invalid active_career.');
  if (!exactKeys(profile.careers, CAREER_IDS)) throw new Error('Invalid career IDs.');
  for (const careerId of CAREER_IDS) {
    const c = profile.careers[careerId];
    if (!isRecord(c) || !isRank(c.rank) || !isNonnegative(c.xp)) {
      throw new Error(`Invalid career progression for "${careerId}".`);
    }
  }
  if (!exactKeys(profile.modes, GAMEPLAY_MODE_IDS)) throw new Error('Invalid gameplay mode IDs.');
  for (const modeId of GAMEPLAY_MODE_IDS) {
    const m = profile.modes[modeId];
    if (!isRecord(m) || typeof m.unlocked !== 'boolean' || !isRank(m.rank)) {
      throw new Error(`Invalid gameplay mode state for "${modeId}".`);
    }
  }
  const story = profile.story;
  if (!isRecord(story) || !Number.isInteger(story.act) || story.act < 1 || story.act > 5 ||
      !Array.isArray(story.completed_missions) || !story.completed_missions.every(isText) ||
      new Set(story.completed_missions).size !== story.completed_missions.length ||
      !Array.isArray(story.journal_events) || !story.journal_events.every(isText) ||
      !exactKeys(story.flags, ['airport_cargo_van_returned', 'maya_unlocked']) ||
      typeof story.flags.airport_cargo_van_returned !== 'boolean' ||
      typeof story.flags.maya_unlocked !== 'boolean') {
    throw new Error('Invalid story state.');
  }
  if (profile.entry_flow !== 'main_campaign' &&
      (story.act !== 1 || story.completed_missions.length || story.journal_events.length ||
       story.flags.airport_cargo_van_returned || story.flags.maya_unlocked)) {
    throw new Error('Story Isolation Violation: non-main flow carries main campaign progress.');
  }
  if ((story.flags.maya_unlocked || story.act >= 3 ||
       story.completed_missions.some((id) => id === 'the-room' || id === 'the_room') ||
       story.journal_events.some((event) => event.startsWith('maya:'))) && !cargoReady(story)) {
    throw new Error('Story Bible Gate Blocked: complete Deadline at Gate 9 and return the cargo van in canonical journal order.');
  }
  return true;
}

export function assertStoryGateAllowed({ playerProfile, targetGate } = {}) {
  validateUnifiedPlayerProfile(playerProfile);
  if (playerProfile.entry_flow !== 'main_campaign') {
    throw new Error('Story Isolation Blocked: only main_campaign can enter main campaign gates.');
  }
  // Only explicitly implemented gates are supported; unknown and unwritten gates fail closed.
  if (!['maya_story', 'maya-story', 'the_room', 'the-room'].includes(targetGate)) {
    throw new Error('Unknown or unimplemented story gate.');
  }
  if (!cargoReady(playerProfile.story)) {
    throw new Error('Story Bible Gate Blocked: complete Deadline at Gate 9 and return the cargo van in canonical journal order.');
  }
  return true;
}

export function createIsolatedPlayerProfile({
  characterId = 'player_local_01',
  displayName = CANONICAL_PROTAGONIST,
  entryFlow = 'main_campaign',
  activeCareer = 'producer',
} = {}) {
  const profile = {
    schema_version: 'tgg.player.v1',
    entry_flow: entryFlow,
    save_meta: {
      slot_type: 'isolated_qa',
      slot_key: slotKey(entryFlow, characterId),
      linked_contracts: [...LINKED_CONTRACTS],
    },
    identity: { character_id: characterId, display_name: displayName },
    economy: { cr: 1100, rep: 4, xp: 0 },
    inventory: [],
    active_career: activeCareer,
    careers: Object.fromEntries(CAREER_IDS.map((id) => [id, { rank: 0, xp: 0 }])),
    // QA availability flags only: not proof of gameplay implementation or permission to bypass story gates.
    modes: Object.fromEntries(GAMEPLAY_MODE_IDS.map((id) => [id, { unlocked: true, rank: 0 }])),
    story: {
      act: 1,
      completed_missions: [],
      journal_events: [],
      flags: { airport_cargo_van_returned: false, maya_unlocked: false },
    },
  };
  validateUnifiedPlayerProfile(profile);
  return profile;
}
