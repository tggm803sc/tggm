import { describe, expect, it } from 'vitest';
import { PostgresTaskClaimStore, type SqlQueryable, type SqlQueryResult } from './postgres-claim-store.js';

class FakeDatabase implements SqlQueryable {
  readonly claims = new Map<string, string>();
  async query(sql: string, values: unknown[] = []): Promise<SqlQueryResult> {
    if (!sql.includes('ON CONFLICT (task_id) DO NOTHING')) throw new Error('expected atomic conflict-safe insert');
    const [taskId, agentId] = values as [string, string];
    if (this.claims.has(taskId)) return { rows: [], rowCount: 0 };
    this.claims.set(taskId, agentId);
    return { rows: [{ task_id: taskId }], rowCount: 1 };
  }
}

describe('PostgresTaskClaimStore', () => {
  it('allows only one host to claim a task', async () => {
    const database = new FakeDatabase();
    const first = new PostgresTaskClaimStore(database);
    const second = new PostgresTaskClaimStore(database);
    const outcomes = await Promise.all([
      first.claim('task-1', 'kilo'),
      second.claim('task-1', 'freebuff'),
    ]);
    expect(outcomes.filter(Boolean)).toHaveLength(1);
    expect(database.claims.get('task-1')).toBe('kilo');
  });

  it('rejects blank task or agent identifiers', async () => {
    const store = new PostgresTaskClaimStore(new FakeDatabase());
    await expect(store.claim(' ', 'kilo')).rejects.toThrow(/required/);
    await expect(store.claim('task-1', ' ')).rejects.toThrow(/required/);
  });
});
