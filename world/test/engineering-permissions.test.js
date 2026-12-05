import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ENGINEERING_ROLES,
  LOCAL_OWNER,
  PERMISSION_ACTIONS,
  PERMISSION_ACTION_IDS,
  PermissionError,
  assertKnownPermissionAction,
  authorize,
  bootstrapLocalOwner,
  can,
  localOwner,
  permissionReason,
  requireAuthorized,
} from '../src/engineering/permissions.js';
import { EngineeringAuditLog } from '../src/engineering/audit.js';
import { EngineeringMemoryStorage } from '../src/engineering/storage.js';

const actor = { kind: 'human', id: 'local-owner', name: 'Local owner' };

test('every defined permission action has an allow and a deny path', async () => {
  for (const action of PERMISSION_ACTION_IDS) {
    const allowedRole = ENGINEERING_ROLES.find((role) => can(role, action));
    const deniedRole = ENGINEERING_ROLES.find((role) => !can(role, action)) || 'unknown-role';
    assert.ok(allowedRole, `${action} has no allowed role`);
    assert.equal(can(allowedRole, action), true, `${action} should allow ${allowedRole}`);
    assert.equal(can(deniedRole, action), false, `${action} should deny ${deniedRole}`);
    assert.equal(permissionReason(allowedRole, action), 'allowed');
    assert.notEqual(permissionReason(deniedRole, action), 'allowed');

    const audit = new EngineeringAuditLog({ storage: new EngineeringMemoryStorage() });
    const allowed = await authorize({ role: allowedRole, action, actor, audit });
    const denied = await authorize({ role: deniedRole, action, actor, audit });
    assert.equal(allowed.allowed, true);
    assert.equal(denied.allowed, false);
    assert.equal(audit.list().at(-2).action, 'permission.allowed');
    assert.equal(audit.list().at(-2).outcome, 'success');
    assert.equal(audit.list().at(-1).action, 'permission.denied');
    assert.equal(audit.list().at(-1).outcome, 'denied');
    assert.equal((await audit.verify()).ok, true);

    const allowedAgain = await authorize({ role: allowedRole, action, actor });
    assert.equal(allowedAgain.reason, 'allowed');
  }
});

test('unknown roles, unknown actions and missing roles default to deny', async () => {
  assert.equal(can('viewer', 'not.an.action'), false);
  assert.equal(can('not-a-role', 'project.read'), false);
  assert.equal(permissionReason('not-a-role', 'project.read'), 'unknown_role');
  assert.equal(permissionReason('viewer', 'not.an.action'), 'unknown_action');
  assert.equal((await authorize({ role: 'viewer', action: 'not.an.action' })).allowed, false);
  assert.equal((await authorize({ role: 'not-a-role', action: 'project.read' })).allowed, false);
  assert.throws(() => assertKnownPermissionAction('not.an.action'), /Unknown Engineering action/);
});

test('local-owner bootstrap is explicitly unauthenticated and audited', async () => {
  const bootstrap = bootstrapLocalOwner();
  assert.equal(bootstrap.authenticated, false);
  assert.equal(bootstrap.role, 'admin');
  assert.deepEqual(bootstrap.actor, localOwner());
  assert.equal(LOCAL_OWNER.authenticated, false);
  assert.equal(PERMISSION_ACTION_IDS.every((action) => can('admin', action)), true);

  const audit = new EngineeringAuditLog({ storage: new EngineeringMemoryStorage() });
  const decision = await requireAuthorized({
    role: LOCAL_OWNER.role,
    action: 'project.read',
    actor: bootstrap.actor,
    projectId: 'engineering-tgg-forge-project-forge-1',
    audit,
  });
  assert.equal(decision.allowed, true);
  const denied = await authorize({
    role: 'viewer',
    action: 'automerge.approve',
    actor: bootstrap.actor,
    projectId: 'engineering-tgg-forge-project-forge-1',
    audit,
  });
  assert.equal(denied.allowed, false);
  const records = audit.list();
  assert.equal(records.length, 2);
  assert.equal(records[0].action, 'permission.allowed');
  assert.equal(records[1].action, 'permission.denied');
  assert.equal(records[1].details.requestedAction, 'automerge.approve');
  assert.equal(records[1].details.role, 'viewer');

  const spoofed = await authorize({
    role: 'viewer',
    action: 'automerge.approve',
    actor: bootstrap.actor,
    audit,
    details: { reason: 'allowed', role: 'admin', requestedAction: 'project.read' },
  });
  assert.equal(spoofed.allowed, false);
  const spoofRecord = audit.list().at(-1);
  assert.equal(spoofRecord.details.reason, 'denied');
  assert.equal(spoofRecord.details.role, 'viewer');
  assert.equal(spoofRecord.details.requestedAction, 'automerge.approve');
});

test('requireAuthorized throws a PermissionError and still audits the denial', async () => {
  const audit = new EngineeringAuditLog({ storage: new EngineeringMemoryStorage() });
  await assert.rejects(
    () => requireAuthorized({
      role: 'viewer',
      action: 'audit.read',
      actor,
      projectId: 'engineering-tgg-forge-project-forge-1',
      audit,
    }),
    (error) => error instanceof PermissionError && error.code === 'denied',
  );
  assert.equal(audit.list()[0].action, 'permission.denied');
  assert.equal(audit.list()[0].outcome, 'denied');
  assert.equal(Object.keys(PERMISSION_ACTIONS).length, PERMISSION_ACTION_IDS.length);
});
