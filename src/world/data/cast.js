/**
 * TGG World — official character roster.
 *
 * Characters are authored as data (personality, motivation, look, voice,
 * relationships) so the Character Director, Screenwriter and Mission Director
 * all read the same records and the game can rebuild each person from params.
 */

export const CHARACTERS = [
  {
    id: 'maya-osei',
    name: 'Maya Osei',
    role: 'Producer · owner of Studio 808',
    age: 34,
    pronouns: 'she/her',
    district: 'studio-row',
    occupation: 'Producer, engineer, studio owner',
    bio:
      'Maya built Studio 808 out of a print works with two borrowed compressors and a reputation for finishing records. She has made three artists famous and kept none of them. She is funny in a way that makes you realise she is testing you.',
    motivation: 'Prove Meridian sound can travel without selling the catalog to Crown.',
    wound: 'Her best friend and best artist signed to Crown fourteen months ago and stopped answering.',
    voice: 'Low, precise, dry. Gives instructions as questions. Never raises her volume; the room does it for her.',
    look: { skin: 'umber', hair: 'locs', hairColor: 'black', outfit: 'studio', accentColor: '#f0a35e' },
    traits: ['exacting', 'loyal', 'sleepless', 'protective of the room'],
    arc: 'From gatekeeper to partner: learns to let someone else own a record she produced.',
    relationships: [
      { with: 'tariq-vaughn', type: 'old friend', note: 'They grew up two streets apart. He moves her gear for free and she masters his cousin’s demos.' },
      { with: 'harlan-voss', type: 'adversary', note: 'Voss took her artist. Maya will not say his name in the studio.' },
      { with: 'nia-bellamy', type: 'former mentor', note: 'Nia was the last artist to leave. Maya still keeps her first session file.' },
    ],
  },
  {
    id: 'tariq-vaughn',
    name: 'Tariq Vaughn',
    role: 'Cargo supervisor · Meridian Air Cargo',
    age: 41,
    pronouns: 'he/him',
    district: 'runway',
    occupation: 'Cargo supervisor, night shift',
    bio:
      'Tariq has run the night cargo floor for eleven years. He knows which customs officer is awake, which gate leaks when it rains, and exactly how much a favour costs. He is the first person you meet in Meridian and the reason the opening mission exists.',
    motivation: 'Get his crew through the night without a single lost crate or a single injury.',
    wound: 'A loader got hurt on his watch six years ago. He has not taken a night off since.',
    voice: 'Warm, fast, practical. Explains the job once and expects you to keep up. Calls everyone “boss”.',
    look: { skin: 'mahogany', hair: 'fade', hairColor: 'black', outfit: 'workwear', accentColor: '#e8c76a' },
    traits: ['unflappable', 'generous', 'procedural'],
    arc: 'From gatekeeper to ally: sticks his neck out for you when Crown leans on the airport.',
    relationships: [
      { with: 'maya-osei', type: 'old friend', note: 'He lent her the van for her first tour and never asked for it back.' },
      { with: 'marisol-vega', type: 'community', note: 'Runs the cargo crew’s charity drive with her every winter.' },
    ],
  },
  {
    id: 'nia-bellamy',
    name: 'Nia Bellamy',
    role: 'Artist · Crown Records',
    age: 26,
    pronouns: 'she/her',
    district: 'crown-heights',
    occupation: 'Recording artist',
    bio:
      'Nia was Meridian’s next big thing before she was Crown’s. Her record is everywhere and she hates how quiet the studio is now. She is not your enemy; she is your mirror with a better budget.',
    motivation: 'Make a record that sounds like her, not like the focus group.',
    wound: 'She left Studio 808 for a deal she believed in and cannot admit was a mistake.',
    voice: 'Quick, charming, deflecting. Drops the charm when she talks about the music.',
    look: { skin: 'sand', hair: 'bun', hairColor: 'auburn', outfit: 'stage', accentColor: '#d94f8a' },
    traits: ['gifted', 'proud', 'conflicted'],
    arc: 'From rival to collaborator: the split record that neither label can own alone.',
    relationships: [
      { with: 'maya-osei', type: 'unfinished', note: 'She owes Maya a session and an apology, in that order.' },
      { with: 'harlan-voss', type: 'contract', note: 'Three albums, no masters.' },
    ],
  },
  {
    id: 'harlan-voss',
    name: 'Harlan Voss',
    role: 'President · Crown Records',
    age: 52,
    pronouns: 'he/him',
    district: 'crown-heights',
    occupation: 'Label president',
    bio:
      'Voss does not think he is the villain. He thinks he is the only adult in a city of hobbyists. He buys stations, signs artists and calls it stewardship. He is always polite, which is worse.',
    motivation: 'Consolidate Meridian’s catalog before the streaming money moves elsewhere.',
    wound: 'He was an artist once, briefly, and nobody remembers the record.',
    voice: 'Measured, corporate, never threatens. Offers things you cannot afford to refuse.',
    look: { skin: 'porcelain', hair: 'waves', hairColor: 'silver', outfit: 'suit', accentColor: '#8fb6ff' },
    traits: ['patient', 'controlled', 'possessive'],
    arc: 'From obstacle to mirror: the finale is a contract, not a fistfight.',
    relationships: [
      { with: 'maya-osei', type: 'adversary', note: 'He calls her “the last independent” and means it as a compliment.' },
      { with: 'deuce-hamilton', type: 'employer', note: 'Deuce is the friendly face of Voss’s arithmetic.' },
    ],
  },
  {
    id: 'lena-park',
    name: 'Lena Park',
    role: 'Filmmaker · pick-up director',
    age: 31,
    pronouns: 'she/her',
    district: 'studio-row',
    occupation: 'Director and editor',
    bio:
      'Lena shoots music videos on a schedule that would hospitalise most crews. She storyboards in the van and cuts in her sleep. She will shoot your first visual for cost if she likes the song.',
    motivation: 'Direct one feature before she turns thirty-five.',
    wound: 'Her first feature collapsed two weeks into production.',
    voice: 'Rapid, visual, generous with ideas and impatient with indecision.',
    look: { skin: 'sand', hair: 'crop', hairColor: 'black', outfit: 'street', accentColor: '#7cf6c9' },
    traits: ['kinetic', 'visual', 'blunt'],
    arc: 'From hired director to creative partner on the visual identity of your career.',
    relationships: [
      { with: 'maya-osei', type: 'collaborator', note: 'Maya scores her shorts; Lena shoots Maya’s sessions.' },
    ],
  },
  {
    id: 'rome-castellanos',
    name: 'Rome Castellanos',
    role: 'Promoter · owner of The Vault',
    age: 38,
    pronouns: 'he/him',
    district: 'the-vault',
    occupation: 'Venue owner and promoter',
    bio:
      'Rome turned a failed bank into the most profitable room in the city. He counts the door, the bar and the exit, in that order. He likes you until you cost him a Friday.',
    motivation: 'Keep The Vault culturally relevant enough to raise the door price.',
    wound: 'His first club closed owing everyone in the scene money.',
    voice: 'Big, fast, transactional. Every sentence is a pitch or a receipt.',
    look: { skin: 'umber', hair: 'crop', hairColor: 'black', outfit: 'suit', accentColor: '#8f6cff' },
    traits: ['magnetic', 'mercenary', 'reliable'],
    arc: 'From gatekeeper to partner: learns that artists, not nights, are the asset.',
    relationships: [
      { with: 'skye-adeyemi', type: 'employer', note: 'Skye’s residency pays the mortgage; Rome knows it.' },
      { with: 'ade-okonkwo', type: 'rival', note: 'Both want the Harborline venue district.' },
    ],
  },
  {
    id: 'skye-adeyemi',
    name: 'Skye Adeyemi',
    role: 'DJ · The Vault resident',
    age: 24,
    pronouns: 'they/them',
    district: 'the-vault',
    occupation: 'DJ and producer',
    bio:
      'Skye plays four-hour sets without looking at the crowd and somehow always knows. They are the first person to tell you the truth about your track and the last person to leave the booth.',
    motivation: 'Turn a residency into an original catalog.',
    wound: 'They have been “next” for three years.',
    voice: 'Quiet, wry, sudden enthusiasm about a specific drum sound.',
    look: { skin: 'espresso', hair: 'fade', hairColor: 'teal', outfit: 'stage', accentColor: '#7cf6c9' },
    traits: ['observant', 'nocturnal', 'loyal'],
    arc: 'From scene fixture to co-writer on the record that breaks the city open.',
    relationships: [
      { with: 'rome-castellanos', type: 'employer', note: 'Rome pays late; Skye keeps playing because the room is theirs.' },
    ],
  },
  {
    id: 'juno-reyes',
    name: 'Juno Reyes',
    role: 'Content creator · 1.2M followers',
    age: 22,
    pronouns: 'she/her',
    district: 'the-vault',
    occupation: 'Creator and host',
    bio:
      'Juno can make a song trend in a day and cannot make rent on time. She films everything, including the parts you would rather she did not. She is the most honest friend you will have.',
    motivation: 'Build a media company that does not depend on an algorithm.',
    wound: 'She is terrified the audience is the only thing she has.',
    voice: 'Bright, fast, self-aware. Narrates her own life in captions.',
    look: { skin: 'amber', hair: 'curls', hairColor: 'auburn', outfit: 'street', accentColor: '#d94f8a' },
    traits: ['warm', 'relentless', 'online'],
    arc: 'From hype machine to producer of her own work.',
    relationships: [
      { with: 'skye-adeyemi', type: 'friend', note: 'They met in the queue at The Vault and have been a unit since.' },
    ],
  },
  {
    id: 'ade-okonkwo',
    name: 'Ade Okonkwo',
    role: 'Investor · Harborline Group',
    age: 45,
    pronouns: 'he/him',
    district: 'harborline',
    occupation: 'Venue and property investor',
    bio:
      'Ade buys buildings that hold music and turns them into buildings that hold money. He is not cruel; he is a spreadsheet with a good tailor. He will offer you a piece, and the piece will have conditions.',
    motivation: 'Own the riverfront before the riverfront becomes a brand.',
    wound: 'He sold his first venue to pay for his father’s care and has been buying it back ever since.',
    voice: 'Slow, considered, amused. Lets silence do the negotiating.',
    look: { skin: 'mahogany', hair: 'bald', hairColor: 'black', outfit: 'suit', accentColor: '#e8c76a' },
    traits: ['patient', 'strategic', 'fair-ish'],
    arc: 'From capital to co-owner, if you can make the numbers and the culture agree.',
    relationships: [
      { with: 'rome-castellanos', type: 'rival', note: 'Ade owns the block Rome’s club sits on.' },
    ],
  },
  {
    id: 'zara-kade',
    name: 'Zara Kade',
    role: 'Radio host · 91.7 The Current',
    age: 29,
    pronouns: 'she/her',
    district: 'studio-row',
    occupation: 'Broadcaster and tastemaker',
    bio:
      'Zara’s late-night show broke three of the last five Meridian artists. She plays what she likes and says so on air. Getting a record to her is easy; getting it played is the mission.',
    motivation: 'Keep one station in the city that is not owned by Crown.',
    wound: 'The Current is one ratings quarter away from being sold.',
    voice: 'Cinematic radio voice, then very normal and funny off air.',
    look: { skin: 'espresso', hair: 'locs', hairColor: 'black', outfit: 'studio', accentColor: '#8fb6ff' },
    traits: ['taste-driven', 'funny', 'tired'],
    arc: 'From gatekeeper to champion of the Meridian sound.',
    relationships: [
      { with: 'maya-osei', type: 'ally', note: 'Zara has played every Studio 808 release for eleven years.' },
    ],
  },
  {
    id: 'deuce-hamilton',
    name: 'Deuce Hamilton',
    role: 'A&R · Crown Records',
    age: 33,
    pronouns: 'he/him',
    district: 'crown-heights',
    occupation: 'Artist and repertoire',
    bio:
      'Deuce signs people by making them feel seen, then hands them to legal. He genuinely loves the music, which is what makes him dangerous. He is the friendliest obstacle in the game.',
    motivation: 'Find the next Meridian act before the independents do.',
    wound: 'He signed an artist he loved and watched the label erase them.',
    voice: 'Easy, funny, remembers your name and your last release.',
    look: { skin: 'umber', hair: 'waves', hairColor: 'black', outfit: 'suit', accentColor: '#8fb6ff' },
    traits: ['charming', 'conflicted', 'well-connected'],
    arc: 'From recruiter to defector, if you give him a reason.',
    relationships: [
      { with: 'harlan-voss', type: 'employer', note: 'He owes Voss for the job and knows the price.' },
      { with: 'nia-bellamy', type: 'colleague', note: 'He signed her and has been apologising since.' },
    ],
  },
  {
    id: 'marisol-vega',
    name: 'Marisol Vega',
    role: 'Community hall director · Old Meridian',
    age: 47,
    pronouns: 'she/her',
    district: 'old-meridian',
    occupation: 'Community organiser',
    bio:
      'Marisol runs the hall where half the city’s artists played their first show. She remembers every name and every unpaid favour. She is not impressed by success; she is impressed by showing up.',
    motivation: 'Keep the hall open and free for the next kid who needs a stage.',
    wound: 'The city keeps rezoning her block for “mixed use”.',
    voice: 'Direct, maternal, funny. Ends conversations with a task.',
    look: { skin: 'amber', hair: 'bun', hairColor: 'silver', outfit: 'workwear', accentColor: '#e8c76a' },
    traits: ['grounded', 'watchful', 'generous'],
    arc: 'From home base to the person who hands you the keys.',
    relationships: [
      { with: 'tariq-vaughn', type: 'community', note: 'They run the winter drive together.' },
      { with: 'maya-osei', type: 'friend', note: 'Maya’s first show was on Marisol’s stage.' },
    ],
  },
  {
    id: 'nadine-rowe',
    name: 'Nadine Rowe',
    role: 'Salon owner · Old Meridian',
    age: 51,
    pronouns: 'she/her',
    district: 'old-meridian',
    occupation: 'Hair stylist and salon owner',
    bio:
      'Nadine has cut hair on the same block for twenty-six years and knows every family on it. She kept the salon open through two recessions and one closure notice; the current letter is thicker than the last. She loves you too directly to be gentle about it.',
    motivation: 'Keep the salon and the block around her family.',
    wound: 'She spent twenty years holding a street together while the city called it transitional.',
    voice: 'Blunt, funny, guilt as a love language. Asks a question when she already knows the answer.',
    look: { skin: 'umber', hair: 'bun', hairColor: 'silver', outfit: 'workwear', accentColor: '#e8c76a' },
    traits: ['practical', 'watchful', 'proud'],
    arc: 'From keeping the block to letting her kid fight for it.',
    relationships: [
      { with: 'marisol-vega', type: 'sisters', note: 'Marisol is Nadine’s sister and the player’s aunt; they argue about the hall and the salon at every holiday.' },
      { with: 'tariq-vaughn', type: 'old friend', note: 'He picks up her kid from the airport because she asked, and because he owes her a favour he will not name.' },
      { with: 'imani-rowe', type: 'daughter', note: 'Imani still lives upstairs and still lets Nadine do her hair.' },
    ],
  },
  {
    id: 'imani-rowe',
    name: 'Imani Rowe',
    role: 'Radio intern · 91.7 The Current',
    age: 20,
    pronouns: 'she/her',
    district: 'old-meridian',
    occupation: 'Broadcast intern and aspiring manager',
    bio:
      'Imani runs the late-night phones at The Current and keeps a spreadsheet of every artist she thinks will break. She is funnier and faster than anyone in the room, and terrified of being the one who stayed. She wants to manage you before she has managed anything.',
    motivation: 'Run something real, not someone else’s call sheet.',
    wound: 'She is afraid the city will mistake loyalty for a lack of ambition.',
    voice: 'Fast, funny, terminally online. Says the true thing in the caption, not the conversation.',
    look: { skin: 'mahogany', hair: 'curls', hairColor: 'black', outfit: 'street', accentColor: '#d94f8a' },
    traits: ['sharp', 'restless', 'loyal'],
    arc: 'From intern to partner, if you let her grow up in public.',
    relationships: [
      { with: 'zara-kade', type: 'mentor', note: 'Zara lets her run the phones and corrects her on air.' },
      { with: 'juno-reyes', type: 'friend', note: 'They met in the comments and now plan a show neither of them can afford.' },
    ],
  },
  {
    id: 'dre-whitfield',
    name: 'Dre Whitfield',
    role: 'Cargo loader · Meridian Air Cargo',
    age: 27,
    pronouns: 'he/him',
    district: 'old-meridian',
    occupation: 'Loader, night shift; keyboard player',
    bio:
      'Dre has worked Tariq’s night crew for six years and played keys in every band on the block before that. He has a kid, a mother and a reason to be careful, and he still says yes when you call. He got you the Gate 9 shift because he thought it would be one night.',
    motivation: 'Keep his family secure without giving up the thing he is good at.',
    wound: 'He gave up the band and never told anyone it still hurts.',
    voice: 'Warm, tired, dry. Talks in half-sentences and finishes the thought on the keys.',
    look: { skin: 'espresso', hair: 'fade', hairColor: 'black', outfit: 'workwear', accentColor: '#7cf6c9' },
    traits: ['steady', 'funny', 'conflicted'],
    arc: 'From the friend who stayed to the friend who has to choose.',
    relationships: [
      { with: 'tariq-vaughn', type: 'crew', note: 'Tariq trained him on the dock and still checks his straps.' },
      { with: 'nadine-rowe', type: 'neighbor', note: 'He grew up in and out of Nadine’s kitchen.' },
    ],
  },
  {
    id: 'keon-mercer',
    name: 'Keon Mercer',
    role: 'Artist · Crown showcase host',
    age: 28,
    pronouns: 'he/him',
    district: 'old-meridian',
    occupation: 'Recording artist and showcase host',
    bio:
      'Keon stayed. He built a following on the block, took Crown’s showcase money and has been explaining the compromise ever since. He remembers exactly how you left and has practiced the version where you do not come back.',
    motivation: 'Be respected in Meridian without having to leave it.',
    wound: 'He believes the city only rewards people who abandon it.',
    voice: 'Sharp, performative, wounded. Makes the joke before anyone else can make it about him.',
    look: { skin: 'sand', hair: 'waves', hairColor: 'black', outfit: 'stage', accentColor: '#8f6cff' },
    traits: ['proud', 'funny', 'resentful'],
    arc: 'From the rival who stayed to the mirror who has to choose whether to help.',
    relationships: [
      { with: 'nia-bellamy', type: 'labelmate', note: 'Crown bills them together and they let the city think it is a feud.' },
      { with: 'deuce-hamilton', type: 'A&R', note: 'Deuce signed him to the showcase and has been managing the disappointment since.' },
      { with: 'nadine-rowe', type: 'neighbor', note: 'Nadine still cuts his hair and still asks when he is going to make a real record.' },
    ],
  },
  {
    id: 'rae-sloane',
    name: 'Rae Sloane',
    role: 'Crew captain · The Salt Flats',
    age: 30,
    pronouns: 'she/her',
    district: 'salt-flats',
    occupation: 'Driver and crew captain',
    bio:
      'Rae captains The 9s, a Salt Flats crew that pays its people before it pays for paint. She has lost one brother to a bad run and has not slowed down. She does not care who you are in the city; she cares whether you can hold a line.',
    motivation: 'Win the long straight and keep the crew paid.',
    wound: 'She lost her brother on a run she called.',
    voice: 'Calm, sparse, amused by danger. Says the number before the story.',
    look: { skin: 'amber', hair: 'locs', hairColor: 'black', outfit: 'street', accentColor: '#f0a35e' },
    traits: ['composed', 'fearless', 'fair'],
    arc: 'From outsider to the person who tells you what the Flats actually cost.',
    relationships: [
      { with: 'nia-bellamy', type: 'Flats contact', note: 'Nia vouched for the crew’s first run and Rae has not forgotten it.' },
    ],
  },
  {
    id: 'otis-bram',
    name: 'Otis Bram',
    role: 'Owner · Crown Records',
    age: 44,
    pronouns: 'he/him',
    district: 'crown-heights',
    occupation: 'Record shop owner and listening-room host',
    bio:
      'Otis owns Crown Records, the shop and listening room that share a name with the label. He has broken more records than the station and has no patience for people who talk through a side. He is not Crown’s man; he is the room’s.',
    motivation: 'Keep the listening room a place where a record has to earn the silence.',
    wound: 'He sold the first pressing of the city’s best record to pay rent and has been chasing that room ever since.',
    voice: 'Flat, warm, unhurried. Says “sit down” like a verdict.',
    look: { skin: 'mahogany', hair: 'bald', hairColor: 'black', outfit: 'workwear', accentColor: '#e8c76a' },
    traits: ['exacting', 'independent', 'wry'],
    arc: 'From gatekeeper to the person who tells you whether the work is finished.',
    relationships: [
      { with: 'harlan-voss', type: 'business', note: 'They share a name and a city, not a ledger.' },
      { with: 'maya-osei', type: 'old colleague', note: 'Maya trusts his ears more than the label’s.' },
    ],
  },
  {
    id: 'dee-marchetti',
    name: 'Dee Marchetti',
    role: 'Rehearsal manager · West Depot',
    age: 36,
    pronouns: 'she/her',
    district: 'west-depot',
    occupation: 'Rehearsal manager and load-in boss',
    bio:
      'Dee runs the rooms at West Depot and has loaded in every kind of disaster. She keeps Room One for people who show up early and remember the crew’s names. She has no interest in your release; she is interested in whether the set fits in the freight lift.',
    motivation: 'Keep the depot running and the crews paid on time.',
    wound: 'She built the depot’s reputation and the owner still calls her “the help”.',
    voice: 'Dry, practical, amused. Ends a conversation by handing you a case.',
    look: { skin: 'sand', hair: 'crop', hairColor: 'black', outfit: 'workwear', accentColor: '#8fb6ff' },
    traits: ['organised', 'unsentimental', 'fair'],
    arc: 'From the room to the person who decides which rooms you get.',
    relationships: [
      { with: 'maya-osei', type: 'old colleague', note: 'Maya books Room One and Dee books Maya’s load-in.' },
      { with: 'nia-bellamy', type: 'works with', note: 'Nia rehearses at the depot and Dee has stopped being surprised by the guest list.' },
    ],
  },
  {
    id: 'ivy-sloane',
    name: 'Ivy Sloane',
    role: 'Venue director · THE CROWN',
    age: 31,
    pronouns: 'she/her',
    district: 'crown-heights',
    occupation: 'Venue director and programmer',
    bio:
      'Ivy runs THE CROWN’s main room, the door list and the eleven minutes before a show that decide whether a night works. She learned the job at The Vault, where Rae Sloane taught her that a guest list is a story about who the room is for. Voss pays her; the room answers to her.',
    motivation: 'Make THE CROWN the one room in Meridian where the artist, not the label, sets the temperature.',
    wound: 'She booked the night Nia first played “Second Page” and watched Voss sell the recording before the room had stopped clapping.',
    voice: 'Dry, quick, unsentimental. Gives a time and a name, then expects both to be kept.',
    look: { skin: 'amber', hair: 'bun', hairColor: 'black', outfit: 'stage', accentColor: '#b98a4a' },
    traits: ['exacting', 'unflappable', 'loyal to the room'],
    arc: 'From running Voss’s room to deciding what the room is for.',
    relationships: [
      { with: 'harlan-voss', type: 'employer', note: 'He owns the building. She owns the night, and they both know which one expires.' },
      { with: 'rae-sloane', type: 'sister', note: 'Rae taught her the door. Ivy taught Rae that a room can be bigger than a gate.' },
      { with: 'nia-bellamy', type: 'programmer', note: 'Ivy kept Nia’s name on the Crown board when the label wanted it off.' },
    ],
  },
];

export function characterById(id) {
  return CHARACTERS.find((character) => character.id === id) || null;
}

/** Flattened relationship edges, de-duplicated so the matrix is stable. */
export function relationshipEdges() {
  const seen = new Set();
  const edges = [];
  CHARACTERS.forEach((character) => {
    (character.relationships || []).forEach((relation) => {
      const key = [character.id, relation.with].sort().join('::') + '::' + relation.type;
      if (seen.has(key)) return;
      seen.add(key);
      edges.push({
        id: `rel-${edges.length + 1}`,
        from: character.id,
        to: relation.with,
        type: relation.type,
        note: relation.note,
      });
    });
  });
  return edges;
}

/** Characters that must be referenced by the opening playable content. */
export const OPENING_CAST = ['maya-osei', 'tariq-vaughn', 'marisol-vega', 'zara-kade'];
