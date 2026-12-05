/**
 * Shared asset catalog for the Creative Universe.
 *
 * The scene/project and the IndexedDB library remain the two sources of truth.
 * This module gives every studio one normalized view of both without copying
 * payloads into a third store.
 */
import { app } from '../core/state.js';
import { view } from '../core/scene.js';
import { listAssets } from './library.js';

export const ASSET_KINDS = {
  character: { label: 'Characters', singular: 'Character', icon: '☺' },
  object: { label: 'Objects', singular: 'Object', icon: '◇' },
  clip: { label: 'Clips', singular: 'Clip', icon: '▶' },
  film: { label: 'Films', singular: 'Film', icon: '▤' },
  video: { label: 'Renders', singular: 'Render', icon: '◉' },
  game: { label: 'Games', singular: 'Game', icon: '⬢' },
  scan: { label: 'Scans', singular: 'Scan', icon: '◎' },
};

export function assetKindMeta(kind) {
  return ASSET_KINDS[kind] || { label: String(kind || 'Asset'), singular: 'Asset', icon: '◇' };
}

function sceneRootKind(node) {
  if (node.userData?.helper) return null;
  if (node.userData?.scan) return 'scan';
  if (node.isPoints) return 'object';
  if (node.isLight) return 'object';
  if (node.isMesh || node.isGroup || node.type === 'Group') return 'object';
  return null;
}

function sceneDetail(node) {
  if (node.isLight) return `${node.type.replace('Light', '')} light`;
  if (node.userData?.scan) {
    const scan = node.userData.scan;
    return `${scan.kind || 'object'} scan · ${scan.views || 0} views${scan.texture?.method ? ` · ${scan.texture.method}` : ''}`;
  }
  if (node.isPoints) return 'VFX particles';
  if (node.userData?.characterInstance) return 'Character instance';
  const type = node.userData?.type || node.userData?.prop;
  if (type) return type;
  return node.isMesh ? 'Mesh' : 'Scene group';
}

/**
 * Snapshot of the live production: characters, scene roots, clips and film.
 * This is synchronous because every studio already has the project in memory.
 */
export function collectProjectAssets() {
  const assets = [];
  const characterIds = new Set();
  const characterGroups = new Set();

  app.characters.forEach((char) => {
    if (!char?.group) return;
    characterIds.add(char.id);
    characterGroups.add(char.group);
    assets.push({
      id: `scene:${char.id}`,
      source: 'scene',
      kind: 'character',
      name: char.params?.name || char.group.name || 'Character',
      detail: `${char.boneList?.length || 0} bones · ${char.params?.hairStyle || 'rigged'}`,
      refId: char.id,
      object: char.group,
      tags: ['character'],
    });
  });

  for (const node of view.world?.children || []) {
    const kind = sceneRootKind(node);
    if (!kind) continue;
    const id = node.userData?.id || node.uuid;
    if (characterGroups.has(node) || characterIds.has(id)) continue;
    assets.push({
      id: `scene:${id}`,
      source: 'scene',
      kind,
      name: node.name || assetKindMeta(kind).singular,
      detail: sceneDetail(node),
      refId: id,
      object: node,
      tags: [node.type],
    });
  }

  (app.project?.clips || []).forEach((clip) => {
    assets.push({
      id: `clip:${clip.id}`,
      source: 'project',
      kind: 'clip',
      name: clip.name || 'Clip',
      detail: `${clip.tracks?.length || 0} tracks · ${Number(clip.duration || 0).toFixed(1)}s`,
      refId: clip.id,
      tags: [clip.source || 'clip'],
    });
  });

  const film = app.project?.film;
  if (film?.shots?.length) {
    const total = film.shots.reduce((sum, shot) => sum + (shot.duration || 0), 0);
    assets.push({
      id: 'film:current',
      source: 'project',
      kind: 'film',
      name: film.title || 'Untitled Film',
      detail: `${film.shots.length} shot${film.shots.length === 1 ? '' : 's'} · ${total.toFixed(1)}s`,
      refId: 'current',
      tags: ['film'],
    });
  }

  return assets;
}

export function summarizeAssets(projectAssets = collectProjectAssets(), libraryAssets = []) {
  const count = (items, kind) => items.filter((item) => item.kind === kind).length;
  const filmShots = app.project?.film?.shots?.length || 0;
  return {
    project: projectAssets.length,
    library: libraryAssets.length,
    total: projectAssets.length + libraryAssets.length,
    objects: count(projectAssets, 'object'),
    scans: count(projectAssets, 'scan') + count(libraryAssets, 'scan'),
    characters: count(projectAssets, 'character'),
    clips: count(projectAssets, 'clip'),
    films: count(projectAssets, 'film'),
    filmShots,
    renders: count(libraryAssets, 'video'),
    games: count(libraryAssets, 'game'),
  };
}

export function normalizeLibraryAsset(asset) {
  if (!asset) return null;
  const meta = assetKindMeta(asset.kind);
  return {
    id: `library:${asset.id}`,
    source: 'library',
    kind: asset.kind || 'object',
    name: asset.name || `Untitled ${meta.singular}`,
    detail: asset.tags?.slice(0, 2).join(' · ') || meta.singular,
    thumb: asset.thumb || null,
    createdAt: asset.createdAt || 0,
    asset,
    tags: asset.tags || [],
  };
}

export function filterAssetEntries(entries, { kind = '', query = '' } = {}) {
  const needle = String(query || '').trim().toLowerCase();
  return entries.filter((entry) => {
    if (kind && entry.kind !== kind) return false;
    if (!needle) return true;
    const haystack = [entry.name, entry.detail, entry.kind, ...(entry.tags || [])]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });
}

/**
 * Merge live project assets with saved library assets. The library is optional:
 * private browsing or a storage failure still returns the project catalog.
 */
export async function loadSharedAssets({
  kind = '',
  query = '',
  includeLibrary = true,
  libraryLoader = listAssets,
} = {}) {
  const allProject = collectProjectAssets();
  const project = filterAssetEntries(allProject, { kind, query });
  let allLibrary = [];
  let library = [];
  let libraryError = null;

  if (includeLibrary) {
    try {
      const stored = await libraryLoader();
      allLibrary = (stored || []).map(normalizeLibraryAsset).filter(Boolean);
      library = filterAssetEntries(allLibrary, { kind, query });
    } catch (err) {
      libraryError = err?.message || String(err);
    }
  }

  return {
    project,
    library,
    items: [...project, ...library],
    allProject,
    allLibrary,
    stats: summarizeAssets(allProject, allLibrary),
    libraryError,
  };
}
