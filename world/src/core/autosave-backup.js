/**
 * Last-good autosave backup (W1-06).
 *
 * The current document is saved first and the previous one is copied into one
 * backup slot afterwards, best-effort. Writing the backup first could consume
 * the quota the new save needs, so it must never come before the save: if the
 * save fails, the backup slot is freed and the save retried once.
 */
export const AUTOSAVE_BACKUP_KEY = 'tggcu:autosave:backup:v1';

export function writeWithBackup(store, key, data, backupKey = AUTOSAVE_BACKUP_KEY) {
  const previous = store.readJSON(key, null);
  let written = store.writeJSON(key, data);
  if (!written) {
    // A stale backup may be the bytes standing between this save and success.
    store.remove?.(backupKey);
    written = store.writeJSON(key, data);
  }
  if (written && previous) store.writeJSON(backupKey, previous);
  return written;
}

export function readWithBackup(store, key, backupKey = AUTOSAVE_BACKUP_KEY) {
  const current = store.readJSON(key, null);
  if (current) return { data: current, source: 'main' };
  const backup = store.readJSON(backupKey, null);
  return backup ? { data: backup, source: 'backup' } : { data: null, source: null };
}
