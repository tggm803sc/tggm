/**
 * Small versioned hook for stored JSON records. Callers provide one function
 * per old version; the upgraded record is written back only when it changes.
 */
export function migrateStorageJSON(
  store,
  key,
  { version = 1, migrations = {}, fallback = null } = {},
) {
  const value = store.readJSON(key, fallback);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const current = Number.isInteger(Number(value.schemaVersion)) ? Number(value.schemaVersion) : 0;
  if (current >= version) return value;
  let next = { ...value };
  for (let from = current; from < version; from += 1) {
    const migrate = migrations[from];
    if (typeof migrate === 'function') next = migrate(next) || next;
  }
  next.schemaVersion = version;
  store.writeJSON?.(key, next);
  return next;
}
