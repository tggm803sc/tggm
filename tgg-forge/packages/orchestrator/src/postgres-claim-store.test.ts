import { describe, expect, it } from 'vitest';
import { PostgresTaskClaimStore, type SqlQueryable, type SqlQueryResult } from './postgres-claim-store.js';

class FakeDatabase implements SqlQueryable {
  now = 0;
  readonly claims = new Map<string, { agentId: string; expiresAt: number }>();
  async query(sql: string, values: unknown[] = []): Promise<SqlQueryResult> {
    const [taskId, agentId, leaseMs] = values as [string, string, number?];
    if (sql.startsWith('INSERT INTO')) {
      const current = this.claims.get(taskId);
      if (current && current.expiresAt > this.now && current.agentId !== agentId) return { rows: [], rowCount: 0 };
      this.claims.set(taskId, { agentId, expiresAt: this.now + (leaseMs ?? 30_000) });
      return { rows: [{ task_id: taskId }], rowCount: 1 };
    }
    if (sql.startsWith('UPDATE tgg_forge_task_claims')) {
      const current = this.claims.get(taskId);
      if (!current || current.agentId !== agentId || current.expiresAt <= this.now) return { rows: [], rowCount: 0 };
      current.expiresAt = this.now + (leaseMs ?? 30_000);
      return { rows: [{ task_id: taskId }], rowCount: 1 };
    }
    if (sql.startsWith('DELETE FROM tgg_forge_task_claims')) {
      const current = this.claims.get(taskId);
      if (!current || current.agentId !== agentId) return { rows: [], rowCount: 0 };
      this.claims.delete(taskId);
      return { rows: [{ task_id: taskId }], rowCount: 1 };
    }
    throw new Error('unexpected SQL statement');
  }
}

describe('PostgresTaskClaimStore', () => {
  it('allows only one host to claim an active task lease', async () => {
    const database = new FakeDatabase();
    const first = new PostgresTaskClaimStore(database);
    const second = new PostgresTaskClaimStore(database);
    const outcomes = await Promise.all([
      first.claim('task-1', 'kilo'),
      second.claim('task-1', 'freebuff'),
    ]);
    expect(outcomes.filter(Boolean)).toHaveLength(1);
  });

  it('allows another host to recover a claim after its lease expires', async () => {
    const database = new FakeDatabase();
    const store = new PostgresTaskClaimStore(database);
    expect(await store.claim('task-1', 'kilo', 1_000)).toBe(true);
    expect(await store.claim('task-1', 'freebuff', 1_000)).toBe(false);
    database.now = 1_001;
    expect(await store.claim('task-1', 'freebuff', 1_000)).toBe(true);
  });

  it('renews and releases only while the caller owns an active lease', async () => {
    const database = new FakeDatabase();
    const store = new PostgresTaskClaimStore(database);
    expect(await store.claim('task-1', 'kilo', 2_000)).toBe(true);
    expect(await store.renew('task-1', 'freebuff')).toBe(false);
    expect(await store.renew('task-1', 'kilo', 3_000)).toBe(true);
    expect(await store.release('task-1', 'freebuff')).toBe(false);
    expect(await store.release('task-1', 'kilo')).toBe(true);
  });

  it('rejects blank identifiers and unsafe lease durations', async () => {
    const store = new PostgresTaskClaimStore(new FakeDatabase());
    await expect(store.claim(' ', 'kilo')).rejects.toThrow(/required/);
    await expect(store.claim('task-1', 'kilo', 100)).rejects.toThrow(/lease/);
    await expect(store.renew('task-1', 'kilo', 90_000_000)).rejects.toThrow(/lease/);
  });
});
