/**
 * TGG World — Maya's phone thread.
 *
 * The thread is not a script that fires once. It is read off the save every
 * time it is synced: the freight run opens it, Chapter 7's agreement decides
 * what she calls it, the saved take closes it, and Chapter 8's decision gets
 * the last word. Every message has a stable id, so syncing again — a reload, a
 * replay, a mission finished twice — adds nothing and raises nothing.
 *
 * Nothing here unlocks a mission. The thread reads `progress.missionsCompleted`
 * and the story flags the game already writes; a forged flag only changes which
 * line Maya sends, never what the player can start.
 */
import { readPhone } from './phone.js';
import { FREIGHT_MISSION_ID } from './cargo-freight.js';
import { MAYA_TAKE_MISSION_ID, mayaTermsRecord } from './maya-story.js';
import {
  CHAPTER_EIGHT_ARTIST_MISSION,
  CHAPTER_EIGHT_PRODUCER_MISSION,
  chapterEightDecision,
} from './chapter-eight.js';

export const MAYA_CONTACT_ID = 'maya-osei';

/** 'closed' | 'freight' | 'terms' | 'take' — the furthest thing the save has done. */
export function mayaPhoneStage(save) {
  const done = Array.isArray(save?.progress?.missionsCompleted) ? save.progress.missionsCompleted : [];
  if (done.includes(MAYA_TAKE_MISSION_ID)) return 'take';
  if (done.includes(FREIGHT_MISSION_ID)) return mayaTermsRecord(save) ? 'terms' : 'freight';
  return 'closed';
}

/**
 * Every message Maya has already earned, in story order.
 * `stage` narrows it, which is what a test wants; production syncs the lot.
 */
export function mayaPhoneScript(save) {
  const stage = mayaPhoneStage(save);
  if (stage === 'closed') return [];
  const messages = [
    {
      id: 'maya-phone-crate',
      text: 'Crate is on the floor and the room is still standing. That buys you an answer, not a favour. Come and hear what is missing.',
    },
  ];
  const terms = mayaTermsRecord(save);
  if (!terms) return messages;

  messages.push(
    terms.choiceId === 'terms-artist'
      ? {
          id: 'maya-phone-terms-artist',
          text: 'Artist, then. The master is yours and my name stays off the door. Do not make me regret the tape.',
        }
      : {
          id: 'maya-phone-terms-producer',
          text: 'Producer, then. You run the desk and I keep the room. The credit is mine, the calls are yours. We will see how that wears.',
        },
  );
  if (stage === 'terms') {
    messages.push({
      id: 'maya-phone-desk',
      text: 'The console is warm. Eight bars, and play it for me before you save it.',
    });
    return messages;
  }

  messages.push({
    id: 'maya-phone-take',
    text: 'You kept the take. I have not decided what that means yet. Bring me the next one louder.',
  });

  const artistDecision = chapterEightDecision(save, CHAPTER_EIGHT_ARTIST_MISSION);
  if (artistDecision) messages.push({ id: `maya-phone-${artistDecision.id}`, text: ARTIST_PHONE_LINES[artistDecision.id] });
  const producerDecision = chapterEightDecision(save, CHAPTER_EIGHT_PRODUCER_MISSION);
  if (producerDecision) messages.push({ id: `maya-phone-${producerDecision.id}`, text: PRODUCER_PHONE_LINES[producerDecision.id] });
  return messages;
}

const ARTIST_PHONE_LINES = {
  'artist-bill-support':
    'Zara posted you under Nia again. You took the room over the poster. That is not the wrong answer, and I would have taken it too.',
  'artist-bill-split':
    'Half a bill is still a bill. Nia asked me if you meant it. I told her you did, so you had better mean it.',
  'artist-bill-headline':
    'Your name on the top of the poster and hers underneath. That is a poster that will cost something later, and I will be in the room when it does.',
};

const PRODUCER_PHONE_LINES = {
  'producer-fee': 'The fee cleared. Otis asked who produced the side and nobody could answer him. Sit with that until the next one.',
  'producer-points': 'Two points is a position. The artist’s team already knows it. So do I, and I am not the one paying.',
  'producer-credit-shared':
    'Three names on one line and mine is one of them. You did not have to do that. It will still be on the record when the money is gone.',
};

/**
 * Merge every earned message into the phone, once.
 *
 * A missing or hand-broken phone block is rebuilt rather than thrown away: the
 * thread is recreated, the messages re-added by id, and no other conversation
 * is touched. Returns the same save object when there is nothing new, so the
 * caller can skip a write.
 */
export function syncMayaThread(save, at = Date.now()) {
  if (!save) return save;
  const script = mayaPhoneScript(save);
  if (!script.length) return save;
  const phone = readPhone(save);
  const threads = Array.isArray(phone.threads) ? phone.threads : [];
  const existing = threads.find((thread) => thread.contactId === MAYA_CONTACT_ID) || null;
  const known = new Set((existing?.messages || []).map((message) => message.id).filter(Boolean));
  const added = script.filter((message) => !known.has(message.id));
  const alerts = Array.isArray(phone.alerts) ? [...phone.alerts] : [];
  const alertIds = new Set(alerts.map((alert) => alert.id).filter(Boolean));
  const newAlerts = added
    .map((message, index) => ({ message, index }))
    .filter(({ message }) => !alertIds.has(`maya-note-${message.id}`))
    .map(({ message, index }) => ({
      id: `maya-note-${message.id}`,
      kind: 'message',
      title: 'Maya Osei',
      body: message.text,
      section: 'messages',
      contactId: MAYA_CONTACT_ID,
      at: at + index,
      read: false,
    }));
  if (!added.length) return save;

  const thread = existing
    ? { ...existing, messages: [...(existing.messages || [])] }
    : { id: MAYA_CONTACT_ID, contactId: MAYA_CONTACT_ID, unread: 0, messages: [] };
  added.forEach((message, index) => {
    thread.messages.push({ id: message.id, from: 'them', text: message.text, at: at + index });
  });
  thread.unread = (thread.unread || 0) + added.length;
  const nextThreads = existing
    ? threads.map((entry) => (entry.contactId === MAYA_CONTACT_ID ? thread : entry))
    : [...threads, thread];
  return {
    ...save,
    world: {
      ...(save.world || {}),
      phone: { ...phone, threads: nextThreads, alerts: [...alerts, ...newAlerts].slice(-40) },
    },
    modified: Date.now(),
  };
}

/** Read back the thread the phone would show, for the HUD and for tests. */
export function mayaThread(save) {
  const phone = readPhone(save);
  return phone.threads.find((thread) => thread.contactId === MAYA_CONTACT_ID) || null;
}
