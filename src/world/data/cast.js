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
