/**
 * TGG World — Chapter 5, Street Level.
 *
 * Two playable street missions that use the block the city already renders:
 * the vendor pitches, the queue corners and the night-market gate. They reuse
 * the existing beat engine, decision store and drive targets, so a save from
 * before this chapter keeps every mission it had — the new chapter is appended
 * after Act 4.5, which is why no earlier mission's prerequisite moved.
 */

const LINE = (speakerId, line) => ({ speakerId, line });
const OBJECTIVE = (id, label, type, detail = '') => ({ id, label, type, detail });

export const STREET_LIFE_CHAPTER = {
  id: 'ch5-street',
  number: 5,
  title: 'Street Level',
  logline: 'The record is signed. The block wants to know what you are going to do about the pavement you came from.',
  theme: 'Neighbourhood',
  arc: 'A career is a building. A neighbourhood is the street it stands on, and the street keeps receipts.',
  locationIds: ['studio-row', 'old-meridian'],
  missionIds: ['m5-01-block-walk', 'm5-02-night-market'],
  status: 'in-production',
};

/** The two authored Chapter 5 street jobs use the same safe physical route. */
export function isChapterFiveStreetMission(id) {
  return id === 'm5-01-block-walk' || id === 'm5-02-night-market';
}

const SIGNATURE_FLAGS = ['signature-own', 'signature-share', 'signature-sell'];

export const STREET_LIFE_STORY_MISSIONS = [
  {
    id: 'm5-01-block-walk',
    chapterId: 'ch5-street',
    order: 1,
    title: 'Block Walk',
    logline:
      'Nia asks for one hour on the pavement: the vendor lost her pitch, the queue corner is a fight waiting to happen, and everybody wants to know which side you are standing on.',
    locationId: 'old-meridian',
    giverId: 'nia-bellamy',
    missionType: 'street activity',
    status: 'implemented',
    playableSceneId: 'scene-district',
    timeLimitSeconds: 0,
    objectives: [
      OBJECTIVE('sl-reach-block', 'Drive down to the block', 'drive', 'The van is on the Studio Row curb.'),
      OBJECTIVE('sl-hear-block', 'Hear what the corner lost', 'dialogue', 'Nia is holding the vendor’s pitch letter.'),
      OBJECTIVE('sl-walk-block', 'Walk the block to the market gate', 'interact', 'Park nearby, then walk to the gate at the north end of the block.'),
    ],
    branches: ['block-cover-pitch', 'block-organise', 'block-keep-moving'],
    rewards: { cash: 0, reputation: 6, xp: 220 },
    unlocks: ['m5-02-night-market'],
    requires: {
      flags: SIGNATURE_FLAGS,
      hint: 'Choose what you sign in Act 3 — the signature — first.',
    },
    implementation: {
      sceneId: 'scene-district',
      vehicle: 'cargo-van',
      beats: ['drive:sl-reach-block', 'drive:sl-hear-block', 'walk:sl-walk-block'],
      consequences: ['Block decision stored in world.story.decisions'],
    },
  },
  {
    id: 'm5-02-night-market',
    chapterId: 'ch5-street',
    order: 2,
    title: 'Night Market',
    logline:
      'Marisol has the permit for one night and eleven vendors. Three ways to keep the market open, and only one of them keeps it theirs.',
    locationId: 'old-meridian',
    giverId: 'marisol-vega',
    missionType: 'street activity',
    status: 'implemented',
    playableSceneId: 'scene-district',
    timeLimitSeconds: 0,
    objectives: [
      OBJECTIVE('sl-setup-market', 'Bring the van to the market gate', 'drive', 'Marisol is at the gate with the permit.'),
      OBJECTIVE('sl-vendor-terms', 'Hear the vendors’ terms', 'dialogue', 'Eleven stalls, one generator, no sponsor yet.'),
      OBJECTIVE('sl-close-market', 'Close the night at the gate', 'interact', 'Park safely nearby, then walk to the gate after the last stall closes.'),
    ],
    branches: ['market-independent', 'market-sponsored', 'market-city-backed'],
    rewards: { cash: 600, reputation: 8, xp: 260 },
    unlocks: [],
    requires: {
      flags: SIGNATURE_FLAGS,
      hint: 'Choose what you sign in Act 3 — the signature — first.',
    },
    implementation: {
      sceneId: 'scene-district',
      vehicle: 'cargo-van',
      beats: ['drive:sl-setup-market', 'drive:sl-vendor-terms', 'walk:sl-close-market'],
      consequences: ['Market decision stored in world.story.decisions'],
    },
  },
];

/**
 * Playable beats. The shape mirrors the Flats run (`m2-04`): a street mission
 * is a district scene with drive beats, and a branch can hang off any beat.
 */
export const STREET_LIFE_PLAYABLE_MISSIONS = [
  {
    id: 'm5-01-block-walk',
    title: 'Block Walk',
    venueId: null,
    sceneId: 'scene-district',
    giverId: 'nia-bellamy',
    logline: 'One hour on the pavement before the market opens.',
    beats: [
      {
        objectiveId: 'sl-reach-block',
        event: 'enter-vehicle',
        kind: 'drive',
        point: 'van',
        prompt: 'Press E to take the van',
        away: 'The cargo van is on the Studio Row curb',
        tutorial: 'Drive to the block and park under the Neon Room marquee.',
      },
      {
        objectiveId: 'sl-hear-block',
        event: 'arrive-pickup',
        kind: 'drive',
        point: 'venue',
        prompt: 'Drive to Nia at the Neon Room forecourt',
        away: 'Nia is standing with the vendor under the marquee',
        lines: [
          LINE('nia-bellamy', 'The city moved the pitch line six feet and called it an improvement. Cost the vendor her whole corner.'),
          LINE('nia-bellamy', 'Eleven stalls want to open at eight. One generator, one permit, and everybody watching what you do next.'),
        ],
        branch: {
          prompt: 'What do you do about the pitch?',
          options: [
            {
              id: 'block-cover-pitch',
              label: 'Cover the vendor’s pitch yourself',
              response: 'You pay the difference and the vendor sets up where the customers already walk. Nia writes the amount on the back of the permit.',
              effects: { cash: 0, reputation: 8, xp: 90, flag: 'block-pitch-covered', note: 'Pitch covered: +8 reputation' },
            },
            {
              id: 'block-organise',
              label: 'Get the block to split the cost',
              response: 'You put the number to the eleven stalls. Nobody loves it, everybody pays, and the corner belongs to all of them now.',
              effects: { cash: 0, reputation: 10, xp: 110, flag: 'block-organised', note: 'Block organised: +10 reputation' },
            },
            {
              id: 'block-keep-moving',
              label: 'Keep moving — it is not your corner',
              response: 'You drive on. Nia does not argue, which is worse than arguing.',
              effects: { cash: 0, reputation: -4, xp: 40, flag: 'block-walked-past', note: 'Kept moving: −4 reputation' },
            },
          ],
        },
      },
      {
        objectiveId: 'sl-walk-block',
        event: 'route-complete',
        kind: 'walk',
        point: 'booth',
        prompt: 'Walk the block to the market gate',
        away: 'The market gate is at the north end of the block',
        tutorial: 'The gate is open. The market is next.',
      },
    ],
    completion: {
      subtitle: 'The pitch is settled for tonight. The market opens in an hour and the block is watching the gate.',
      rows: ['Block walked end to end', 'Vendor pitch decided', 'The night market is next'],
    },
  },
  {
    id: 'm5-02-night-market',
    title: 'Night Market',
    venueId: null,
    sceneId: 'scene-district',
    giverId: 'marisol-vega',
    logline: 'One permit, eleven stalls, and a sponsor who wants the gate named after him.',
    beats: [
      {
        objectiveId: 'sl-setup-market',
        event: 'enter-vehicle',
        kind: 'drive',
        point: 'van',
        prompt: 'Press E to bring the van round',
        away: 'The van is still on the Studio Row curb',
        tutorial: 'Marisol has the permit at the gate. Bring the van to the north end.',
      },
      {
        objectiveId: 'sl-vendor-terms',
        event: 'arrive-pickup',
        kind: 'drive',
        point: 'venue',
        prompt: 'Drive to Marisol at the market gate',
        away: 'Marisol is at the gate with the permit and the generator invoice',
        lines: [
          LINE('marisol-vega', 'Eleven stalls, one generator, and a sponsor who wants his name over the gate by midnight.'),
          LINE('marisol-vega', 'Independent, sponsored, or city-backed. Two of those keep the market open. Only one keeps it ours.'),
        ],
        branch: {
          prompt: 'How does the market open?',
          options: [
            {
              id: 'market-independent',
              label: 'Run it independent',
              response: 'You split the generator between the stalls and open with nobody’s name on the gate. It is loud, it is late, and it is theirs.',
              effects: { cash: 600, reputation: 8, xp: 120, flag: 'market-independent', note: 'Market independent: +$600, +8 reputation' },
            },
            {
              id: 'market-sponsored',
              label: 'Take the sponsor’s money',
              response: 'The gate gets a name on it before the first stall opens. The market runs; the block reads the sign.',
              effects: { cash: 2200, reputation: -8, xp: 90, flag: 'market-sponsored', note: 'Sponsored gate: +$2,200, −8 reputation' },
            },
            {
              id: 'market-city-backed',
              label: 'Take it to the city',
              response: 'Marisol files the market as a civic event. The paperwork takes an hour and the gate keeps its own name.',
              effects: { cash: 300, reputation: 14, xp: 140, flag: 'market-city-backed', note: 'City-backed market: +$300, +14 reputation' },
            },
          ],
        },
      },
      {
        objectiveId: 'sl-close-market',
        event: 'route-complete',
        kind: 'walk',
        point: 'booth',
        prompt: 'Walk to the gate and close the night',
        away: 'The gate closes when the last stall does',
        tutorial: 'The last stall is packed. The gate closes on a market the block still owns.',
      },
    ],
    completion: {
      subtitle: 'The generator cuts out at one. The gate stays open a little longer than the permit says.',
      rows: ['Night market opened', 'Gate terms decided', 'Chapter 5 complete'],
    },
  },
];
