/**
 * Allowlisted TGG-only commands that may cross an approved #821 grant.
 * No update checkpoint, shell command, desktop input or arbitrary message.
 */
import { normalizeLayoutState } from './beta-layout-versions.js';

export const PULSE_KEYS = new Set(['w', 'a', 's', 'd', ' ', 'e']);
export const DRIVE_KEYS = new Set(['w', 'wa', 'wd', 's']);
export const LOOKS = new Map([
  ['signs', ['clear', 'haze']],
  ['trees', ['default', 'tall']],
  ['lamps', ['default', 'white']],
  ['traffic', ['original', 'free-flow', 'busy']],
  ['store', ['default', 'brick']],
  ['reset', ['default']],
]);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function normalizeGameOnlyCommand(value) {
  if (!record(value)) return null;
  if (value.kind === 'pulse' && PULSE_KEYS.has(value.key)) {
    return Object.freeze({ kind: 'pulse', key: value.key });
  }
  if (value.kind === 'drive' && DRIVE_KEYS.has(value.key)) {
    return Object.freeze({ kind: 'drive', key: value.key });
  }
  if (value.kind === 'exit-guide-contrast' && typeof value.key === 'boolean') {
    return Object.freeze({ kind: 'exit-guide-contrast', key: value.key });
  }
  if (value.kind === 'corridor-look' && record(value.key) &&
      LOOKS.get(value.key.target)?.includes(value.key.variant)) {
    return Object.freeze({
      kind: 'corridor-look',
      key: Object.freeze({ target: value.key.target, variant: value.key.variant }),
    });
  }
  if (value.kind === 'corridor-layout') {
    const layout = normalizeLayoutState(value.key);
    if (layout) return Object.freeze({ kind: 'corridor-layout', key: layout });
  }
  return null;
}
