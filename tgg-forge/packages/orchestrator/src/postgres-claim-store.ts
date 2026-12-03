/**
 * PostgreSQL-backed atomic task claims for multi-host TGG Orchestrator workers.
 * The unique task_id constraint is the cross-process/cross-host compare-and-set.
 * Apply migrations/0001-shared-postgres-stores.sql before using this adapter.
 */
export interface SqlQueryResult {
  rows: Array<Record<string, unknown>>;
  rowCount: number | null;
}
export interface SqlQueryable {
  query(sql: string, values?: unknown[]): Promise<SqlQueryResult>;
}

export class PostgresTaskClaimStore {
  constructor(private readonly database: SqlQueryable) {}

  async claim(taskId: string, agentId: string): Promise<boolean> {
    if (!taskId.trim() || !agentId.trim()) throw new Error('task and agent identifiers are required');
    const result = await this.database.query(
      `INSERT INTO tgg_forge_task_claims (task_id, agent_id)
       VALUES ($1, $2)
       ON CONFLICT (task_id) DO NOTHING
       RETURNING task_id`,
      [taskId, agentId],
    );
    return result.rows.length === 1;
  }
}
