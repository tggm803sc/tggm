/**
 * TGG World — seven career progression loops.
 *
 * Each career owns three playable venue gigs. The venue still pays its normal
 * protected activity reward; this layer records the career-specific result,
 * grants career XP and unlocks, and protects its own bonuses independently.
 *
 * Success/failure is recorded by the venue session:
 * - dialogue gigs succeed when the player completes the choice;
 * - sequencer gigs succeed when the room approves the set;
 * - a closed room, missed choice or unapproved set records a failure without
 *   career rewards. The venue's own payout rules remain untouched.
 */
import { readCareer, rankFor, readFlags } from './careers.js';
import { levelForXp } from './avatar-config.js';
import { isVenueOpen, venueById } from './venues.js';

const gig = (seed) => ({
  careerXp: 35,
  bonusCash: 50,
  reputation: 1,
  unlockAt: 0,
  ...seed,
});

const milestone = (seed) => ({
  rewardCash: 0,
  careerXp: 0,
  reputation: 0,
  ...seed,
});

export const CAREER_LOOPS = {
  artist: {
    intro: 'You write and perform. The city either repeats the hook or it does not.',
    objective: 'Play three rooms, build a set, and leave with a name.',
    success: 'The room stays, the booker calls back, and the next door opens.',
    failure: 'The room empties before the last song. The booker remembers.',
    activities: [
      gig({
        id: 'artist-neon-set',
        venueId: 'neon-room',
        action: 'set',
        title: 'Own the midnight set',
        brief: 'Two originals and one cover at The Neon Room. Nia is on the bill; Zara holds the door.',
        success: 'The room stays past one. Zara puts your name on the next poster.',
        failure: 'The floor clears before the last song. Zara does not meet your eye.',
        careerXp: 45,
        bonusCash: 60,
        reputation: 2,
        unlockAt: 0,
      }),
      gig({
        id: 'artist-current-interview',
        venueId: 'the-current',
        action: 'interview',
        title: 'Take the late-night interview',
        brief: 'Skye goes live in ten. Say something true and short about the record.',
        success: 'The sound bite lands. The station adds the record to rotation.',
        failure: 'You freeze on air. Skye fills the silence and cuts the segment short.',
        careerXp: 35,
        bonusCash: 40,
        reputation: 1,
        unlockAt: 1,
      }),
      gig({
        id: 'artist-crown-session',
        venueId: 'crown-records',
        action: 'session',
        title: 'Cut the listening session',
        brief: 'Otis gives you one side in the listening room. The room decides the B-side.',
        success: 'Two records sold and one argument about the B-side. Otis wants the next side.',
        failure: 'The room talks through the side. Otis files the master and says nothing.',
        careerXp: 50,
        bonusCash: 80,
        reputation: 2,
        unlockAt: 2,
      }),
    ],
    milestones: [
      milestone({ id: 'artist-first-room', at: 1, title: 'First room held', rewardCash: 100, careerXp: 20, reputation: 2, unlock: 'Support slot at The Neon Room; station interview open.' }),
      milestone({ id: 'artist-in-rotation', at: 2, title: 'A name in rotation', rewardCash: 150, careerXp: 30, reputation: 2, unlock: 'Crown listening session open; support pay rises.' }),
      milestone({ id: 'artist-city-name', at: 3, title: 'Meridian hears you', rewardCash: 250, careerXp: 50, reputation: 3, unlock: 'Headliner gate: the city calls you first.' }),
    ],
  },
  producer: {
    intro: 'You make the sound other people live inside. The credit is the career.',
    objective: 'Book a room, finish a side, and put your name on something that sells.',
    success: 'The artist books the next session before the mix settles.',
    failure: 'The session runs out of time and the artist leaves with a rough reference.',
    activities: [
      gig({
        id: 'producer-vault-pitch',
        venueId: 'the-vault',
        action: 'pitch',
        title: 'Pitch the next session',
        brief: 'Rome has an artist with a budget and no producer. Bring a number, not a compliment.',
        success: 'Rome writes the number down and holds the room for Thursday.',
        failure: 'Rome smiles at the pitch and gives the room to somebody with a credit.',
        careerXp: 45,
        bonusCash: 60,
        reputation: 2,
        unlockAt: 0,
      }),
      gig({
        id: 'producer-depot-rehearse',
        venueId: 'west-depot',
        action: 'rehearse',
        title: 'Rehearse the live arrangement',
        brief: 'Dee gives you room one and a crew that has heard every excuse.',
        success: 'The arrangement holds under stage volume. Dee leaves the room standing.',
        failure: 'The bridge falls apart twice. The crew packs up early.',
        careerXp: 40,
        bonusCash: 50,
        reputation: 1,
        unlockAt: 1,
      }),
      gig({
        id: 'producer-crown-side',
        venueId: 'crown-records',
        action: 'session',
        title: 'Master the listening side',
        brief: 'Otis plays your side for the room. You do not get to explain it first.',
        success: 'The room stays quiet for the whole side. Otis orders a second pressing.',
        failure: 'The room talks over the mix. Otis says the low end needs another pass.',
        careerXp: 55,
        bonusCash: 90,
        reputation: 2,
        unlockAt: 2,
      }),
    ],
    milestones: [
      milestone({ id: 'producer-first-credit', at: 1, title: 'First credit', rewardCash: 100, careerXp: 20, reputation: 2, unlock: 'Depot rehearsal slot and crew credit open.' }),
      milestone({ id: 'producer-room-sound', at: 2, title: 'The room sounds like you', rewardCash: 160, careerXp: 30, reputation: 2, unlock: 'Crown mastering session open; session pay rises.' }),
      milestone({ id: 'producer-executive', at: 3, title: 'Executive room', rewardCash: 280, careerXp: 55, reputation: 3, unlock: 'You pick the artists now.' }),
    ],
  },
  dj: {
    intro: 'One room, one hour, no second chance. The crowd tells you the truth.',
    objective: 'Take the late slot, move a full room, and turn one night into a residency.',
    success: 'The room moves and the booker asks for a monthly date.',
    failure: 'The floor thins out and the booker starts watching the clock.',
    activities: [
      gig({
        id: 'dj-vault-slot',
        venueId: 'the-vault',
        action: 'pitch',
        title: 'Take the late slot',
        brief: 'Rome has a gap after the headliner. Convince him you can hold the room.',
        success: 'Rome gives you the late slot and a door split.',
        failure: 'Rome keeps the slot for a name he already trusts.',
        careerXp: 40,
        bonusCash: 55,
        reputation: 2,
        unlockAt: 0,
      }),
      gig({
        id: 'dj-neon-set',
        venueId: 'neon-room',
        action: 'set',
        title: 'Move the midnight room',
        brief: 'Four tracks, no repeats, and a room that came for somebody else.',
        success: 'The room stays for the last track and calls for one more.',
        failure: 'The bar stays busy. The floor does not.',
        careerXp: 50,
        bonusCash: 70,
        reputation: 2,
        unlockAt: 1,
      }),
      gig({
        id: 'dj-current-mix',
        venueId: 'the-current',
        action: 'interview',
        title: 'Cut the station mix',
        brief: 'Skye wants a nine-minute mix and a sentence that explains it.',
        success: 'The mix lands and the station replays it after midnight.',
        failure: 'The segment runs long and the mix gets cut before the drop.',
        careerXp: 45,
        bonusCash: 60,
        reputation: 1,
        unlockAt: 2,
      }),
    ],
    milestones: [
      milestone({ id: 'dj-late-slot', at: 1, title: 'Late slot secured', rewardCash: 90, careerXp: 20, reputation: 2, unlock: 'Neon Room midnight set open; door split unlocked.' }),
      milestone({ id: 'dj-resident', at: 2, title: 'Resident', rewardCash: 150, careerXp: 30, reputation: 2, unlock: 'Station mix open; monthly residency pay rises.' }),
      milestone({ id: 'dj-room-mover', at: 3, title: 'Room mover', rewardCash: 260, careerXp: 50, reputation: 3, unlock: 'The room arrives when you do.' }),
    ],
  },
  actor: {
    intro: 'The city is a set. You work in front of and behind the camera.',
    objective: 'Book the part, sell the film, and find a location worth shooting.',
    success: 'The callback becomes a shoot day and the footage cuts together.',
    failure: 'The read is flat and the location falls through.',
    activities: [
      gig({
        id: 'actor-vega-audition',
        venueId: 'vega-casting',
        action: 'audition',
        title: 'Read for the paid part',
        brief: 'Marisol has pages for a driver who has not slept. Read it flat.',
        success: 'Marisol holds the page and books you for the shoot day.',
        failure: 'Marisol thanks you for coming in and calls the next reader.',
        careerXp: 45,
        bonusCash: 65,
        reputation: 2,
        unlockAt: 0,
      }),
      gig({
        id: 'actor-current-interview',
        venueId: 'the-current',
        action: 'interview',
        title: 'Sell the film on air',
        brief: 'Skye gives you nine minutes to make the project sound like a film, not a favour.',
        success: 'The segment lands and a distributor asks for the trailer.',
        failure: 'You talk around the plot. Skye moves to the weather.',
        careerXp: 40,
        bonusCash: 50,
        reputation: 1,
        unlockAt: 1,
      }),
      gig({
        id: 'actor-harborline-scout',
        venueId: 'harborline',
        action: 'brief',
        title: 'Scout the pier location',
        brief: 'Ade has the pier, the permits and a number. Make the location work on paper.',
        success: 'Ade opens the pier for the shoot and keeps the number intact.',
        failure: 'Ade says the pier is booked and the permits are somebody else’s problem.',
        careerXp: 50,
        bonusCash: 80,
        reputation: 2,
        unlockAt: 2,
      }),
    ],
    milestones: [
      milestone({ id: 'actor-callback', at: 1, title: 'Callback', rewardCash: 100, careerXp: 20, reputation: 2, unlock: 'Station interview open; casting remembers your name.' }),
      milestone({ id: 'actor-principal', at: 2, title: 'Principal role', rewardCash: 160, careerXp: 30, reputation: 2, unlock: 'Harborline location brief open; shoot pay rises.' }),
      milestone({ id: 'actor-lead', at: 3, title: 'Lead', rewardCash: 280, careerXp: 55, reputation: 3, unlock: 'The poster is mostly your face.' }),
    ],
  },
  creator: {
    intro: 'You are the channel, the crew and the distribution. Post before the hour ends.',
    objective: 'Record a segment, film a live set, and pitch the series that ties them together.',
    success: 'The cut posts clean and the audience follows the next one.',
    failure: 'The take is unusable and the window closes.',
    activities: [
      gig({
        id: 'creator-current-segment',
        venueId: 'the-current',
        action: 'interview',
        title: 'Record the segment',
        brief: 'One take, one angle, posted before the hour ends. Skye is live in ten.',
        success: 'The segment posts clean and the station shares it.',
        failure: 'The take runs long and the upload misses the window.',
        careerXp: 40,
        bonusCash: 50,
        reputation: 1,
        unlockAt: 0,
      }),
      gig({
        id: 'creator-neon-film',
        venueId: 'neon-room',
        action: 'set',
        title: 'Film the live set',
        brief: 'The Neon Room will let you shoot if the room looks full on camera.',
        success: 'The set films like a room twice its size. The clip travels.',
        failure: 'The camera catches empty floor and the edit has nowhere to hide.',
        careerXp: 50,
        bonusCash: 70,
        reputation: 2,
        unlockAt: 1,
      }),
      gig({
        id: 'creator-harborline-series',
        venueId: 'harborline',
        action: 'brief',
        title: 'Pitch the doc series',
        brief: 'Ade has the pier and a budget. Give the series a shape and a number.',
        success: 'Ade funds the pilot and keeps your cut.',
        failure: 'Ade calls it a mood board and passes.',
        careerXp: 55,
        bonusCash: 85,
        reputation: 2,
        unlockAt: 2,
      }),
    ],
    milestones: [
      milestone({ id: 'creator-first-post', at: 1, title: 'First post', rewardCash: 80, careerXp: 20, reputation: 1, unlock: 'Neon Room filming access open.' }),
      milestone({ id: 'creator-series', at: 2, title: 'Series order', rewardCash: 150, careerXp: 30, reputation: 2, unlock: 'Harborline doc brief open; brand offers start.' }),
      milestone({ id: 'creator-platform', at: 3, title: 'Platform', rewardCash: 260, careerXp: 50, reputation: 3, unlock: 'Your channel is the distribution.' }),
    ],
  },
  entrepreneur: {
    intro: 'You own the name, the room and the risk. A signature is the only proof.',
    objective: 'Close the room, negotiate the pier, and prove the counter can run without you.',
    success: 'The paper is signed and the room clears a number.',
    failure: 'The other side keeps the upside and you keep the invoice.',
    activities: [
      gig({
        id: 'entrepreneur-vault-deal',
        venueId: 'the-vault',
        action: 'pitch',
        title: 'Close the room deal',
        brief: 'Rome has a number and a room. You have a plan and no leverage yet.',
        success: 'Rome shakes on a cut of the door and a season.',
        failure: 'Rome keeps the room and gives you a guest list slot.',
        careerXp: 50,
        bonusCash: 80,
        reputation: 2,
        unlockAt: 0,
      }),
      gig({
        id: 'entrepreneur-harborline-lease',
        venueId: 'harborline',
        action: 'brief',
        title: 'Negotiate the pier lease',
        brief: 'Ade has the water problem and the address. Make the season work.',
        success: 'Ade signs the season and leaves you the upside.',
        failure: 'Ade takes the season elsewhere and keeps your numbers.',
        careerXp: 55,
        bonusCash: 90,
        reputation: 2,
        unlockAt: 1,
      }),
      gig({
        id: 'entrepreneur-diner-counter',
        venueId: 'meridian-diner',
        action: 'serve',
        title: 'Run the counter test',
        brief: 'Cass lets you run the lunch rush. If the counter clears, the numbers are real.',
        success: 'The counter clears and Cass asks who trained the floor.',
        failure: 'The pass backs up and Cass takes the tickets back.',
        careerXp: 45,
        bonusCash: 60,
        reputation: 1,
        unlockAt: 2,
      }),
    ],
    milestones: [
      milestone({ id: 'entrepreneur-operator', at: 1, title: 'Operator', rewardCash: 120, careerXp: 20, reputation: 2, unlock: 'Harborline lease negotiation open.' }),
      milestone({ id: 'entrepreneur-partner', at: 2, title: 'Partner', rewardCash: 180, careerXp: 30, reputation: 2, unlock: 'Diner counter test open; contracts arrive first.' }),
      milestone({ id: 'entrepreneur-owner', at: 3, title: 'Owner', rewardCash: 320, careerXp: 55, reputation: 3, unlock: 'The room answers to you.' }),
    ],
  },
  promoter: {
    intro: 'You run the door and the night. If the room is empty, that is on you.',
    objective: 'Fill the room, build a crew, and book a late slot that pays.',
    success: 'The room fills, the crew stays, and the next venue calls.',
    failure: 'The list is thin and the room costs more than it makes.',
    activities: [
      gig({
        id: 'promoter-neon-night',
        venueId: 'neon-room',
        action: 'set',
        title: 'Run the door and the night',
        brief: 'Zara gives you the door, the list and one midnight slot.',
        success: 'The room fills and the bar split clears the guarantee.',
        failure: 'The list is thin and the room never gets past half.',
        careerXp: 45,
        bonusCash: 65,
        reputation: 2,
        unlockAt: 0,
      }),
      gig({
        id: 'promoter-depot-loadin',
        venueId: 'west-depot',
        action: 'rehearse',
        title: 'Build the load-in crew',
        brief: 'Dee has a room and a crew. Prove the night can load in without a lost hour.',
        success: 'The crew loads in clean and Dee puts you on the depot list.',
        failure: 'The crew waits on a missing cable and the schedule slips.',
        careerXp: 40,
        bonusCash: 55,
        reputation: 1,
        unlockAt: 1,
      }),
      gig({
        id: 'promoter-vault-late',
        venueId: 'the-vault',
        action: 'pitch',
        title: 'Book the late room',
        brief: 'Rome has a late gap. Bring a door number and a plan for the room.',
        success: 'Rome gives you the late room and a split you can sell.',
        failure: 'Rome keeps the room and tells you to try again next season.',
        careerXp: 55,
        bonusCash: 85,
        reputation: 2,
        unlockAt: 2,
      }),
    ],
    milestones: [
      milestone({ id: 'promoter-night', at: 1, title: 'Night promoter', rewardCash: 100, careerXp: 20, reputation: 2, unlock: 'Depot crew slot open; venues give you a Friday.' }),
      milestone({ id: 'promoter-series', at: 2, title: 'Series promoter', rewardCash: 170, careerXp: 30, reputation: 2, unlock: 'Vault late room open; your night has a name.' }),
      milestone({ id: 'promoter-market', at: 3, title: 'Market maker', rewardCash: 300, careerXp: 55, reputation: 3, unlock: 'You decide what the city hears.' }),
    ],
  },
};

export function careerLoop(careerId) {
  return CAREER_LOOPS[careerId] || null;
}

function completedMap(raw) {
  return raw?.completedGigs && typeof raw.completedGigs === 'object' && !Array.isArray(raw.completedGigs)
    ? { ...raw.completedGigs }
    : {};
}

function dayMap(raw) {
  return raw?.lastGigDay && typeof raw.lastGigDay === 'object' && !Array.isArray(raw.lastGigDay)
    ? { ...raw.lastGigDay }
    : {};
}

function claimedMilestones(raw) {
  return new Set(Array.isArray(raw?.milestones) ? raw.milestones : []);
}

export function careerLoopView(save, { hour, day } = {}) {
  const career = readCareer(save);
  const loop = careerLoop(career.careerId);
  if (!loop) return null;
  const raw = save?.world?.career || {};
  const completed = completedMap(raw);
  const completedCount = loop.activities.filter((entry) => completed[entry.id]).length;
  const claimed = claimedMilestones(raw);
  const flags = readFlags(save);
  const { index, rank, next, percent } = rankFor(career.track, career.xp, flags);
  const today = day ?? save?.world?.day ?? 1;
  const currentHour = hour ?? save?.world?.hour ?? 23;
  const lastDays = dayMap(raw);
  const activities = loop.activities.map((entry) => {
    const venue = venueById(entry.venueId);
    const isCompleted = !!completed[entry.id];
    const unlocked = isCompleted || completedCount >= entry.unlockAt;
    const open = venue ? isVenueOpen(venue, currentHour) : false;
    const workedToday = lastDays[entry.id] === today;
    const available = unlocked && open && !isCompleted && !workedToday;
    return {
      ...entry,
      venue,
      npc: venue?.npc ? { name: venue.npc.name, role: venue.npc.role } : null,
      completed: isCompleted,
      unlocked,
      open,
      workedToday,
      available,
      status: isCompleted ? 'complete' : !unlocked ? 'locked' : !open ? 'closed' : workedToday ? 'done' : 'available',
      reason: isCompleted
        ? 'Career gig complete'
        : !unlocked
          ? `Unlocks after ${entry.unlockAt} career gig${entry.unlockAt === 1 ? '' : 's'}`
          : !open
            ? 'Closed'
            : workedToday
              ? 'Attempted today'
              : '',
    };
  });
  return {
    careerId: career.careerId,
    label: career.label,
    intro: loop.intro,
    objective: loop.objective,
    success: loop.success,
    failure: loop.failure,
    rank,
    rankIndex: index,
    nextRank: next,
    percent,
    completedCount,
    total: loop.activities.length,
    activities,
    milestones: loop.milestones.map((entry) => ({ ...entry, claimed: claimed.has(entry.id), unlocked: completedCount >= entry.at })),
    unlocks: Array.isArray(raw.unlocks) ? raw.unlocks.slice(-8) : [],
    lastOutcome: raw.lastOutcome || null,
    attempts: Number(raw.attempts) || 0,
    failures: Number(raw.failures) || 0,
  };
}

export function careerGigFor(save, { venueId, action } = {}) {
  const career = readCareer(save);
  const loop = careerLoop(career.careerId);
  if (!loop) return null;
  return loop.activities.find((entry) => entry.venueId === venueId && entry.action === action) || null;
}

function withCareer(save, career) {
  return {
    ...save,
    profile: {
      ...save.profile,
      cash: Math.max(0, (save.profile?.cash || 0) + career.cash),
      reputation: Math.max(0, (save.profile?.reputation || 0) + career.reputation),
      xp: Math.max(0, (save.profile?.xp || 0) + career.globalXp),
    },
    progress: {
      ...save.progress,
      level: levelForXp((save.profile?.xp || 0) + career.globalXp).level,
      xp: Math.max(0, (save.profile?.xp || 0) + career.globalXp),
    },
    world: {
      ...(save.world || {}),
      career: career.state,
    },
    modified: career.at,
  };
}

/**
 * Record the career result of a venue activity.
 *
 * Returns null when the active career has no gig for that venue/action, the gig
 * is still locked, or it has already been completed. A failed attempt is still
 * recorded so the player sees the failure and can retry the next day.
 */
export function applyCareerActivity(save, { venueId, action, day, success = true, at = Date.now() } = {}) {
  const career = readCareer(save);
  const loop = careerLoop(career.careerId);
  if (!loop) return null;
  const entry = loop.activities.find((gigEntry) => gigEntry.venueId === venueId && gigEntry.action === action);
  if (!entry) return null;
  const raw = save?.world?.career || {};
  const completed = completedMap(raw);
  if (completed[entry.id]) return null;
  const completedCount = loop.activities.filter((gigEntry) => completed[gigEntry.id]).length;
  if (completedCount < entry.unlockAt) return null;
  const today = day ?? save?.world?.day ?? 1;
  const lastDays = dayMap(raw);
  if (lastDays[entry.id] === today) return null;

  if (!success) {
    const state = {
      ...raw,
      careerId: career.careerId,
      attempts: (Number(raw.attempts) || 0) + 1,
      failures: (Number(raw.failures) || 0) + 1,
      lastGigDay: { ...lastDays, [entry.id]: today },
      lastOutcome: { kind: 'failure', gigId: entry.id, venueId, action, day: today, at, line: entry.failure },
    };
    return {
      ok: true,
      success: false,
      cash: 0,
      reputation: 0,
      careerXp: 0,
      globalXp: 0,
      tierUp: false,
      milestones: [],
      gig: entry,
      line: entry.failure,
      save: withCareer(save, { cash: 0, reputation: 0, globalXp: 0, state, at }),
    };
  }

  const nextCompleted = { ...completed, [entry.id]: { day: today, at } };
  const nextCount = loop.activities.filter((gigEntry) => nextCompleted[gigEntry.id]).length;
  const claimed = claimedMilestones(raw);
  const earnedMilestones = loop.milestones.filter((item) => nextCount >= item.at && !claimed.has(item.id));
  const bonusCash = entry.bonusCash + earnedMilestones.reduce((sum, item) => sum + item.rewardCash, 0);
  const careerXp = entry.careerXp + earnedMilestones.reduce((sum, item) => sum + item.careerXp, 0);
  const reputation = entry.reputation + earnedMilestones.reduce((sum, item) => sum + item.reputation, 0);
  const globalXp = Math.round(careerXp / 2);
  const totalCareerXp = career.xp + careerXp;
  const flags = readFlags(save);
  const before = career.storedRankIndex ?? rankFor(career.track, career.xp, flags).index;
  const after = rankFor(career.track, totalCareerXp, flags);
  const tierUp = after.index > before;
  const history = [
    ...(Array.isArray(raw.history) ? raw.history : []),
    {
      kind: 'career-gig',
      gigId: entry.id,
      venueId,
      action,
      day: today,
      at,
      cash: bonusCash,
      careerXp,
      rank: after.rank?.name || '',
    },
  ].slice(-16);
  const state = {
    ...raw,
    careerId: career.careerId,
    xp: totalCareerXp,
    rankIndex: after.index,
    gigs: (Number(raw.gigs) || 0) + 1,
    attempts: (Number(raw.attempts) || 0) + 1,
    failures: Number(raw.failures) || 0,
    completedGigs: nextCompleted,
    lastGigDay: { ...lastDays, [entry.id]: today },
    milestones: [...claimed, ...earnedMilestones.map((item) => item.id)],
    unlocks: [...(Array.isArray(raw.unlocks) ? raw.unlocks : []), ...earnedMilestones.map((item) => item.unlock)].slice(-12),
    lastOutcome: {
      kind: 'success',
      gigId: entry.id,
      venueId,
      action,
      day: today,
      at,
      line: entry.success,
      careerXp,
      cash: bonusCash,
    },
    history,
  };
  return {
    ok: true,
    success: true,
    cash: bonusCash,
    reputation,
    careerXp,
    globalXp,
    tierUp,
    rank: after.rank?.name || '',
    milestones: earnedMilestones,
    gig: entry,
    line: entry.success,
    save: withCareer(save, { cash: bonusCash, reputation, globalXp, state, at }),
  };
}
