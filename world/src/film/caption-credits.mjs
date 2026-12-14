import { filmTimeline } from './timeline.js';

export const MAX_CAPTION_CUES = 200;
export const MAX_CREDIT_ROWS = 100;
const OWN = Object.prototype.hasOwnProperty;
const controls = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u;
const ms = (seconds) => Math.round(seconds * 1000);

function issue(message) { throw new TypeError(message); }
function requiredText(value, limit, label, { multiline = false } = {}) {
  if (typeof value !== 'string') issue(label + ' is required.');
  let normalized = value.replace(/\r\n?/g, '\n').trim();
  if (!normalized || normalized.length > limit || controls.test(normalized)) issue(label + ' must be 1–' + limit + ' characters.');
  if (multiline) {
    const lines = normalized.split('\n').map((line) => line.trim());
    if (lines.length > 2 || lines.some((line) => !line)) issue('Use one or two nonempty caption lines.');
    normalized = lines.join('\n');
  } else if (/[\n\t]/u.test(normalized)) {
    issue(label + ' must be on one line.');
  }
  return normalized;
}

export function captionShotOptions(film) {
  return filmTimeline(film).map(({ shot, start, end }) => ({
    id: shot.id,
    name: shot.name || 'Untitled shot',
    startMs: ms(start),
    endMs: ms(end),
  })).filter((row) => typeof row.id === 'string' && row.id.length > 0 &&
    row.id.length <= 100 && Number.isSafeInteger(row.startMs) && Number.isSafeInteger(row.endMs) && row.endMs > row.startMs);
}

export function resolveCaptionCues(film, cues = film?.captionCues ?? []) {
  if (!Array.isArray(cues) || cues.length > MAX_CAPTION_CUES) issue('The edit supports up to 200 captions.');
  const rows = captionShotOptions(film);
  const byId = new Map(rows.map((row) => [row.id, row]));
  if (byId.size !== rows.length) issue('The edit has duplicate shot IDs.');
  const result = cues.map((cue) => {
    const shot = byId.get(cue?.shotId);
    if (!shot) issue('A caption points to a removed shot. Remove that caption before export.');
    const inMs = cue.inMs;
    const outMs = cue.outMs;
    if (!Number.isSafeInteger(inMs) || !Number.isSafeInteger(outMs) || inMs < 0 || outMs <= inMs ||
        outMs > shot.endMs - shot.startMs) issue('Caption times must be in order and within the selected shot.');
    const text = requiredText(cue.text, 220, 'Caption text', { multiline: true });
    return { shotId: shot.id, shotName: shot.name, inMs, outMs, startMs: shot.startMs + inMs, endMs: shot.startMs + outMs, text };
  }).sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  for (let i = 1; i < result.length; i++) {
    if (result[i - 1].endMs > result[i].startMs) issue('Captions must not overlap.');
  }
  return result;
}

export function addCaptionToFilm(film, input) {
  if (!film || !Array.isArray(film.shots)) issue('Open a film before adding captions.');
  const row = {
    shotId: input?.shotId,
    inMs: ms(input?.inSeconds),
    outMs: ms(input?.outSeconds),
    text: requiredText(input?.text, 220, 'Caption text', { multiline: true }),
  };
  if (typeof input?.inSeconds !== 'number' || typeof input?.outSeconds !== 'number' ||
      !Number.isFinite(input.inSeconds) || !Number.isFinite(input.outSeconds) || input.inSeconds < 0) issue('Enter start and end in seconds.');
  const next = [...(film.captionCues ?? []), row];
  resolveCaptionCues(film, next);
  return next;
}

export function normalizeCredits(credits) {
  if (!Array.isArray(credits) || credits.length > MAX_CREDIT_ROWS) issue('The edit supports up to 100 credit rows.');
  const seen = new Set();
  return credits.map((entry) => {
    if (!entry || typeof entry !== 'object' || !OWN.call(entry, 'role') || !OWN.call(entry, 'name')) issue('Enter a role and name for each credit.');
    const role = requiredText(entry.role, 65, 'Credit role');
    const name = requiredText(entry.name, 90, 'Credit name');
    const key = role.toLowerCase() + '\n' + name.toLowerCase();
    if (seen.has(key)) issue('That credit is already on the list.');
    seen.add(key);
    return { role, name };
  });
}

export function captionTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  const pad = (value, width = 2) => String(value).padStart(width, '0');
  return pad(Math.floor(seconds / 3600)) + ':' + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60) + '.' + pad(milliseconds % 1000, 3);
}

const escapeVtt = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function exportFilmWebVtt(film) {
  const cues = resolveCaptionCues(film);
  return 'WEBVTT\n\n' + cues.map((cue) =>
    captionTime(cue.startMs) + ' --> ' + captionTime(cue.endMs) + '\n' + escapeVtt(cue.text)
  ).join('\n\n') + (cues.length ? '\n' : '');
}

export function exportFilmCredits(film) {
  const title = String(film?.title ?? 'Untitled Film');
  const cleanTitle = title.replace(/[\u0000-\u001F\u007F]/gu, ' ').trim().slice(0, 140) || 'Untitled Film';
  const credits = normalizeCredits(film?.creditRows ?? []);
  return [cleanTitle, '', ...credits.map(({ role, name }) => role + ' — ' + name), ''].join('\n');
}
