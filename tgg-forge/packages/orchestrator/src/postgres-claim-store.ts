/**
 * PostgreSQL-backed leased task claims for multi-host TGG Orchestrator workers.
 * A unique task_id plus lease expiry provides cross-host compare-and-set and
 * recovery when an agent disappears without releasing its claim.
 */
export interface SqlQueryResult {
  rows: Array<Record<string, unknown>>;
  rowCount: number | null;
}
export interface SqlQueryable {
  query(sql: string, values?: unknown[]): Promise<SqlQueryResult>;
}

const DEFAULT_LEASE_MS = 30_000;
const MAX_LEASE_MS = 24 * 60 * 60 * 1_000;
function validateLease(leaseMs: number): void {
  if (!Number.isSafeInteger(leaseMs) || leaseMs < 1_000 || leaseMs > MAX_LEASE_MS) {
    throw new RangeError('task claim lease must be between 1000ms and 24 hours');
  }
}

export class PostgresTaskClaimStore {
  constructor(private readonly database: SqlQueryable) {}

  async claim(taskId: string, agentId: string, leaseMs = DEFAULT_LEASE_MS): Promise<boolean> {
    if (!taskId.trim() || !agentId.trim()) throw new Error('task and agent identifiers are required');
    validateLease(leaseMs);
    const result = await this.database.query(
      `INSERT INTO tgg_forge_task_claims (task_id, agent_id, claimed_at, lease_until)
       VALUES ($1, $2, NOW(), NOW() + ($3 * INTERVAL '1 millisecond'))
       ON CONFLICT (task_id) DO UPDATE SET
         agent_id = EXCLUDED.agent_id,
         claimed_at = NOW(),
         lease_until = EXCLUDED.lease_until
       WHERE tgg_forge_task_claims.lease_until <= NOW()
          OR tgg_forge_task_claims.agent_id = EXCLUDED.agent_id
       RETURNING task_id`,
      [taskId, agentId, leaseMs],
    );
    return result.rows.length === 1;
  }

  async renew(taskId: string, agentId: string, leaseMs = DEFAULT_LEASE_MS): Promise<boolean> {
    if (!taskId.trim() || !agentId.trim()) throw new Error('task and agent identifiers are required');
    validateLease(leaseMs);
    const result = await this.database.query(
      `UPDATE tgg_forge_task_claims
       SET lease_until = NOW() + ($3 * INTERVAL '1 millisecond')
       WHERE task_id = $1 AND agent_id = $2 AND lease_until > NOW()
       RETURNING task_id`,
      [taskId, agentId, leaseMs],
    );
    return result.rows.length === 1;
  }

  async release(taskId: string, agentId: string): Promise<boolean> {
    if (!taskId.trim() || !agentId.trim()) throw new Error('task and agent identifiers are required');
    const result = await this.database.query(
      'DELETE FROM tgg_forge_task_claims WHERE task_id = $1 AND agent_id = $2 RETURNING task_id',
      [taskId, agentId],
    );
    return result.rows.length === 1;
  }
}
