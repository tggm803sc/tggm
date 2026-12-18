/**
 * TGG Avatar Studio — the local identity library.
 *
 * A character is a name plus the same parameter object the world already
 * renders. Nothing here is a baked mesh, so a library record keeps working when
 * the body changes: the appearance contract is `avatar-config.js`, and this
 * module only stores, versions and moves records around.
 *
 * Storage is the browser's own (localStorage), never a service. There is no
 * network call in this file and no API key to configure. Records that fail
 * validation are refused on import rather than silently rendered as somebody
 * else.
 */
import {
  applyAvatarToSave,
  defaultAvatarConfig,
  resolveFaceExpression,
  resolveFaceRig,
  validateAvatarConfig,
} from '../avatar-config.js';

export const STUDIO_LIBRARY_KEY = 'tgg.avatar-studio.library.v1';
export const LIBRARY_VERSION = 1;
export const MAX_CHARACTERS = 120;
export const MAX_VERSIONS = 8;
export const CHARACTER_FORMAT = 'tgg-avatar-character';
export const LIBRARY_FORMAT = 'tgg-avatar-library';

const clone = (value) => (value == null ? value : JSON.parse(JSON.stringify(value)));
const stamp = (now) => (Number.isFinite(Number(now)) ? Number(now) : Date.now());

function makeId(prefix = 'char', now = Date.now()) {
  const time = Math.max(0, Math.floor(stamp(now))).toString(36);
  const noise = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${time}-${noise}`;
}

/** A localStorage-shaped object for tests and for privacy modes without storage. */
export function createMemoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    get size() {
      return map.size;
    },
  };
}

/**
 * The real store when the browser allows it. Private modes can throw on the
 * first write, so a failed probe falls back to memory instead of breaking the
 * studio — the session still works, it just does not survive a reload.
 */
export function browserStorage() {
  try {
    if (typeof localStorage === 'undefined') return createMemoryStorage();
    const probe = '__tgg_studio_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return createMemoryStorage();
  }
}

function cleanTags(tags) {
  if (!Array.isArray(tags)) return [];
  return [...new Set(tags.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean))].slice(0, 12);
}

function cleanName(name, fallback = 'New Character') {
  const value = String(name ?? '').trim().replace(/\s+/g, ' ');
  if (!value) return fallback;
  return value.slice(0, 24);
}

/**
 * Merge a partial or legacy avatar into the current defaults. This is the
 * migration rule: a save written before Studio 2026 gains the new fields with
 * their defaults and keeps every choice it already made.
 */
export function normalizeAvatar(avatar = {}, name) {
  const seed = avatar && typeof avatar === 'object' ? avatar : {};
  const next = {
    ...defaultAvatarConfig(),
    ...clone(seed),
    faceRig: { ...resolveFaceRig(seed) },
    faceExpression: resolveFaceExpression(seed),
  };
  if (name != null) next.name = cleanName(name, next.name || 'Newcomer');
  next.name = cleanName(next.name, 'Newcomer');
  return next;
}

/** Build a library record from an avatar. Throws only on invalid avatar data. */
export function characterFromAvatar(avatar, { name, tags = [], id, now = Date.now() } = {}) {
  const normalized = normalizeAvatar(avatar, name);
  const check = validateAvatarConfig(normalized);
  if (!check.ok) {
    const error = new Error(check.errors[0] || 'That appearance is not valid.');
    error.errors = check.errors;
    throw error;
  }
  const at = stamp(now);
  return {
    id: id || makeId('char', at),
    name: cleanName(name ?? normalized.name),
    tags: cleanTags(tags),
    avatar: normalized,
    createdAt: at,
    updatedAt: at,
    versions: [{ at, avatar: clone(normalized) }],
  };
}

/** Coerce one stored record, returning null when it cannot render. */
export function normalizeCharacter(raw) {
  if (!raw || typeof raw !== 'object') return null;
  try {
    const avatar = normalizeAvatar(raw.avatar, raw.name);
    if (!validateAvatarConfig(avatar).ok) return null;
    const versions = (Array.isArray(raw.versions) ? raw.versions : [])
      .filter((entry) => entry && entry.avatar)
      .slice(-MAX_VERSIONS)
      .map((entry) => ({ at: stamp(entry.at), avatar: normalizeAvatar(entry.avatar) }));
    return {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : makeId('char'),
      name: cleanName(raw.name ?? avatar.name),
      tags: cleanTags(raw.tags),
      avatar,
      createdAt: stamp(raw.createdAt),
      updatedAt: stamp(raw.updatedAt ?? raw.createdAt),
      versions: versions.length ? versions : [{ at: stamp(raw.updatedAt), avatar: clone(avatar) }],
    };
  } catch {
    return null;
  }
}

export function emptyLibrary(now = Date.now()) {
  return { version: LIBRARY_VERSION, activeId: null, characters: [], updatedAt: stamp(now) };
}

/** Read any stored shape: current, an old bare array, or a partial object. */
export function normalizeLibrary(raw, now = Date.now()) {
  if (!raw) return emptyLibrary(now);
  let source = raw;
  if (typeof raw === 'string') {
    try {
      source = JSON.parse(raw);
    } catch {
      return emptyLibrary(now);
    }
  }
  if (Array.isArray(source)) source = { characters: source };
  if (!source || typeof source !== 'object') return emptyLibrary(now);
  const characters = (Array.isArray(source.characters) ? source.characters : [])
    .map(normalizeCharacter)
    .filter(Boolean)
    .slice(0, MAX_CHARACTERS);
  const activeId = characters.some((entry) => entry.id === source.activeId)
    ? source.activeId
    : characters[0]?.id || null;
  return { version: LIBRARY_VERSION, activeId, characters, updatedAt: stamp(source.updatedAt ?? now) };
}

export function loadLibrary(storage, now = Date.now()) {
  if (!storage) return emptyLibrary(now);
  try {
    const text = storage.getItem(STUDIO_LIBRARY_KEY);
    if (!text) return emptyLibrary(now);
    return normalizeLibrary(JSON.parse(text), now);
  } catch {
    return emptyLibrary(now);
  }
}

/** Persist and return the exact object that was written. */
export function saveLibrary(storage, library, now = Date.now()) {
  const next = normalizeLibrary(library, now);
  next.updatedAt = stamp(now);
  if (storage) {
    try {
      storage.setItem(STUDIO_LIBRARY_KEY, JSON.stringify(next));
    } catch (error) {
      // A full quota must not lose the in-memory library; report it to the UI.
      return { ok: false, library: next, error: 'Local storage is full. Export a character to keep it.' };
    }
  }
  return { ok: true, library: next };
}

function withCharacter(library, character) {
  const characters = library.characters.some((entry) => entry.id === character.id)
    ? library.characters.map((entry) => (entry.id === character.id ? character : entry))
    : [...library.characters, character].slice(0, MAX_CHARACTERS);
  return { ...library, characters, activeId: character.id };
}

export function addCharacter(library, avatar, { name, tags, now = Date.now() } = {}) {
  if (library.characters.length >= MAX_CHARACTERS) {
    return { ok: false, errors: [`The library holds ${MAX_CHARACTERS} characters. Delete one before adding another.`] };
  }
  try {
    const character = characterFromAvatar(avatar, { name, tags, now });
    return { ok: true, library: withCharacter(library, character), character };
  } catch (error) {
    return { ok: false, errors: error.errors || [error.message] };
  }
}

/** Update the active appearance and archive the previous version. */
export function updateCharacter(library, id, avatar, { name, tags, now = Date.now() } = {}) {
  const current = library.characters.find((entry) => entry.id === id);
  if (!current) return { ok: false, errors: ['That character is no longer in the library.'] };
  try {
    const normalized = normalizeAvatar(avatar, name ?? current.name);
    const check = validateAvatarConfig(normalized);
    if (!check.ok) return { ok: false, errors: check.errors };
    const at = stamp(now);
    const character = {
      ...current,
      name: cleanName(name ?? current.name),
      tags: tags === undefined ? current.tags : cleanTags(tags),
      avatar: normalized,
      updatedAt: at,
      versions: [...current.versions, { at, avatar: clone(normalized) }].slice(-MAX_VERSIONS),
    };
    return { ok: true, library: withCharacter(library, character), character };
  } catch (error) {
    return { ok: false, errors: error.errors || [error.message] };
  }
}

export function renameCharacter(library, id, name, now = Date.now()) {
  const current = library.characters.find((entry) => entry.id === id);
  if (!current) return { ok: false, errors: ['That character is no longer in the library.'] };
  const nextName = cleanName(name, current.name);
  return {
    ok: true,
    library: withCharacter(library, { ...current, name: nextName, updatedAt: stamp(now), avatar: { ...current.avatar, name: nextName } }),
  };
}

export function duplicateCharacter(library, id, { name, now = Date.now() } = {}) {
  const current = library.characters.find((entry) => entry.id === id);
  if (!current) return { ok: false, errors: ['That character is no longer in the library.'] };
  const copy = {
    ...clone(current),
    id: makeId('char', now),
    name: cleanName(name ?? `${current.name} copy`),
    createdAt: stamp(now),
    updatedAt: stamp(now),
    versions: [{ at: stamp(now), avatar: clone(current.avatar) }],
  };
  copy.avatar.name = copy.name;
  return { ok: true, library: withCharacter(library, copy), character: copy };
}

export function deleteCharacter(library, id) {
  const characters = library.characters.filter((entry) => entry.id !== id);
  if (characters.length === library.characters.length) {
    return { ok: false, errors: ['That character is no longer in the library.'] };
  }
  return {
    ok: true,
    library: {
      ...library,
      characters,
      activeId: library.activeId === id ? characters[0]?.id || null : library.activeId,
    },
  };
}

export function setActiveCharacter(library, id) {
  if (!library.characters.some((entry) => entry.id === id)) {
    return { ok: false, errors: ['That character is no longer in the library.'] };
  }
  return { ok: true, library: { ...library, activeId: id } };
}

export function restoreCharacterVersion(library, id, index, now = Date.now()) {
  const current = library.characters.find((entry) => entry.id === id);
  if (!current) return { ok: false, errors: ['That character is no longer in the library.'] };
  const version = current.versions[index];
  if (!version) return { ok: false, errors: ['That version is not archived.'] };
  const at = stamp(now);
  const character = {
    ...current,
    avatar: normalizeAvatar(version.avatar, current.name),
    updatedAt: at,
    versions: [...current.versions, { at, avatar: clone(current.avatar) }].slice(-MAX_VERSIONS),
  };
  return { ok: true, library: withCharacter(library, character), character };
}

/** One character as a portable JSON document. Media is never included. */
export function exportCharacter(character) {
  return JSON.stringify(
    {
      format: CHARACTER_FORMAT,
      version: 1,
      exportedAt: new Date(stamp(character.updatedAt)).toISOString(),
      character: {
        name: character.name,
        tags: character.tags,
        avatar: character.avatar,
      },
    },
    null,
    2,
  );
}

export function exportLibrary(library) {
  return JSON.stringify(
    {
      format: LIBRARY_FORMAT,
      version: 1,
      characters: library.characters.map((entry) => ({
        name: entry.name,
        tags: entry.tags,
        avatar: entry.avatar,
        versions: entry.versions.slice(-MAX_VERSIONS).map((version) => version.avatar),
      })),
    },
    null,
    2,
  );
}

function readDocument(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, errors: ['The file is empty.'] };
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['That file is not valid JSON.'] };
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, errors: ['That file has no character data.'] };
  return { ok: true, document: parsed };
}

/**
 * Import one character or a whole library. Every character is validated before
 * it can be added; a bad entry is reported instead of partly imported.
 */
export function importCharacters(text, now = Date.now()) {
  const read = readDocument(text);
  if (!read.ok) return read;
  const doc = read.document;
  const rawList =
    doc.format === LIBRARY_FORMAT
      ? Array.isArray(doc.characters)
        ? doc.characters
        : []
      : doc.format === CHARACTER_FORMAT && doc.character
        ? [doc.character]
        : Array.isArray(doc.characters)
          ? doc.characters
          : doc.avatar
            ? [doc]
            : [];
  if (!rawList.length) return { ok: false, errors: ['No TGG character was found in that file.'] };
  const characters = [];
  const errors = [];
  rawList.slice(0, MAX_CHARACTERS).forEach((entry, index) => {
    try {
      const source = entry.character || entry;
      const avatar = normalizeAvatar(source.avatar || source, source.name);
      const check = validateAvatarConfig(avatar);
      if (!check.ok) {
        errors.push(`Entry ${index + 1}: ${check.errors[0]}`);
        return;
      }
      const at = stamp(now) + index;
      characters.push({
        id: makeId('char', at),
        name: cleanName(source.name ?? avatar.name),
        tags: cleanTags(source.tags),
        avatar,
        createdAt: at,
        updatedAt: at,
        versions: [{ at, avatar: clone(avatar) }],
      });
    } catch (error) {
      errors.push(`Entry ${index + 1}: ${error.message}`);
    }
  });
  if (!characters.length) return { ok: false, errors: errors.length ? errors : ['No TGG character was found in that file.'] };
  return { ok: true, characters, errors };
}

export function mergeCharacters(library, characters) {
  let next = library;
  const added = [];
  characters.forEach((character) => {
    if (next.characters.length >= MAX_CHARACTERS) return;
    next = withCharacter(next, character);
    added.push(character);
  });
  return { library: next, added };
}

/**
 * The only path from the studio to a career save. It delegates to the game's
 * own `applyAvatarToSave`, which replaces `profile.avatar` (and the display
 * name) and nothing else: cash, reputation, missions and releases are carried
 * through untouched.
 */
export function applyCharacterToSave(save, character) {
  if (!character?.avatar) return { ok: false, errors: ['Choose a character first.'] };
  return applyAvatarToSave(save, character.avatar);
}
