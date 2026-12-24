/**
 * TGG Auto Suite 2027 - transactional SQLite persistence.
 * Uses the built-in node:sqlite module (Node 24+, no paid or third-party
 * dependency). The Auto Suite owns exactly one database file,
 * <dataRoot>/auto-suite.sqlite. It never opens, migrates, truncates or backs
 * up any other database, including a Recovery Engine database.
 */
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DB_FILENAME = 'auto-suite.sqlite';
export const SCHEMA_VERSION = 1;
const connections = new Map();

export function autoDbPath(dataRoot) {
  return path.join(path.resolve(dataRoot), DB_FILENAME);
}

export function assertIsolatedAutoDbPath(dbPath, {env = process.env} = {}) {
  const resolved = path.resolve(String(dbPath || ''));
  const base = path.basename(resolved).toLowerCase();
  if (!base.endsWith('.sqlite') && !base.endsWith('.db')) throw new Error('invalid_auto_db_path');
  const recovery = env && env.TGG_RECOVERY_ENGINE_DB ? path.resolve(env.TGG_RECOVERY_ENGINE_DB) : null;
  if (recovery && resolved.toLowerCase() === recovery.toLowerCase()) throw new Error('recovery_engine_db_forbidden');
  if (/recovery/i.test(base)) throw new Error('recovery_engine_db_forbidden');
  return resolved;
}

export function migrateSchema(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)');
  const current = Number(db.prepare('SELECT COALESCE(MAX(version), 0) AS v FROM schema_migrations').get().v || 0);
  if (current >= SCHEMA_VERSION) return current;
  withTransaction(db, () => {
    if (current < 1) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS tasks (
          id TEXT PRIMARY KEY,
          state TEXT NOT NULL,
          priority INTEGER NOT NULL DEFAULT 0,
          attempts INTEGER NOT NULL DEFAULT 0,
          fence INTEGER NOT NULL DEFAULT 0,
          lease_worker TEXT,
          lease_id TEXT,
          lease_expires_at INTEGER,
          updated_at TEXT NOT NULL,
          data TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_tasks_state_priority ON tasks (state, priority DESC, id ASC);
        CREATE TABLE IF NOT EXISTS scheduler_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          data TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS events (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          at TEXT NOT NULL,
          type TEXT NOT NULL,
          task_id TEXT,
          detail TEXT
        );
      `);
      db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(1, 'initial_schema', new Date().toISOString());
    }
  });
  return SCHEMA_VERSION;
}

export function openAutoDb(dataRoot, {dbPath, env} = {}) {
  const file = assertIsolatedAutoDbPath(dbPath || autoDbPath(dataRoot), {env});
  const existing = connections.get(file);
  if (existing) return existing;
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA synchronous = FULL');
  db.exec('PRAGMA foreign_keys = ON');
  migrateSchema(db);
  connections.set(file, db);
  return db;
}

export function closeAutoDb(dataRoot, {dbPath} = {}) {
  const file = path.resolve(dbPath || autoDbPath(dataRoot));
  const db = connections.get(file);
  if (!db) return false;
  try { db.close(); } catch {}
  connections.delete(file);
  return true;
}

export function closeAllAutoDbs() {
  for (const [file, db] of [...connections.entries()]) {
    try { db.close(); } catch {}
    connections.delete(file);
  }
}

export function withTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    throw error;
  }
}

export function metaGet(db, key, fallback = null) {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(String(key));
  return row ? row.value : fallback;
}

export function metaSet(db, key, value) {
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(String(key), String(value));
}

export function databaseInfo(db) {
  const version = Number(db.prepare('SELECT COALESCE(MAX(version), 0) AS v FROM schema_migrations').get().v || 0);
  const tasks = Number(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n || 0);
  return {schemaVersion: version, tasks};
}

/**
 * Consistent snapshot of the Auto Suite database into a new file.
 * VACUUM INTO never touches another database file.
 */
export function snapshotAutoDb(dataRoot, destPath, {dbPath} = {}) {
  const db = openAutoDb(dataRoot, {dbPath});
  const dest = path.resolve(destPath);
  fs.mkdirSync(path.dirname(dest), {recursive: true});
  if (fs.existsSync(dest)) fs.rmSync(dest);
  db.exec("VACUUM INTO '" + dest.replaceAll("'", "''") + "'");
  return {path: dest, sha256: crypto.createHash('sha256').update(fs.readFileSync(dest)).digest('hex'), bytes: fs.statSync(dest).size};
}

/**
 * Roll back to a snapshot. Only the Auto Suite database file and its own
 * WAL/SHM sidecars are replaced. Foreign database files are never touched.
 */
export function restoreAutoDbSnapshot(dataRoot, snapshotPath, {dbPath} = {}) {
  const source = path.resolve(snapshotPath);
  if (!fs.existsSync(source)) throw new Error('snapshot_not_found');
  const file = assertIsolatedAutoDbPath(dbPath || autoDbPath(dataRoot));
  closeAutoDb(dataRoot, {dbPath: file});
  for (const suffix of ['', '-wal', '-shm']) {
    const target = file + suffix;
    if (fs.existsSync(target)) fs.rmSync(target);
  }
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.copyFileSync(source, file);
  const db = openAutoDb(dataRoot, {dbPath: file});
  migrateSchema(db);
  return {ok: true, restoredFrom: source, path: file, info: databaseInfo(db)};
}
