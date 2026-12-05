import { describe, expect, it } from 'vitest';
import { PostgresReleaseStore, type ReleaseSqlClient, type ReleaseSqlPool, type ReleaseSqlResult } from './postgres-store.js';
import type { Release } from './index.js';

class FakePool implements ReleaseSqlPool {
  value: Release | null = null;
  statements: string[] = [];
  async query(sql: string, values: unknown[] = []): Promise<ReleaseSqlResult> {
    this.statements.push(sql);
    if (sql.startsWith('INSERT INTO')) {
      this.value = JSON.parse(String(values[5])) as Release;
      return { rows: [], rowCount: 1 };
    }
    if (sql.startsWith('SELECT payload')) return { rows: this.value ? [{ payload: this.value }] : [], rowCount: this.value ? 1 : 0 };
    if (sql.startsWith('SELECT id, payload')) return { rows: this.value ? [{ id: this.value.id, payload: this.value }] : [], rowCount: this.value ? 1 : 0 };
    return { rows: [], rowCount: 0 };
  }
  async connect(): Promise<ReleaseSqlClient> {
    const pool = this;
    return {
      query: async (sql, values = []) => {
        pool.statements.push(sql);
        if (sql === 'SELECT payload FROM tgg_forge_releases WHERE id = $1 FOR UPDATE') {
          return { rows: pool.value ? [{ payload: pool.value }] : [], rowCount: pool.value ? 1 : 0 };
        }
        if (sql.startsWith('UPDATE tgg_forge_releases')) {
          pool.value = JSON.parse(String(values[4])) as Release;
          return { rows: [], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      },
      release: () => undefined,
    };
  }
}

function release(): Release {
  const now = new Date();
  return { id: 'rel-1', project: 'tgg-world', version: '1.0.0', status: 'draft', createdAt: now,
    createdBy: 'owner', approvals: [], audit: [] };
}

describe('PostgresReleaseStore', () => {
  it('serializes transitions with row locking and commits the updated release', async () => {
    const pool = new FakePool();
    pool.value = release();
    const store = new PostgresReleaseStore(pool);
    const updated = await store.update('rel-1', (value) => ({ ...value, status: 'approved' }));
    expect(updated.status).toBe('approved');
    expect(pool.value?.status).toBe('approved');
    expect(pool.statements).toContain('BEGIN');
    expect(pool.statements).toContain('SELECT payload FROM tgg_forge_releases WHERE id = $1 FOR UPDATE');
    expect(pool.statements).toContain('COMMIT');
  });

  it('rolls back when the transition callback rejects', async () => {
    const pool = new FakePool();
    pool.value = release();
    const store = new PostgresReleaseStore(pool);
    await expect(store.update('rel-1', () => { throw new Error('policy denied'); })).rejects.toThrow('policy denied');
    expect(pool.statements).toContain('ROLLBACK');
  });
});
