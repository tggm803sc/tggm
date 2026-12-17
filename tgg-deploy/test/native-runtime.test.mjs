import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createDeployRuntime, hashArtifact } from '../runtime.mjs';

const runFile = promisify(execFile);

async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-deploy-'));
  const first = path.join(root, 'first');
  const second = path.join(root, 'second');
  await fs.mkdir(first); await fs.mkdir(second);
  await fs.writeFile(path.join(first, 'index.html'), 'release one');
  await fs.writeFile(path.join(second, 'index.html'), 'release two');
  return { root, first, second, runtime: createDeployRuntime({ root: path.join(root, 'data') }) };
}

test('publishes an immutable digest-verified release', async () => {
  const f = await fixture();
  try {
    const digest = await hashArtifact(f.first);
    const result = await f.runtime.deploy({ artifactPath: f.first, project: 'tgg-hub', expectedSha256: digest.sha256 });
    assert.equal(result.ok, true);
    assert.equal(result.release.artifactSha256, digest.sha256);
    assert.equal(await fs.readFile(path.join(await f.runtime.site('tgg-hub'), 'index.html'), 'utf8'), 'release one');
    assert.equal((await f.runtime.status('tgg-hub')).releaseCount, 1);
  } finally { await fs.rm(f.root, { recursive: true, force: true }); }
});

test('rejects digest mismatch without promoting an artifact', async () => {
  const f = await fixture();
  try {
    await assert.rejects(() => f.runtime.deploy({ artifactPath: f.first, expectedSha256: '0'.repeat(64) }), /digest mismatch/i);
    assert.equal((await f.runtime.status()).current, null);
  } finally { await fs.rm(f.root, { recursive: true, force: true }); }
});

test('rolls back to the previous release only after re-verifying its bytes', async () => {
  const f = await fixture();
  try {
    const first = await f.runtime.deploy({ artifactPath: f.first });
    await f.runtime.deploy({ artifactPath: f.second });
    const result = await f.runtime.rollback();
    assert.equal(result.current.releaseId, first.release.releaseId);
    assert.equal(result.current.state, 'ROLLED_BACK');
    assert.equal(await fs.readFile(path.join(await f.runtime.site(), 'index.html'), 'utf8'), 'release one');
  } finally { await fs.rm(f.root, { recursive: true, force: true }); }
});

test('rejects symbolic links in release artifacts', async () => {
  const f = await fixture();
  try {
    await fs.symlink(path.join(f.first, 'index.html'), path.join(f.first, 'linked.html'));
    await assert.rejects(() => hashArtifact(f.first), /symbolic links/i);
  } finally { await fs.rm(f.root, { recursive: true, force: true }); }
});

test('reports a committed release if the audit journal is unavailable', async () => {
  const f = await fixture();
  try {
    await fs.mkdir(path.join(f.root, 'data', 'projects', 'tgg-os', 'journal.jsonl'), { recursive: true });
    const result = await f.runtime.deploy({ artifactPath: f.first });
    assert.equal(result.ok, true);
    assert.equal(result.warning, 'RELEASE_ACTIVE_BUT_AUDIT_JOURNAL_WRITE_FAILED');
    const status = await f.runtime.status();
    assert.equal(status.current.releaseId, result.release.releaseId);
    assert.equal(status.auditJournalStatus, 'UNAVAILABLE');
    assert.equal((await f.runtime.list()).length, 1);
  } finally { await fs.rm(f.root, { recursive: true, force: true }); }
});

test('preserves and can roll back to a pre-migration single-project release', async () => {
  const f = await fixture();
  try {
    const legacyId = 'tgg-os-legacy-2026';
    const legacyDir = path.join(f.root, 'data', 'releases', legacyId);
    await fs.mkdir(path.join(legacyDir, 'site'), { recursive: true });
    await fs.writeFile(path.join(legacyDir, 'site', 'index.html'), 'legacy TGG OS');
    const legacyDigest = await hashArtifact(path.join(legacyDir, 'site'));
    await fs.writeFile(path.join(legacyDir, 'release.json'), JSON.stringify({
      schema: 'tgg.deploy.release.v1',
      authority: 'TGG',
      project: 'tgg-os',
      releaseId: legacyId,
      artifactSha256: legacyDigest.sha256,
      createdAt: '2026-01-01T00:00:00.000Z',
      state: 'READY'
    }));
    await fs.writeFile(path.join(f.root, 'data', 'current.json'), JSON.stringify({
      project: 'tgg-os',
      releaseId: legacyId,
      artifactSha256: legacyDigest.sha256,
      previousReleaseId: null,
      state: 'READY'
    }));
    assert.equal(await fs.readFile(path.join(await f.runtime.site('tgg-os'), 'index.html'), 'utf8'), 'legacy TGG OS');
    await f.runtime.deploy({ artifactPath: f.first, project: 'tgg-os' });
    const rollback = await f.runtime.rollback({ project: 'tgg-os' });
    assert.equal(rollback.current.releaseId, legacyId);
    assert.equal(await fs.readFile(path.join(await f.runtime.site('tgg-os'), 'index.html'), 'utf8'), 'legacy TGG OS');
  } finally { await fs.rm(f.root, { recursive: true, force: true }); }
});

test('isolates active releases between TGG projects', async () => {
  const f = await fixture();
  try {
    const osRelease = await f.runtime.deploy({ artifactPath: f.first, project: 'tgg-os' });
    const worldRelease = await f.runtime.deploy({ artifactPath: f.second, project: 'tgg-world' });
    assert.equal(await fs.readFile(path.join(await f.runtime.site('tgg-os'), 'index.html'), 'utf8'), 'release one');
    assert.equal(await fs.readFile(path.join(await f.runtime.site('tgg-world'), 'index.html'), 'utf8'), 'release two');
    assert.equal((await f.runtime.status('tgg-os')).current.releaseId, osRelease.release.releaseId);
    assert.equal((await f.runtime.status('tgg-world')).current.releaseId, worldRelease.release.releaseId);
    assert.deepEqual((await f.runtime.listProjects()).map((item) => item.project), ['tgg-os', 'tgg-world']);
  } finally { await fs.rm(f.root, { recursive: true, force: true }); }
});

test('rolls back one project without changing another project', async () => {
  const f = await fixture();
  try {
    const osRelease = await f.runtime.deploy({ artifactPath: f.first, project: 'tgg-os' });
    const worldFirst = await f.runtime.deploy({ artifactPath: f.first, project: 'tgg-world' });
    await f.runtime.deploy({ artifactPath: f.second, project: 'tgg-world' });
    const rollback = await f.runtime.rollback({ project: 'tgg-world' });
    assert.equal(rollback.current.releaseId, worldFirst.release.releaseId);
    assert.equal((await f.runtime.status('tgg-os')).current.releaseId, osRelease.release.releaseId);
    assert.equal(await fs.readFile(path.join(await f.runtime.site('tgg-os'), 'index.html'), 'utf8'), 'release one');
  } finally { await fs.rm(f.root, { recursive: true, force: true }); }
});

test('CLI verifies and rolls back releases for the requested project', async () => {
  const f = await fixture();
  try {
    const defaultRelease = await f.runtime.deploy({ artifactPath: f.first });
    const previous = await f.runtime.deploy({ artifactPath: f.first, project: 'tgg-world' });
    const current = await f.runtime.deploy({ artifactPath: f.second, project: 'tgg-world' });
    const run = async (...args) => {
      const { stdout } = await runFile(process.execPath, ['tgg-deploy/cli.mjs', ...args], {
        env: { ...process.env, TGG_DEPLOY_DATA: path.join(f.root, 'data') }
      });
      return JSON.parse(stdout);
    };
    const verified = await run('verify', '--project', 'tgg-world');
    assert.equal(verified.releaseId, current.release.releaseId);
    assert.equal(verified.artifactSha256, current.release.artifactSha256);
    assert.equal((await run('verify', '--project', 'tgg-world', '--release', previous.release.releaseId)).releaseId, previous.release.releaseId);
    await assert.rejects(run('verify', '--project', 'tgg-world', '--release', defaultRelease.release.releaseId), /Release does not exist/);
    assert.equal((await run('releases', '--project', 'tgg-world')).length, 2);
    const result = await run('rollback', '--project', 'tgg-world', '--release', previous.release.releaseId);
    assert.equal(result.current.releaseId, previous.release.releaseId);
    assert.equal((await f.runtime.status()).current.releaseId, defaultRelease.release.releaseId);
    await fs.writeFile(path.join(await f.runtime.site('tgg-world'), 'index.html'), 'damaged release');
    await assert.rejects(run('verify', '--project', 'tgg-world'), /Release integrity check failed/);
  } finally { await fs.rm(f.root, { recursive: true, force: true }); }
});
