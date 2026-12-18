/**
 * TGG World — the desk's session book.
 *
 * A bounced mix is a record; the desk state behind it is a session. This module
 * keeps the last few sessions a player named — title, tempo, tuning, chain and
 * notes — so the console can be reopened onto the same desk instead of a blank
 * one. It never stores audio: the signed WAV is downloaded by the player, and a
 * save is not the place for megabytes of samples.
 *
 * Everything here is pure and Node-safe: the session writes the returned save.
 */
import { readProducer, writeProducer } from './life/producer.js';
import { claimConsoleMoodletBonus } from './life/moodlets.js';
import { consumeCrewDuo } from './crew-chemistry.js';
import { tuningById } from './studio-console.js';

export const SESSION_LIMIT = 8;

function normalizeSession(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  const bpm = Math.max(40, Math.min(220, Math.round(Number(raw.bpm) || 92)));
  return {
    id: String(raw.id),
    title: String(raw.title || 'Studio 808 — Session').slice(0, 48),
    bpm,
    tuning: tuningById(raw.tuning).id,
    notes: Array.isArray(raw.notes) ? raw.notes.filter((line) => typeof line === 'string').slice(0, 6) : [],
    chain: raw.chain && typeof raw.chain === 'object' ? { ...raw.chain } : null,
    recorded: !!raw.recorded,
    durationSeconds: Math.max(0, Math.round((Number(raw.durationSeconds) || 0) * 10) / 10),
    createdAt: Number(raw.createdAt) || 0,
  };
}

/** Every saved session, newest first. Read-only. */
export function readStudioSessions(save) {
  const raw = save?.world?.studio?.sessions;
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeSession)
    .filter(Boolean)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, SESSION_LIMIT);
}

/**
 * Keep one session. The id is the key, so saving the same session twice replaces
 * it instead of filling the book with copies. The newest session wins the shelf
 * when the limit is reached.
 */
export function saveStudioSession(save, record, { at = Date.now(), day } = {}) {
  const session = normalizeSession(record);
  if (!save) return { ok: false, reason: 'No save to write to.' };
  if (!session) return { ok: false, reason: 'That is not a session.' };
  const previous = readStudioSessions(save);
  const sessions = [session, ...previous.filter((entry) => entry.id !== session.id)].slice(0, SESSION_LIMIT);
  const next = {
    ...save,
    world: { ...(save.world || {}), studio: { ...(save.world?.studio || {}), sessions } },
    modified: at,
  };
  const reward = session.recorded && session.durationSeconds > 0
    ? claimConsoleMoodletBonus(next, { at }) : { save: next, xp: 0 };
  const duo = consumeCrewDuo(reward.save,{...session,takeCapturedAt:record.takeCapturedAt},{day,previous});
  const xp = reward.xp + duo.xp;
  return {
    ok:true,session,sessions,moodletXp:reward.xp,duoXp:duo.xp,
    save:xp ? writeProducer(duo.save,{xp:readProducer(duo.save).xp+xp},duo.xp?'studio-duo-bonus':'studio-moodlet-bonus') : duo.save,
  };
}

/** The desk state to reopen: the newest session, or null for a blank desk. */
export function latestStudioSession(save) {
  return readStudioSessions(save)[0] || null;
}