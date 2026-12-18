/**
 * TGG World — the chapter room beats, in one place.
 *
 * Chapters 8 and 9 both run on the same two rooms: the Neon Room's stage ring
 * and Studio 808's console. This module owns the map from a mission beat to the
 * room handler that plays it. The session reads these tables for the prompts it
 * shows; `chapterRoomHandler` is the one resolver a test can walk every beat
 * through, so a beat with no room fails loudly instead of stalling in play.
 *
 * A beat with no entry is a mission that stands still with the player inside it,
 * which is exactly the failure this table exists to make impossible: the handler
 * is data here, not a name scattered through a thousand-line session file.
 */
import {
  artistBillScript,
  artistPosterScript,
  producerBriefScript,
  producerCreditScript,
  producerVerdictScript,
} from './chapter-eight.js';
import {
  artistDoorScript,
  artistOfferScript,
  producerCallScript,
  producerHouseBriefScript,
  producerOfferScript,
} from './chapter-nine.js';

/** A conversation at the room's host: a script and the prompt that opens it. */
export const CHAPTER_TALK_STEPS = {
  'm8-read-the-bill': { script: artistBillScript, prompt: 'Press E to hear the bill' },
  'm8-answer-the-room': { script: artistPosterScript, prompt: 'Press E to answer for the poster' },
  'm8-otis-listens': { script: producerVerdictScript, prompt: 'Press E to hear what Otis said' },
  'm8-sign-the-line': { script: producerCreditScript, prompt: 'Press E to sign the producer line' },
  'm9-read-the-offer': { script: artistOfferScript, prompt: 'Press E to read the festival offer' },
  'm9-sign-the-door': { script: artistDoorScript, prompt: 'Press E to choose the poster' },
  'm9-hear-crown': { script: producerCallScript, prompt: 'Press E to take Voss’s call' },
  'm9-take-the-desk': { script: producerOfferScript, prompt: 'Press E to answer the offer' },
};

/** A take at the console: a one-time brief, then the sequencer. */
export const CHAPTER_STUDIO_BRIEFS = {
  'm8-cut-the-side': {
    script: producerBriefScript,
    prompt: 'Press E to cut the side',
    idle: 'The console is where the side gets cut',
  },
  'm9-cut-the-house': {
    script: producerHouseBriefScript,
    prompt: 'Press E to cut the house record',
    idle: 'The console is where the house record gets cut',
  },
};

/** A set at the stage ring: the room's own sequencer, then the door. */
export const CHAPTER_PERFORM_STEPS = {
  'm8-hold-the-room': { prompt: 'Press E to play the midnight set', idle: 'The stage ring is where the set runs' },
  'm9-hold-the-headline': { prompt: 'Press E to play the headline set', idle: 'The stage ring is where the headline set runs' },
};

/** Beat kinds as missions write them (`implementation.beats`). */
export const CHAPTER_ROOM_HANDLERS = {
  talk: CHAPTER_TALK_STEPS,
  console: CHAPTER_STUDIO_BRIEFS,
  perform: CHAPTER_PERFORM_STEPS,
};

/**
 * Resolve one mission beat to its handler, or null when the room has none.
 * `beat` is the `'kind:objective'` string the mission data carries.
 */
export function chapterRoomHandler(beat) {
  if (typeof beat !== 'string' || !beat.includes(':')) return null;
  const [kind, objectiveId] = beat.split(':');
  const table = CHAPTER_ROOM_HANDLERS[kind];
  if (!table || !objectiveId) return null;
  const entry = table[objectiveId];
  if (!entry) return null;
  // A script beat must carry a callable; a missing export is the same silent
  // stall as a missing entry, one level down.
  if (kind !== 'perform' && typeof entry.script !== 'function') return null;
  return { kind, objectiveId, ...entry };
}
