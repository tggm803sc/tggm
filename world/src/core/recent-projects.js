/**
 * Recent-project index (W1-03).
 *
 * A bounded, name-keyed list of projects saved on this device. It is only an
 * index: the project documents stay in the autosave slot, so a corrupt or
 * missing index never affects loading a project.
 */
import { storage as defaultStorage } from './storage.js';

export const RECENT_PROJECTS_KEY = 'tggcu:recent-projects:v1';
export const RECENT_PROJECTS_LIMIT = 8;

function cleanEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const name = String(entry.name || '').replace(/\s+/g, ' ').trim().slice(0, 64);
  if (!name) return null;
  return {
    name,
    at: Number.isFinite(Number(entry.at)) ? Number(entry.at) : Date.now(),
    mode: entry.mode === 'import' ? 'import' : 'save',
    objects: Math.max(0, Math.round(Number(entry.objects) || 0)),
  };
}

export function loadRecentProjects(store = defaultStorage) {
  const raw = store.readJSON(RECENT_PROJECTS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .map(cleanEntry)
    .filter(Boolean)
    .slice(0, RECENT_PROJECTS_LIMIT);
}

export function recordRecentProject(entry, store = defaultStorage) {
  const clean = cleanEntry(entry);
  if (!clean) return { ok: false, message: 'A recent project needs a name.' };
  const rest = loadRecentProjects(store).filter(
    (existing) => existing.name.toLocaleLowerCase() !== clean.name.toLocaleLowerCase(),
  );
  const list = [clean, ...rest].slice(0, RECENT_PROJECTS_LIMIT);
  if (!store.writeJSON(RECENT_PROJECTS_KEY, list)) {
    return { ok: false, message: 'The recent-project index could not be saved.' };
  }
  return { ok: true, list };
}

export function clearRecentProjects(store = defaultStorage) {
  return store.writeJSON(RECENT_PROJECTS_KEY, []);
}
