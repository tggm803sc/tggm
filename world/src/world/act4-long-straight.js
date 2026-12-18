/**
 * TGG World — Act 4.4, The Long Straight.
 *
 * Four optional scenes after the festival: Rae's Sunday run at the diner, Dre's
 * helmet at the salt pit, the mile of salt itself, and dawn on Route 9 with the
 * tow truck and a decision about who gets told what.
 *
 * Contract notes:
 * - 4.4 sits after 4.3 and is optional. Its first scene needs the festival
 *   finale (`m4-28-last-twenty`); nothing else in Act 4 requires 4.4, so
 *   skipping it leaves `dre-cover` / `dre-exposed` unset exactly as the
 *   screenplay says.
 * - Each scene asks one question and writes its own consequence flag through
 *   the existing decision store (`day4-missions.applyDecision`). Replaying a
 *   scene swaps the flag and pays nothing twice; no save field was added.
 * - 4.4 is career-neutral, like 4.2: it pays cash, reputation and XP, never
 *   career XP, and it is not gated on a career id, so all seven careers see the
 *   same chapter.
 * - Two real rooms carry it: the Meridian Diner (Rae's back booth and the dawn
 *   tow) and a new Salt Flats venue on Route 9 (the pit and the straight).
 * - The screenplay's third answer at the diner ("nobody's") is played as
 *   declining the seat, not as an abrupt end to the chapter: Rae gives the drive
 *   to Dre, which is what 4.4.2 then asks the player about.
 */

const LINE = (speakerId, line, when = null) => ({ speakerId, line, ...(when ? { when } : {}) });
const OBJECTIVE = (id, label, type, detail = '') => ({ id, label, type, detail });

const EFFECT = (flags, { reputation = 0, xp = 0, note = '' } = {}) => ({
  cash: 0,
  reputation,
  xp,
  ...(flags ? { flags: Array.isArray(flags) ? flags : [flags] } : {}),
  note,
});

const SCENE = (seed) => ({
  chapterId: 'ch-a4-04',
  missionType: 'dialogue',
  status: 'implemented',
  timeLimitSeconds: 0,
  locationId: seed.locationId,
  giverId: seed.giverId,
  playableSceneId: seed.sceneId,
  rewards: seed.rewards,
  unlocks: [],
  implementation: {
    sceneId: seed.sceneId,
    venue: seed.venueId,
    beats: seed.beats,
    consequences: ['One consequence flag stored in world.story.decisions and world.story.flags'],
  },
});

export const ACT4_LONG_STRAIGHT_CHAPTER = {
  id: 'ch-a4-04',
  number: '4.4',
  title: 'The Long Straight',
  logline:
    'One run, one rival and one condition. The Flats do not care, which is the nicest thing about them.',
  theme: 'Risk',
  arc: 'The festival settled who owns the night; 4.4 asks who takes the risk when the city is not watching.',
  locationIds: ['studio-row', 'salt-flats'],
  missionIds: ['m4-10-sunday-run', 'm4-11-the-pit', 'm4-12-the-straight', 'm4-13-route-nine'],
  status: 'in-production',
};

export const ACT4_LONG_STRAIGHT_STORY_MISSIONS = [
  {
    ...SCENE({
      venueId: 'meridian-diner',
      sceneId: 'scene-venue-meridian-diner',
      giverId: 'rae-sloane',
      locationId: 'old-meridian',
      beats: ['talk:a44-diner-booth', 'talk:a44-diner-keon', 'talk:a44-diner-answer'],
      rewards: { cash: 380, reputation: 4, xp: 240 },
    }),
    id: 'm4-10-sunday-run',
    order: 1,
    title: 'The Diner',
    logline:
      'The Meridian Diner at one a.m.: six booths, one waitress, and four cars outside that were not parked by accident.',
    objectives: [
      OBJECTIVE('a44-diner-booth', 'Take the back booth with Rae', 'dialogue', 'She has the whole booth and a folder of route times.'),
      OBJECTIVE('a44-diner-keon', 'Hear Keon at the counter', 'dialogue', 'His back is to the room, which fools nobody.'),
      OBJECTIVE('a44-diner-answer', 'Answer Rae', 'branch', 'Run with her crew, under his name, or not at all.'),
    ],
    branches: ['rae-crew', 'keon-name', 'sit-out'],
    prerequisites: ['m4-28-last-twenty'],
    requires: {
      flags: ['festival-open'],
      hint: 'Finish the Meridian Festival first — the Flats run on the Sunday after.',
    },
  },
  {
    ...SCENE({
      venueId: 'salt-flats',
      sceneId: 'scene-venue-salt-flats',
      giverId: 'rae-sloane',
      locationId: 'studio-row',
      beats: ['talk:a44-pit-arrive', 'talk:a44-pit-helmet', 'talk:a44-pit-answer'],
      rewards: { cash: 420, reputation: 5, xp: 250 },
    }),
    id: 'm4-11-the-pit',
    order: 2,
    title: 'The Pit',
    logline:
      'A floodlit bowl of salt and tyre marks, forty people and a generator. Dre has brought the keyboard case and a helmet.',
    objectives: [
      OBJECTIVE('a44-pit-arrive', 'Walk the pit with Rae', 'dialogue', 'No stands, no cameras, one generator doing all the work.'),
      OBJECTIVE('a44-pit-helmet', 'Hear what Dre is asking', 'dialogue', 'The helmet is the wrong size and he knows it.'),
      OBJECTIVE('a44-pit-answer', 'Decide who drives', 'branch', 'Let him drive, bench him, or ride along and call it.'),
    ],
    branches: ['dre-drives', 'dre-benched', 'dre-calls-route'],
    prerequisites: ['m4-10-sunday-run'],
  },
  {
    ...SCENE({
      venueId: 'salt-flats',
      sceneId: 'scene-venue-salt-flats',
      giverId: 'rae-sloane',
      locationId: 'studio-row',
      beats: ['talk:a44-straight-marker', 'talk:a44-straight-keon', 'talk:a44-straight-finish'],
      rewards: { cash: 520, reputation: 5, xp: 270 },
    }),
    id: 'm4-12-the-straight',
    order: 3,
    title: 'The Straight',
    logline:
      'One run, one rival, one condition. The straight is a mile of salt with no room for a second decision.',
    objectives: [
      OBJECTIVE('a44-straight-marker', 'Hold the surface to the marker', 'dialogue', 'Two headlights and a mile of white.'),
      OBJECTIVE('a44-straight-keon', 'Answer Keon on the radio', 'dialogue', 'It is his channel. He paid for it.'),
      OBJECTIVE('a44-straight-finish', 'Decide how the run ends', 'branch', 'Clean, contact, or let him have it.'),
    ],
    branches: ['straight-clean', 'straight-contact', 'straight-conceded'],
    prerequisites: ['m4-11-the-pit'],
  },
  {
    ...SCENE({
      venueId: 'meridian-diner',
      sceneId: 'scene-venue-meridian-diner',
      giverId: 'dre-whitfield',
      locationId: 'old-meridian',
      beats: ['talk:a44-dawn-tow', 'talk:a44-dawn-cost', 'talk:a44-dawn-story'],
      rewards: { cash: 450, reputation: 6, xp: 300 },
    }),
    id: 'm4-13-route-nine',
    order: 4,
    title: 'Route 9',
    logline:
      'Dawn at the diner: a car with a bent door, a tow truck idling and a decision about who gets told what.',
    objectives: [
      OBJECTIVE('a44-dawn-tow', 'Meet the tow truck on Route 9', 'dialogue', 'The diner sign is off and Tariq has not said a word.'),
      OBJECTIVE('a44-dawn-cost', 'Hear what Tariq is asking', 'dialogue', 'He is not asking what happened.'),
      OBJECTIVE('a44-dawn-story', 'Decide what you tell people', 'branch', 'Cover Dre, tell the truth, or say nothing at all.'),
    ],
    branches: ['cover-dre', 'expose-dre', 'say-nothing'],
    prerequisites: ['m4-12-the-straight'],
  },
];

export const ACT4_LONG_STRAIGHT_PLAYABLE_MISSIONS = [
  {
    id: 'm4-10-sunday-run',
    title: 'The Diner',
    venueId: 'meridian-diner',
    sceneId: 'scene-venue-meridian-diner',
    giverId: 'rae-sloane',
    logline: 'The Meridian Diner at one a.m. Rae has the back booth and a folder of route times.',
    beats: [
      {
        objectiveId: 'a44-diner-booth',
        event: 'diner-booth-taken',
        kind: 'talk',
        point: 'host',
        speakerId: 'rae-sloane',
        prompt: 'Press E to take the back booth',
        away: 'Rae is in the back booth with the route folder open',
        lines: [
          LINE('rae-sloane', 'Sunday. One run. The straight, not the loop. No traffic, no cameras, one condition.'),
          LINE(null, 'What’s the condition?'),
          LINE('rae-sloane', 'Depends who you run for. My crew: you drive my car. Keon’s crew: you wear his name. Crown: you don’t run at all, you escort.'),
          LINE('keon-mercer', 'I didn’t say that.'),
          LINE('rae-sloane', 'You didn’t have to. Your lot’s been asking about the slot all week.'),
          LINE('rae-sloane', 'The waitress knows the route times before I do. That is how long this has been on the table.', {
            flag: 'room-studio',
          }),
        ],
        tutorial: 'Six booths, one waitress, a jukebox that only plays the B-sides.',
      },
      {
        objectiveId: 'a44-diner-keon',
        event: 'diner-keon-heard',
        kind: 'talk',
        point: 'npc:keon-mercer',
        speakerId: 'keon-mercer',
        prompt: 'Press E to hear Keon at the counter',
        away: 'Keon is at the counter with his back to the room',
        lines: [
          LINE('keon-mercer', 'The Flats don’t care because nobody’s watching. That’s not a virtue. That’s a car park.'),
          LINE(null, 'And if I don’t run?'),
          LINE('rae-sloane', 'Then you don’t run. The Flats don’t care. That’s the nicest thing about them.'),
          LINE('keon-mercer', 'You kept your name off the block sign. That was smarter than anything I said at that hearing.', {
            flag: 'block-nia',
          }),
          LINE('keon-mercer', 'You said the hall, not the community space. The Flats heard that too.', {
            flag: 'hearing-hall',
          }),
        ],
      },
      {
        objectiveId: 'a44-diner-answer',
        event: 'diner-answered',
        kind: 'talk',
        point: 'host',
        speakerId: 'rae-sloane',
        prompt: 'Press E to answer Rae',
        away: 'Rae has the folder squared on the table',
        lines: [LINE('rae-sloane', 'Whose car do you take?')],
        branch: {
          prompt: 'Whose car do you take?',
          options: [
            {
              id: 'rae-crew',
              label: 'Rae’s crew',
              response: 'Rae slides the folder across. “Sunday. Bring nothing you can’t walk away from.”',
              effects: EFFECT('run-rae-crew', { reputation: 3, xp: 90, note: 'Took the Flats seat: +3 reputation' }),
            },
            {
              id: 'keon-name',
              label: 'Keon’s name',
              response: 'Keon: “You’ll be on the poster. Under mine. That’s the deal.”',
              effects: EFFECT('run-keon-name', { reputation: 1, xp: 80, note: 'Rode under Keon’s name: +1 reputation' }),
            },
            {
              id: 'sit-out',
              label: 'Nobody’s — sit the run out',
              response: 'The waitress refills the coffee. Rae takes the folder back without a word.',
              effects: EFFECT('run-declined', { reputation: 2, xp: 70, note: 'Gave the seat back: +2 reputation' }),
            },
          ],
        },
        tutorial: 'The pit is Sunday. Keon leaves first and does not pay for his coffee.',
      },
    ],
    completion: {
      subtitle: 'Rae leaves the folder on the table either way. Outside, one of the four cars starts and the others do not.',
      rows: ['The back booth taken', 'Keon heard at the counter', 'The pit is Sunday'],
    },
  },
  {
    id: 'm4-11-the-pit',
    title: 'The Pit',
    venueId: 'salt-flats',
    sceneId: 'scene-venue-salt-flats',
    giverId: 'rae-sloane',
    logline: 'A floodlit bowl of salt and tyre marks. Dre has brought the keyboard case and a helmet.',
    beats: [
      {
        objectiveId: 'a44-pit-arrive',
        event: 'pit-walked',
        kind: 'talk',
        point: 'host',
        speakerId: 'rae-sloane',
        prompt: 'Press E to walk the pit with Rae',
        away: 'Rae is at the route board pretending not to listen',
        lines: [
          LINE('dre-whitfield', 'I’m driving.'),
          LINE(null, 'You haven’t driven this since school.'),
          LINE('dre-whitfield', 'I haven’t driven anything since school. That’s not the same as can’t.'),
          LINE('rae-sloane', 'He’s been here every Sunday for a month. He knows the surface better than you do.'),
          LINE('rae-sloane', 'You gave the seat back at the diner, so he picked it up before the coffee went cold.', {
            flag: 'run-declined',
          }),
        ],
        tutorial: 'Forty people, one generator, no stands. The salt under your boots is already cold.',
      },
      {
        objectiveId: 'a44-pit-helmet',
        event: 'pit-helmet-heard',
        kind: 'talk',
        point: 'npc:dre-whitfield',
        speakerId: 'dre-whitfield',
        prompt: 'Press E to hear what Dre is asking',
        away: 'Dre is holding the helmet like it is somebody else’s',
        lines: [
          LINE(null, 'And if it goes wrong?'),
          LINE('dre-whitfield', 'Then it goes wrong with me in it. That’s the first time in five years I’d be the one taking the risk instead of watching you take it.'),
          LINE(null, 'Your kid.'),
          LINE('dre-whitfield', 'Is asleep at her grandmother’s, and I’ll be back before she wakes up, because that’s the deal I made with myself, not with you.'),
          LINE('keon-mercer', 'Your name’s under mine on the poster. Make sure his isn’t under it too.', {
            flag: 'run-keon-name',
          }),
        ],
      },
      {
        objectiveId: 'a44-pit-answer',
        event: 'pit-answered',
        kind: 'talk',
        point: 'host',
        speakerId: 'rae-sloane',
        prompt: 'Press E to decide who drives',
        away: 'Rae is holding the keys at arm’s length',
        lines: [LINE('rae-sloane', 'So. Who takes it down the straight?')],
        branch: {
          prompt: 'Who drives the straight?',
          options: [
            {
              id: 'dre-drives',
              label: 'Let him drive',
              response: 'Rae hands over the keys without a word. Dre puts the helmet on before you can argue.',
              effects: EFFECT('dre-drives', { reputation: 3, xp: 100, note: 'Dre took the seat: +3 reputation' }),
            },
            {
              id: 'dre-benched',
              label: 'Bench him and drive yourself',
              response: 'Dre puts the helmet back in the case slowly. “Right. Of course.”',
              effects: EFFECT('dre-benched', { reputation: 1, xp: 80, note: 'Benched Dre: +1 reputation' }),
            },
            {
              id: 'dre-calls-route',
              label: 'Ride with him and call the route',
              response: 'Dre: “Passenger seat. No commentary after the first corner.”',
              effects: EFFECT('dre-calls-route', { reputation: 4, xp: 110, note: 'Rode along and called the route: +4 reputation' }),
            },
          ],
        },
        tutorial: 'The straight is next. Nobody has said what happens if the car does not come back.',
      },
    ],
    completion: {
      subtitle: 'The generator drops to a hum. The straight is a mile of white with two headlights in it.',
      rows: ['The pit walked', 'Dre’s helmet on the case', 'The straight is next'],
    },
  },
  {
    id: 'm4-12-the-straight',
    title: 'The Straight',
    venueId: 'salt-flats',
    sceneId: 'scene-venue-salt-flats',
    giverId: 'rae-sloane',
    logline: 'One run, one rival, one condition. The marker is a folding chair with a torch taped to it.',
    beats: [
      {
        objectiveId: 'a44-straight-marker',
        event: 'straight-marker-held',
        kind: 'talk',
        point: 'host',
        speakerId: 'rae-sloane',
        prompt: 'Press E to take the radio',
        away: 'Rae is on the radio with the route board in her hand',
        lines: [
          LINE('rae-sloane', 'Marker in four hundred. Don’t lift. If you lift, you lose the surface and the surface is the whole run.'),
          LINE('keon-mercer', 'You’re early on the corner. You’re always early on the corner.'),
          LINE(null, 'Get off the channel.'),
          LINE('keon-mercer', 'It’s my channel. I paid for it.'),
          LINE('rae-sloane', 'Both of you shut up and drive.'),
          LINE('dre-whitfield', 'He’s not wrong about the corner.', { flag: 'dre-calls-route' }),
          LINE('dre-whitfield', 'I’m on the wall for this one. Call it like I’m driving.', { flag: 'dre-benched' }),
        ],
        tutorial: 'No spectators, no camera, no stream. The one event all week that nobody is watching.',
      },
      {
        objectiveId: 'a44-straight-keon',
        event: 'straight-keon-heard',
        kind: 'talk',
        point: 'npc:keon-mercer',
        speakerId: 'keon-mercer',
        prompt: 'Press E to answer Keon',
        away: 'Keon’s car is in the mirror and his voice is in your ear',
        lines: [
          LINE('keon-mercer', 'For what it’s worth, I hope you make it. I’d rather lose to you than win against nobody.'),
          LINE('rae-sloane', 'Marker in two hundred. Now.'),
          LINE('keon-mercer', 'You’re under my name and you’re still ahead of me. That’s the part I’ll be asked about.', {
            flag: 'run-keon-name',
          }),
          LINE('keon-mercer', 'There’s a car parked at the bay marker with its hazards on. Nobody I know drives a car like that.', {
            flag: 'dre-drives',
          }),
        ],
      },
      {
        objectiveId: 'a44-straight-finish',
        event: 'straight-finished',
        kind: 'talk',
        point: 'host',
        speakerId: 'rae-sloane',
        prompt: 'Press E to finish the run',
        away: 'The marker is a folding chair and a torch and no room at all',
        lines: [LINE('rae-sloane', 'Marker. How do you finish it?')],
        branch: {
          prompt: 'How do you finish?',
          options: [
            {
              id: 'straight-clean',
              label: 'Run clean, no contact',
              response: 'The run ends with daylight between the cars and no story in it. Rae nods once.',
              effects: EFFECT('straight-clean', { reputation: 4, xp: 110, note: 'Ran it clean: +4 reputation' }),
            },
            {
              id: 'straight-contact',
              label: 'Run for the card, take the inside',
              response: 'Contact at the marker. Both cars finish. Keon’s door will not open.',
              effects: EFFECT('straight-contact', { reputation: 2, xp: 120, note: 'Took the inside: +2 reputation' }),
            },
            {
              id: 'straight-conceded',
              label: 'Back off and let Keon take it',
              response: 'Keon crosses first and does not celebrate, which is worse than if he had.',
              effects: EFFECT('straight-conceded', { reputation: 3, xp: 100, note: 'Let Keon have the marker: +3 reputation' }),
            },
          ],
        },
        tutorial: 'Route 9 is at first light. Tariq is already on his way with the tow truck.',
      },
    ],
    completion: {
      subtitle: 'Salt on the tyres and salt in the seams. Somebody parks a car at the bay marker and leaves the hazards on.',
      rows: ['The marker held', 'Keon answered on the channel', 'Route 9 is next'],
    },
  },
  {
    id: 'm4-13-route-nine',
    title: 'Route 9',
    venueId: 'meridian-diner',
    sceneId: 'scene-venue-meridian-diner',
    giverId: 'dre-whitfield',
    logline: 'Dawn at the diner: a car with a bent door, a tow truck idling and a decision about who gets told what.',
    beats: [
      {
        objectiveId: 'a44-dawn-tow',
        event: 'dawn-tow-met',
        kind: 'talk',
        point: 'host',
        speakerId: 'dre-whitfield',
        prompt: 'Press E to meet the tow truck',
        away: 'Dre is on the tailgate and Tariq is hooking the car up',
        lines: [
          LINE('tariq-vaughn', 'I’m not asking what happened. I’m asking what you’re going to say happened.'),
          LINE(null, 'It was a run.'),
          LINE('tariq-vaughn', 'It was a run. Fine. Then it was a run with a driver who has a kid, and the kid’s grandmother is going to hear a version of it before noon.'),
          LINE('dre-whitfield', 'Tariq.'),
          LINE('tariq-vaughn', 'I’m not lecturing. I’m telling you what a story costs when it leaves this car park.'),
          LINE('dre-whitfield', 'The wrist is from loading the car, not driving it. That’s the version I’d tell.', {
            flag: 'dre-benched',
          }),
        ],
        tutorial: 'Route 9 at first light. The diner sign is off and the tow truck has been idling since four.',
      },
      {
        objectiveId: 'a44-dawn-cost',
        event: 'dawn-cost-heard',
        kind: 'talk',
        point: 'npc:tariq-vaughn',
        speakerId: 'tariq-vaughn',
        prompt: 'Press E to hear what Tariq is asking',
        away: 'Tariq is writing on the tow sheet and not looking up',
        lines: [
          LINE('tariq-vaughn', 'I’ve covered for you twice since you got back. Once on the runway, once with the crate. I’ll cover this too. I just want to know which one of you I’m covering for.'),
          LINE('dre-whitfield', 'Say it’s me. They’ll believe it. I’m the one with the wrist.'),
          LINE('dre-whitfield', 'Nobody took anything off me out there. That part will get lost in the telling.', {
            flag: 'straight-conceded',
          }),
          LINE('dre-whitfield', 'The door still won’t open. That’s evidence, if you want it.', { flag: 'straight-contact' }),
          LINE('tariq-vaughn', 'The cook’s putting coffee on the counter for people who have not paid. Start with that.', {
            flag: 'run-declined',
          }),
        ],
      },
      {
        objectiveId: 'a44-dawn-story',
        event: 'dawn-story-told',
        kind: 'talk',
        point: 'host',
        speakerId: 'dre-whitfield',
        prompt: 'Press E to decide what you tell people',
        away: 'Tariq has the tow sheet flat on the bonnet',
        lines: [LINE('tariq-vaughn', 'So. What do I write?')],
        branch: {
          prompt: 'What do you tell people?',
          options: [
            {
              id: 'cover-dre',
              label: 'Cover Dre — it was your run',
              response: 'Tariq nods and says nothing. Dre’s name stays out of it. Dre does not thank you; he just looks at the salt.',
              effects: EFFECT('dre-cover', { reputation: 3, xp: 120, note: 'Covered Dre: +3 reputation' }),
            },
            {
              id: 'expose-dre',
              label: 'Tell the truth — Dre drove',
              response: 'Tariq writes something on the tow sheet. By noon the block knows, and so does Nadine.',
              effects: EFFECT('dre-exposed', { reputation: -1, xp: 90, note: 'Told the truth about the run: −1 reputation' }),
            },
            {
              id: 'say-nothing',
              label: 'Say nothing at all',
              response: 'Tariq hooks the car and drives. The quiet does the covering for you.',
              effects: EFFECT('dre-cover', { reputation: 1, xp: 110, note: 'Let the silence cover it: +1 reputation' }),
            },
          ],
        },
        tutorial: 'The diner opens at seven. By then the tow sheet will be a story somebody else tells.',
      },
    ],
    completion: {
      subtitle: 'The tow truck takes the car east. The diner puts the coffee on for people who have not paid.',
      rows: ['Route 9 met', 'Tariq’s question answered', 'Chapter 4.4 complete · Dre’s fate is recorded'],
    },
  },
];
