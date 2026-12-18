/** Only packaged, same-origin catalog audio is addressable. No fetch on load. */
export function normalizeCatalogAudioPath(value) {
  if (typeof value !== 'string' || value.length > 600) return null;
  const path = value.replace(/^(?:\.\/)?audio\/tgg-catalog\//, '');
  let name;
  try { name = decodeURIComponent(path); } catch { return null; }
  if (!name || name.length > 200 || name.trim() !== name || name.startsWith('.') ||
    /[\/\\%?#:\u0000-\u001f\u007f]/.test(name) || !/\.(?:mp3|m4a|aac|ogg|opus|wav|flac|webm)$/i.test(name)) return null;
  try { return './audio/tgg-catalog/' + encodeURIComponent(name); } catch { return null; }
}

const trackId = /^[a-z0-9][a-z0-9-]{0,63}$/;
const reserved = new Set(['constructor', 'prototype']);
const videoVenues = new Set(['vega-casting', 'harborline']);
const stageVenues = new Set(['neon-room', 'meridian-festival']);
const label = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 100) : '';

/** Paths/title are metadata: never interpret filenames as lyrics or mission instructions. */
export function validateCustomMusicCatalog(raw) {
  const rows = Array.isArray(raw) ? raw : raw?.tracks;
  if (!Array.isArray(rows)) return Object.freeze([]);
  const valid = new Map();
  const seen = new Set();
  for (const row of rows) {
    const id = row?.id;
    if (typeof id !== 'string' || !trackId.test(id) || reserved.has(id)) continue;
    if (seen.has(id)) { valid.delete(id); continue; }
    seen.add(id);
    const title = label(row.title);
    const audioPath = normalizeCatalogAudioPath(row.audioPath ?? row.audioFile ?? row.filename);
    const { videoVenueId = 'vega-casting', stageVenueId = 'neon-room' } = row;
    if (!title || !audioPath || !videoVenues.has(videoVenueId) || !stageVenues.has(stageVenueId)) continue;
    valid.set(id, Object.freeze({ id, title, audioPath, artist: label(row.artist) || 'TGG Catalog',
      videoVenueId, stageVenueId }));
  }
  return Object.freeze([...valid.values()]);
}

function shippedCatalog() {
  // Exact-file glob, not a mandatory import: legacy/private builds still work.
  // Vite statically expands this; Node tools/tests can import the validator too.
  if (typeof import.meta.glob !== 'function' && !import.meta.env) return [];
  const modules = import.meta.glob('./custom-music-missions.json', { eager: true, import: 'default' });
  return modules['./custom-music-missions.json'];
}

export const CUSTOM_MUSIC_TRACKS = validateCustomMusicCatalog(shippedCatalog());
