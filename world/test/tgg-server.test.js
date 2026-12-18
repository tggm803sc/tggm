/**
 * TGG Server milestone 1.
 *
 * These tests exercise the real HTTP server, the real filesystem store and the
 * real deployment engine on a temporary data directory. They cover the promises
 * the platform makes: authenticated management, immutable deployments with
 * rollback, range delivery, SHA-256 uploads, quota refusal, app isolation,
 * storage fallback for large assets, backups and graceful shutdown.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os, { tmpdir } from 'node:os';
import http from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { deflateRawSync } from 'node:zlib';

import {
  createFullBackup,
  listBackups,
  restoreFullBackup,
  verifyBackup,
} from '../server/lib/backup.mjs';
import { createAuth } from '../server/lib/auth.mjs';
import { DeploymentEngine } from '../server/lib/deploy.mjs';
import { DurableLocks } from '../server/lib/lock.mjs';
import { LocalStorage } from '../server/lib/storage.mjs';
import { createTggServer, parseRange } from '../server/lib/tgg-server.mjs';
import { crc32 } from '../server/lib/zip.mjs';

const TOKEN = 'test-admin-token-that-is-long-enough';
const VIEWER_TOKEN = 'test-viewer-token-that-is-long-enough';
const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');

let dataDir;
let server;
let base;

before(async () => {
  dataDir = await fs.mkdtemp(join(tmpdir(), 'tgg-server-test-'));
  server = await createTggServer({ dataDir, adminToken: TOKEN, viewerToken: VIEWER_TOKEN, port: 0 });
  base = server.url;
});

after(async () => {
  if (server) await server.close();
  await fs.rm(dataDir, { recursive: true, force: true });
});

async function api(path, { method = 'GET', body, auth = TOKEN, headers = {} } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(auth ? { authorization: `Bearer ${auth}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await response.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  return { status: response.status, headers: response.headers, text, json };
}

function makeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = Buffer.from(entry.data || '');
    const method = entry.method ?? 8;
    const compressed = method === 8 && data.length ? deflateRawSync(data) : data;
    const crc = entry.crcOverride ?? crc32(data);
    const mode = entry.mode ?? 0o100644;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE((mode << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + compressed.length;
  }
  const central = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, central, eocd]);
}

async function makeBuild(name, html) {
  const dir = join(dataDir, '..', `tgg-build-${name}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  await fs.mkdir(join(dir, 'assets'), { recursive: true });
  await fs.writeFile(join(dir, 'index.html'), html);
  await fs.writeFile(join(dir, 'assets', 'app.js'), `console.log(${JSON.stringify(name)});`);
  await fs.writeFile(join(dir, 'tgg.app.json'), JSON.stringify({ entry: 'index.html', cache: { immutable: ['assets/'] } }));
  return dir;
}

test('health is public, management is not, and login never sets an ambient cookie', async () => {
  const health = await api('/api/v1/health', { auth: null });
  assert.equal(health.status, 200);
  assert.equal(health.json.ok, true);

  const blocked = await api('/api/v1/status', { auth: null });
  assert.equal(blocked.status, 401);

  const refused = await fetch(base + '/api/v1/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: 'wrong-token-wrong-token' }),
  });
  assert.equal(refused.status, 401);

  const login = await fetch(base + '/api/v1/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: TOKEN }),
  });
  assert.equal(login.status, 200);
  assert.equal(login.headers.get('set-cookie'), null, 'the API never issues an ambient browser credential');
  assert.equal((await login.json()).role, 'admin');

  const status = await fetch(base + '/api/v1/status', { headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(status.status, 200);
  const statusBody = await status.json();
  assert.equal(typeof statusBody.storage.bytes, 'number');
  assert.ok(statusBody.requests >= 3);

  const logout = await fetch(base + '/api/v1/auth/logout', { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(logout.status, 200);
  const stillAuthorised = await fetch(base + '/api/v1/status', { headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(stillAuthorised.status, 200, 'a static Bearer token is rotated at the server, not revoked by a route');
});

test('applications deploy, serve, isolate and roll back without losing the old build', async () => {
  assert.equal((await api('/api/v1/apps', { method: 'POST', body: { id: 'demo', name: 'Demo' } })).status, 201);
  assert.equal((await api('/api/v1/apps', { method: 'POST', body: { id: 'other', name: 'Other' } })).status, 201);
  assert.equal((await api('/api/v1/apps', { method: 'POST', body: { id: 'demo' } })).status, 409);

  const first = await makeBuild('first', '<h1>first build</h1>');
  const second = await makeBuild('second', '<h1>second build</h1>');
  const deployOne = await api('/api/v1/apps/demo/deploy', { method: 'POST', body: { directory: first, version: 'v1' } });
  assert.equal(deployOne.status, 201, deployOne.text);
  assert.equal(deployOne.json.deployment.version, 'v1');

  const rootRedirect = await fetch(base + '/apps/demo', { redirect: 'manual' });
  assert.equal(rootRedirect.status, 308);
  assert.equal(rootRedirect.headers.get('location'), '/apps/demo/');

  const served = await fetch(base + '/apps/demo/');
  assert.equal(served.status, 200);
  assert.match(await served.text(), /first build/);
  assert.equal(served.headers.get('cache-control'), 'no-cache');
  const asset = await fetch(base + '/apps/demo/assets/app.js');
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type'), /javascript/);
  assert.match(asset.headers.get('cache-control'), /immutable/);
  const assetRange = await fetch(base + '/apps/demo/assets/app.js', { headers: { range: 'bytes=0-5' } });
  assert.equal(assetRange.status, 206);
  assert.equal((await assetRange.arrayBuffer()).byteLength, 6);

  assert.equal((await api('/api/v1/apps/other/deploy', { method: 'POST', body: { directory: second, version: 'v1' } })).status, 201);
  assert.match(await (await fetch(base + '/apps/other/')).text(), /second build/);
  assert.match(await (await fetch(base + '/apps/demo/')).text(), /first build/, 'apps do not share a root');

  assert.equal((await api('/api/v1/apps/demo/deploy', { method: 'POST', body: { directory: second, version: 'v2' } })).status, 201);
  assert.match(await (await fetch(base + '/apps/demo/')).text(), /second build/);
  const deployments = await api('/api/v1/apps/demo/deployments');
  assert.equal(deployments.json.deployments.length, 2);

  const rollback = await api('/api/v1/apps/demo/rollback', { method: 'POST', body: { version: 'v1' } });
  assert.equal(rollback.status, 200);
  assert.match(await (await fetch(base + '/apps/demo/')).text(), /first build/);
  assert.equal((await fs.stat(join(dataDir, 'apps', 'demo', 'deployments', 'v2', 'index.html'))).isFile(), true);

  const failed = await api('/api/v1/apps/demo/deploy', { method: 'POST', body: { directory: join(dataDir, 'missing-build'), version: 'v3' } });
  assert.notEqual(failed.status, 201);
  assert.match(await (await fetch(base + '/apps/demo/')).text(), /first build/, 'a failed deploy changes nothing');

  const traversal = await fetch(base + '/apps/demo/%2e%2e%2fsecret.txt');
  assert.ok([400, 404].includes(traversal.status));
  assert.equal((await fetch(base + '/apps/demo/assets/missing.js')).status, 404);
});

test('storage serves real assets with ETags and byte ranges, and fills deployment gaps', async () => {
  const payload = Buffer.alloc(2048);
  for (let index = 0; index < payload.length; index += 1) payload[index] = index % 251;

  const put = await fetch(base + '/api/v1/storage/assets/demo/assets/video.bin', {
    method: 'PUT', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/octet-stream' }, body: payload,
  });
  assert.equal(put.status, 201);
  const stored = await put.json();
  assert.equal(stored.asset.size, payload.length);
  assert.equal(stored.asset.sha256, sha256(payload));

  const full = await fetch(base + '/assets/demo/assets/video.bin');
  assert.equal(full.status, 200);
  assert.equal(full.headers.get('content-type'), 'application/octet-stream');
  assert.equal(Number(full.headers.get('content-length')), payload.length);
  assert.equal(Buffer.from(await full.arrayBuffer()).equals(payload), true);

  const ranged = await fetch(base + '/assets/demo/assets/video.bin', { headers: { range: 'bytes=10-19' } });
  assert.equal(ranged.status, 206);
  assert.equal(ranged.headers.get('content-range'), `bytes 10-19/${payload.length}`);
  assert.equal(Buffer.from(await ranged.arrayBuffer()).equals(payload.subarray(10, 20)), true);

  const head = await fetch(base + '/assets/demo/assets/video.bin', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(Number(head.headers.get('content-length')), payload.length);
  assert.equal((await head.arrayBuffer()).byteLength, 0);

  const cached = await fetch(base + '/assets/demo/assets/video.bin', { headers: { 'if-none-match': full.headers.get('etag') } });
  assert.equal(cached.status, 304);

  const badRange = await fetch(base + '/assets/demo/assets/video.bin', { headers: { range: 'bytes=99999-' } });
  assert.equal(badRange.status, 416);

  // The deployment has no video.bin; the app path falls back to storage.
  const fallback = await fetch(base + '/apps/demo/assets/video.bin');
  assert.equal(fallback.status, 200);
  assert.equal(Buffer.from(await fallback.arrayBuffer()).equals(payload), true);

  const rangeOnFallback = await fetch(base + '/apps/demo/assets/video.bin', { headers: { range: 'bytes=0-4' } });
  assert.equal(rangeOnFallback.status, 206);
  assert.equal((await rangeOnFallback.arrayBuffer()).byteLength, 5);

  const verify = await api('/api/v1/storage/verify/demo/assets/video.bin', { method: 'POST' });
  assert.equal(verify.status, 200);
  assert.equal(verify.json.ok, true);

  assert.equal((await api('/api/v1/storage/assets/demo/assets/video.bin', { method: 'DELETE' })).status, 200);
  assert.equal((await fetch(base + '/apps/demo/assets/video.bin')).status, 404);
});

test('chunked uploads verify SHA-256, refuse gaps and never publish a corrupt file', async () => {
  const payload = Buffer.alloc(900 * 1024);
  for (let index = 0; index < payload.length; index += 1) payload[index] = (index * 31) % 256;
  const chunks = [payload.subarray(0, 300 * 1024), payload.subarray(300 * 1024, 600 * 1024), payload.subarray(600 * 1024)];

  const created = await api('/api/v1/uploads', {
    method: 'POST',
    body: { key: 'demo/assets/chunked.bin', size: payload.length, sha256: sha256(payload), type: 'application/octet-stream' },
  });
  assert.equal(created.status, 201, created.text);
  const id = created.json.upload.id;

  const send = (chunk, offset) => fetch(`${base}/api/v1/uploads/${id}`, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/octet-stream', 'x-tgg-offset': String(offset) },
    body: chunk,
  });

  assert.equal((await send(chunks[0], 0)).status, 200);
  const gap = await send(chunks[1], 999);
  assert.equal(gap.status, 409);
  assert.equal((await send(chunks[1], chunks[0].length)).status, 200);
  assert.equal((await send(chunks[2], chunks[0].length + chunks[1].length)).status, 200);

  const completed = await api(`/api/v1/uploads/${id}/complete`, { method: 'POST' });
  assert.equal(completed.status, 201, completed.text);
  assert.equal(completed.json.asset.sha256, sha256(payload));
  const delivered = await fetch(base + '/assets/demo/assets/chunked.bin');
  assert.equal(Buffer.from(await delivered.arrayBuffer()).equals(payload), true);

  const corrupt = Buffer.from('this is not what the digest promised');
  const bad = await api('/api/v1/uploads', {
    method: 'POST',
    body: { key: 'demo/assets/corrupt.bin', size: corrupt.length, sha256: sha256('something else'), type: 'application/octet-stream' },
  });
  assert.equal(bad.status, 201);
  const badId = bad.json.upload.id;
  await fetch(`${base}/api/v1/uploads/${badId}`, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${TOKEN}`, 'x-tgg-offset': '0' },
    body: corrupt,
  });
  const refused = await api(`/api/v1/uploads/${badId}/complete`, { method: 'POST' });
  assert.equal(refused.status, 422);
  assert.equal((await fetch(base + '/assets/demo/assets/corrupt.bin')).status, 404);
});

test('status, logs, panel and backups expose measured state, not invented state', async () => {
  const status = await api('/api/v1/status');
  assert.equal(status.status, 200);
  assert.ok(status.json.requests > 0);
  assert.ok(status.json.storage.bytes > 0);
  assert.equal(status.json.apps, 2);
  assert.equal(typeof status.json.system.freeMemoryBytes, 'number');
  assert.equal(typeof status.json.process.rssBytes, 'number');

  const logs = await api('/api/v1/logs?limit=20');
  assert.equal(logs.status, 200);
  assert.ok(logs.json.entries.some((entry) => entry.message === 'deployment'));
  assert.ok(logs.json.entries.every((entry) => typeof entry.at === 'string'));

  const panel = await fetch(base + '/admin');
  assert.equal(panel.status, 200);
  assert.match(panel.headers.get('content-type'), /text\/html/);
  assert.match(panel.headers.get('content-security-policy'), /default-src/);
  assert.match(panel.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(panel.headers.get('x-frame-options'), 'DENY');
  assert.match(await panel.text(), /TGG Server/);

  const backup = await api('/api/v1/storage/backup', { method: 'POST', body: {} });
  assert.equal(backup.status, 201, backup.text);
  const manifest = JSON.parse(await fs.readFile(join(backup.json.destination, 'manifest.json'), 'utf8'));
  assert.ok(manifest.bytes > 0);
  assert.match(manifest.indexSha256, /^[a-f0-9]{64}$/);
  assert.equal((await fs.stat(join(backup.json.destination, 'objects'))).isDirectory(), true);

  const statusWithBackup = await api('/api/v1/status');
  assert.equal(statusWithBackup.status, 200);
  assert.equal(typeof statusWithBackup.json.backups, 'number');
});

test('quota is enforced and backups restore into a fresh store', async () => {
  const smallDir = await fs.mkdtemp(join(tmpdir(), 'tgg-quota-test-'));
  const small = await new LocalStorage({ dataDir: smallDir, quotaBytes: 100 }).init();
  await assert.rejects(
    small.put('big.bin', Buffer.alloc(200), { type: 'application/octet-stream' }),
    /quota/i,
  );
  assert.deepEqual(small.list(), []);

  const stored = await small.put('ok.txt', Buffer.from('fits'), { type: 'text/plain' });
  assert.equal(stored.size, 4);

  // Two concurrent writes must not both pass the same quota window.
  const concurrentDir = await fs.mkdtemp(join(tmpdir(), 'tgg-quota-race-test-'));
  const raced = await new LocalStorage({ dataDir: concurrentDir, quotaBytes: 100 }).init();
  const writes = await Promise.allSettled([
    raced.put('one.bin', Buffer.alloc(80, 1)),
    raced.put('two.bin', Buffer.alloc(80, 2)),
  ]);
  assert.equal(writes.filter((write) => write.status === 'fulfilled').length, 1, 'exactly one concurrent write fits');
  assert.ok((await raced.usage()).bytes <= 100, 'committed bytes stay within the quota');
  await fs.rm(concurrentDir, { recursive: true, force: true });
  const backup = await small.backup(join(smallDir, 'backups'));
  assert.equal(backup.manifest.files, 1);

  const restoredDir = await fs.mkdtemp(join(tmpdir(), 'tgg-restore-test-'));
  const restored = await new LocalStorage({ dataDir: restoredDir, quotaBytes: 100 }).init();
  await restored.restore(backup.destination);
  assert.equal((await restored.read('ok.txt')).entry.sha256, stored.sha256);

  await fs.rm(smallDir, { recursive: true, force: true });
  await fs.rm(restoredDir, { recursive: true, force: true });
});

test('an app receives heavy assets from storage at its own URL base path', async () => {
  assert.equal((await api('/api/v1/apps', { method: 'POST', body: { id: 'asset-base', name: 'Asset Base' } })).status, 201);
  const build = await makeBuild('asset-base', '<h1>asset base</h1>');
  assert.equal((await api('/api/v1/apps/asset-base/deploy', { method: 'POST', body: { directory: build, version: 'v1' } })).status, 201);

  // The build carries code only. The avatar lives in storage at exactly the URL
  // path the application requests, which is what the Living City split uses.
  const avatar = Buffer.from('canonical-avatar-bytes');
  const before = (await api('/api/v1/status')).json.storageFallbacks;
  const stored = await fetch(base + '/api/v1/storage/assets/asset-base/assets/canonical-avatar.glb', {
    method: 'PUT', headers: { authorization: `Bearer ${TOKEN}` }, body: avatar,
  });
  assert.equal(stored.status, 201);
  assert.equal((await fs.stat(join(dataDir, 'apps', 'asset-base', 'deployments', 'v1', 'assets', 'canonical-avatar.glb')).catch(() => null)), null, 'the heavy file is not in the deployment');

  const rootRedirect = await fetch(base + '/apps/asset-base', { redirect: 'manual' });
  assert.equal(rootRedirect.status, 308);
  assert.equal(rootRedirect.headers.get('location'), '/apps/asset-base/');

  const fallback = await fetch(base + '/apps/asset-base/assets/canonical-avatar.glb');
  assert.equal(fallback.status, 200);
  assert.equal(fallback.headers.get('x-tgg-source'), 'storage', 'the request reached the storage fallback');
  assert.equal(fallback.headers.get('content-type'), 'model/gltf-binary');
  assert.equal(Buffer.from(await fallback.arrayBuffer()).equals(avatar), true);

  const ranged = await fetch(base + '/apps/asset-base/assets/canonical-avatar.glb', { headers: { range: 'bytes=2-5' } });
  assert.equal(ranged.status, 206);
  assert.equal(Buffer.from(await ranged.arrayBuffer()).equals(avatar.subarray(2, 6)), true);

  const code = await fetch(base + '/apps/asset-base/assets/app.js');
  assert.equal(code.status, 200);
  assert.equal(code.headers.get('x-tgg-source'), 'deployment');
  const status = await api('/api/v1/status');
  assert.equal(status.json.storageFallbacks, before + 2, 'the full and ranged fallback requests both reached storage');
});

test('a full backup refuses a data directory already held by another operation', async () => {
  const destination = await fs.mkdtemp(join(tmpdir(), 'tgg-backup-lock-'));
  const locks = new DurableLocks({ dataDir });
  const held = await locks.acquire({ operation: 'deploy demo' });
  try {
    await assert.rejects(
      createFullBackup({ dataDir, destinationRoot: destination, lockWaitMs: 100 }),
      (error) => error.code === 'TGG_LOCK_BUSY' && error.details.holder.pid === process.pid,
    );
  } finally {
    await locks.release(held);
    await fs.rm(destination, { recursive: true, force: true });
  }
});

test('a stale backup lock left by a dead process is recovered', async () => {
  const destination = await fs.mkdtemp(join(tmpdir(), 'tgg-backup-stale-'));
  const lockDir = join(dataDir, '.locks', 'data');
  await fs.mkdir(lockDir, { recursive: true });
  await fs.writeFile(join(lockDir, 'meta.json'), JSON.stringify({
    token: 'stale-token',
    resource: 'global',
    operation: 'backup',
    owner: 'dead-process',
    pid: 99999999,
    host: os.hostname(),
    acquiredAt: new Date(0).toISOString(),
    expiresAt: new Date(0).toISOString(),
  }));
  const backup = await createFullBackup({ dataDir, destinationRoot: destination, retain: 10, lockWaitMs: 1000 });
  assert.equal(backup.verification.ok, true);
  assert.equal(await fs.stat(lockDir).then(() => true, () => false), false);
  await fs.rm(destination, { recursive: true, force: true });
});

test('a full backup restores the registry, deployments and storage into a separate directory', async () => {
  const backup = await createFullBackup({ dataDir, retain: 10 });
  assert.ok(backup.manifest.files.length > 0);
  assert.ok(backup.manifest.counts.apps >= 3, 'demo, other and asset-base are backed up');
  assert.ok(backup.manifest.files.some((file) => file.path === 'config.json'));
  assert.ok(backup.manifest.files.some((file) => file.path === 'apps.json'));
  assert.ok(backup.manifest.files.some((file) => file.path.startsWith('apps/demo/deployments/')));
  assert.ok(backup.manifest.files.some((file) => file.path.startsWith('storage/objects/')));
  assert.equal(backup.manifest.excluded.includes('admin.token'), true);

  const verified = await verifyBackup(backup.destination);
  assert.equal(verified.ok, true, JSON.stringify(verified));

  const target = join(tmpdir(), `tgg-full-restore-${randomUUID()}`);
  const restored = await restoreFullBackup({ source: backup.destination, target, liveDir: dataDir });
  assert.equal(restored.restored, true);
  assert.equal(restored.target, target);
  assert.ok(restored.apps.length >= 3);
  assert.ok(restored.storage.bytes > 0);

  // The restored installation serves both code and a storage-fallback asset.
  const restoredServer = await createTggServer({ dataDir: target, adminToken: TOKEN, port: 0 });
  try {
    assert.equal((await fetch(restoredServer.url + '/apps/demo/')).status, 200);
    const avatar = await fetch(restoredServer.url + '/apps/asset-base/assets/canonical-avatar.glb');
    assert.equal(avatar.status, 200);
    assert.equal(avatar.headers.get('x-tgg-source'), 'storage');
    assert.equal(await avatar.text(), 'canonical-avatar-bytes');
  } finally {
    await restoredServer.close();
  }

  // The live installation was never the target and still serves.
  assert.equal((await fetch(base + '/apps/demo/')).status, 200);
  await assert.rejects(
    restoreFullBackup({ source: backup.destination, target: dataDir, liveDir: dataDir }),
    /separate directory/i,
  );
  await fs.rm(target, { recursive: true, force: true });

  // A tampered backup fails verification and will not restore.
  const tampered = await fs.mkdtemp(join(tmpdir(), 'tgg-tampered-backup-'));
  await fs.cp(backup.destination, tampered, { recursive: true });
  const object = backup.manifest.files.find((file) => file.path.startsWith('storage/objects/'));
  await fs.writeFile(join(tampered, object.path), 'corrupted');
  const bad = await verifyBackup(tampered);
  assert.equal(bad.ok, false);
  assert.ok(bad.hashMismatches.length > 0 || bad.missingFiles.length > 0);
  await assert.rejects(
    restoreFullBackup({ source: tampered, target: join(tmpdir(), `tgg-bad-restore-${randomUUID()}`), liveDir: dataDir }),
    /verification failed/i,
  );
  await fs.rm(tampered, { recursive: true, force: true });
});

test('backup inventory, API verification and retention report real state', async () => {
  const list = await api('/api/v1/backups');
  assert.equal(list.status, 200);
  assert.ok(list.json.backups.length >= 1);
  assert.ok(list.json.backups.every((entry) => entry.files > 0 && entry.bytes > 0));

  const created = await api('/api/v1/backups', { method: 'POST', body: { retain: 10 } });
  assert.equal(created.status, 201, created.text);
  const name = created.json.destination.split('/').pop();
  const verified = await api('/api/v1/backups/verify', { method: 'POST', body: { source: name } });
  assert.equal(verified.status, 200, verified.text);
  assert.equal(verified.json.ok, true);

  const apiTarget = join(tmpdir(), `tgg-api-restore-${randomUUID()}`);
  const restored = await api('/api/v1/backups/restore', { method: 'POST', body: { source: name, target: apiTarget } });
  assert.equal(restored.status, 201, restored.text);
  assert.equal(restored.json.target, apiTarget);
  assert.equal((await fs.stat(join(apiTarget, 'apps.json'))).isFile(), true);
  await fs.rm(apiTarget, { recursive: true, force: true });

  const before = (await listBackups(join(dataDir, 'backups'))).length;
  await createFullBackup({ dataDir, retain: 1 });
  const after = await listBackups(join(dataDir, 'backups'));
  assert.equal(after.length, 1, `retention kept one of ${before + 1} full backups`);
});

test('ZIP deployment validates, stages, activates and preserves rollback and backup history', async () => {
  assert.equal((await api('/api/v1/apps', { method: 'POST', body: { id: 'zip-app', name: 'ZIP App' } })).status, 201);
  const baseline = await makeBuild('zip-baseline', '<h1>baseline</h1>');
  assert.equal((await api('/api/v1/apps/zip-app/deploy', { method: 'POST', body: { directory: baseline, version: 'v1' } })).status, 201);

  const archive = makeZip([
    { name: 'world.html', data: '<h1>zip world</h1><script src="./assets/app.js"></script>' },
    { name: 'assets/app.js', data: 'console.log("zip");' },
    { name: 'tgg.app.json', data: JSON.stringify({ entry: 'world.html', cache: { immutable: ['assets/'] } }) },
  ]);
  const upload = (body, query = '') => fetch(`${base}/api/v1/apps/zip-app/deploy/zip${query}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/zip' },
    body,
  });

  const inspected = await upload(archive, '?inspect=1');
  const inspectedText = await inspected.text();
  assert.equal(inspected.status, 200, inspectedText);
  const inspection = JSON.parse(inspectedText);
  assert.equal(inspection.activated, false);
  assert.equal(inspection.inventory.length, 3);
  assert.equal(inspection.entry, 'world.html');
  assert.equal((await api('/api/v1/apps/zip-app')).json.app.current, 'v1', 'inspection does not activate');

  const deployed = await upload(archive, '?version=zip-v1');
  const deployedText = await deployed.text();
  assert.equal(deployed.status, 201, deployedText);
  const result = JSON.parse(deployedText);
  assert.equal(result.deployment.version, 'zip-v1');
  assert.equal(result.deployment.inventory.length, 3);
  assert.equal((await fetch(base + '/apps/zip-app/world.html')).status, 200);
  assert.equal(await (await fetch(base + '/apps/zip-app/world.html')).text(), '<h1>zip world</h1><script src="./assets/app.js"></script>');
  assert.equal((await fetch(base + '/apps/zip-app/assets/app.js')).status, 200);

  assert.equal((await api('/api/v1/apps/zip-app/rollback', { method: 'POST', body: { version: 'v1' } })).status, 200);
  assert.equal(await (await fetch(base + '/apps/zip-app/')).text(), '<h1>baseline</h1>');

  const backup = await createFullBackup({ dataDir, retain: 10 });
  assert.ok(backup.manifest.files.some((file) => file.path === 'apps/zip-app/deployments/zip-v1/world.html'));
  assert.ok(backup.manifest.files.some((file) => file.path === 'apps/zip-app/deployments/v1/index.html'));
});

test('dangerous ZIP archives are rejected without changing the active deployment', async () => {
  const current = (await api('/api/v1/apps/zip-app')).json.app.current;
  const upload = (body) => fetch(base + '/api/v1/apps/zip-app/deploy/zip', {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/zip' },
    body,
  });
  const attacks = [
    ['traversal', makeZip([{ name: '../escape.txt', data: 'outside' }])],
    ['absolute path', makeZip([{ name: '/absolute.txt', data: 'outside' }])],
    ['symlink', makeZip([{ name: 'link', data: 'target', mode: 0o120777 }])],
    ['duplicate path', makeZip([{ name: 'same.txt', data: 'one' }, { name: 'same.txt', data: 'two' }])],
    ['bad CRC', makeZip([{ name: 'bad.txt', data: 'payload', crcOverride: 0 }])],
    ['truncated archive', makeZip([{ name: 'index.html', data: '<h1>x</h1>' }]).subarray(0, -7)],
    ['missing entry', makeZip([{ name: 'tgg.app.json', data: JSON.stringify({ entry: 'missing.html' }) }])],
    ['empty body', Buffer.alloc(0)],
  ];
  for (const [name, body] of attacks) {
    const response = await upload(body);
    assert.equal(response.status, 422, name);
  }
  assert.equal((await api('/api/v1/apps/zip-app')).json.app.current, current, 'failed archives never activate');
  assert.equal(await (await fetch(base + '/apps/zip-app/')).text(), '<h1>baseline</h1>');
  assert.equal((await fs.stat(join(dataDir, 'escape.txt')).catch(() => null)), null, 'traversal did not escape staging');
});

test('concurrent deployments for one app serialize without losing history', async () => {
  const dir = await fs.mkdtemp(join(tmpdir(), 'tgg-lock-test-'));
  const engine = await new DeploymentEngine({ dataDir: dir }).init();
  await engine.createApp({ id: 'locked-app', name: 'Locked app' });
  const first = await makeBuild('lock-first', '<h1>first</h1>');
  const second = await makeBuild('lock-second', '<h1>second</h1>');
  await Promise.all([
    engine.deploy({ appId: 'locked-app', directory: first, version: 'one' }),
    engine.deploy({ appId: 'locked-app', directory: second, version: 'two' }),
  ]);
  const deployments = engine.deployments('locked-app');
  assert.equal(deployments.length, 2);
  assert.deepEqual(deployments.map((deployment) => deployment.version).sort(), ['one', 'two']);
  // Two concurrent deploys have no defined winner: whichever the lock admits
  // last becomes current. What must hold is that both survive and that the
  // pointer names one of them.
  assert.ok(['one', 'two'].includes(engine.getApp('locked-app').current));
  const current = engine.getApp('locked-app').current;
  const expectedBody = current === 'one' ? '<h1>first</h1>' : '<h1>second</h1>';
  assert.equal(await fs.readFile(join(engine.deploymentDir('locked-app', current), 'index.html'), 'utf8'), expectedBody);
  await fs.rm(dir, { recursive: true, force: true });
});

test('a viewer token can read but cannot write or administer', async () => {
  const status = await api('/api/v1/status', { auth: VIEWER_TOKEN });
  assert.equal(status.status, 200);
  const write = await api('/api/v1/apps', { method: 'POST', auth: VIEWER_TOKEN, body: { id: 'viewer-write', name: 'Viewer' } });
  assert.equal(write.status, 403);
  const upload = await fetch(base + '/api/v1/storage/assets/viewer.bin', {
    method: 'PUT', headers: { authorization: `Bearer ${VIEWER_TOKEN}` }, body: Buffer.from('no'),
  });
  assert.equal(upload.status, 403);
  const backup = await api('/api/v1/backups', { method: 'POST', auth: VIEWER_TOKEN, body: {} });
  assert.equal(backup.status, 403);
});

test('login is rate limited per address', () => {
  let clock = 0;
  const auth = createAuth({ adminToken: TOKEN, loginLimit: 2, loginWindowMs: 1000, now: () => clock });
  assert.equal(auth.login('wrong-token-wrong-token', '10.0.0.1'), null);
  assert.equal(auth.login('wrong-token-wrong-token', '10.0.0.1'), null);
  assert.throws(() => auth.login(TOKEN, '10.0.0.1'), (error) => error.code === 'TGG_RATE_LIMITED');
  clock = 1001;
  assert.equal(auth.login('wrong-token-wrong-token', '10.0.0.1'), null, 'the window expires');
});

test('cookies cannot authenticate any management request', async () => {
  const refused = await fetch(base + '/api/v1/apps', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: 'tgg_session=forged-session' },
    body: JSON.stringify({ id: 'cookie-write', name: 'Cookie Write' }),
  });
  assert.equal(refused.status, 401);
  assert.match((await refused.json()).error, /Bearer token/);

  const read = await fetch(base + '/api/v1/status', { headers: { cookie: 'tgg_session=forged-session' } });
  assert.equal(read.status, 401, 'a hosted app cannot borrow a read session either');

  const allowed = await fetch(base + '/api/v1/apps', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: 'tgg_session=forged-session', authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify({ id: 'cookie-write', name: 'Cookie Write' }),
  });
  assert.equal(allowed.status, 201, 'the Bearer token authorises the same write');
});

test('strict control/app planes reject unknown hosts and cross-origin management', async (t) => {
  const planeDir = await fs.mkdtemp(join(tmpdir(), 'tgg-plane-test-'));
  const planeServer = await createTggServer({
    dataDir: planeDir,
    adminToken: TOKEN,
    host: '127.0.0.1',
    port: 0,
    controlHost: 'control.test',
    appHost: 'apps.test',
    controlOrigin: 'http://control.test',
    appOrigin: 'http://apps.test',
  });
  t.after(async () => {
    await planeServer.close();
    await fs.rm(planeDir, { recursive: true, force: true });
  });
  const request = (pathname, { host = 'control.test', headers = {}, method = 'GET', body } = {}) => new Promise((resolve, reject) => {
    const payload = body == null ? null : Buffer.from(body);
    const req = http.request({
      hostname: '127.0.0.1', port: planeServer.port, path: pathname, method,
      agent: false,
      headers: {
        host,
        connection: 'close',
        ...(payload ? { 'content-length': payload.length } : {}),
        ...headers,
      },
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text || 'null'); } catch { json = null; }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', reject);
    req.end(payload || undefined);
  });
  const admin = { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' };
  const build = await makeBuild('plane-app', '<h1>plane app</h1>');

  assert.equal((await request('/api/v1/apps', {
    method: 'POST', headers: admin, body: JSON.stringify({ id: 'plane-app', name: 'Plane App' }),
  })).status, 201);
  assert.equal((await request('/api/v1/apps/plane-app/deploy', {
    method: 'POST', headers: admin, body: JSON.stringify({ directory: build, version: 'v1' }),
  })).status, 201);

  assert.equal((await request('/admin')).status, 200, 'panel lives on the control host');
  assert.equal((await request('/admin', { host: 'apps.test' })).status, 404, 'panel is not on the app host');
  assert.equal((await request('/apps/plane-app/')).status, 403, 'control host does not serve hosted apps');
  assert.equal((await request('/apps/plane-app/', { host: 'apps.test' })).status, 200);
  assert.equal((await request('/api/v1/status', { host: 'apps.test' })).status, 404, 'app host cannot reach management API');
  assert.equal((await request('/api/v1/status')).status, 401, 'control API still requires Bearer auth');
  assert.equal((await request('/api/v1/status', { headers: { authorization: `Bearer ${TOKEN}` } })).status, 200);
  assert.equal((await request('/health', { host: 'apps.test' })).status, 200);
  assert.equal((await request('/api/v1/health', { host: 'apps.test' })).status, 404);
  assert.equal((await request('/health', { host: 'unknown.test' })).status, 421, 'unknown Host is refused');

  const appOrigin = await request('/api/v1/status', {
    headers: { authorization: `Bearer ${TOKEN}`, origin: 'http://apps.test' },
  });
  assert.equal(appOrigin.status, 403, 'application origin cannot call management API');
  assert.equal(appOrigin.headers['access-control-allow-origin'], undefined);
  assert.equal((await request('/api/v1/auth/login', {
    method: 'POST',
    headers: { origin: 'http://control.test', 'content-type': 'application/json' },
    body: JSON.stringify({ token: TOKEN }),
  })).status, 200, 'control origin can sign in');
  const controlOrigin = await request('/api/v1/status', {
    headers: { authorization: `Bearer ${TOKEN}`, origin: 'http://control.test' },
  });
  assert.equal(controlOrigin.status, 200);
  assert.equal(controlOrigin.headers['access-control-allow-origin'], 'http://control.test');
  assert.equal(controlOrigin.headers['access-control-allow-credentials'], 'false');
  assert.equal((await request('/api/v1/auth/login', {
    method: 'POST',
    headers: { origin: 'http://apps.test', 'content-type': 'application/json' },
    body: JSON.stringify({ token: TOKEN }),
  })).status, 403, 'application origin cannot log in to the control plane');

  const preflight = await request('/api/v1/status', {
    method: 'OPTIONS', headers: { origin: 'http://control.test' },
  });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers['access-control-allow-methods'], /GET/);
  assert.equal((await request('/api/v1/status', {
    method: 'OPTIONS', headers: { origin: 'http://apps.test' },
  })).status, 403);

  await fs.rm(build, { recursive: true, force: true });
});

test('retention previews, protects the current snapshot, and deletes only old snapshots', async () => {
  await api('/api/v1/apps', { method: 'POST', body: { id: 'retention-app', name: 'Retention App' } });
  for (const version of ['r1', 'r2', 'r3', 'r4']) {
    const build = await makeBuild(`retention-${version}`, `<h1>${version}</h1>`);
    const deployed = await api('/api/v1/apps/retention-app/deploy', {
      method: 'POST', body: { directory: build, version },
    });
    assert.equal(deployed.status, 201);
    await fs.rm(build, { recursive: true, force: true });
  }
  assert.equal((await api('/api/v1/apps/retention-app/rollback', {
    method: 'POST', body: { version: 'r1' },
  })).status, 200);
  assert.equal((await api('/api/v1/apps/retention-app/deployments/r2/protection', {
    method: 'POST', body: { protected: true },
  })).json.deployment.protected, true);

  const preview = await api('/api/v1/apps/retention-app/retention', {
    method: 'POST', body: { retain: 1, apply: false },
  });
  assert.equal(preview.status, 200);
  assert.equal(preview.json.applied, false);
  assert.equal(preview.json.current, 'r1');
  assert.deepEqual([...preview.json.keep].sort(), ['r1', 'r2', 'r4']);
  assert.deepEqual(preview.json.remove.map((item) => item.version), ['r3']);
  assert.notEqual(await fs.stat(join(dataDir, 'apps', 'retention-app', 'deployments', 'r3')).catch(() => null), null, 'a preview does not delete');
  assert.equal((await api('/api/v1/apps/retention-app')).json.app.deployments.length, 4);

  const applied = await api('/api/v1/apps/retention-app/retention', {
    method: 'POST', body: { retain: 1, apply: true },
  });
  assert.equal(applied.status, 200);
  assert.equal(applied.json.applied, true);
  assert.deepEqual(applied.json.removed.map((item) => item.version), ['r3']);
  assert.equal(applied.json.failed.length, 0);
  assert.equal(await fs.stat(join(dataDir, 'apps', 'retention-app', 'deployments', 'r3')).catch(() => null), null);
  assert.equal(await (await fetch(base + '/apps/retention-app/')).text(), '<h1>r1</h1>', 'current survives cleanup');
  const detail = (await api('/api/v1/apps/retention-app')).json.app;
  assert.equal(detail.current, 'r1');
  assert.deepEqual(detail.deployments.map((item) => item.version).sort(), ['r1', 'r2', 'r4']);
  assert.equal(detail.deployments.find((item) => item.version === 'r2').protected, true);

  const invalid = await api('/api/v1/apps/retention-app/retention', {
    method: 'POST', body: { retain: 0, apply: false },
  });
  assert.equal(invalid.status, 422);
  const viewer = await api('/api/v1/apps/retention-app/retention', {
    method: 'POST', auth: VIEWER_TOKEN, body: { retain: 1, apply: true },
  });
  assert.equal(viewer.status, 403);

  const destination = await fs.mkdtemp(join(tmpdir(), 'tgg-retention-backup-'));
  const backup = await createFullBackup({ dataDir, destinationRoot: destination, retain: 10 });
  assert.equal(backup.verification.ok, true);
  assert.ok(backup.manifest.files.some((file) => file.path === 'apps/retention-app/deployments/r1/index.html'));
  assert.equal(backup.manifest.files.some((file) => file.path.startsWith('apps/retention-app/deployments/r3/')), false);
  await fs.rm(destination, { recursive: true, force: true });
});

test('retention recovery restores a staged snapshot and finishes a committed cleanup', async (t) => {
  const dir = await fs.mkdtemp(join(tmpdir(), 'tgg-retention-recovery-'));
  t.after(async () => { await fs.rm(dir, { recursive: true, force: true }); });
  const engine = await new DeploymentEngine({ dataDir: dir }).init();
  await engine.createApp({ id: 'recovery-app', name: 'Recovery App' });
  for (const version of ['r1', 'r2']) {
    const build = await makeBuild(`recovery-${version}`, `<h1>${version}</h1>`);
    await engine.deploy({ appId: 'recovery-app', directory: build, version });
    await fs.rm(build, { recursive: true, force: true });
  }
  const appRoot = join(dir, 'apps', 'recovery-app');
  const deploymentsRoot = join(appRoot, 'deployments');
  const trashRoot = join(appRoot, 'trash');
  const journalFile = join(appRoot, 'retention.json');
  await fs.mkdir(trashRoot, { recursive: true });

  const stagedTrash = join(trashRoot, 'r1-staged');
  await fs.rename(join(deploymentsRoot, 'r1'), stagedTrash);
  await fs.writeFile(journalFile, JSON.stringify({
    version: 1,
    appId: 'recovery-app',
    status: 'staged',
    remove: [{ version: 'r1', directory: join(deploymentsRoot, 'r1'), trash: stagedTrash, bytes: 1 }],
  }));
  await engine.retention('recovery-app', { retain: 5, apply: true });
  assert.notEqual(await fs.stat(join(deploymentsRoot, 'r1')).catch(() => null), null, 'staged snapshot is restored while the registry still owns it');
  assert.equal(await fs.stat(journalFile).catch(() => null), null, 'the recovered journal is removed');

  await fs.mkdir(trashRoot, { recursive: true });
  const committedTrash = join(trashRoot, 'r1-committed');
  await fs.rename(join(deploymentsRoot, 'r1'), committedTrash);
  const app = engine.getApp('recovery-app');
  app.deployments = app.deployments.filter((deployment) => deployment.version !== 'r1');
  await engine.save();
  await fs.writeFile(journalFile, JSON.stringify({
    version: 1,
    appId: 'recovery-app',
    status: 'committed',
    remove: [{ version: 'r1', directory: join(deploymentsRoot, 'r1'), trash: committedTrash, bytes: 1 }],
  }));
  await engine.retention('recovery-app', { retain: 5, apply: true });
  assert.equal(await fs.stat(committedTrash).catch(() => null), null, 'committed quarantine data is removed');
  assert.equal(await fs.stat(journalFile).catch(() => null), null);
  assert.equal(engine.getApp('recovery-app').current, 'r2', 'the current pointer is untouched');
});

test('range parsing is strict and the server shuts down cleanly', async () => {
  assert.deepEqual(parseRange('bytes=0-9', 100), { start: 0, end: 9 });
  assert.deepEqual(parseRange('bytes=90-', 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange('bytes=-10', 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange('bytes=0-0,5-6', 100), { invalid: true });
  assert.deepEqual(parseRange('bytes=100-', 100), { invalid: true });

  await server.close();
  await assert.rejects(fetch(base + '/api/v1/health'));
  await assert.rejects(fetch(base + '/api/v1/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: TOKEN }),
  }));
  server = null;
});
