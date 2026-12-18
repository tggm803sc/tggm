/**
 * TGG Release Guard
 * Deployment pipelines, approvals, audit records, verified rollback.
 */

export type ReleaseStatus =
  | 'draft'
  | 'pending-approval'
  | 'approved'
  | 'deploying'
  | 'deployed'
  | 'failed'
  | 'rolled-back';

export interface Approval {
  id: string;
  releaseId: string;
  approver: string;
  role: 'releaser' | 'reviewer' | 'admin';
  decision: 'approved' | 'rejected';
  at: Date;
  note?: string;
}

export interface AuditEntry {
  id: string;
  releaseId: string;
  action: string;
  actor: string;
  at: Date;
  metadata?: Record<string, unknown>;
}

export interface Release {
  id: string;
  version: string;
  project: string;
  status: ReleaseStatus;
  createdAt: Date;
  createdBy: string;
  approvals: Approval[];
  audit: AuditEntry[];
  rollbackTo?: string;
}

export interface RollbackResult {
  verified: boolean;
  deploymentId?: string;
}

/** Adapter must perform the actual deployment rollback and verify its result. */
export type RollbackAdapter = (targetReleaseId: string) => Promise<RollbackResult>;

export interface DeploymentResult { verified: boolean; deploymentId?: string; }
/** Host adapter performs deployment and independently verifies the resulting release. */
export type DeploymentAdapter = (release: Release) => Promise<DeploymentResult>;

function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function record(r: Release, action: string, actor: string, metadata?: Record<string, unknown>): void {
  r.audit.push({ id: newId('aud'), releaseId: r.id, action, actor, at: new Date(), metadata });
}

export function createRelease(project: string, version: string, createdBy: string): Release {
  const r: Release = {
    id: newId('rel'),
    version,
    project,
    status: 'draft',
    createdAt: new Date(),
    createdBy,
    approvals: [],
    audit: [],
  };
  record(r, 'release-created', createdBy);
  return r;
}

export function requestApproval(r: Release, actor: string): Release {
  if (r.status !== 'draft') throw new Error('only draft releases can request approval');
  r.status = 'pending-approval';
  record(r, 'approval-requested', actor);
  return r;
}

export function approve(
  r: Release,
  approver: string,
  role: Approval['role'],
  decision: Approval['decision'],
  note?: string
): Release {
  if (r.status !== 'pending-approval') throw new Error('release is not pending approval');
  if (approver === r.createdBy) {
    throw new Error('separation of duties: release creator cannot approve their own release');
  }
  r.approvals.push({ id: newId('appr'), releaseId: r.id, approver, role, decision, at: new Date(), note });
  record(r, `approval-${decision}`, approver, { role, note });
  r.status = r.approvals.some((a) => a.decision === 'rejected') ? 'draft' : 'approved';
  return r;
}

export function markDeployed(r: Release, actor: string): Release {
  if (r.status !== 'approved') throw new Error('only approved releases can be deployed');
  r.status = 'deployed';
  record(r, 'deployed', actor, { version: r.version });
  return r;
}

export function rollback(r: Release, targetReleaseId: string, actor: string): Release {
  if (r.status !== 'deployed' && r.status !== 'failed') {
    throw new Error('only deployed or failed releases can be rolled back');
  }
  r.status = 'rolled-back';
  r.rollbackTo = targetReleaseId;
  record(r, 'rolled-back', actor, { targetReleaseId });
  return r;
}

/**
 * Execute and verify a real rollback before recording the release as rolled
 * back. A failed/unverified adapter result leaves the release unchanged.
 */
export async function rollbackWithVerification(
  r: Release,
  targetReleaseId: string,
  actor: string,
  adapter: RollbackAdapter,
): Promise<Release> {
  if (r.status !== 'deployed' && r.status !== 'failed') {
    throw new Error('only deployed or failed releases can be rolled back');
  }
  if (!targetReleaseId.trim()) throw new Error('rollback target release id is required');
  const result = await adapter(targetReleaseId);
  if (!result.verified) throw new Error('rollback adapter did not verify the target deployment');
  r.status = 'rolled-back';
  r.rollbackTo = targetReleaseId;
  record(r, 'rolled-back', actor, {
    targetReleaseId,
    verified: true,
    deploymentId: result.deploymentId,
  });
  return r;
}

export function summarize(r: Release) {
  return {
    id: r.id,
    version: r.version,
    project: r.project,
    status: r.status,
    approvalCount: r.approvals.length,
    auditCount: r.audit.length,
  };
}

// Durable local persistence and lifecycle facade.
export * from './store.js';
export * from './postgres-store.js';
export * from './service.js';
export * from './authenticated-service.js';
export * from './jwt-authenticator.js';
