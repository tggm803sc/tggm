import { venueById } from '../../src/world/venues.js';

/** A planning receipt. It is not a booking, powered stage, or playable career save. */
export const SETLIST_FORMAT = 'tgg.production-setlist.v1';
export const SETLIST_STORAGE_KEY = 'tgg-film-music-setlist-v1';
export const MAX_SETLIST_BLOCKS = 32;
export const SETLIST_VENUES = Object.freeze(
  ['west-depot', 'neon-room', 'the-vault', 'the-crown', 'meridian-festival']
    .map((id) => {
      const { name, schedule } = venueById(id);
      return Object.freeze({ id, name, hours: schedule ? Object.freeze({ ...schedule }) : null });
    })
);
export const BLOCK_TYPES = Object.freeze([
  { id: 'track', label: 'Song' }, { id: 'changeover', label: 'Stage transition' }, { id: 'encore', label: 'Encore' },
]);

function field(value, limit, label, optional = false) {
  const text = typeof value === 'string' ? value.trim() : '';
  if ((!optional && !text) || text.length > limit || /[\x00-\x1f\x7f]/.test(text)) throw new Error('Enter a valid ' + label + '.');
  return text;
}
function integer(value, min, max, label) {
  const n = value === '' || value == null ? NaN : Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(label + ' must be a whole number from ' + min + ' to ' + max + '.');
  return n;
}
function duration(value) {
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(String(value));
  if (!match) throw new Error('Use M:SS for duration, for example 3:40.');
  return integer(Number(match[1]) * 60 + Number(match[2]), 1, 1200, 'Duration in seconds');
}
function time(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value));
  if (!match) throw new Error('Use a valid 24-hour show start (HH:MM).');
  return Number(match[1]) * 3600 + Number(match[2]) * 60;
}
export function displayRuntime(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
export function displayClock(seconds) {
  const days = Math.floor(seconds / 86400);
  const hour = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return String(hour).padStart(2, '0') + ':' + String(minutes).padStart(2, '0')
    + ':' + String(seconds % 60).padStart(2, '0') + (days ? ' (+' + days + ' day)' : '');
}
export function setMetadata(data) {
  const venue = SETLIST_VENUES.find(({ id }) => id === data.venue);
  if (!venue) throw new Error('Choose a current TGG rehearsal room or stage.');
  const start = typeof data.start === 'string' ? data.start.trim() : '';
  return {
    title: field(data.title, 100, 'show title'), artist: field(data.artist, 80, 'artist', true),
    venue: venue.id, start, startSeconds: time(start), slotSeconds: integer(data.slot, 1, 240, 'Slot in minutes') * 60,
  };
}
export function makeSetlistBlock(data) {
  if (!BLOCK_TYPES.some((type) => type.id === data.type)) throw new Error('Choose a valid block type.');
  return {
    title: field(data.title, 100, 'block name'), type: data.type, durationSeconds: duration(data.duration),
    cue: field(data.cue, 180, 'crew cue', true),
  };
}
export function shiftSetlistBlock(blocks, index, direction) {
  const copy = [...blocks];
  if (!Number.isInteger(index) || index < 0 || index >= copy.length || ![-1, 1].includes(direction)) return copy;
  const next = index + direction;
  if (next < 0 || next >= copy.length) return copy;
  [copy[index], copy[next]] = [copy[next], copy[index]];
  return copy;
}
export function restoreSetlist(raw) {
  try {
    const doc = JSON.parse(raw);
    if (!doc || doc.format !== SETLIST_FORMAT || !Array.isArray(doc.blocks) || doc.blocks.length > MAX_SETLIST_BLOCKS) return null;
    const show = setMetadata({ ...doc.show, slot: doc.show.slotSeconds / 60 });
    const blocks = doc.blocks.map((block) => makeSetlistBlock({
      ...block, duration: displayRuntime(integer(block.durationSeconds, 1, 1200, 'Duration')),
    }));
    return { show, blocks };
  } catch { return null; }
}
function openDuring(venue, start, end) {
  const { open, close } = venue.hours || {};
  if (!Number.isFinite(open) || !Number.isFinite(close) || open === close) return null;
  const opensAt = open * 3600;
  const closesAt = (close <= open ? close + 24 : close) * 3600;
  for (const dayOffset of [-86400, 0, 86400]) {
    if (start >= opensAt + dayOffset && end <= closesAt + dayOffset) return true;
  }
  return false;
}
export function buildSetlistReceipt({ show, blocks }) {
  if (!show) throw new Error('Set the show and its slot first.');
  const venue = SETLIST_VENUES.find(({ id }) => id === show.venue);
  if (!venue || blocks.length > MAX_SETLIST_BLOCKS) throw new Error('Unknown venue or setlist capacity exceeded.');
  let offset = 0;
  const timeline = blocks.map((block, index) => {
    const startOffsetSeconds = offset;
    offset += block.durationSeconds;
    return {
      ...block, order: index + 1, startOffsetSeconds, endOffsetSeconds: offset,
      clock: displayClock(show.startSeconds + startOffsetSeconds),
    };
  });
  const scheduleFits = openDuring(venue, show.startSeconds, show.startSeconds + offset);
  return {
    format: SETLIST_FORMAT, show: { ...show, venueName: venue.name }, blocks: timeline, totalSeconds: offset,
    finish: displayClock(show.startSeconds + offset), slotRemainingSeconds: show.slotSeconds - offset,
    fitsVenueHours: scheduleFits,
    disclaimer: 'Production planning only. Does not book a show, validate a song release, or control the in-game performance.',
  };
}
