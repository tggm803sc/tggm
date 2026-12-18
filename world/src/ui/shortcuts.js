/**
 * Keyboard shortcut registry.
 *
 * Every studio key is declared here once, so the guide sheet, conflict
 * detection and any future host binding read the same list instead of each
 * keeping a private copy. Scopes keep the same combination usable in different
 * contexts (for example a viewport key and a timeline key).
 */

const MODIFIER_ORDER = ['mod', 'alt', 'shift'];
const MODIFIER_ALIASES = new Map([
  ['mod', 'mod'],
  ['cmd', 'mod'],
  ['meta', 'mod'],
  ['ctrl', 'mod'],
  ['shift', 'shift'],
  ['⇧', 'shift'],
  ['alt', 'alt'],
  ['option', 'alt'],
]);
const KEY_ALIASES = new Map([
  ['?', '/'],
  ['+', '='],
  ['_', '-'],
  [' ', 'space'],
]);
const KEY_LABELS = {
  mod: '⌘/Ctrl',
  shift: '⇧',
  alt: 'Alt',
  space: 'Space',
  escape: 'Esc',
  delete: 'Delete',
  backspace: 'Backspace',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
};

const registry = new Map();

/** Canonical `mod+shift+k` form of a shortcut, independent of how it was typed. */
export function normalizeShortcut(keys) {
  const tokens = String(keys ?? '')
    .toLowerCase()
    .split('+')
    .map((token) => token.trim())
    .filter(Boolean);
  const modifiers = new Set();
  let base = '';
  tokens.forEach((token) => {
    const modifier = MODIFIER_ALIASES.get(token);
    if (modifier) modifiers.add(modifier);
    else base = KEY_ALIASES.get(token) || token;
  });
  if (!base) return '';
  return [...MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier)), base].join('+');
}

/** Human label for a shortcut, e.g. `mod+shift+/` → `⌘/Ctrl + ⇧ + /`. */
export function formatShortcut(keys) {
  const combo = normalizeShortcut(keys);
  if (!combo) return '';
  return combo
    .split('+')
    .map((part) => KEY_LABELS[part] || (part.length === 1 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)))
    .join(' + ');
}

/** The combination an event represents, including held modifiers. */
export function shortcutForEvent(event) {
  return comboForEvent(event, { includeShift: true });
}

function comboForEvent(event, { includeShift }) {
  const key = String(event?.key ?? '').toLowerCase();
  if (!key) return '';
  const base = KEY_ALIASES.get(key) || key;
  const parts = [];
  if (event.metaKey || event.ctrlKey) parts.push('mod');
  if (event.altKey) parts.push('alt');
  if (includeShift && event.shiftKey) parts.push('shift');
  parts.push(base);
  return parts.join('+');
}

export function hasShortcut(id) {
  return registry.has(id);
}

export function registerShortcut({ id, keys, label, scope = 'global', run, when = null, listed = true }) {
  if (!id || typeof id !== 'string') throw new Error('A shortcut needs an id.');
  const combo = normalizeShortcut(keys);
  if (!combo) throw new Error(`Shortcut “${id}” needs a key.`);
  if (!label || typeof label !== 'string') throw new Error(`Shortcut “${id}” needs a label.`);
  if (typeof run !== 'function') throw new Error(`Shortcut “${id}” needs a handler.`);
  if (registry.has(id)) throw new Error(`Shortcut “${id}” is already registered.`);
  const entry = Object.freeze({ id, combo, label, scope, run, when, listed: listed !== false });
  registry.set(id, entry);
  return entry;
}

export function unregisterShortcut(id) {
  return registry.delete(id);
}

export function clearShortcuts() {
  registry.clear();
}

export function listShortcuts({ scope = null, listedOnly = false } = {}) {
  return [...registry.values()]
    .filter((entry) => (!scope || entry.scope === scope) && (!listedOnly || entry.listed))
    .sort((a, b) => a.scope.localeCompare(b.scope) || a.combo.localeCompare(b.combo));
}

/** Combinations declared more than once inside one scope. */
export function shortcutConflicts(entries = [...registry.values()]) {
  const groups = new Map();
  entries.forEach((entry) => {
    const key = `${entry.scope}|${entry.combo}`;
    groups.set(key, [...(groups.get(key) || []), entry]);
  });
  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => ({
      scope: group[0].scope,
      combo: group[0].combo,
      label: formatShortcut(group[0].combo),
      ids: group.map((entry) => entry.id),
      labels: group.map((entry) => entry.label),
    }));
}

/**
 * The registry entry an event should run, or null. An explicit Shift binding
 * always wins; otherwise Shift falls back to the plain key, so `Shift + F`
 * still frames the selection while `Shift + D` keeps its own binding.
 */
export function matchShortcut(event, { scope = 'global' } = {}) {
  if (!event || event.defaultPrevented) return null;
  const exact = findEntry(comboForEvent(event, { includeShift: true }), scope, event);
  if (exact || !event.shiftKey) return exact;
  return findEntry(comboForEvent(event, { includeShift: false }), scope, event);
}

function findEntry(combo, scope, event) {
  for (const entry of registry.values()) {
    if (entry.scope !== scope || entry.combo !== combo) continue;
    if (entry.when && !entry.when(event)) continue;
    return entry;
  }
  return null;
}
