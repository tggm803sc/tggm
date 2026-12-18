/**
 * Create or restore the official TGG World project.
 *
 * The first run generates the sixteen founding deliverables once and records
 * their approval gates against the signed-off production brief. Later runs
 * load the saved production, so the dashboard reflects real state rather than
 * regenerating a fantasy of it.
 */
import { createWorldProject, loadWorldProject, saveWorldProject, validateWorldProject, WORLD_PROJECT_KEY } from './schema.js';
import { seedFoundingPass } from './director.js';

export function bootstrapWorldProject({ storage, now = Date.now(), forceNew = false } = {}) {
  if (!forceNew) {
    const loaded = loadWorldProject(storage);
    if (loaded.ok) {
      return { ok: true, project: loaded.project, restored: true, message: 'TGG World production restored.' };
    }
  }
  const project = createWorldProject({ now });
  const seeded = seedFoundingPass(project, { now });
  const check = validateWorldProject(project);
  if (!check.ok) return { ok: false, project, message: check.errors.join(' ') };
  const saved = saveWorldProject(project, storage);
  return {
    ok: seeded.ok && saved.ok,
    project,
    restored: false,
    seeded,
    message: seeded.ok ? 'TGG World created with all sixteen founding deliverables.' : seeded.message,
  };
}

export function resetWorldProduction({ storage, now = Date.now() } = {}) {
  try {
    (storage || globalThis.localStorage)?.removeItem(WORLD_PROJECT_KEY);
  } catch {
    // blocked storage still allows an in-memory rebuild
  }
  return bootstrapWorldProject({ storage, now, forceNew: true });
}
