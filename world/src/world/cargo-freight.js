/**
 * TGG World — Chapter 6, Freight.
 *
 * The airport freight run, staged in the scene where its props actually are:
 * the cargo van at curb three, crate 808 at the cargo shed, the Meridian
 * air-cargo hall on the east apron, and the van back at the curb. The four
 * objectives are driven by `freightRunObjectives()` in `src/world/game/session.js`
 * against the airport's own van, crate and triggers, and progress is persisted
 * by the existing save system (`progress.missionsCompleted`).
 *
 * There is deliberately no separate "unlock" flag: this chapter is a logistics
 * run with its own rewards, and Maya's Act 1–3 storyline already begins when the
 * crate is delivered. Nothing here claims to gate her.
 */

export const FREIGHT_MISSION_ID = 'm6-01-airport-freight';

const OBJECTIVE = (id, label, type, detail = '') => ({ id, label, type, detail });

export const CARGO_FREIGHT_CHAPTER = {
  id: 'ch6-freight',
  number: 6,
  title: 'Freight',
  logline: 'Everything the city ships moves through one hall, and the hall answers to a manifest with your name on it.',
  theme: 'Logistics',
  arc: 'A record only travels as far as the freight does. This is the run that decides how far that is.',
  locationIds: ['runway', 'studio-row'],
  missionIds: [FREIGHT_MISSION_ID],
  status: 'in-production',
};

export const CARGO_FREIGHT_STORY_MISSIONS = [
  {
    id: FREIGHT_MISSION_ID,
    chapterId: 'ch6-freight',
    order: 1,
    title: 'The Freight Run',
    logline:
      'Tariq has one sealed pallet and no driver he trusts. The van is at curb three, crate 808 is at shed two, and the air-cargo hall closes dock four at four.',
    locationId: 'runway',
    giverId: 'tariq-vaughn',
    missionType: 'driving + freight',
    status: 'implemented',
    playableSceneId: 'scene-airport',
    timeLimitSeconds: 0,
    objectives: [
      OBJECTIVE('cf-collect-van', 'Take the cargo van from curb three', 'drive', 'The dedicated cargo van is parked at the terminal curb.'),
      OBJECTIVE('cf-load-cargo', 'Load crate 808 at the cargo shed', 'drive', 'Park beside the crate at shed two, bay two, and hold to load it.'),
      OBJECTIVE('cf-deliver-airport', 'Deliver the freight to the air-cargo hall', 'drive', 'Dock four, on the east apron past the terminal.'),
      OBJECTIVE('cf-return-van', 'Return the cargo van to curb three', 'drive', 'The empty van goes back to the terminal curb before the run closes.'),
      OBJECTIVE('cf-master-to-studio', 'Take the master to Studio 808', 'drive', 'The Studio 808 loading bay is across the bridge, past the river. Park at the bay and hold to hand the master over.'),
    ],
    branches: [],
    rewards: { cash: 900, reputation: 10, xp: 320 },
    unlocks: [],
  },
];

/** The completion card this run shows. Freight only: no storyline is claimed. */
export function freightCompletion() {
  return {
    subtitle: 'The empty van is parked at the Studio 808 loading bay. The master went in through the bay door, logged and signed, and the room across the river has it.',
    rows: [
      'Cargo van collected at curb three',
      'Crate 808 loaded at shed two',
      'Freight signed in at the air-cargo hall',
      'Cargo van returned to curb three',
      'Master handed in at the Studio 808 loading bay',
      'Loop closed: airport apron to Studio Row',
    ],
  };
}
