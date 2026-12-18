/**
 * Persistent asset library backed by IndexedDB. Stores characters, props,
 * clips, films, scans and rendered videos as reusable cross-project assets.
 */
import { app, commit, emit, newId, registerObject, setSelection } from '../core/state.js';
import { view, frameObject, screenshot } from '../core/scene.js';
import { serializeObjectForLibrary, insertSerialized } from '../core/project.js';
import { player, addClip, migrateClip, validateClip } from '../anim/timeline.js';
import { validateRigDescriptor } from '../character/rig.js';
import { ensureFilm } from '../film/storyboard.js';
import { applyMaterialAsset } from '../create/material-assets.js';
import { applyShaderAsset } from '../vfx/shader-graph.js';
import { applyLightRig, effectFromAsset } from '../vfx/effect-assets.js';
import { ASSET_LIBRARY_VERSION, CHARACTER_FORMAT } from '../core/contracts.js';
import { assetPackError, serializeLibraryPack, validateLibraryItem, validateLibraryPack } from './pack.js';
import { verifyIntegrity, withIntegrity } from '../integrations/integrity.js';
import { characterFromDocument } from '../character/asset.js';
import { applyPoseDocument, createPoseDocument } from '../character/pose.js';
import { applyHdriAsset } from '../vfx/hdri.js';
import { recordDiagnostic } from '../core/diagnostics.js';
import { downloadBlob } from '../scan/capture.js';
import { createProvenance, normaliseProvenance } from './provenance.js';
import { duplicateAssetDraft, validateAssetMetadata } from './asset-metadata.js';
import { recordAssetUsage } from './usage.js';

export { assetPackError };

const DB_NAME = 'tggcu-library';
const DB_VERSION = 1;
const STORE = 'assets';
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('kind', 'kind');
        store.createIndex('createdAt', 'createdAt');
        store.createIndex('name', 'name');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Library could not open.'));
  });
  return dbPromise;
}

function tx(mode = 'readonly') {
  return openDb().then((db) => db.transaction(STORE, mode).objectStore(STORE));
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveAsset({ kind, name, payload, thumb, tags = [], provenance }) {
  const store = await tx('readwrite');
  const createdAt = Date.now();
  const asset = {
    id: newId('asset'),
    kind,
    name: name || 'Untitled',
    payload,
    thumb: thumb ?? (await thumbnail()),
    tags,
    provenance:
      normaliseProvenance(provenance) ||
      createProvenance({ source: 'studio', studioVersion: app.version, projectName: app.project?.name, createdAt }),
    createdAt,
    version: ASSET_LIBRARY_VERSION,
  };
  await requestToPromise(store.put(asset));
  emit('library:changed', { asset });
  return asset;
}

export async function listAssets({ kind, query = '' } = {}) {
  const store = await tx();
  const all = await requestToPromise(store.getAll());
  return all
    .filter((a) => (kind ? a.kind === kind : true))
    .filter((a) =>
      query
        ? [a.name, a.kind, a.tags?.join(' '), a.provenance?.source, a.provenance?.projectName]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(query.toLowerCase())
        : true,
    )
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function getAsset(id) {
  const store = await tx();
  return requestToPromise(store.get(id));
}

export async function updateAssetMetadata(id, { name, tags } = {}) {
  const check = validateAssetMetadata({ name, tags });
  if (!check.ok) return check;
  const store = await tx('readwrite');
  const asset = await requestToPromise(store.get(id));
  if (!asset) return { ok: false, message: 'That asset no longer exists.' };
  const updated = { ...asset, name: check.name, tags: check.tags };
  await requestToPromise(store.put(updated));
  emit('library:changed', { asset: updated });
  return { ok: true, message: `Updated “${updated.name}”.`, asset: updated };
}

export async function duplicateAsset(id) {
  const asset = await getAsset(id);
  if (!asset) return { ok: false, message: 'That asset no longer exists.' };
  const items = await listAssets();
  const draft = duplicateAssetDraft(asset, { items });
  const copy = await saveAsset(draft);
  return { ok: true, message: `Duplicated as “${copy.name}”.`, asset: copy };
}

export async function deleteAllAssets({
  confirmBackup,
  exportPack = exportLibraryPack,
  download = downloadBlob,
  clear = clearLibrary,
} = {}) {
  const pack = await exportPack();
  if (!pack.ok) return pack;
  const blob = new Blob([JSON.stringify(pack.pack)], { type: 'application/json' });
  const saved = download(blob, 'tgg-library-before-delete.json');
  if (!saved.ok) return { ok: false, code: 'backup.failed', message: saved.message, count: 0 };
  if (typeof confirmBackup !== 'function') {
    return {
      ok: false,
      code: 'backup.unconfirmed',
      message: 'The library backup was not confirmed; nothing was deleted.',
      count: 0,
    };
  }
  let confirmed = false;
  try {
    confirmed = await confirmBackup({ count: pack.count });
  } catch (err) {
    return {
      ok: false,
      code: 'backup.error',
      message: `The library backup could not be confirmed (${err?.message || err}); nothing was deleted.`,
      count: 0,
    };
  }
  if (!confirmed) {
    return {
      ok: false,
      cancelled: true,
      code: 'backup.cancelled',
      message: 'Library deletion cancelled; the backup was kept.',
      count: 0,
    };
  }
  await clear();
  return { ok: true, count: pack.count };
}

export async function deleteAsset(id) {
  const store = await tx('readwrite');
  await requestToPromise(store.delete(id));
  emit('library:changed', { deleted: id });
}

export async function clearLibrary() {
  const store = await tx('readwrite');
  await requestToPromise(store.clear());
  emit('library:changed', {});
}

export async function thumbnail() {
  try {
    return screenshot({ width: 360, height: 240 });
  } catch (err) {
    console.warn('[TGG] thumbnail failed', err);
    return null;
  }
}

export async function saveSelectionAsAsset(kind = 'object', name) {
  const selected = app.selection[0];
  if (!selected) return { ok: false, message: 'Select something to save.' };
  frameObject(selected);
  const payload = serializeObjectForLibrary(selected);
  const asset = await saveAsset({
    kind,
    name: name || selected.userData?.character?.params?.name || selected.name || 'Asset',
    payload,
    tags: [selected.userData?.prop, selected.userData?.character ? 'character' : null].filter(Boolean),
  });
  return { ok: true, message: `Saved "${asset.name}" to the library.`, asset };
}

export async function saveCharacterAsset(char, name) {
  if (!char) return { ok: false, message: 'No character selected.' };
  const rig = char.getRigDescriptor?.();
  if (rig) {
    const rigCheck = validateRigDescriptor(rig);
    if (!rigCheck.ok) return { ok: false, message: `Character rig is invalid: ${rigCheck.errors[0]}` };
  }
  frameObject(char.group);
  const asset = await saveAsset({
    kind: 'character',
    name: name || char.params.name,
    payload: serializeObjectForLibrary(char.group),
    tags: ['character', char.params.hairStyle],
  });
  return { ok: true, message: `Saved ${asset.name}.`, asset };
}

export async function savePoseAsset(char, name) {
  const built = createPoseDocument(char, { name });
  if (!built.ok) return built;
  frameObject(char.group);
  const asset = await saveAsset({
    kind: 'pose',
    name: built.document.name,
    payload: built.document,
    tags: ['pose', char.params?.name || 'character'],
  });
  return { ok: true, message: `Saved pose “${asset.name}”.`, asset };
}

export async function saveClipAsset(clip = player.clip) {
  if (!clip) return { ok: false, message: 'No active clip.' };
  const check = validateClip(clip);
  if (!check.ok) return { ok: false, message: `Clip is invalid: ${check.errors[0]}` };
  const asset = await saveAsset({
    kind: 'clip',
    name: clip.name,
    payload: JSON.parse(JSON.stringify(clip)),
    tags: [clip.source || 'clip'],
  });
  return { ok: true, message: `Saved clip "${asset.name}".`, asset };
}

export async function saveFilmAsset(film = ensureFilm()) {
  if (!film?.shots?.length) return { ok: false, message: 'The film has no shots.' };
  const asset = await saveAsset({
    kind: 'film',
    name: film.title,
    payload: JSON.parse(JSON.stringify(film)),
    tags: [`${film.shots.length} shots`],
  });
  return { ok: true, message: `Saved film "${asset.name}".`, asset };
}

export async function saveVideoAsset(blob, name = 'Film Render') {
  const asset = await saveAsset({
    kind: 'video',
    name,
    payload: blob,
    thumb: null,
    tags: [blob.type],
  });
  return { ok: true, message: `Saved "${asset.name}" (${(blob.size / 1e6).toFixed(1)} MB).`, asset };
}

function noteAssetUsage(asset, type, id, name) {
  if (!app.project || !asset?.id || !id) return;
  app.project.assetRefs = recordAssetUsage(app.project.assetRefs, asset, { type, id, name });
}

export async function applyAsset(asset) {
  if (!asset) return { ok: false, message: 'Nothing to insert.' };
  if (asset.kind === 'clip') {
    const migrated = migrateClip(asset.payload);
    if (!migrated.ok) return { ok: false, message: `Clip is invalid: ${migrated.message}` };
    const clip = migrated.clip;
    clip.id = newId('clip');
    addClip(clip);
    noteAssetUsage(asset, 'clip', clip.id, clip.name);
    commit('Insert clip asset');
    return { ok: true, message: `Loaded clip "${asset.name}".` };
  }
  if (asset.kind === 'film') {
    app.project.film = JSON.parse(JSON.stringify(asset.payload));
    noteAssetUsage(asset, 'film', 'film', app.project.film.title);
    commit('Insert film asset');
    emit('film:changed', { film: app.project.film });
    return { ok: true, message: `Loaded film "${asset.name}".` };
  }
  if (asset.kind === 'video') {
    const url = URL.createObjectURL(asset.payload);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${asset.name || 'tgg-video'}.webm`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return { ok: true, message: 'Video downloaded.' };
  }
  if (asset.kind === 'material') {
    const root = app.selection[0];
    if (!root) return { ok: false, message: 'Select an object or group, then apply the material asset.' };
    const result = applyMaterialAsset(root, asset.payload);
    if (result.ok) {
      noteAssetUsage(asset, 'object', root.userData?.id, root.name);
      commit('Apply material asset');
    }
    return result;
  }
  if (asset.kind === 'shader') {
    const root = app.selection[0];
    if (!root) return { ok: false, message: 'Select a mesh or group, then apply the shader asset.' };
    const result = applyShaderAsset(root, asset.payload);
    if (result.ok) {
      noteAssetUsage(asset, 'object', root.userData?.id, root.name);
      commit('Apply shader asset');
    }
    return result;
  }
  if (asset.kind === 'effect') {
    const points = effectFromAsset(asset.payload, {
      position: [view.controls.target.x, 0, view.controls.target.z],
    });
    if (!points) return { ok: false, message: 'That effect asset is invalid.' };
    view.world.add(points);
    registerObject(points);
    setSelection([points]);
    noteAssetUsage(asset, 'object', points.userData?.id, points.name);
    commit('Insert effect asset');
    return { ok: true, message: `Inserted effect “${asset.name}”.`, node: points };
  }
  if (asset.kind === 'light-rig') {
    const result = applyLightRig(asset.payload);
    if (result.ok) {
      setSelection(result.lights);
      noteAssetUsage(asset, 'object', result.lights?.[0]?.userData?.id, asset.name);
      commit('Insert light rig');
    }
    return result;
  }
  if (asset.kind === 'hdri') {
    const result = await applyHdriAsset(asset.payload);
    if (result.ok) {
      noteAssetUsage(asset, 'object', 'environment', asset.name);
      commit('Apply HDRI asset');
    }
    return result;
  }
  if (asset.kind === 'pose') {
    const selected = app.selection[0];
    const char = app.characters.get(selected?.userData?.id) || selected?.userData?.characterInstance || null;
    if (!char) return { ok: false, message: 'Select a character, then apply the pose asset.' };
    const result = applyPoseDocument(char, asset.payload);
    if (result.ok) {
      noteAssetUsage(asset, 'object', char.id, char.params?.name);
      commit('Apply pose asset');
    }
    return result;
  }
  if (asset.kind === 'character' && asset.payload?.format === CHARACTER_FORMAT) {
    const built = characterFromDocument(asset.payload);
    if (!built.ok) return { ok: false, message: built.message };
    view.world.add(built.char.group);
    registerObject(built.char.group);
    app.characters.set(built.char.id, built.char);
    setSelection([built.char.group]);
    noteAssetUsage(asset, 'object', built.char.id, built.char.params.name);
    commit('Insert character asset');
    return { ok: true, message: `Inserted “${built.char.params.name}”.`, node: built.char.group };
  }
  const node = insertSerialized(asset.payload);
  if (node) {
    frameObject(node);
    noteAssetUsage(asset, 'object', node.userData?.id, node.name);
  }
  return { ok: true, message: `Inserted "${asset.name}".`, node };
}

export async function libraryCount() {
  try {
    const store = await tx();
    return await requestToPromise(store.count());
  } catch {
    return 0;
  }
}

export async function exportLibraryPack() {
  try {
    const assets = await listAssets();
    const { pack, skipped } = serializeLibraryPack(assets);
    const stamped = await withIntegrity(pack);
    const check = validateLibraryPack(stamped);
    if (!check.ok) {
      recordDiagnostic('integration', 'Library pack export rejected', check.errors[0]);
      return { ok: false, message: check.errors[0], errors: check.errors, count: 0, skipped: skipped.length };
    }
    return {
      ok: true,
      pack: stamped,
      count: pack.assets.length,
      skipped: skipped.length,
      message: `${pack.assets.length} asset${pack.assets.length === 1 ? '' : 's'} ready${
        skipped.length ? `, ${skipped.length} video asset(s) skipped` : ''
      }.`,
    };
  } catch (err) {
    recordDiagnostic('integration', 'Library pack export failed', err);
    return { ok: false, message: `Library export failed: ${err.message}`, count: 0, skipped: 0, errors: [err.message] };
  }
}

export async function exportLibraryJSON() {
  const result = await exportLibraryPack();
  if (!result.ok) return result;
  const blob = new Blob([JSON.stringify(result.pack)], { type: 'application/json' });
  const saved = downloadBlob(blob, 'tgg-library.json');
  return saved.ok ? { ...result, size: blob.size } : saved;
}

/**
 * Import a library pack entry by entry. Invalid entries are reported and
 * skipped instead of aborting the whole pack; the writer is injectable so the
 * transport can be tested without IndexedDB.
 */
export async function importLibraryPack(pack, { save = saveAsset } = {}) {
  const packError = assetPackError(pack);
  if (packError) {
    recordDiagnostic('integration', 'Library pack import rejected', packError);
    return { ok: false, message: packError, imported: 0, skipped: 0, errors: [packError] };
  }
  const integrity = await verifyIntegrity(pack);
  if (!integrity.ok) {
    recordDiagnostic('integration', 'Library pack import failed integrity check', integrity.message);
    return { ok: false, code: integrity.code, message: integrity.message, imported: 0, skipped: 0, errors: [integrity.message] };
  }
  const accepted = [];
  const errors = [];
  pack.assets.forEach((item, index) => {
    const check = validateLibraryItem(item);
    if (check.ok) accepted.push(item);
    else errors.push(`Asset ${index + 1} (${item?.name || 'untitled'}): ${check.errors[0]}`);
  });
  const created = [];
  for (const item of accepted) {
    try {
      const asset = await save({
        kind: item.kind,
        name: item.name,
        payload: item.payload,
        thumb: item.thumb ?? null,
        tags: ['imported', ...(Array.isArray(item.tags) ? item.tags : [])],
      });
      created.push(asset);
    } catch (err) {
      errors.push(`${item.name}: ${err.message || err}`);
    }
  }
  const skipped = pack.assets.length - created.length;
  if (errors.length) recordDiagnostic('integration', 'Library pack import finished with errors', errors[0]);
  emit('library:changed', { imported: created.length });
  return {
    ok: created.length > 0,
    message: created.length
      ? `Imported ${created.length} asset${created.length === 1 ? '' : 's'}${skipped ? `, skipped ${skipped}` : ''}.`
      : `No assets imported. ${errors[0] || 'The pack was empty.'}`,
    imported: created.length,
    skipped,
    errors,
  };
}

export async function importLibraryPackJSON(text) {
  let pack;
  try {
    pack = JSON.parse(text);
  } catch {
    const message = 'That file is not valid JSON.';
    recordDiagnostic('integration', 'Library pack import rejected', message);
    return { ok: false, message, imported: 0, skipped: 0, errors: [message] };
  }
  return importLibraryPack(pack);
}

