import test from 'node:test';
import assert from 'node:assert/strict';

import { EngineeringAuditLog } from '../src/engineering/audit.js';
import { EngineeringMemoryStorage } from '../src/engineering/storage.js';
import { createAuditWriter, runAuditedAction } from '../src/engineering/audited-action.js';
import { PermissionError } from '../src/engineering/permissions.js';

const actor = { kind: 'human', id: 'local-owner', name: 'Local owner' };

function setup() {
  const audit = new EngineeringAuditLog({ storage: new EngineeringMemoryStorage() });
  const errors = [];
  const writeAudit = createAuditWriter({
    audit,
    product: 'Test',
    onError: (message) => errors.push(message),
  });
  return { audit, errors, writeAudit };
}

test('the runner audits a denial and a pre-domain failure, and leaves accepted actions to the product', async () => {
  const { audit, writeAudit } = setup();

  const reason = await runAuditedAction({
    role: 'admin',
    actor,
    action: 'projectforge.edit',
    writeAudit,
    step: async (decision) => decision.reason,
  });
  assert.equal(reason, 'allowed');
  assert.equal(audit.list().length, 0, 'an accepted action writes nothing here');

  await assert.rejects(
    () => runAuditedAction({
      role: 'viewer',
      actor,
      action: 'projectforge.edit',
      writeAudit,
      step: async () => {
        throw new Error('the step must not run for a denial');
      },
    }),
    (error) => error instanceof PermissionError && error.code === 'denied',
  );
  assert.equal(audit.list().length, 1);
  assert.equal(audit.list()[0].action, 'permission.denied');

  const failure = Object.assign(new Error('not enough seats'), { code: 'event_capacity_exceeded' });
  await assert.rejects(
    () => runAuditedAction({
      role: 'admin',
      actor,
      action: 'venueos.book',
      projectId: 'engineering-tgg-venueos-harbour',
      writeAudit,
      step: async () => {
        throw failure;
      },
    }),
    (error) => error === failure,
  );
  const record = audit.list()[1];
  assert.equal(record.action, 'venueos.book');
  assert.equal(record.outcome, 'failure');
  assert.equal(record.eventId, null);
  assert.equal(record.details.code, 'event_capacity_exceeded');
  assert.deepEqual(record.details.policy, { role: 'admin', action: 'venueos.book', reason: 'allowed' });
  assert.equal(audit.list().length, 2);
  assert.equal((await audit.verify()).ok, true);
});

test('the writer reports a failed audit write instead of retrying or queueing it', async () => {
  const { audit, errors, writeAudit } = setup();
  audit.append = async () => {
    throw new Error('disk full');
  };

  assert.equal(await writeAudit({ action: 'test.record' }, 'domain'), false);
  assert.deepEqual(errors, ['Test domain audit write failed: disk full']);

  audit.append = async () => ({});
  assert.equal(await writeAudit({ action: 'test.record' }, 'domain'), true);
  assert.deepEqual(errors, ['Test domain audit write failed: disk full', null]);
});
