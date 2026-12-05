/**
 * PostgreSQL Release Guard store.
 * Uses row-level SELECT FOR UPDATE inside a database transaction so release
 * transitions serialize across application instances and hosts.
 * Apply migrations/0001-shared-postgres-stores.sql before using this adapter.
 */
import type { Release } from './index.js';
import type { ReleaseStore } from './store.js';

export interface ReleaseSqlResult {
  rows: Array<Record<string, unknown>>;
  rowCount: number | null;
}
export interface ReleaseSqlClient {
  query(sql: string, values?: unknown[]): Promise<ReleaseSqlResult>;
  release(): void;
}
export interface ReleaseSqlPool {
  query(sql: string, values?: unknown[]): Promise<ReleaseSqlResult>;
  connect(): Promise<ReleaseSqlClient>;
}

function hydrate(payload: unknown, expectedId: string): Release {
  const value = typeof payload === 'string' ? JSON.parse(payload) as unknown : payload;
  if (!value || typeof value !== 'object') throw new Error('release payload is invalid');
  const release = JSON.parse(JSON.stringify(value)) as Release;
  if (release.id !== expectedId || typeof release.project !== 'string' ||
      typeof release.version !== 'string' || !Array.isArray(release.approvals) ||
      !Array.isArray(release.audit)) throw new Error('release payload identity or fields are invalid');
  release.createdAt = new Date(release.createdAt);
  if (Number.isNaN(release.createdAt.getTime())) throw new Error('release createdAt is invalid');
  release.approvals = release.approvals.map((entry) => ({ ...entry, at: new Date(entry.at) }));
  release.audit = release.audit.map((entry) => ({ ...entry, at: new Date(entry.at) }));
  if (release.approvals.some((entry) => Number.isNaN(entry.at.getTime())) ||
      release.audit.some((entry) => Number.isNaN(entry.at.getTime()))) {
    throw new Error('release audit/approval timestamp is invalid');
  }
  return release;
}

export class PostgresReleaseStore implements ReleaseStore {
  constructor(private readonly pool: ReleaseSqlPool) {}

  async save(release: Release): Promise<void> {
    await this.pool.query(
      `INSERT INTO tgg_forge_releases (id, project, version, status, created_at, payload)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)
       ON CONFLICT (id) DO UPDATE SET
         project = EXCLUDED.project,
         version = EXCLUDED.version,
         status = EXCLUDED.status,
         payload = EXCLUDED.payload`,
      [release.id, release.project, release.version, release.status, release.createdAt, JSON.stringify(release)],
    );
  }

  async get(id: string): Promise<Release | null> {
    const result = await this.pool.query('SELECT payload FROM tgg_forge_releases WHERE id = $1', [id]);
    const row = result.rows[0];
    return row ? hydrate(row.payload, id) : null;
  }

  async list(project?: string): Promise<Release[]> {
    const result = await this.pool.query(
      'SELECT id, payload FROM tgg_forge_releases WHERE ($1::text IS NULL OR project = $1) ORDER BY created_at ASC, id ASC',
      [project ?? null],
    );
    return result.rows.map((row) => hydrate(row.payload, String(row.id)));
  }

  async update(id: string, mutate: (release: Release) => Release | Promise<Release>): Promise<Release> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const selected = await client.query(
        'SELECT payload FROM tgg_forge_releases WHERE id = $1 FOR UPDATE',
        [id],
      );
      const row = selected.rows[0];
      if (!row) throw new Error(`release not found: ${id}`);
      const current = hydrate(row.payload, id);
      const next = await mutate(current);
      if (next.id !== id) throw new Error('release transition cannot change the release identifier');
      const updated = await client.query(
        'UPDATE tgg_forge_releases SET project = $2, version = $3, status = $4, payload = $5::jsonb WHERE id = $1',
        [id, next.project, next.version, next.status, JSON.stringify(next)],
      );
      if (updated.rowCount !== 1) throw new Error('release transition lost its locked database row');
      await client.query('COMMIT');
      return next;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
}
