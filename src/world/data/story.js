/**
 * TGG World — chapters, missions, screenplay, storyboard and audio design.
 *
 * The opening airport sequence comes first. The Maya / Studio 808 storyline
 * begins only after the cargo is delivered.
 */

export const CHAPTERS = [
  {
    id: 'ch1-arrival',
    number: 1,
    title: 'Arrival',
    logline: 'One contact, one crate, one room. Meridian decides whether you belong before sunrise.',
    theme: 'Access',
    arc: 'You earn the right to be in the room, then the right to be heard in it.',
    locationIds: ['runway', 'studio-row'],
    missionIds: ['m1-01-deadline-gate-9', 'm1-02-the-room', 'm1-03-play-it-for-the-city', 'm1-04-first-drop'],
    status: 'in-production',
  },
  {
    id: 'ch2-signal',
    number: 2,
    title: 'Signal',
    logline: 'The city hears you. Crown hears you too.',
    theme: 'Leverage',
    arc: 'Success brings contracts, rivals and the first real temptation to sell the thing that made you.',
    locationIds: ['studio-row', 'crown-heights', 'the-vault', 'harborline'],
    missionIds: ['m2-01-crown-offer', 'm2-02-the-vault-set', 'm2-03-harborline-money', 'm2-04-flats-invite'],
    status: 'designed',
  },
  {
    id: 'ch3-room-808',
    number: 3,
    title: 'Room 808',
    logline: 'You can own the record, the room, or the city. Choose two.',
    theme: 'Ownership',
    arc: 'Maya, the label and the block all ask for the same thing: your signature.',
    locationIds: ['studio-row', 'old-meridian', 'crown-heights'],
    missionIds: ['m3-01-the-split', 'm3-02-live-at-the-current', 'm3-03-meridian-sound', 'm3-04-signature'],
    status: 'designed',
  },
];

const OBJECTIVE = (id, label, type, detail = '') => ({ id, label, type, detail });

export const MISSIONS = [
  {
    id: 'm1-01-deadline-gate-9',
    chapterId: 'ch1-arrival',
    order: 1,
    title: 'Deadline at Gate 9',
    logline:
      'Tariq has a crate that must reach Studio 808 before Maya’s session ends. The van is outside. The clock is already running.',
    locationId: 'runway',
    giverId: 'tariq-vaughn',
    missionType: 'driving + delivery',
    status: 'implemented',
    playableSceneId: 'scene-airport',
    timeLimitSeconds: 480,
    objectives: [
      OBJECTIVE('meet-tariq', 'Hear Tariq out', 'dialogue', 'Talk to Tariq inside Terminal B arrivals.'),
      OBJECTIVE('reach-van', 'Get to the cargo van', 'travel', 'The van is parked at curb 3, outside arrivals.'),
      OBJECTIVE('drive-cargo', 'Drive to Meridian Air Cargo', 'drive', 'Follow the service road to the cargo shed.'),
      OBJECTIVE('load-cargo', 'Load crate 808', 'interact', 'Hold the interact key beside the crate until it latches.'),
      OBJECTIVE('deliver-studio', 'Drive to Studio 808', 'drive', 'Cross the river to Studio Row.'),
      OBJECTIVE('unload-cargo', 'Unload the crate', 'interact', 'Hold the interact key at the loading bay.'),
    ],
    branches: ['call-maya', 'call-tariq', 'call-nobody'],
    rewards: { cash: 1200, reputation: 8, xp: 250, parBonus: 250 },
    unlocks: ['m1-02-the-room', 'district-studio-row', 'vehicle-cargo-van'],
    implementation: {
      sceneId: 'scene-airport',
      vehicle: 'cargo-van',
      pickupZone: 'cargo-shed-bay-2',
      deliveryZone: 'studio-808-loading',
      tutorial: ['move', 'camera', 'enter-vehicle', 'interact'],
    },
  },
  {
    id: 'm1-02-the-room',
    chapterId: 'ch1-arrival',
    order: 2,
    title: 'The Room',
    logline:
      'Maya gives you one hour and an empty session. Build something she will not delete.',
    locationId: 'studio-row',
    giverId: 'maya-osei',
    missionType: 'music creation',
    status: 'implemented',
    playableSceneId: 'scene-studio',
    timeLimitSeconds: 0,
    objectives: [
      OBJECTIVE('enter-studio', 'Walk into Studio 808', 'travel', 'The door is on the third landing.'),
      OBJECTIVE('meet-maya', 'Talk to Maya', 'dialogue', 'She is at the console, and she is not impressed yet.'),
      OBJECTIVE('build-loop', 'Build an eight-bar loop', 'create', 'Program the drum track, bass and melody.'),
      OBJECTIVE('play-for-maya', 'Play it for Maya', 'review', 'Play the loop and let her hear it.'),
      OBJECTIVE('save-session', 'Save the session', 'create', 'Name the session and save it to the project.'),
    ],
    branches: ['start-drums', 'start-melody', 'start-sample'],
    rewards: { cash: 0, reputation: 5, xp: 200 },
    unlocks: ['m1-03-play-it-for-the-city', 'studio-session-tool'],
    implementation: {
      sceneId: 'scene-studio',
      tool: 'step-sequencer',
      tracks: ['kick', 'bass', 'chord', 'melody'],
      steps: 8,
    },
  },
  {
    id: 'm1-03-play-it-for-the-city',
    chapterId: 'ch1-arrival',
    order: 3,
    title: 'Play It for the City',
    logline: 'Zara Kade has a dead midnight slot and no patience. Drive into Midtown and make the room yours.',
    locationId: 'studio-row',
    giverId: 'zara-kade',
    missionType: 'drive + live performance',
    status: 'implemented',
    playableSceneId: 'scene-district',
    timeLimitSeconds: 540,
    objectives: [
      OBJECTIVE('get-in-van', 'Get in the cargo van', 'travel', 'The van is parked on the Studio Row curb.'),
      OBJECTIVE('reach-neon-room', 'Drive to The Neon Room', 'drive', 'East on Studio Row, north on East End, then west on 8th Street.'),
      OBJECTIVE('meet-zara-kade', 'Talk to Zara Kade', 'dialogue', 'She is outside the venue with a clipboard and a door count.'),
      OBJECTIVE('check-booth', 'Check the booth', 'interact', 'The stage door is on the alley side. Hold to run the line check.'),
      OBJECTIVE('play-live-set', 'Play the live set', 'performance', 'Eight bars, four tracks, a room that came for someone else.'),
      OBJECTIVE('collect-pay', 'Collect the guarantee', 'dialogue', 'Zara pays in cash and conditions.'),
    ],
    branches: ['pitch-record', 'pitch-room', 'pitch-honest'],
    rewards: { cash: 900, reputation: 14, xp: 340, parBonus: 300 },
    unlocks: ['m1-04-first-drop', 'landmark-neon-room', 'landmark-the-current'],
    implementation: {
      sceneId: 'scene-district',
      vehicle: 'cargo-van',
      pickupZone: 'studio-808-curb',
      deliveryZone: 'neon-room-marquee',
      tutorial: ['drive', 'park', 'exit-vehicle', 'performance'],
    },
  },
  {
    id: 'm1-04-first-drop',
    chapterId: 'ch1-arrival',
    order: 4,
    title: 'First Drop',
    logline: 'The record is out. The room is full. Nothing about tonight is rehearsed.',
    locationId: 'the-vault',
    giverId: 'rome-castellanos',
    missionType: 'live show',
    status: 'implemented',
    playableSceneId: 'scene-venue-the-vault',
    objectives: [
      OBJECTIVE('soundcheck', 'Soundcheck at The Vault', 'interact', 'Hold E at the booth to check the line.'),
      OBJECTIVE('play-set', 'Play the set', 'performance', 'Work the booth, then play to a full room.'),
      OBJECTIVE('aftermath', 'Handle the aftermath', 'dialogue', 'Crown is in the corner booth with an envelope. Answer Rome.'),
    ],
    branches: ['take-crown-deal', 'stay-independent', 'ask-maya'],
    rewards: { cash: 900, reputation: 20, xp: 450, parBonus: 200 },
    unlocks: ['ch2-signal'],
    implementation: {
      sceneId: 'scene-venue-the-vault',
      venue: 'the-vault',
      entry: 'The mission starts inside The Vault; step out and back in to resume.',
      beats: ['hold:soundcheck', 'perform:play-set', 'talk:aftermath'],
      consequences: ['Crown money, independence, or a call to Maya — written to world.story.decisions'],
    },
  },
  {
    id: 'm2-01-crown-offer',
    chapterId: 'ch2-signal',
    order: 1,
    title: 'Crown Offer',
    logline: 'Deuce Hamilton offers a deal that solves every problem you have and creates a worse one.',
    locationId: 'crown-heights',
    giverId: 'deuce-hamilton',
    missionType: 'negotiation',
    status: 'implemented',
    playableSceneId: 'scene-venue-the-vault',
    objectives: [
      OBJECTIVE('read-contract', 'Read the contract', 'interact', 'Hold E at the front desk: three albums, no masters, one option.'),
      OBJECTIVE('consult-maya', 'Talk to Maya', 'dialogue', 'Call Maya from your phone (P → Contacts → Maya → Call).'),
      OBJECTIVE('decide', 'Decide', 'branch', 'Answer Rome: sign, counter, or walk.'),
    ],
    branches: ['sign-crown', 'counter-crown', 'walk-crown'],
    rewards: { cash: 5000, reputation: 10, xp: 400 },
    unlocks: ['m2-02-the-vault-set'],
    implementation: {
      sceneId: 'scene-venue-the-vault',
      venue: 'the-vault',
      beats: ['hold:read-contract', 'call:consult-maya', 'talk:decide'],
      consequences: ['Contract decision stored in world.story.flags'],
    },
  },
  {
    id: 'm2-02-the-vault-set',
    chapterId: 'ch2-signal',
    order: 2,
    title: 'The Vault Set',
    logline: 'Rome wants a night that trends. Skye wants a night that matters. You are the set.',
    locationId: 'the-vault',
    giverId: 'skye-adeyemi',
    missionType: 'performance',
    status: 'implemented',
    playableSceneId: 'scene-venue-the-vault',
    objectives: [
      OBJECTIVE('build-set', 'Build the set list', 'create', 'Program and save the set at the front desk console.'),
      OBJECTIVE('hold-room', 'Hold the room', 'performance', 'Hold E at the stage while the room decides.'),
      OBJECTIVE('encore', 'Earn the encore', 'performance', 'Answer Rome: play one more, or bring the lights up.'),
    ],
    branches: ['play-encore', 'walk-off'],
    rewards: { cash: 1500, reputation: 18, xp: 500, parBonus: 250 },
    unlocks: ['m2-03-harborline-money'],
    implementation: {
      sceneId: 'scene-venue-the-vault',
      venue: 'the-vault',
      beats: ['console:build-set', 'hold:hold-room', 'talk:encore'],
      consequences: ['Encore decision stored in world.story.flags'],
    },
  },
  {
    id: 'm2-03-harborline-money',
    chapterId: 'ch2-signal',
    order: 3,
    title: 'Harborline Money',
    logline: 'Ade Okonkwo offers a venue and a number. The number is the problem.',
    locationId: 'harborline',
    giverId: 'ade-okonkwo',
    missionType: 'business',
    status: 'implemented',
    playableSceneId: 'scene-venue-the-current',
    objectives: [
      OBJECTIVE('tour-pier', 'Tour the room', 'travel', 'Walk the console at 91.7 The Current and see what the money buys.'),
      OBJECTIVE('negotiate', 'Negotiate the split', 'dialogue', 'Talk to Skye: equity against control.'),
      OBJECTIVE('sign-or-walk', 'Sign or walk', 'branch', 'Give Skye the answer before the top of the hour.'),
    ],
    branches: ['take-equity', 'take-control', 'walk-ade', 'sign-pier', 'walk-pier'],
    rewards: { cash: 2200, reputation: 14, xp: 420 },
    unlocks: ['m2-04-flats-invite'],
    implementation: {
      sceneId: 'scene-venue-the-current',
      venue: 'the-current',
      beats: ['walk:tour-pier', 'talk:negotiate', 'talk:sign-or-walk'],
      consequences: ['Harborline terms stored in world.story.flags'],
    },
  },
  {
    id: 'm2-04-flats-invite',
    chapterId: 'ch2-signal',
    order: 4,
    title: 'Flats Invite',
    logline: 'The Salt Flats crews want a name on their card. Racing enters the story, carefully.',
    locationId: 'salt-flats',
    giverId: 'juno-reyes',
    missionType: 'driving',
    status: 'implemented',
    playableSceneId: 'scene-district',
    objectives: [
      OBJECTIVE('reach-flats', 'Take the van', 'travel', 'The cargo van is parked on the Studio Row curb.'),
      OBJECTIVE('meet-crew', 'Meet the crew', 'dialogue', 'Drive to the east marker and settle the terms before the lights.'),
      OBJECTIVE('run-route', 'Run the straight', 'drive', 'One run to the bay marker, no traffic, no second chance.'),
    ],
    branches: ['run-clean', 'run-for-the-card'],
    rewards: { cash: 1800, reputation: 16, xp: 480, parBonus: 300 },
    unlocks: ['ch3-room-808'],
    implementation: {
      sceneId: 'scene-district',
      vehicle: 'cargo-van',
      startZone: 'studio-808-curb',
      meetZone: 'district-pickup-ring',
      finishZone: 'district-delivery-ring',
      beats: ['drive:reach-flats', 'drive:meet-crew', 'drive:run-route'],
      consequences: ['Run terms stored in world.story.flags'],
    },
  },
  {
    id: 'm3-01-the-split',
    chapterId: 'ch3-room-808',
    order: 1,
    title: 'The Split',
    logline: 'Maya wants the record. Crown wants the masters. Nia wants to be heard.',
    locationId: 'studio-row',
    giverId: 'nia-bellamy',
    missionType: 'negotiation',
    status: 'designed',
    objectives: [
      OBJECTIVE('hear-nia', 'Hear Nia out', 'dialogue', 'She is not asking for forgiveness.'),
      OBJECTIVE('studio-session', 'Cut the record', 'create', 'One room, two artists, no label.'),
      OBJECTIVE('split-sheet', 'Sign the split', 'branch', 'Ownership is a choice.'),
    ],
    rewards: { cash: 2500, reputation: 25, xp: 600 },
    unlocks: ['m3-02-live-at-the-current'],
  },
  {
    id: 'm3-02-live-at-the-current',
    chapterId: 'ch3-room-808',
    order: 2,
    title: 'Live at The Current',
    logline: 'Zara gives you the whole show. Crown gives you a deadline to refuse.',
    locationId: 'studio-row',
    giverId: 'zara-kade',
    missionType: 'broadcast',
    status: 'designed',
    objectives: [
      OBJECTIVE('prep-show', 'Prep the show', 'create', 'Pick the three records that define you.'),
      OBJECTIVE('go-live', 'Go live', 'performance', 'Say the true thing on air.'),
      OBJECTIVE('handle-call', 'Handle the call-in', 'dialogue', 'Voss is on line two.'),
    ],
    rewards: { cash: 1200, reputation: 30, xp: 650 },
    unlocks: ['m3-03-meridian-sound'],
  },
  {
    id: 'm3-03-meridian-sound',
    chapterId: 'ch3-room-808',
    order: 3,
    title: 'Meridian Sound',
    logline: 'The community hall is being sold. Marisol has one night to prove the block is worth keeping.',
    locationId: 'old-meridian',
    giverId: 'marisol-vega',
    missionType: 'community event',
    status: 'designed',
    objectives: [
      OBJECTIVE('rally-hall', 'Rally the hall', 'dialogue', 'Every artist you helped, in one room.'),
      OBJECTIVE('run-show', 'Run the show', 'performance', 'Keep it together when the power dips.'),
      OBJECTIVE('save-hall', 'Save the hall', 'branch', 'Money, press, or a better offer.'),
    ],
    rewards: { cash: 0, reputation: 35, xp: 700 },
    unlocks: ['m3-04-signature'],
  },
  {
    id: 'm3-04-signature',
    chapterId: 'ch3-room-808',
    order: 4,
    title: 'Signature',
    logline: 'The city offers you a pen. What you sign becomes the Meridian sound.',
    locationId: 'studio-row',
    giverId: 'maya-osei',
    missionType: 'finale',
    status: 'designed',
    objectives: [
      OBJECTIVE('final-session', 'Cut the final record', 'create', 'Everything you have learned, one take.'),
      OBJECTIVE('choose-future', 'Choose the future', 'branch', 'Own it, share it, or sell it.'),
      OBJECTIVE('credits', 'End of chapter three', 'review', 'The city remembers.'),
    ],
    rewards: { cash: 10000, reputation: 50, xp: 1200 },
    unlocks: [],
  },
];

/**
 * Screenplay scenes. `dialogue` lines are also the source of the voice and
 * subtitle requirements, so an uncast speaker fails continuity instead of
 * silently rendering an empty line.
 */
export const SCENES = [
  {
    id: 'sc-air-01',
    missionId: 'm1-01-deadline-gate-9',
    number: 1,
    slug: 'INT. MERIDIAN INTERNATIONAL — ARRIVALS — NIGHT',
    locationId: 'runway',
    timeOfDay: 'night',
    cast: ['tariq-vaughn'],
    synopsis:
      'The player arrives with one bag. Tariq is waiting under a broken arrivals board with a clipboard and no patience.',
    action: [
      'Terminal B at 11:48pm. The arrivals board shows one delayed flight and one cancelled one.',
      'Tariq stands at the barrier in a hi-vis vest, holding a clipboard like it owes him money.',
      'The player stops. Tariq looks up, checks the clipboard, then looks at them properly.',
    ],
    dialogue: [
      { id: 'd-air-01', speakerId: 'tariq-vaughn', line: 'You’re the one Maya sent.', emotion: 'flat', timing: 2.4 },
      { id: 'd-air-02', speakerId: null, line: 'I’m the one with a bag and no ride.', emotion: 'dry', timing: 2.1 },
      { id: 'd-air-03', speakerId: 'tariq-vaughn', line: 'Then you’re the one with a job. Crate 808 came off the midnight freighter. It needs to be at Studio 808 before Maya kills the session.', emotion: 'practical', timing: 6.5 },
      { id: 'd-air-04', speakerId: null, line: 'What’s in it?', emotion: 'curious', timing: 1.4 },
      { id: 'd-air-05', speakerId: 'tariq-vaughn', line: 'Her board. Her mics. And one hard drive she’d run into a fire for. Don’t open it, don’t lose it, don’t let Crown see it.', emotion: 'serious', timing: 6.8 },
    ],
    branches: [
      {
        id: 'br-air-contact',
        prompt: 'Who do you call on the way out?',
        options: [
          {
            id: 'call-maya',
            label: 'Call Maya',
            response: 'Maya picks up on the second ring: “You’re late. The room’s still warm. Don’t make me regret it.”',
            effects: { reputation: 2, mayaTrust: 1 },
          },
          {
            id: 'call-tariq',
            label: 'Call Tariq back',
            response: 'Tariq laughs. “Boss, I’m standing right here. Save your minutes for the drive.”',
            effects: { reputation: 0, tariqTrust: 2 },
          },
          {
            id: 'call-nobody',
            label: 'Call nobody',
            response: 'You put the phone away and walk to the van. Some arrivals you keep to yourself.',
            effects: { reputation: -1 },
          },
        ],
      },
    ],
    sound: { ambience: 'airport-terminal-night', music: 'score-arrival-bed', sfx: ['roller-bag', 'board-flap', 'distant-announcement'] },
    duration: 34,
  },
  {
    id: 'sc-air-02',
    missionId: 'm1-01-deadline-gate-9',
    number: 2,
    slug: 'EXT. MERIDIAN INTERNATIONAL — CURBSIDE — CONTINUOUS',
    locationId: 'runway',
    timeOfDay: 'night',
    cast: [],
    synopsis: 'The player finds the cargo van: old, white, one headlight and a door that needs a shoulder.',
    action: [
      'Curb 3. Diesel haze. The van sits between a taxi and a baggage cart, engine cold.',
      'A sticker on the rear door reads MERIDIAN AIR CARGO — NIGHT SHIFT — IF FOUND, CALL TARIQ.',
      'The player opens the door. The interior smells like coffee and cardboard.',
    ],
    dialogue: [
      { id: 'd-air-06', speakerId: null, line: 'One headlight. Of course.', emotion: 'resigned', timing: 1.8 },
    ],
    branches: [],
    sound: { ambience: 'airport-curbside', music: 'score-arrival-bed', sfx: ['van-door', 'diesel-idle', 'taxi-horn'] },
    duration: 12,
  },
  {
    id: 'sc-air-03',
    missionId: 'm1-01-deadline-gate-9',
    number: 3,
    slug: 'EXT. MERIDIAN AIR CARGO — SHED 2 — NIGHT',
    locationId: 'runway',
    timeOfDay: 'night',
    cast: ['tariq-vaughn'],
    synopsis:
      'The cargo shed is all floodlight and forklift beeps. Tariq signs the crate out while the clock runs.',
    action: [
      'The van reverses into bay 2. A loader waves it in with a torch that barely works.',
      'Crate 808 sits on the dock, stencilled, strapped, waiting.',
      'Tariq appears at the driver’s window with a clipboard and a pen.',
    ],
    dialogue: [
      { id: 'd-air-07', speakerId: 'tariq-vaughn', line: 'Sign here. And here. That second one means you owe me a coffee, not a lawsuit.', emotion: 'warm', timing: 5.2 },
      { id: 'd-air-08', speakerId: null, line: 'What if I scratch it?', emotion: 'nervous', timing: 1.6 },
      { id: 'd-air-09', speakerId: 'tariq-vaughn', line: 'Then you explain it to Maya. I’ll be at the funeral.', emotion: 'deadpan', timing: 3.1 },
    ],
    branches: [],
    sound: { ambience: 'cargo-shed-night', music: 'score-pressure-bed', sfx: ['forklift-beep', 'crate-latch', 'floodlight-hum'] },
    duration: 22,
  },
  {
    id: 'sc-air-04',
    missionId: 'm1-01-deadline-gate-9',
    number: 4,
    slug: 'EXT. MERIDIAN — RIVER CROSSING — NIGHT',
    locationId: 'runway',
    timeOfDay: 'night',
    cast: [],
    synopsis: 'The bridge into Studio Row. Radio static, city lights, and the first time the job feels real.',
    action: [
      'The van climbs the bridge ramp. Meridian opens below: Studio Row’s low roofs, Crown Heights’ glass.',
      'The radio finds 91.7 The Current. Zara Kade is mid-sentence about a record nobody has heard yet.',
      'The crate shifts behind the player. One strap holds. Barely.',
    ],
    dialogue: [
      { id: 'd-air-10', speakerId: 'zara-kade', line: '...and if you’re hearing this at midnight, you’re either driving or you’re avoiding someone. Either way, stay for the next one.', emotion: 'radio', timing: 6.0 },
    ],
    branches: [],
    sound: { ambience: 'river-bridge-night', music: 'radio-current-live', sfx: ['van-engine-load', 'radio-static', 'strap-creak'] },
    duration: 18,
  },
  {
    id: 'sc-air-05',
    missionId: 'm1-01-deadline-gate-9',
    number: 5,
    slug: 'EXT. STUDIO 808 — LOADING BAY — NIGHT',
    locationId: 'studio-row',
    timeOfDay: 'night',
    cast: ['maya-osei'],
    synopsis:
      'The bay door is up. Maya is waiting with a coffee she has not touched. The crate arrives with two minutes on the clock.',
    action: [
      'The van turns into the alley behind the print works. The bay door is already up.',
      'Maya stands in the light, arms folded, watching the van the way an engineer watches a meter.',
      'The player unloads the crate. It lands. The room tone changes — the session is still alive.',
    ],
    dialogue: [
      { id: 'd-air-11', speakerId: 'maya-osei', line: 'You’re two minutes early. I hate being wrong about people.', emotion: 'dry', timing: 4.0 },
      { id: 'd-air-12', speakerId: null, line: 'Tariq says the hard drive is the important part.', emotion: 'careful', timing: 2.5 },
      { id: 'd-air-13', speakerId: 'maya-osei', line: 'Tariq is right. Put it on the console. Then stay — you carried it across the city, you might as well hear what it’s for.', emotion: 'inviting', timing: 6.2 },
    ],
    branches: [],
    sound: { ambience: 'studio-alley-night', music: 'score-release-bed', sfx: ['van-door', 'bay-door', 'crate-on-concrete'] },
    duration: 26,
  },
  {
    id: 'sc-studio-01',
    missionId: 'm1-02-the-room',
    number: 1,
    slug: 'INT. STUDIO 808 — CONTROL ROOM — NIGHT',
    locationId: 'studio-row',
    timeOfDay: 'night',
    cast: ['maya-osei'],
    synopsis:
      'The room is smaller than the records sound. Maya gives the player the console and one instruction: make her not delete it.',
    action: [
      'Studio 808: two rooms, one window, a console older than the player’s career.',
      'Maya pulls a chair out with her foot and points at the desk. The screen is already open.',
      'On the wall: eleven gold records, and one empty frame with no glass.',
    ],
    dialogue: [
      { id: 'd-stu-01', speakerId: 'maya-osei', line: 'One hour. Four tracks. If I don’t feel it in eight bars, we’re done.', emotion: 'exacting', timing: 5.0 },
      { id: 'd-stu-02', speakerId: null, line: 'That’s it?', emotion: 'incredulous', timing: 1.4 },
      { id: 'd-stu-03', speakerId: 'maya-osei', line: 'That’s the whole business. Start with the kick. Everything else is an opinion.', emotion: 'dry', timing: 4.2 },
    ],
    branches: [
      {
        id: 'br-studio-approach',
        prompt: 'How do you start the session?',
        options: [
          {
            id: 'start-drums',
            label: 'Drums first',
            response: 'Maya nods once. “Finally, someone who knows what a foundation is.”',
            effects: { mayaTrust: 2, reputation: 1 },
          },
          {
            id: 'start-melody',
            label: 'Melody first',
            response: 'Maya raises an eyebrow. “Bold. Don’t let it float.”',
            effects: { mayaTrust: 0, reputation: 1 },
          },
          {
            id: 'start-sample',
            label: 'Dig for a sample',
            response: 'Maya watches you search. “Careful. Everything in this city has already been used once.”',
            effects: { mayaTrust: 1, reputation: 0 },
          },
        ],
      },
    ],
    sound: { ambience: 'studio-room-tone', music: 'session-loop-live', sfx: ['console-click', 'chair-roll', 'headphone-hum'] },
    duration: 30,
  },
  {
    id: 'sc-district-01',
    missionId: 'm1-03-play-it-for-the-city',
    number: 1,
    slug: 'EXT. THE NEON ROOM — 8TH STREET — NIGHT',
    locationId: 'studio-row',
    timeOfDay: 'night',
    cast: ['zara-kade'],
    synopsis:
      'The marquee is half lit and the queue is two people deep. Zara has a dead slot at midnight and a guarantee she does not want to pay.',
    action: [
      'The van parks under the marquee. Bass leaks out of the loading door every time it opens.',
      'Zara stands at the rope with a clipboard, counting the room and finding it short.',
      'Across 8th Street, the studio sign burns: THE CURRENT. Somebody is playing your record and nobody knows it yet.',
    ],
    dialogue: [
      { id: 'd-dis-01', speakerId: 'zara-kade', line: 'You drove the crate. That buys you a conversation, not a set.', emotion: 'measured', timing: 4.4 },
      { id: 'd-dis-02', speakerId: null, line: 'Maya kept the session. I can play it live.', emotion: 'steady', timing: 3.0 },
      { id: 'd-dis-03', speakerId: 'zara-kade', line: 'Midnight is dead air in that room. Forty people, no headliner, and my programme director asking why I booked it.', emotion: 'blunt', timing: 6.0 },
      { id: 'd-dis-04', speakerId: 'zara-kade', line: 'Line-check the booth. If the desk holds, the slot is yours. If it does not, you are carrying boxes for a living.', emotion: 'dry', timing: 6.2 },
    ],
    branches: [
      {
        id: 'br-district-pitch',
        prompt: 'How do you sell the set?',
        options: [
          {
            id: 'pitch-record',
            label: 'Play her the record',
            response: 'Zara listens for eight bars. “That is a radio record. Do not tell anyone I said that.”',
            effects: { reputation: 2, zaraTrust: 2 },
          },
          {
            id: 'pitch-room',
            label: 'Sell the room, not the song',
            response: '“Forty people who stay until two is worth more than four hundred who leave at one.” Zara almost smiles.',
            effects: { reputation: 1, zaraTrust: 1 },
          },
          {
            id: 'pitch-honest',
            label: 'Admit you need the slot',
            response: '“At least you are honest.” She writes your name on the clipboard. “Do not make me regret the pen.”',
            effects: { reputation: 1, zaraTrust: 1 },
          },
        ],
      },
    ],
    sound: { ambience: 'river-bridge-night', music: 'neon-room-bed', sfx: ['bass-through-wall', 'rope-clink', 'traffic-pass'] },
    duration: 34,
  },
];

/**
 * Storyboard panels for the opening mission. Each panel is a real shot plan:
 * framing, lens, camera, blocking, the dialogue it covers and its sound.
 */
export const STORYBOARD_PANELS = [
  {
    id: 'sb-01',
    sceneId: 'sc-air-01',
    shotNumber: 1,
    framing: 'WIDE',
    lens: '24mm',
    camera: 'Low dolly left to right along the arrivals barrier, terminal board reflections in the wet floor.',
    blocking: 'Tariq screen-left at the barrier; player enters frame-right with bag, stops center.',
    dialogueIds: ['d-air-01'],
    transition: 'cut',
    duration: 4.5,
    sound: 'Terminal hum, distant announcement, board flaps.',
  },
  {
    id: 'sb-02',
    sceneId: 'sc-air-01',
    shotNumber: 2,
    framing: 'MEDIUM',
    lens: '35mm',
    camera: 'Handheld over-the-shoulder from behind Tariq, slight drift.',
    blocking: 'Tariq foreground right, player’s face visible past his shoulder.',
    dialogueIds: ['d-air-02', 'd-air-03'],
    transition: 'cut',
    duration: 6.0,
    sound: 'Terminal bed drops 3 dB under dialogue.',
  },
  {
    id: 'sb-03',
    sceneId: 'sc-air-01',
    shotNumber: 3,
    framing: 'CLOSE',
    lens: '50mm',
    camera: 'Static dirty single on the clipboard, Tariq’s hand entering frame to tap the crate line.',
    blocking: 'Clipboard fills lower third; Tariq’s vest edge holds frame-left.',
    dialogueIds: ['d-air-05'],
    transition: 'cut',
    duration: 4.0,
    sound: 'Pen tap, paper.',
  },
  {
    id: 'sb-04',
    sceneId: 'sc-air-02',
    shotNumber: 4,
    framing: 'WIDE',
    lens: '28mm',
    camera: 'Crane down from the terminal canopy to the curb, landing behind the van.',
    blocking: 'Van center frame, one headlight out; player walks in from right and stops at the driver door.',
    dialogueIds: ['d-air-06'],
    transition: 'cut',
    duration: 4.0,
    sound: 'Diesel idle, taxi horn.',
  },
  {
    id: 'sb-05',
    sceneId: 'sc-air-02',
    shotNumber: 5,
    framing: 'INSERT',
    lens: '50mm',
    camera: 'Macro on the rear door sticker, rack focus from sticker to the player’s reflection.',
    blocking: 'Sticker reads MERIDIAN AIR CARGO — NIGHT SHIFT.',
    dialogueIds: [],
    transition: 'dissolve',
    duration: 2.5,
    sound: 'Door handle, metal creak.',
  },
  {
    id: 'sb-06',
    sceneId: 'sc-air-03',
    shotNumber: 6,
    framing: 'WIDE',
    lens: '24mm',
    camera: 'Locked-off from the shed roof, van reversing into bay 2 between two containers.',
    blocking: 'Floodlight pool center; loader with torch stage-left, Tariq at the dock edge.',
    dialogueIds: ['d-air-07'],
    transition: 'cut',
    duration: 5.0,
    sound: 'Forklift beep, reverse alarm.',
  },
  {
    id: 'sb-07',
    sceneId: 'sc-air-03',
    shotNumber: 7,
    framing: 'MEDIUM',
    lens: '35mm',
    camera: 'Through the driver’s window, handheld, slight rain on glass.',
    blocking: 'Tariq leans in frame-right, clipboard between them; player profile frame-left.',
    dialogueIds: ['d-air-08', 'd-air-09'],
    transition: 'cut',
    duration: 4.5,
    sound: 'Rain on van roof, pen scratch.',
  },
  {
    id: 'sb-08',
    sceneId: 'sc-air-04',
    shotNumber: 8,
    framing: 'WIDE',
    lens: '28mm',
    camera: 'Drone tracking the van across the bridge, city lights blooming below.',
    blocking: 'Van lower third moving left to right; Meridian skyline holds upper two-thirds.',
    dialogueIds: ['d-air-10'],
    transition: 'cut',
    duration: 5.0,
    sound: 'Radio The Current, engine load.',
  },
  {
    id: 'sb-09',
    sceneId: 'sc-air-05',
    shotNumber: 9,
    framing: 'MEDIUM',
    lens: '35mm',
    camera: 'Reverse from inside the bay: van headlights wash the frame as the door rises.',
    blocking: 'Maya center, backlit, arms folded; player silhouette enters from the van.',
    dialogueIds: ['d-air-11', 'd-air-12'],
    transition: 'cut',
    duration: 5.5,
    sound: 'Bay door motor, crate on concrete.',
  },
  {
    id: 'sb-10',
    sceneId: 'sc-air-05',
    shotNumber: 10,
    framing: 'CLOSE',
    lens: '50mm',
    camera: 'Slow push in on Maya as she decides to invite the player in.',
    blocking: 'Maya frame-right, console glow on her face; player shoulder soft frame-left.',
    dialogueIds: ['d-air-13'],
    transition: 'fade',
    duration: 4.0,
    sound: 'Room tone, console relay click, score release bed in.',
  },
];

export const MUSIC_CUES = [
  { id: 'score-arrival-bed', sceneId: 'sc-air-01', mood: 'expectant', bpm: 88, stems: ['pad', 'sub', 'click'], note: 'No melody until the crate is loaded.' },
  { id: 'score-pressure-bed', sceneId: 'sc-air-03', mood: 'pressured', bpm: 96, stems: ['pulse', 'sub', 'texture'], note: 'Adds a rising pulse each objective completed.' },
  { id: 'radio-current-live', sceneId: 'sc-air-04', mood: 'nocturnal', bpm: 102, stems: ['radio-bed', 'host'], note: 'Diegetic radio, ducked under dialogue.' },
  { id: 'score-release-bed', sceneId: 'sc-air-05', mood: 'release', bpm: 84, stems: ['pad', 'bass', 'piano'], note: 'First full harmony in the chapter.' },
  { id: 'session-loop-live', sceneId: 'sc-studio-01', mood: 'focused', bpm: 92, stems: ['kick', 'bass', 'chord', 'melody'], note: 'The player’s own sequencer pattern.' },
];

/** Ambience beds the Audio Director requires per location. */
export const AMBIENCE_BEDS = [
  { id: 'airport-terminal-night', locationId: 'runway', layers: ['terminal-hvac', 'distant-announcement', 'footsteps-marble'] },
  { id: 'airport-curbside', locationId: 'runway', layers: ['diesel-idle', 'taxi-horn', 'wind-canopy'] },
  { id: 'cargo-shed-night', locationId: 'runway', layers: ['forklift-beep', 'floodlight-hum', 'crate-handling'] },
  { id: 'river-bridge-night', locationId: 'runway', layers: ['wind-bridge', 'traffic-below', 'radio-static'] },
  { id: 'studio-alley-night', locationId: 'studio-row', layers: ['alley-drip', 'bay-door-motor', 'distant-bass'] },
  { id: 'studio-room-tone', locationId: 'studio-row', layers: ['hvac-soft', 'console-relay', 'neon-buzz'] },
];

export function missionById(id) {
  return MISSIONS.find((mission) => mission.id === id) || null;
}

export function chapterById(id) {
  return CHAPTERS.find((chapter) => chapter.id === id) || null;
}

export function sceneById(id) {
  return SCENES.find((scene) => scene.id === id) || null;
}

export function panelsForScene(sceneId) {
  return STORYBOARD_PANELS.filter((panel) => panel.sceneId === sceneId);
}

/** Every dialogue line in a mission, flattened with scene and speaker data. */
export function dialogueForMission(missionId) {
  const lines = [];
  SCENES.filter((scene) => scene.missionId === missionId).forEach((scene) => {
    scene.dialogue.forEach((line) => lines.push({ ...line, sceneId: scene.id, missionId }));
  });
  return lines;
}

export function openingMission() {
  return MISSIONS[0];
}
