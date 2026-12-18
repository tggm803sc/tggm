/**
 * TGG World — the advertised activity sequence for every enterable venue.
 *
 * Pure data so the session, tests and future UI can agree on what pressing the
 * activity ring actually does. Each script names the outcome action that the
 * venue's protected payout table resolves.
 */
export const VENUE_ACTIVITY_SCRIPTS = {
  'neon-room': {
    kind: 'sequencer',
    action: 'set',
  },
  'the-current': {
    kind: 'dialogue',
    action: 'interview',
    lines: [
      { speakerId: 'skye-adeyemi', line: 'You are live in ten. Say something true and short.' },
      { speakerId: null, line: 'The record is out, the room is real, and I am still here.' },
      { speakerId: 'skye-adeyemi', line: 'Good. That is a sound bite, not a slogan.' },
    ],
    prompt: 'How do you answer the station?',
    options: [
      { id: 'honest', label: 'Tell the truth' },
      { id: 'hype', label: 'Sell the record' },
      { id: 'quiet', label: 'Say less' },
    ],
  },
  'vega-casting': {
    kind: 'dialogue',
    action: 'audition',
    lines: [
      { speakerId: 'marisol-vega', line: 'Page three. The driver who has not slept. Read it flat.' },
      { speakerId: null, line: 'I have been up since the airport. That is not acting.' },
      { speakerId: 'marisol-vega', line: 'Hold that. Do not smile.' },
    ],
    prompt: 'How do you read it?',
    options: [
      { id: 'flat', label: 'Play it exhausted' },
      { id: 'charm', label: 'Play it charming' },
      { id: 'cold', label: 'Play it cold' },
    ],
  },
  'the-vault': {
    kind: 'dialogue',
    action: 'pitch',
    lines: [
      { speakerId: 'rome-castellanos', line: 'You get one number. What is it worth to you?' },
      { speakerId: null, line: 'A cut of the door, not a fee. I bring the room.' },
      { speakerId: 'rome-castellanos', line: 'That is a real answer. Most people bring me a compliment.' },
    ],
    prompt: 'What do you ask for?',
    options: [
      { id: 'door', label: 'A cut of the door' },
      { id: 'flat', label: 'A flat fee' },
      { id: 'equity', label: 'A stake in the room' },
    ],
  },
  'meridian-diner': {
    kind: 'dialogue',
    action: 'serve',
    lines: [
      { speakerId: 'cass-rowan', line: 'Counter is three deep and the pass is backing up. You in?' },
      { speakerId: null, line: 'Give me the tickets. I will keep the plates moving.' },
      { speakerId: 'cass-rowan', line: 'Good. Do not season anything you have not tasted.' },
    ],
    prompt: 'How do you run the rush?',
    options: [
      { id: 'fast', label: 'Call every ticket' },
      { id: 'warm', label: 'Talk to the counter' },
      { id: 'quiet', label: 'Keep your head down' },
    ],
  },
  'crown-records': {
    kind: 'dialogue',
    action: 'session',
    lines: [
      { speakerId: 'otis-bram', line: 'Listening room is yours for one side. Make it count.' },
      { speakerId: null, line: 'Drop the needle on the B-side and let the room decide.' },
      { speakerId: 'otis-bram', line: 'They stayed quiet for the whole side. That is a sale.' },
    ],
    prompt: 'How do you run the listening session?',
    options: [
      { id: 'story', label: 'Tell the story of the record' },
      { id: 'needle', label: 'Drop the needle and say nothing' },
      { id: 'crowd', label: 'Let the room pick the next side' },
    ],
  },
  harborline: {
    kind: 'dialogue',
    action: 'brief',
    lines: [
      { speakerId: 'ade-okonkwo', line: 'The pier is a room with a water problem and a very good address.' },
      { speakerId: null, line: 'Give me the room, the season and the number it has to clear.' },
      { speakerId: 'ade-okonkwo', line: 'That is a brief I can take upstairs. Do not make me correct it.' },
    ],
    prompt: 'How do you pitch the pier?',
    options: [
      { id: 'numbers', label: 'Lead with the numbers' },
      { id: 'story', label: 'Sell the room, not the spreadsheet' },
      { id: 'partner', label: 'Ask for a season partnership' },
    ],
  },
  'west-depot': {
    kind: 'dialogue',
    action: 'rehearse',
    lines: [
      { speakerId: 'dee-marchetti', line: 'The room is booked. The crew is here. The clock is already running.' },
      { speakerId: null, line: 'Run it once clean, then run it like the room is full.' },
      { speakerId: 'dee-marchetti', line: 'That is a rehearsal. Nobody had to guess what the next cue was.' },
    ],
    prompt: 'How do you run the room?',
    options: [
      { id: 'tight', label: 'Call every cue' },
      { id: 'loose', label: 'Let the band find it' },
      { id: 'crew', label: 'Stop and fix the room first' },
    ],
  },
  'voss-office': {
    kind: 'dialogue',
    action: 'offer',
    lines: [
      { speakerId: 'harlan-voss', line: 'You signed well. I want that on the record before we say anything else.' },
      { speakerId: null, line: 'I didn’t sign with you.' },
      { speakerId: 'harlan-voss', line: 'No. You signed with yourself, which is more expensive. I’m offering to make it cheaper.' },
    ],
    prompt: 'How do you take the meeting?',
    options: [
      { id: 'listen', label: 'Hear the whole offer' },
      { id: 'number', label: 'Ask for the number first' },
      { id: 'leave', label: 'Stand by the door' },
    ],
  },
  'meridian-festival': {
    kind: 'dialogue',
    action: 'perform',
    lines: [
      { speakerId: 'nia-bellamy', line: 'One working stage and twenty minutes. The field came for something.' },
      { speakerId: null, line: 'Then we play the truth and let them hear the difference.' },
      { speakerId: 'nia-bellamy', line: 'Good. Do not tell them it is the last song. Tell them it is the only one left.' },
    ],
    prompt: 'How do you close the festival set?',
    options: [
      { id: 'truth', label: 'Tell the field the stage is half-broken' },
      { id: 'quiet', label: 'Play the quiet song' },
      { id: 'crowd', label: 'Give them the one they came for' },
    ],
  },
  'studio-808': {
    kind: 'dialogue',
    action: 'session',
    lines: [
      { speakerId: 'maya-osei', line: 'The console is warm and the room is booked by the hour. Start with the kick.' },
      { speakerId: null, line: 'One take. If it is not honest, we cut it again.' },
      { speakerId: 'maya-osei', line: 'Good. The room stays a room, and the take stays yours.' },
    ],
    prompt: 'How do you cut the session?',
    options: [
      { id: 'kick', label: 'Start with the kick' },
      { id: 'voice', label: 'Start with the voice' },
      { id: 'room', label: 'Record the room first' },
    ],
  },
  'meridian-hall': {
    kind: 'dialogue',
    action: 'speak',
    lines: [
      { speakerId: 'marisol-vega', line: 'Three minutes, and the projector will die halfway through.' },
      { speakerId: 'nadine-rowe', line: 'Say the hall. It has a name. They keep taking the name off it.' },
      { speakerId: 'marisol-vega', line: 'That was the shortest speech of the night, and the only one the clerk wrote down.' },
    ],
    prompt: 'How do you use the three minutes?',
    options: [
      { id: 'name', label: 'Say the hall’s name' },
      { id: 'numbers', label: 'Read the numbers' },
      { id: 'time', label: 'Give the time back' },
    ],
  },
  'meridian-block': {
    kind: 'dialogue',
    action: 'walk',
    lines: [
      { speakerId: 'keon-mercer', line: 'You can walk it. It is two streets and a closed diner.' },
      { speakerId: 'nia-bellamy', line: 'Walk it after the streetlights, when the radio from the window is the only light.' },
      { speakerId: 'keon-mercer', line: 'That is the block. Nobody has to tell you what it costs.' },
    ],
    prompt: 'What do you look for on the walk?',
    options: [
      { id: 'hall', label: 'The dark hall' },
      { id: 'poster', label: 'The Act 1 poster' },
      { id: 'kerb', label: 'The kerb where they stood' },
    ],
  },
  'salt-flats': {
    kind: 'dialogue',
    action: 'run',
    lines: [
      { speakerId: 'rae-sloane', line: 'One mile of salt and no cameras. The surface is the whole run.' },
      { speakerId: null, line: 'Then I stay off the brake and let the straight do the work.' },
      { speakerId: 'rae-sloane', line: 'That is a run. Nobody had to tell you where the marker was.' },
    ],
    prompt: 'How do you run the straight?',
    options: [
      { id: 'clean', label: 'Run it clean' },
      { id: 'inside', label: 'Take the inside' },
      { id: 'lift', label: 'Lift at the marker' },
    ],
  },
  'pier-12': {
    kind: 'dialogue',
    action: 'last-call',
    lines: [
      { speakerId: 'harlan-voss', line: 'The envelope is still sealed. What are you?' },
      { speakerId: null, line: 'I’m the one who came to the pier.' },
      { speakerId: 'maya-osei', line: 'That’s a sentence. Don’t let him make it a negotiation.' },
    ],
    prompt: 'What do you say at the rail?',
    options: [
      { id: 'own', label: 'Name what you kept' },
      { id: 'block', label: 'Name the block' },
      { id: 'leave', label: 'Say nothing and watch the water' },
    ],
  },
  'the-crown': {
    // The Crown is a multi-phase live event: doors, a three-cue set and an
    // encore decision. The session owns that loop; this names the room action.
    kind: 'event',
    action: 'perform',
  },
  'nadine-salon': {
    kind: 'dialogue',
    action: 'appointment',
    lines: [
      { speakerId: 'nadine-rowe', line: 'They offered me the building. Not the lease. The building.' },
      { speakerId: null, line: 'That’s good.' },
      { speakerId: 'nadine-rowe', line: 'It’s good for eleven months. Then the rent is theirs to set and the salon is theirs to like or not like.' },
    ],
    prompt: 'What do you do with the empty chair?',
    options: [
      { id: 'sit', label: 'Sit down and listen' },
      { id: 'letter', label: 'Read the letter first' },
      { id: 'sweep', label: 'Start closing up' },
    ],
  },
  'east-lofts': {
    kind: 'dialogue',
    action: 'session',
    lines: [
      { speakerId: 'nadine-rowe', line: 'The loft is empty until you fill it. Bring something real.' },
      { speakerId: null, line: 'The space is yours for one side of the room.' },
      { speakerId: 'nadine-rowe', line: 'That stayed quiet for the whole side. That is a sale.' },
    ],
    prompt: 'How do you work the loft?',
    options: [
      { id: 'live', label: 'Live in the room' },
      { id: 'record', label: 'Record one side' },
      { id: 'leave', label: 'Stand by the door' },
    ],
  },
  'east-tower': {
    kind: 'dialogue',
    action: 'interview',
    lines: [
      { speakerId: 'skye-adeyemi', line: 'Top floor, one conversation. Say something true and short.' },
      { speakerId: null, line: 'The view is good. The sound is better.' },
      { speakerId: 'skye-adeyemi', line: 'Good. That is a sound bite, not a slogan.' },
    ],
    prompt: 'How do you answer from the tower?',
    options: [
      { id: 'honest', label: 'Tell the truth' },
      { id: 'hype', label: 'Sell the view' },
      { id: 'quiet', label: 'Say less' },
    ],
  },
  'west-annex': {
    kind: 'dialogue',
    action: 'rehearse',
    lines: [
      { speakerId: 'dee-marchetti', line: 'The dock is open. The room is yours. The clock is running.' },
      { speakerId: null, line: 'Run it once clean, then run it like the room is full.' },
      { speakerId: 'dee-marchetti', line: 'That is a rehearsal. Nobody had to guess what the next cue was.' },
    ],
    prompt: 'How do you work the annex?',
    options: [
      { id: 'tight', label: 'Call every cue' },
      { id: 'loose', label: 'Let the band find it' },
      { id: 'crew', label: 'Stop and fix the room first' },
    ],
  },
};

export function venueActivityScript(venueId) {
  return VENUE_ACTIVITY_SCRIPTS[venueId] || null;
}
