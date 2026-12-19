/**
 * Authored Extended Cast catalogue (TGG World #1087). Characters and scenarios
 * are fictional. Location references resolve against existing in-game geometry;
 * the station is a placement hint, not an untested world coordinate or spawn.
 */
export const EXTENDED_CAST_GROUPS = Object.freeze({
  'music-nightlife': 'Music & Nightlife',
  'motorsport-highway': 'Motorsport & Highway',
  'campus-sports-film-civic': 'Campus, Sports, Film & Civic',
});

const location = (district, sceneId, label, source, sourceId) =>
  Object.freeze({ district, sceneId, label, source, sourceId });
const chester = (label, source, sourceId) => location('chester', 'scene-neighborhood', label, source, sourceId);
const rockHill = (label, source, sourceId) => location('rock-hill', 'scene-corridor', label, source, sourceId);
const charlotte = (label, id, outside = false) =>
  location('charlotte', outside ? 'scene-district' : 'scene-venue-' + id, label, 'venue', id);

export const EXTENDED_CAST_ANCHORS = Object.freeze({
  'chester-records': location('chester', 'scene-chester-second-spin', 'Second Spin Records', 'chester-architecture', 'records'),
  'chester-studio': location('chester', 'scene-chester-studio-808-annex', 'Studio 808 Chester', 'chester-architecture', 'studio'),
  'chester-motors': chester('TGG Motors Yard', 'chester-motors-yard', 'tgg-chester-motors-yard'),
  'chester-bypass': chester('Cochran Bypass · Meridian Diner', 'chester-bypass', 'chester-meridian-diner'),
  'chester-court': chester('Chester Outdoor Court', 'streetball', 'chester'),
  'chester-high': chester('Chester High School · Cyclone Field', 'chester-high', 'chester-high-campus'),
  'chester-opera': chester('Chester City Hall / Opera House', 'chester-civic', 'opera-house'),
  'rock-hill-fuel': rockHill('Rock Hill Fuel & Go', 'corridor', 'fuel-stop'),
  'rock-hill-fountain': rockHill('Old Town Rock Hill · Fountain Park', 'rock-hill-old-town', 'park'),
  'rock-hill-courthouse': rockHill('Old Town Rock Hill · East Main Street', 'rock-hill-old-town', 'courthouse'),
  'charlotte-crown': charlotte('The Crown', 'the-crown'),
  'charlotte-current': charlotte('91.7 The Current', 'the-current'),
  'charlotte-neon': charlotte('The Neon Room', 'neon-room'),
  'charlotte-records': charlotte('Crown Records', 'crown-records'),
  'charlotte-vault': charlotte('The Vault', 'the-vault'),
  'charlotte-studio': charlotte('Studio 808', 'studio-808'),
  'charlotte-depot': charlotte('West Depot', 'west-depot'),
  'charlotte-casting': charlotte('Vega Casting', 'vega-casting'),
  'charlotte-salon': charlotte('Nadine’s Salon', 'nadine-salon'),
  'charlotte-diner': charlotte('Meridian Diner', 'meridian-diner'),
  'charlotte-block': charlotte('The Block', 'meridian-block', true),
});

/** The controller hints are metadata for the existing live dialogue router,
 * not a separate browser listener. IDs do not depend on dialogue/display text. */
export const EXTENDED_CAST_DIALOGUE_CONTROLS = Object.freeze({ interact: 'X', back: 'B' });

const option = (id, label, line, type, targetId) =>
  Object.freeze({ id, label, line, action: Object.freeze({ type, targetId }) });

function person(group, row) {
  const [id, name, role, anchorId, station, bodyPreset, hairstyle, outerwear, accent,
    idle, idleActivity, greeting, answer, leave, localId, title, objective, completionActivity, xp, reputation] = row;
  const anchor = EXTENDED_CAST_ANCHORS[anchorId];
  const encounter = Object.freeze({
    id: `extended:${id}:${localId}`, title, venueId: anchor.sourceId, objective, completionActivity,
    reward: Object.freeze({ xp, reputation }),
  });
  return Object.freeze({
    id, name, role, group, district: anchor.district, sceneId: anchor.sceneId, anchorId, station,
    existingNpcId: null,
    appearance: Object.freeze({ bodyPreset, hairstyle, outerwear, accent }),
    idle, idleActivity,
    dialogue: Object.freeze({
      greeting, leave,
      choices: Object.freeze([option('hear-offer', 'Hear the job', answer, 'offer', encounter.id),
        option('leave', 'Not now', leave, 'close', null)]),
    }),
    encounter,
  });
}

const music = [
  ['damon-crown-sterling', 'Damon Crown Sterling', 'Show booker', 'charlotte-crown', 'entry lounge',
    'male-suit', 'taper-fade', 'original', '#d0a147', 'idle', 'compare set times',
    'A good closer leaves room for the person before them.', 'Bring me a three-act running order with a clean changeover.',
    'Keep the door lane clear on your way out.', 'three-act-order', 'The last slot', 'Arrange opening, feature, and closing slots for a Crown showcase.', 'setlist', 28, 2],
  ['vickie-vinyl', 'Vickie Vinyl', 'Record buyer', 'chester-records', 'listening counter',
    'female-punk', 'box-braids', 'chester-overshirt', '#db8247', 'idle', 'check record sleeves',
    'The sleeve tells you what the shop heard before it went in the crate.', 'Read the three crate notes and remember which shop pulled each one.',
    'Take a look at the sleeves whenever you’re ready.', 'pressing-check', 'Test pressing', 'Read the three original pressing notes in the Second Spin crates.', 'listening', 18, 1],
  ['lil-kairo', 'Lil Kairo', 'Up-and-coming opener', 'charlotte-neon', 'side-stage waiting area',
    'male-hoodie', 'high-top-locs', 'night-hoodie', '#b450e6', 'perform', 'rehearse entrance',
    'My first real slot. I’m trying not to start too fast.', 'Count me in and mark where I should leave space for the DJ.',
    'I’ll run the first eight again.', 'count-in', 'First eight', 'Keep tempo through an eight-bar intro and mark the DJ handoff.', 'rhythm', 22, 1],
  ['sasha-monet', 'Sasha Monet', 'Vocal arrangement coach', 'chester-studio', 'vocal booth waiting area',
    'female-suit', 'shoulder-twists', '808-bomber', '#b77d92', 'talk', 'rehearse a reply harmony',
    'The answer line can be quieter and still carry the idea.', 'Cue the lead, then layer a reply harmony instead of doubling every word.',
    'I’ll keep the booth ready.', 'reply-harmony', 'Space for the reply', 'Cue the lead and select a matching reply harmony in the booth.', 'studio', 25, 2],
  ['big-tone', 'Big Tone', 'Monitor engineer', 'charlotte-neon', 'foyer sound check position',
    'male-hoodie', 'wave-fade', '808-tee', '#f3a752', 'idle', 'inspect a monitor patch',
    'The front row wasn’t the one who asked for more monitors.', 'Check the three monitor positions and lower the loudest return.',
    'I’ll leave these channels muted.', 'monitor-check', 'Three wedges', 'Run a monitor level check at all three stage positions.', 'audio-check', 20, 1],
  ['dj-reckless', 'DJ Reckless', 'Night resident DJ', 'charlotte-crown', 'lounge waiting area',
    'male-hoodie', 'short-locs', 'uptown-varsity', '#16c3c9', 'perform', 'count a measure',
    'A clean transition matters more than a loud one.', 'Hold the tempo and bring the next record in after the last fill.',
    'I’ll leave the cue point marked.', 'midnight-blend', 'Midnight blend', 'Time two transitions without clipping the booth mix.', 'rhythm', 26, 2],
  ['mona-lisa', 'Mona Lisa', 'Cover designer', 'charlotte-records', 'artwork side table',
    'female-punk', 'cornrows', 'night-hoodie', '#c2455d', 'idle', 'align cover proofs',
    'Can you still read the artist name across the room?', 'Compare the three proof sizes and pick one that reads from the doorway.',
    'The proofs are staying on the table.', 'cover-proof', 'Readable at a distance', 'Compare the same fictional cover as a sleeve, poster, and thumbnail.', 'creative-review', 19, 1],
  ['preacher-808-jacobs', 'Preacher 808 Jacobs', 'Beat workshop mentor', 'rock-hill-fountain', 'fountain-side workshop path',
    'male-suit', 'afro', 'chester-overshirt', '#887ab5', 'talk', 'count a beat by hand',
    'A beat can start with the space between two taps.', 'Build a four-step pattern with one clear rest.',
    'Come back when you’ve got a pocket in mind.', 'pocket-studies', 'Leave a rest', 'Recreate a short original rhythm with a rest at the park workshop.', 'rhythm', 18, 1],
  ['rico-suave', 'Rico Suave', 'Showcase host', 'charlotte-vault', 'guest waiting area',
    'male-suit', 'temp-fade', 'original', '#2ca993', 'talk', 'rehearse introductions',
    'Say the name clearly before you talk about the record.', 'Match each artist’s cue card to their spot in the showcase.',
    'I’ll have a fresh stack of cards later.', 'cue-cards', 'Names before records', 'Put three showcase introduction cards in performance order.', 'setlist', 21, 1],
  ['kendra-keys', 'Kendra Keys', 'Session pianist', 'charlotte-studio', 'control-room waiting area',
    'female-suit', 'sponge-curls', 'uptown-varsity', '#e4c374', 'idle', 'count fingering against a chart',
    'That voicing fits if the bass does less.', 'Pick a chord voicing that stays out of the bass register.',
    'The chart will be here when you’re ready.', 'leave-the-bass', 'Room for bass', 'Choose and audition a voicing against the workshop bass part.', 'studio', 22, 1],
  ['devon-mix', 'Devon Mix', 'Broadcast mix operator', 'charlotte-current', 'control-room approach',
    'male-hoodie', 'textured-crop', '808-bomber', '#a2cb66', 'idle', 'note meter readings',
    'If I have to grab that fader twice it’s not ready for air.', 'Balance a dry vocal and an instrumental without hitting the limiter.',
    'I’m leaving the faders at unity.', 'broadcast-balance', 'On the meter', 'Prepare a balanced two-channel radio mix.', 'audio-check', 23, 1],
  ['t-rex', 'T-Rex', 'Live sampler technician', 'rock-hill-fountain', 'east workshop approach',
    'male-hoodie', 'box-braids', '808-tee', '#4a98c9', 'perform', 'practice pad cues',
    'You can make four pads feel like a whole room.', 'Load a kick, snare, hat and one texture, then play the cue back in order.',
    'The pad bank stays cleared till you come back.', 'four-pad-bank', 'Four pads', 'Assign four original sounds and replay a short cue pattern.', 'rhythm', 19, 1],
];

const motors = [
  ['turbo-tim', 'Turbo Tim', 'Dyno operator', 'chester-motors', 'dyno spectator apron',
    'male-hoodie', 'temp-fade', 'chester-hoodie', '#e5823f', 'idle', 'read dyno printout',
    'The second pull tells me more than the prettiest pull.', 'Compare two baseline runs and identify the repeatable powerband.',
    'I’ll keep the dyno fan running.', 'repeatable-pull', 'Baseline twice', 'Compare two shop dyno runs at the same settings.', 'dyno', 24, 1],
  ['elena-apex-cruz', 'Elena Apex Cruz', 'Closed-course instructor', 'chester-motors', 'race sign-up apron',
    'female-punk', 'taper-fade', 'uptown-varsity', '#ed5354', 'talk', 'brief a braking marker',
    'Your lap starts before the first turn.', 'Set a clean practice lap before comparing any times.',
    'I’ll reset the practice board.', 'clean-practice-lap', 'Clean lap first', 'Complete a closed-course practice lap within its markers.', 'closed-course', 34, 2],
  ['poppa-joe', 'Poppa Joe', 'Roadside parts keeper', 'rock-hill-fuel', 'pedestrian shop side',
    'male-suit', 'afro', 'chester-overshirt', '#8f9c68', 'idle', 'inventory belts and hoses',
    'The useful shelf is always the one nobody labels.', 'Sort the parts by actual fitment before putting them out.',
    'Don’t mind the pencils. They all work.', 'fitment-shelf', 'Label the shelf', 'Match three inert shop parts to the proper storage bins.', 'inventory', 17, 1],
  ['nitro-nate', 'Nitro Nate', 'Event scrutineer', 'chester-motors', 'meet inspection apron',
    'male-hoodie', 'sponge-curls', 'night-hoodie', '#5b95eb', 'idle', 'review inspection sheet',
    'Ice on the display bottle looks nice. Inspection still comes first.', 'Check the mock inspection placards before the closed-course event.',
    'Forms are on the bench.', 'scrutineer-sheet', 'Show car inspection', 'Review visual checks on three static exhibition cars.', 'workshop-check', 21, 1],
  ['brianna-wrap', 'Brianna Wrap', 'Vehicle wrap designer', 'charlotte-depot', 'inside workshop waiting area',
    'female-punk', 'shoulder-twists', '808-bomber', '#b74bd5', 'idle', 'compare material swatches',
    'What looks sharp indoors can disappear in a parking deck.', 'Compare the swatches in light and shade and pick a finish that still reads.',
    'The matte card is under the blue one.', 'two-light-wrap', 'Two-light wrap proof', 'Review three wrap materials under indoor and outdoor light.', 'creative-review', 20, 1],
  ['slick-rick', 'Slick Rick', 'Show-field detailer', 'chester-motors', 'detail staging apron',
    'male-hoodie', 'wave-fade', '808-tee', '#bbb7cf', 'idle', 'check paint finish',
    'A reflection is the fastest way to spot what you missed.', 'Inspect the display sedan from three corners under the shop lights.',
    'I’ll leave the sedan under the lights.', 'finish-check', 'Read the clearcoat', 'Record finish notes at three stationary vehicle inspection points.', 'workshop-check', 20, 1],
  ['hank-tow', 'Hank Tow', 'Recovery dispatcher', 'rock-hill-fuel', 'guest bay pedestrian side',
    'male-hoodie', 'short-locs', 'chester-hoodie', '#eeca46', 'talk', 'confirm bay markings',
    'A tow takes two things: the right bay and the right key.', 'Find the signed recovery bay and match it to the parked shop loaner.',
    'I’ll keep the guest bay open.', 'recovery-tag', 'Right bay, right key', 'Match a stationary shop loaner to a marked off-road bay.', 'inventory', 19, 1],
  ['maya-wrench', 'Maya Wrench', 'Workshop mechanic', 'chester-motors', 'service desk apron',
    'female-punk', 'box-braids', 'chester-overshirt', '#ed956f', 'idle', 'check the workshop clipboard',
    'Maya Wrench. If you meant Studio Maya, wrong kind of mixer.', 'Read the service tags and choose which staged vehicle should go to the lift first.',
    'Grab me by the service board when you’re back.', 'triage-tags', 'Shop triage', 'Compare three stationary service tickets and flag the one marked unsafe.', 'workshop-check', 25, 2],
  ['diesel-dan', 'Diesel Dan', 'Coach maintenance technician', 'rock-hill-fuel', 'shop walkway',
    'male-hoodie', 'textured-crop', 'chester-overshirt', '#84b4ab', 'idle', 'record a static gauge reading',
    'I can tell you when the coach is serviced, not when it’s due at your stop.', 'Read the maintenance card and log the dashboard’s static checks.',
    'I’ll leave the bus unloaded for inspection.', 'coach-static-check', 'Before the coach rolls', 'Compare static pressure, warning lights, and door check against a maintenance card.', 'workshop-check', 23, 1],
  ['cousin-trey-bo', 'Cousin Trey-Bo', 'Chester cruise meet volunteer', 'chester-bypass', 'diner pedestrian forecourt',
    'male-hoodie', 'cornrows', 'uptown-varsity', '#e8ad67', 'talk', 'count meet placards',
    'Everybody wants the corner spot until they have to direct parking.', 'Help match three display cars with assigned exhibition spots.',
    'Come find me off the paved lane.', 'parking-cards', 'Meet night parking', 'Assign display-car placards without using the driveway or travel lane.', 'inventory', 18, 1],
  ['vanessa-v8', 'Vanessa V8', 'Restoration appraiser', 'charlotte-depot', 'inside inspection table',
    'female-suit', 'high-top-locs', '808-tee', '#327a67', 'idle', 'compare restoration photos',
    'New paint doesn’t prove new sheet metal.', 'Match a restoration photo to each stationary display car.',
    'I’ll keep the old prints flat.', 'restoration-proof', 'Before the paint', 'Match three original restoration photos to vehicle exhibit cards.', 'creative-review', 22, 1],
  ['officer-miller', 'Officer Miller', 'Community event liaison', 'rock-hill-courthouse', 'courthouse sidewalk',
    'male-suit', 'taper-fade', 'original', '#375395', 'talk', 'review pedestrian placement',
    'The event can use the plaza. The crosswalk stays open.', 'Walk the proposed plaza route and flag anything narrowing the sidewalk.',
    'Take the crosswalk if you’re headed to the park.', 'clear-crossing', 'Clear the crossing', 'Check the event queue and crossing for accessible space in Old Town.', 'walk-through', 24, 2],
];

const civic = [
  ['jalen-buckets', 'Jalen Buckets', 'Pickup captain', 'chester-court', 'sideline approach',
    'male-hoodie', 'high-top-locs', 'uptown-varsity', '#ed6b36', 'talk', 'call a rotation',
    'Next game is three on three. Call your switch so we all hear it.', 'Finish a new three-on-three game here with an assist.',
    'We’ll be on the sideline.', 'first-assist', 'Make the extra pass', 'Finish a new Chester three-on-three pickup game with an assist.', 'streetball', 24, 2],
  ['andre-rim-wrecker', 'Andre Rim-Wrecker', 'Practice court regular', 'chester-court', 'bench approach',
    'male-hoodie', 'short-locs', '808-tee', '#e1b147', 'jog', 'practice footwork off the court',
    'Get your feet right before you start worrying about the finish.', 'Try a controlled layup from both sides in solo practice.',
    'I’m staying by the bench between reps.', 'two-finishes', 'Both sides of the rim', 'Make one practice layup from each side of the basket.', 'streetball', 23, 1],
  ['chloe-lens', 'Chloe Lens', 'Camera operator', 'charlotte-casting', 'front desk approach',
    'female-punk', 'sponge-curls', '808-bomber', '#49aacf', 'idle', 'set two lens marks',
    'It has to read whether the actor stops on the mark or sails past it.', 'Frame a wide and a close view around the same stage mark.',
    'I left tape rolls by the desk.', 'two-coverages', 'Wide and close', 'Frame an establishing view and a closeup at one set mark.', 'camera', 24, 2],
  ['marcus-gaffer', 'Marcus Gaffer', 'Set lighting technician', 'charlotte-casting', 'lighting cart approach',
    'male-hoodie', 'temp-fade', 'chester-overshirt', '#80b4ec', 'idle', 'check a cue card',
    'Let’s light the face, not the whole room.', 'Identify the key, fill and backlight on the mock set before the take.',
    'I’ll keep the low light cue loaded.', 'three-lights', 'Light the mark', 'Identify the three fixture roles for a film lighting rehearsal.', 'film-setup', 23, 1],
  ['prof-evelyn-grant', 'Prof Evelyn Grant', 'Campus exhibit advisor', 'chester-high', 'campus board approach',
    'female-suit', 'afro', 'original', '#863e80', 'talk', 'review exhibit cards',
    'Try telling the story of one object before adding another panel.', 'Arrange three fictional exhibit cards so a first-time visitor can follow the story.',
    'Leave room for the next class, please.', 'three-exhibit-cards', 'One object at a time', 'Organize three original cards on a campus exhibit plan.', 'creative-review', 21, 1],
  ['tyler-skates', 'Tyler Skates', 'Rolling film club volunteer', 'charlotte-block', 'public sidewalk approach',
    'male-hoodie', 'textured-crop', 'night-hoodie', '#77bb72', 'walk', 'inspect pavement along the verge',
    'Good footage starts with a path you can actually finish.', 'Scout a pedestrian-safe background and mark two alternate camera positions.',
    'I’ll keep the board out of the walking path.', 'sidewalk-scout', 'Find the rolling shot', 'Scout unobstructed camera marks along the block without moving into traffic.', 'camera', 19, 1],
  ['pastor-thomas', 'Pastor Thomas', 'Volunteer meal coordinator', 'rock-hill-fountain', 'park entrance approach',
    'male-suit', 'wave-fade', 'original', '#97848b', 'talk', 'organize volunteer cards',
    'The line moves faster when the signs make sense.', 'Put the welcome, pickup and seating cards in the order people arrive.',
    'I’ll keep the path open.', 'meal-line', 'Welcome table', 'Set up a clear meal pickup and seating sequence for a fictional community event.', 'inventory', 18, 1],
  ['mrs-gable', 'Mrs Gable', 'Campus visitor guide', 'chester-high', 'visitor walkway',
    'female-suit', 'box-braids', 'chester-overshirt', '#b8a48e', 'idle', 'look over visitor maps',
    'Visitors should be able to get to the field without interrupting classes.', 'Follow the visitor path and report a missing direction marker.',
    'Start from the visitors’ side when you’re back.', 'visitor-field-route', 'Find Cyclone Field', 'Walk the marked public visitor route to the spectator entrance.', 'walk-through', 20, 1],
  ['chef-antoine', 'Chef Antoine', 'Diner prep chef', 'charlotte-diner', 'counter waiting area',
    'male-suit', 'taper-fade', '808-tee', '#cdb77a', 'idle', 'sort recipe slips',
    'Good prep is the part of dinner nobody should notice.', 'Put the prep cards in order before we start the stove.',
    'I’ll keep your place by the counter.', 'diner-prep', 'Prep before service', 'Sequence three in-game prep actions before service.', 'cooking', 19, 1],
  ['kiki-style', 'Kiki Style', 'Wardrobe stylist', 'charlotte-salon', 'fitting wait space',
    'female-punk', 'shoulder-twists', 'uptown-varsity', '#e478ad', 'idle', 'compare swatch cards',
    'Dress for the job, not just for the photo.', 'Build two distinct wardrobe looks, one for rehearsal and one for show night.',
    'The mirror stays yours when you return.', 'two-look-wardrobe', 'Rehearsal to stage', 'Choose a rehearsal outfit and an alternate stage outfit using existing wardrobe presets.', 'wardrobe', 21, 1],
  ['sammy-strings', 'Sammy Strings', 'Instrument repair volunteer', 'chester-records', 'counter-side waiting area',
    'male-hoodie', 'cornrows', 'chester-hoodie', '#6284be', 'idle', 'inspect tuning cards',
    'If the reference pitch is wrong, every string will sound wrong together.', 'Match the three instrument cues to the audible reference tones.',
    'The tuner is ready when you are.', 'reference-tones', 'Find the reference', 'Match three original instrument cues to their reference pitches.', 'listening', 18, 1],
  ['mayor-patricia-caldwell', 'Mayor Patricia Caldwell', 'City Hall community host', 'chester-opera', 'opera house public frontage',
    'female-suit', 'sponge-curls', 'original', '#9270b6', 'talk', 'prepare a feedback folder',
    'Before we print signs, I want to know where people actually get turned around.', 'Walk from the Opera House approach to the marked downtown visitor point and record two sign locations.',
    'I’ll be near the public entrance afterward.', 'downtown-wayfinding', 'Walk the signs', 'Scout two public wayfinding points in the fictional Chester civic loop.', 'walk-through', 27, 2],
];

export const EXTENDED_CAROLINAS_CAST = Object.freeze([
  ...music.map(row => person('music-nightlife', row)),
  ...motors.map(row => person('motorsport-highway', row)),
  ...civic.map(row => person('campus-sports-film-civic', row)),
]);
const byId = new Map(EXTENDED_CAROLINAS_CAST.map(npc => [npc.id, npc]));
export const extendedCastById = id => byId.get(id) ?? null;
export function extendedCastForScene(sceneId) {
  return EXTENDED_CAROLINAS_CAST.filter(npc => npc.sceneId === sceneId);
}
