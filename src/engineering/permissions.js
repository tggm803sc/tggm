/**
 * Engineering permissions.
 *
 * This is a local policy contract, not authentication. The local owner is an
 * explicitly unauthenticated bootstrap identity. A future host must supply a
 * verified actor before these decisions can be called authenticated.
 */
import { EngineeringContractError, clonePlain } from './contracts.js';

export const ENGINEERING_ROLES = Object.freeze(['viewer', 'operator', 'reviewer', 'admin']);

export const PERMISSION_ACTIONS = Object.freeze({
  'project.read': Object.freeze(['viewer', 'operator', 'reviewer', 'admin']),
  'project.map': Object.freeze(['operator', 'admin']),
  'event.read': Object.freeze(['viewer', 'operator', 'reviewer', 'admin']),
  'event.ingest': Object.freeze(['operator', 'admin']),
  'event.export': Object.freeze(['operator', 'reviewer', 'admin']),
  'audit.read': Object.freeze(['reviewer', 'admin']),
  'audit.export': Object.freeze(['reviewer', 'admin']),
  'dashboard.read': Object.freeze(['viewer', 'operator', 'reviewer', 'admin']),
  'dashboard.save': Object.freeze(['operator', 'reviewer', 'admin']),
  'quality.run': Object.freeze(['operator', 'reviewer', 'admin']),
  'quality.review': Object.freeze(['reviewer', 'admin']),
  'sentinel.acknowledge': Object.freeze(['operator', 'reviewer', 'admin']),
  'sentinel.policy.write': Object.freeze(['admin']),
  'automerge.propose': Object.freeze(['operator', 'reviewer', 'admin']),
  'automerge.approve': Object.freeze(['reviewer', 'admin']),
  'venueos.manage': Object.freeze(['operator', 'admin']),
  'venueos.publish': Object.freeze(['operator', 'reviewer', 'admin']),
  'venueos.book': Object.freeze(['operator', 'admin']),
  'projectforge.edit': Object.freeze(['operator', 'admin']),
  'projectforge.export': Object.freeze(['operator', 'reviewer', 'admin']),
  'workbench.read': Object.freeze(['viewer', 'operator', 'reviewer', 'admin']),
  'workbench.manage': Object.freeze(['operator', 'admin']),
  'workbench.restore': Object.freeze(['reviewer', 'admin']),
  'workbench.approve': Object.freeze(['reviewer', 'admin']),
  'workbench.export': Object.freeze(['operator', 'reviewer', 'admin']),
  // Publishing a skill changes what agents may claim, so it is a reviewer act;
  // configuring a tool adapter is a privilege change, so it is admin-only.
  'workbench.skills.manage': Object.freeze(['operator', 'admin']),
  'workbench.skills.publish': Object.freeze(['reviewer', 'admin']),
  'workbench.adapters.manage': Object.freeze(['admin']),
  // TGG Cloud: reading the catalog is ordinary work; moving a service up the
  // capability ladder, restoring a backup or spending money are not.
  'cloud.read': Object.freeze(['viewer', 'operator', 'reviewer', 'admin']),
  'cloud.provision': Object.freeze(['operator', 'admin']),
  'cloud.manage': Object.freeze(['operator', 'admin']),
  'cloud.storage.write': Object.freeze(['operator', 'admin']),
  'cloud.backup': Object.freeze(['operator', 'admin']),
  'cloud.backup.restore': Object.freeze(['reviewer', 'admin']),
  'cloud.provider.connect': Object.freeze(['admin']),
  'cloud.export': Object.freeze(['operator', 'reviewer', 'admin']),
});

export const PERMISSION_ACTION_IDS = Object.freeze(Object.keys(PERMISSION_ACTIONS));

export const LOCAL_OWNER = Object.freeze({
  kind: 'human',
  id: 'local-owner',
  name: 'Local owner',
  role: 'admin',
  authenticated: false,
  source: 'local-bootstrap',
});

export function localOwner() {
  return clonePlain(LOCAL_OWNER);
}

export function can(role, action) {
  const allowed = PERMISSION_ACTIONS[action];
  return Boolean(allowed && ENGINEERING_ROLES.includes(role) && allowed.includes(role));
}

export function permissionReason(role, action) {
  if (!PERMISSION_ACTIONS[action]) return 'unknown_action';
  if (!ENGINEERING_ROLES.includes(role)) return 'unknown_role';
  return can(role, action) ? 'allowed' : 'denied';
}

export class PermissionError extends Error {
  constructor({ role, action, reason }) {
    super(`Permission denied: ${role || 'unknown role'} cannot perform ${action || 'unknown action'}.`);
    this.name = 'PermissionError';
    this.code = reason || 'denied';
    this.role = role || null;
    this.action = action || null;
  }
}

/**
 * Decide and, when an audit log is supplied, record both the allow and deny.
 * The audit action itself is not a permission action; it is an audit event.
 */
export async function authorize({
  role,
  action,
  actor = null,
  projectId = null,
  audit = null,
  details = {},
} = {}) {
  const reason = permissionReason(role, action);
  const allowed = reason === 'allowed';
  if (audit) {
    await audit.append({
      action: allowed ? 'permission.allowed' : 'permission.denied',
      outcome: allowed ? 'success' : 'denied',
      actor,
      projectId,
      details: {
        ...details,
        requestedAction: action || null,
        role: role || null,
        reason,
      },
    });
  }
  return {
    allowed,
    ok: allowed,
    role: role || null,
    action: action || null,
    reason,
    actor: actor ? clonePlain(actor) : null,
  };
}

export async function requireAuthorized(options = {}) {
  const decision = await authorize(options);
  if (!decision.allowed) {
    throw new PermissionError(decision);
  }
  return decision;
}

/**
 * Bootstrap an unauthenticated local owner. This is deliberately explicit so
 * no caller can mistake it for a verified hosted identity.
 */
export function bootstrapLocalOwner() {
  return {
    actor: localOwner(),
    role: LOCAL_OWNER.role,
    authenticated: false,
    warning: 'Local owner bootstrap is not authentication and is not valid for hosted multi-user access.',
  };
}

export function assertKnownPermissionAction(action) {
  if (!PERMISSION_ACTIONS[action]) {
    throw new EngineeringContractError('unknown_permission_action', `Unknown Engineering action: ${action}.`);
  }
  return action;
}
