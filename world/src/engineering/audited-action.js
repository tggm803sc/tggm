/**
 * Shared audited-action runner.
 *
 * Engineering products agree on four audit outcomes, so they share one
 * implementation instead of copying it per product:
 *
 * - accepted action → the product writes its own single domain record;
 * - denied action   → one `permission.denied` record, nothing else happens;
 * - failure before the domain record → one failure record for the attempt;
 * - idle repeat     → nothing.
 *
 * The writer is the only place a product touches its audit log, and a failed
 * write is reported through `onError` rather than retried or queued.
 */
import { PermissionError, authorize } from './permissions.js';

export function auditPolicy(decision) {
  return { role: decision.role, action: decision.action, reason: decision.reason };
}

export function auditFailure(error) {
  return {
    code: error?.code || 'action_failed',
    message: String(error?.message || error).slice(0, 240),
  };
}

/**
 * Build the product's single audit writer. `onError(null)` means the last write
 * succeeded; `onError(message)` means it did not and the product should surface
 * that message.
 */
export function createAuditWriter({ audit, product, onError }) {
  if (!audit || typeof audit.append !== 'function') {
    throw new Error('createAuditWriter requires an audit log with append().');
  }
  if (typeof onError !== 'function') {
    throw new Error('createAuditWriter requires an onError callback.');
  }
  return async function writeAudit(record, label = 'audit') {
    try {
      await audit.append(record);
      onError(null);
      return true;
    } catch (error) {
      onError(`${product} ${label} audit write failed: ${error.message}`);
      return false;
    }
  };
}

/**
 * Decide, then run one product mutation. `step` receives the allow decision so
 * the domain record it writes can carry `auditPolicy(decision)`.
 */
export async function runAuditedAction({
  role,
  actor,
  action,
  projectId = null,
  writeAudit,
  step,
}) {
  const decision = await authorize({ role, action, actor, projectId });
  if (!decision.allowed) {
    await writeAudit({
      action: 'permission.denied',
      outcome: 'denied',
      actor,
      projectId,
      details: { requestedAction: action, role, reason: decision.reason },
    }, 'denial');
    throw new PermissionError({ role, action, reason: decision.reason });
  }
  try {
    return await step(decision);
  } catch (error) {
    await writeAudit({
      action,
      outcome: 'failure',
      actor,
      projectId,
      details: { policy: auditPolicy(decision), ...auditFailure(error) },
    }, 'failure');
    throw error;
  }
}
