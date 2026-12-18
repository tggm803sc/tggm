/**
 * Portable film export manifest (W3-48). It describes the edit without baking
 * media, so an external renderer can relink clips, cameras and assets.
 */
import { filmTimeline } from './timeline.js';

export const FILM_MANIFEST_FORMAT = 'tgg-film-manifest';
export const FILM_MANIFEST_VERSION = 1;

export function buildFilmManifest(film, { projectName = 'Untitled Universe', clips = [], cameras = [] } = {}) {
  const rows = filmTimeline(film);
  const shots = rows.map(({ shot, index, start, duration, end }) => ({
    index,
    id: shot.id,
    name: shot.name,
    scene: shot.scene || '',
    start: Math.round(start * 1000) / 1000,
    duration: Math.round(duration * 1000) / 1000,
    end: Math.round(end * 1000) / 1000,
    transition: shot.transition || 'cut',
    action: shot.action || '',
    clipId: shot.clipId || null,
    clipName: clips.find((clip) => clip.id === shot.clipId)?.name || null,
    subjectId: shot.subjectId || null,
    prompt: shot.prompt || '',
    camera: shot.camera || null,
    versions: (shot.versions || []).map((version) => ({ id: version.id, name: version.name, at: version.at })),
  }));
  return {
    format: FILM_MANIFEST_FORMAT,
    version: FILM_MANIFEST_VERSION,
    title: film?.title || 'Untitled Film',
    logline: film?.logline || '',
    projectName,
    fps: film?.fps || 30,
    aspect: film?.aspect || '16:9',
    duration: rows.at(-1)?.end || 0,
    shotCount: shots.length,
    cameras: cameras.map((camera) => ({ id: camera.id, name: camera.name, type: camera.type })),
    shots,
    createdAt: Date.now(),
  };
}

export function validateFilmManifest(manifest) {
  if (!manifest || manifest.format !== FILM_MANIFEST_FORMAT) return { ok: false, message: 'This is not a TGG film manifest.' };
  if (manifest.version !== FILM_MANIFEST_VERSION) return { ok: false, message: `Unsupported film manifest version ${manifest.version}.` };
  if (!Array.isArray(manifest.shots)) return { ok: false, message: 'The manifest has no shot list.' };
  const bad = manifest.shots.find((shot) => !shot?.id || !Number.isFinite(shot.start) || !Number.isFinite(shot.duration));
  if (bad) return { ok: false, message: `Shot ${bad.id || '?'} has an invalid time range.` };
  return { ok: true, message: `${manifest.shots.length} shots · ${Number(manifest.duration).toFixed(1)}s.` };
}
