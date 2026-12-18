import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDeployRuntime } from '../runtime.mjs';
import { createDeployBackup, restoreDeployBackup, verifyDeployBackup } from '../backup.mjs';

test('creates, verifies and restores an isolated multi-project deployment backup', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-deploy-backup-'));
  try {
    const data = path.join(root, 'live-data');
    const first = path.join(root, 'first');
    const second = path.join(root, 'second');
    await fs.mkdir(first); await fs.mkdir(second);
    await fs.writeFile(path.join(first, 'index.html'), '<h1>Hub</h1>');
    await fs.writeFile(path.join(second, 'index.html'), '<h1>World</h1>');
    const runtime = createDeployRuntime({ root: data });
    await runtime.deploy({ artifactPath: first, project: 'tgg-os' });
    await runtime.deploy({ artifactPath: second, project: 'tgg-world' });
    const backupDirectory = path.join(root, 'backups', 'snapshot-one');
    const created = await createDeployBackup({ dataDirectory: data, backupDirectory });
    assert.equal(created.ok, true);
    assert.equal(created.fileCount > 0, true);
    assert.equal((await verifyDeployBackup({ backupDirectory })).ok, true);
    const restoredDirectory = path.join(root, 'restored-data');
    const restored = await restoreDeployBackup({ backupDirectory, destinationDirectory: restoredDirectory });
    assert.equal(restored.ok, true);
    const restoredRuntime = createDeployRuntime({ root: restoredDirectory });
    assert.equal(await fs.readFile(path.join(await restoredRuntime.site('tgg-os'), 'index.html'), 'utf8'), '<h1>Hub</h1>');
    assert.equal(await fs.readFile(path.join(await restoredRuntime.site('tgg-world'), 'index.html'), 'utf8'), '<h1>World</h1>');
    assert.deepEqual((await restoredRuntime.listProjects()).map((project) => project.project), ['tgg-os', 'tgg-world']);
    await assert.rejects(() => restoreDeployBackup({ backupDirectory, destinationDirectory: restoredDirectory }), /already exists/i);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('refuses a backup whose release bytes were altered', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-deploy-backup-tamper-'));
  try {
    const data = path.join(root, 'data');
    const site = path.join(root, 'site');
    await fs.mkdir(site);
    await fs.writeFile(path.join(site, 'index.html'), 'trusted');
    await createDeployRuntime({ root: data }).deploy({ artifactPath: site });
    const backupDirectory = path.join(root, 'backup');
    await createDeployBackup({ dataDirectory: data, backupDirectory });
    const payload = path.join(backupDirectory, 'payload');
    const files = await fs.readdir(path.join(payload, 'projects', 'tgg-os', 'releases'));
    const releaseSite = path.join(payload, 'projects', 'tgg-os', 'releases', files[0], 'site', 'index.html');
    await fs.writeFile(releaseSite, 'tampered');
    await assert.rejects(() => verifyDeployBackup({ backupDirectory }), /integrity check failed/i);
    await assert.rejects(() => restoreDeployBackup({ backupDirectory, destinationDirectory: path.join(root, 'restore') }), /integrity check failed/i);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('rejects backup paths nested inside live data', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-deploy-backup-path-'));
  try {
    await fs.mkdir(path.join(root, 'data'));
    await assert.rejects(() => createDeployBackup({ dataDirectory: path.join(root, 'data'), backupDirectory: path.join(root, 'data', 'backup') }), /must not contain one another/i);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
