import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ENGINEERING_AUDIT_FORMAT,
  ENGINEERING_AUDIT_KEY,
  ENGINEERING_AUDIT_VERSION,
} from '../src/engineering/contracts.js';
import { EngineeringAuditLog } from '../src/engineering/audit.js';
import { EngineeringMemoryStorage } from '../src/engineering/storage.js';

function actor() {
  return { kind: 'human', id: 'local-owner', name: 'Local owner' };
}

test('audit records append with sequence, previous hash and a verifiable chain', async () => {
  let clock = Date.UTC(2026, 10, 27, 12, 0, 0);
  const storage = new EngineeringMemoryStorage();
  const audit = new EngineeringAuditLog({ storage, now: () => clock });
  const first = await audit.append({
    action: 'project.mapped',
    actor: actor(),
    projectId: 'engineering-tgg-forge-project-forge-1',
    details: { nativeProjectId: 'project-forge-1' },
  });
  const second = await audit.append({
    action: 'permission.denied',
    outcome: 'denied',
    actor: actor(),
    projectId: 'engineering-tgg-forge-project-forge-1',
    details: { requestedAction: 'project.map', role: 'viewer' },
  });

  assert.equal(first.sequence, 1);
  assert.equal(first.previousHash, '0'.repeat(64));
  assert.equal(second.sequence, 2);
  assert.equal(second.previousHash, first.hash);
  assert.equal(first.hash.length, 64);
  const report = await audit.verify();
  assert.equal(report.ok, true);
  assert.equal(report.records, 2);
  assert.equal(report.errors.length, 0);
  assert.equal(JSON.parse(audit.export()).records.length, 2);
  assert.equal(typeof audit.update, 'undefined');
  assert.equal(typeof audit.remove, 'undefined');
});

test('audit verification detects changed content and a broken previous hash', async () => {
  const storage = new EngineeringMemoryStorage();
  const audit = new EngineeringAuditLog({ storage });
  await audit.append({ action: 'project.mapped', actor: actor(), details: { value: 1 } });
  await audit.append({ action: 'event.ingested', actor: actor(), details: { value: 2 } });

  const document = JSON.parse(storage.getItem(ENGINEERING_AUDIT_KEY));
  document.records[0].details.value = 999;
  storage.setItem(ENGINEERING_AUDIT_KEY, JSON.stringify(document));

  const changed = new EngineeringAuditLog({ storage });
  const changedReport = await changed.verify();
  assert.equal(changedReport.ok, false);
  assert.match(changedReport.errors.join(' '), /hash does not match/);

  const nextDocument = JSON.parse(storage.getItem(ENGINEERING_AUDIT_KEY));
  nextDocument.records[0].details.value = 1;
  nextDocument.records[1].previousHash = 'f'.repeat(64);
  storage.setItem(ENGINEERING_AUDIT_KEY, JSON.stringify(nextDocument));
  const broken = new EngineeringAuditLog({ storage });
  const brokenReport = await broken.verify();
  assert.equal(brokenReport.ok, false);
  assert.match(brokenReport.errors.join(' '), /previousHash/);
});

test('a storage failure does not leave an unpersisted audit record in memory', async () => {
  const storage = new EngineeringMemoryStorage();
  storage.setItem = () => { throw new Error('quota exceeded'); };
  const audit = new EngineeringAuditLog({ storage });
  await assert.rejects(
    () => audit.append({ action: 'project.mapped', actor: actor() }),
    /quota exceeded/,
  );
  assert.equal(audit.list().length, 0);
  assert.equal(storage.getItem(ENGINEERING_AUDIT_KEY), null);
});

test('a failed audit load is not reported as a verified empty chain', async () => {
  const storage = new EngineeringMemoryStorage({
    [ENGINEERING_AUDIT_KEY]: JSON.stringify({ format: ENGINEERING_AUDIT_FORMAT, version: 999, records: [] }),
  });
  const audit = new EngineeringAuditLog({ storage });
  const result = await audit.verify();
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /newer than/);
});

test('a newer stored audit version is rejected without being rewritten', async () => {
  const storage = new EngineeringMemoryStorage();
  const original = JSON.stringify({
    format: 'tgg-engineering-audit',
    version: ENGINEERING_AUDIT_VERSION + 1,
    records: [],
  });
  storage.setItem(ENGINEERING_AUDIT_KEY, original);
  const audit = new EngineeringAuditLog({ storage });

  assert.equal(audit.loadError.code, 'unsupported_audit_version');
  assert.equal(storage.getItem(ENGINEERING_AUDIT_KEY), original);
  await assert.rejects(
    () => audit.append({ action: 'project.mapped', actor: actor() }),
    /newer than/,
  );
  assert.equal(storage.getItem(ENGINEERING_AUDIT_KEY), original);
});
