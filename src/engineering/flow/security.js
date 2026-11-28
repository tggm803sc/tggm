/**
 * Flow runtime authorization.
 *
 * Flow actions are separate from the existing Engineering permission registry
 * so Phase 1 contracts do not change. Roles are the existing Engineering roles;
 * worker identities additionally need an explicit action scope.
 */
import { ENGINEERING_ROLES, PermissionError } from '../permissions.js';

export const FLOW_PERMISSION_ACTIONS = Object.freeze({
  'flow.worker.register': Object.freeze(['admin']),
  'flow.worker.heartbeat': Object.freeze(['operator', 'admin']),
  'flow.worker.claim': Object.freeze(['operator', 'admin']),
  'flow.worker.shutdown': Object.freeze(['operator', 'admin']),
  'flow.worker.inspect': Object.freeze(['viewer', 'operator', 'reviewer', 'admin']),
  'flow.workflow.inspect': Object.freeze(['viewer', 'operator', 'reviewer', 'admin']),
  'flow.workflow.modify': Object.freeze(['operator', 'admin']),
  'flow.workflow.cancel': Object.freeze(['operator', 'admin']),
  'flow.signal.send': Object.freeze(['operator', 'admin']),
  'flow.approval.request': Object.freeze(['operator', 'admin']),
  'flow.approval.decide': Object.freeze(['reviewer', 'admin']),
  'flow.saga.compensate': Object.freeze(['operator', 'admin']),
  'flow.queue.inspect': Object.freeze(['viewer', 'operator', 'reviewer', 'admin']),
});

export const FLOW_ACTIONS = Object.freeze(Object.keys(FLOW_PERMISSION_ACTIONS));

/**
 * Routine worker actions are allowed many times per minute. Their denials are
 * audited, but their successful allows are not, so heartbeats and claims do not
 * flood the Engineering audit chain.
 */
export const FLOW_ROUTINE_ACTIONS = Object.freeze([
  'flow.worker.heartbeat',
  'flow.worker.claim',
  'flow.worker.inspect',
  'flow.workflow.inspect',
  'flow.queue.inspect',
]);

/** Denials are always audited; routine allows are not. */
export function shouldAuditFlowDecision({ action = null, allowed = false } = {}) {
  if (!allowed) return true;
  return !FLOW_ROUTINE_ACTIONS.includes(action);
}

const WORKER_SCOPED_ACTIONS = new Set([
  'flow.worker.heartbeat',
  'flow.worker.claim',
  'flow.worker.shutdown',
]);

export function canFlow(role, action, scopes = []) {
  const allowedRoles = FLOW_PERMISSION_ACTIONS[action];
  if (!allowedRoles || !ENGINEERING_ROLES.includes(role)) return false;
  if (!allowedRoles.includes(role)) return false;
  if (WORKER_SCOPED_ACTIONS.has(action) && !scopes.includes(action)) return false;
  return true;
}

export function flowPermissionReason(role, action, scopes = []) {
  if (!FLOW_PERMISSION_ACTIONS[action]) return 'unknown_action';
  if (!ENGINEERING_ROLES.includes(role)) return 'unknown_role';
  if (!FLOW_PERMISSION_ACTIONS[action].includes(role)) return 'role_denied';
  if (WORKER_SCOPED_ACTIONS.has(action) && !scopes.includes(action)) return 'scope_denied';
  return 'allowed';
}

export class FlowSecurity {
  constructor({ audit = null } = {}) {
    this.audit = audit;
  }

  decide({ action, role = 'viewer', scopes = [], actor = null } = {}) {
    const reason = flowPermissionReason(role, action, scopes);
    return {
      allowed: reason === 'allowed',
      ok: reason === 'allowed',
      reason,
      action: action || null,
      role: role || null,
      scopes: [...scopes],
      actor: actor ? { ...actor } : null,
    };
  }

  require(options = {}) {
    const decision = this.decide(options);
    if (!decision.allowed) {
      throw new PermissionError({
        role: decision.role,
        action: decision.action || 'unknown action',
        reason: decision.reason,
      });
    }
    return decision;
  }

  async record({ action, role = 'viewer', scopes = [], actor = null, projectId = null, detail = {} } = {}) {
    const decision = this.decide({ action, role, scopes, actor });
    if (this.audit) {
      await this.audit.append({
        action: decision.allowed ? 'flow.permission.allowed' : 'flow.permission.denied',
        outcome: decision.allowed ? 'success' : 'denied',
        actor,
        projectId,
        details: {
          ...detail,
          requestedAction: action || null,
          role: role || null,
          reason: decision.reason,
        },
      });
    }
    return decision;
  }
}
