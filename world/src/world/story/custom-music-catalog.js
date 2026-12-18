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
    const title = label(row.title ?? row.songTitle);
    const audioPath = normalizeCatalogAudioPath(row.audioPath ?? row.audioFile ?? row.filename ?? row.audioUrl);
    const { videoVenueId = 'vega-casting', stageVenueId = 'neon-room' } = row;
    if (!title || !audioPath || !videoVenues.has(videoVenueId) || !stageVenues.has(stageVenueId)) continue;
    valid.set(id, Object.freeze({ id, title, audioPath, artist: label(row.artist) || 'TGG Catalog',
      videoVenueId, stageVenueId }));
  }
  return Object.freeze([...valid.values()]);
}

export const MAX_CATALOG_TRACKS = 156;
const darkDaysId = ['digital-mindset','got-the-time','hurt-my-soul','what-is-l-u-v','heart-racing-demon-chasing','goals'];

/** Fail closed on generated expansion or unclassified exports. Preserve the raw
 * owner manifests in source, but project only validated rows into the client. */
export function selectPlayableMusicCatalog(rollout, chapter) {
  const all = Array.isArray(rollout) ? rollout : rollout?.tracks;
  const bounded = Array.isArray(all) && all.length <= MAX_CATALOG_TRACKS;
  const authoredRows = Array.isArray(chapter) && chapter.length === darkDaysId.length
    ? chapter.filter((row,i)=>row.trackNumber===i+1 && row.release==='The Dark Days' && row.role==='story-mission')
      .map(row=>({id:darkDaysId[row.trackNumber-1],title:row.title,audioFile:row.assetFilename,artist:'Yung Superstar'})) : [];
  const allowRollouts = bounded && (!Array.isArray(chapter) || all.every(row=>['story-mission','side-gig','radio-rotation'].includes(row.category??row.role)));
  const rollouts = allowRollouts ? validateCustomMusicCatalog(rollout) : [];
  const used = new Set(rollouts.map(row=>row.id));
  return Object.freeze([...rollouts,...validateCustomMusicCatalog(authoredRows).filter(row=>!used.has(row.id))]);
}

export const CUSTOM_MUSIC_TRACKS = validateCustomMusicCatalog(
  typeof __TGG_PLAYABLE_MUSIC__ === 'undefined' ? [] : __TGG_PLAYABLE_MUSIC__,
);
