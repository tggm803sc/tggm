import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { get as getHttp } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { connectAuthenticatedCrashCapture, createCrashCapture } from './crash-capture.mjs';
import { hashPassword, normalizeConfig } from './portal-policy.mjs';
import { createBetaPortal } from './server.mjs';
import { BETA_REPORT_SCHEMA, verifyBetaReport } from './reports.mjs';

const pass = 'fixture-not-a-real-password';
const trackPass = 'fixture-track-password';
const today = 1_800_000_000_000;
const day = 86_400_000;
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const cookie = (reply) => reply.headers.get('set-cookie').split(';')[0];
const invite = (track, expiration = today + day) => {
  const key = randomBytes(32).toString('base64url');
  return { key, item: { track, digest: sha(key), expiresAt: new Date(expiration).toISOString() } };
};

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'tgg-beta-test-'));
  const stateDirectory = join(root, 'state');
  const artifactDirectory = join(root, 'staging');
  const now = { time: today };
  const inviteKey = invite('closed-beta');
  const expired = invite('closed-beta', today - day);
  const staff = invite('internal');
  const closed = invite('closed-beta');
  const body = Buffer.from('PK\x03\x04fixture demo ZIP');
  const artifacts = ['internal', 'closed-beta', 'public-preview'].map((track) => ({
    id: 'build-' + track, track, title: 'Build ' + track, commit: 'ab'.repeat(20), changelog: ['Fix dashboard', 'Tune lights'],
    artifact: { id: randomUUID(), filename: track + '.zip', bytes: body.length, sha256: sha(body) },
  }));
  await mkdir(artifactDirectory);
  for (const a of artifacts) await writeFile(join(artifactDirectory, a.artifact.id + '.zip'), body);
  const manifest = {
    trackPasswordHashes: { 'closed-beta': await hashPassword(trackPass), internal: await hashPassword(trackPass) },
    invites: [inviteKey.item, expired.item, staff.item, closed.item], releases: artifacts,
  };
  const keys = generateKeyPairSync('ed25519');
  const base = { manifest, stateDirectory, artifactDirectory, clock: () => now.time,
    signKeyId: 'test-key', signPrivateKey: keys.privateKey.export({ format: 'pem', type: 'pkcs8' }) };
  let portal = await createBetaPortal(base);
  let origin = await portal.listen(0);
  t.after(async () => { await portal.close(); await rm(root, { force: true, recursive: true }); });
  function api(route, { data, session, method, headers, addOrigin = true } = {}) {
    return fetch(origin + '/api/beta/' + route, {
      method: method ?? (data === undefined ? 'GET' : 'POST'), redirect: 'manual',
      headers: { ...(data === undefined ? {} : { 'content-type': 'application/json' }),
        ...(data === undefined || !addOrigin ? {} : { origin }),
        ...(session ? { cookie: session } : {}), ...headers },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  }
  async function restart() { await portal.close(); portal = await createBetaPortal(base); origin = await portal.listen(0); }
  return { api, root, origin, base, keys, body, artifacts, inviteKey, expired, staff, closed, restart, now };
}
const signup = (key, handle = 'testcat', track = 'closed-beta') => ({
  track, handle, password: pass, trackPassword: trackPass, invite: key,
});
const report = {
  schema: BETA_REPORT_SCHEMA, signature: null,
  report: { id: 'fixture-report', createdAt: '2026-12-18T08:28:10.000Z', notes: 'Do not persist this report.' },
};

test('native portal assets, exact host/origin, and restricted changelog/deep-link artifact isolation', async (t) => {
  const { api, origin, body } = await fixture(t);
  const entry = await fetch(origin + '/beta');
  assert.equal(entry.status, 200);
  assert.match(entry.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(await entry.text(), /<h1>Playtest Studio/);
  const module = await fetch(origin + '/beta/crash-capture.mjs');
  assert.equal(module.status, 200);
  assert.match(module.headers.get('content-type'), /javascript/);
  const forged = await new Promise((resolve, reject) => {
    const connection = getHttp(origin + '/api/beta/catalog', { headers: { host: 'forged-host.test' } }, (reply) => {
      reply.resume();
      resolve(reply.statusCode);
    });
    connection.on('error', reject);
  });
  assert.equal(forged, 421);
  assert.equal((await api('signup', { data: {}, addOrigin: false })).status, 403);
  assert.equal((await api('signup', { data: {}, headers: { origin: 'http://forged-host.test' } })).status, 403);
  const guest = await (await api('catalog')).json();
  assert.deepEqual(guest.releases.map((release) => release.track), ['public-preview']);
  assert.equal(guest.tester, null);
  assert.equal((await api('download/build-closed-beta')).status, 404);
  assert.equal((await api('download/build-internal', { method: 'HEAD' })).status, 404);
  const download = await api('download/build-public-preview');
  assert.equal(download.status, 200);
  assert.equal(download.headers.get('cache-control'), 'private, no-store');
  assert.equal(download.headers.get('content-disposition'), 'attachment; filename="public-preview.zip"');
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), body);
});

test('protected signup checks password, track, expiry, concurrent redemption, restart and live access', async (t) => {
  const { api, inviteKey, expired, staff, restart, artifacts, base, body } = await fixture(t);
  assert.equal((await api('signup', { data: signup(expired.key) })).status, 401);
  assert.equal((await api('signup', { data: signup(staff.key) })).status, 401);
  assert.equal((await api('signup', { data: { ...signup(inviteKey.key), trackPassword: pass } })).status, 401);
  const both = await Promise.all([
    api('signup', { data: signup(inviteKey.key, 'fixture-one') }),
    api('signup', { data: signup(inviteKey.key, 'fixture-two') }),
  ]);
  assert.deepEqual(both.map((result) => result.status).sort(), [201, 401]);
  const result = both.find((response) => response.status === 201);
  const session = cookie(result);
  assert.match(result.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  const { tester, releases } = await (await api('catalog', { session })).json();
  assert.deepEqual(releases.map((release) => release.track), ['closed-beta', 'public-preview']);
  assert.equal((await api('download/build-internal', { session })).status, 404);
  const head = await api('download/build-closed-beta', { method: 'HEAD', session });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('x-tgg-sha256'), sha(body));
  assert.equal(head.headers.get('content-length'), String(body.length));
  const file = join(base.artifactDirectory, artifacts[1].artifact.id + '.zip');
  await writeFile(file, Buffer.from(body).fill(36));
  assert.equal((await api('download/build-closed-beta', { session })).status, 503);
  assert.equal((await api('download/build-closed-beta', { session, method: 'HEAD' })).status, 503);

  await restart();
  assert.equal((await api('signup', { data: signup(inviteKey.key) })).status, 401);
  assert.equal((await api('download/build-closed-beta', { session })).status, 404);
  const signedIn = await api('login', { data: { track: 'closed-beta', handle: tester.handle, password: pass } });
  assert.equal(signedIn.status, 200);
  const disk = await readFile(join(base.stateDirectory, 'portal-state.json'), 'utf8');
  assert.doesNotMatch(disk, new RegExp(inviteKey.key + '|' + trackPass + '|' + pass));
  assert.match(disk, /scrypt\$/);
});

test('bounded, opt-in, redacted crash collection and explicit signed export with no report persistence', async (t) => {
  const { api, closed, keys, base, now, restart } = await fixture(t);
  assert.equal((await api('crash', { data: { kind: 'runtime-error', release: null } })).status, 401);
  assert.equal((await api('report/seal', { data: { consent: true, envelope: report } })).status, 401);
  const session = cookie(await api('signup', { data: signup(closed.key) }));
  const event = { kind: 'runtime-error', release: 'build-closed-beta' };
  assert.equal((await api('crash', { session, data: event })).status, 403);
  assert.equal((await api('crash/consent', { session, data: { enabled: true } })).status, 200);
  assert.equal((await api('crash', { session, data: { ...event, stack: 'https://private.example/' } })).status, 400);
  assert.equal((await api('crash', { session, data: { ...event, release: 'build-internal' } })).status, 404);
  for (let count = 0; count < 10; count++) assert.equal((await api('crash', { session, data: event })).status, 201);
  assert.equal((await api('crash', { session, data: event })).status, 429);
  assert.equal((await api('crash/consent', { session, data: { enabled: false } })).status, 200);
  assert.equal((await api('crash', { session, data: event })).status, 403);
  assert.equal((await api('report/seal', { session, data: { consent: false, envelope: report } })).status, 400);
  assert.equal((await api('report/seal', { session, data: { consent: true, envelope: 'a'.repeat(3 * 1024 * 1024) } })).status, 413);
  const signed = await api('report/seal', { session, data: { consent: true, envelope: report } });
  assert.equal(signed.status, 200);
  assert.equal(verifyBetaReport((await signed.json()).envelope, keys.publicKey, 'test-key'), true);
  const disk = join(base.stateDirectory, 'portal-state.json');
  const json = await readFile(disk, 'utf8');
  assert.doesNotMatch(json, /private\.example|persist this report|fixture-report/);
  assert.deepEqual(JSON.parse(json).crashes[0], { ...event, at: now.time });
  const loggedOut = await api('logout', { session, data: {} });
  assert.equal(loggedOut.status, 200);
  assert.match(loggedOut.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await api('report/seal', { session, data: { consent: true, envelope: report } })).status, 401);
  now.time += 8 * day;
  await restart();
  assert.deepEqual(JSON.parse(await readFile(disk, 'utf8')).crashes, []);
});

test('locked state, failed configuration, one-time inventory and release receipt caps', async (t) => {
  const { base, now, artifacts } = await fixture(t);
  await assert.rejects(createBetaPortal(base), { code: 'EEXIST' });
  await assert.rejects(createBetaPortal({ ...base, origin: 'http://example.test' }), /exact HTTPS origin/);
  await assert.rejects(createBetaPortal({ ...base, signPrivateKey: 'invalid' }));
  const badConfig = (change) => normalizeConfig({ ...base.manifest, ...change }, now.time);
  assert.throws(() => badConfig({ trackPasswordHashes: { internal: 'plain-password' } }), /hash/);
  assert.throws(() => badConfig({ invites: Array(251).fill(base.manifest.invites[0]) }), /inventory/);
  assert.throws(() => badConfig({ invites: [invite('internal', now.time + 33 * day).item] }), /invite/);
  assert.throws(() => badConfig({ releases: [{ ...artifacts[0], artifact: { ...artifacts[0].artifact, bytes: 30_000_000 } }] }), /receipt/);
  const local = { ...artifacts[0], artifact: { ...artifacts[0].artifact, source: 'local-staging', bytes: 36_652_232 } };
  assert.equal(badConfig({ releases: [local] }).releases.get(local.id).artifact.bytes, 36_652_232);
  assert.throws(() => badConfig({ releases: [{ ...local, artifact: { ...local.artifact, bytes: 64 * 1024 * 1024 + 1 } }] }), /receipt/);

  assert.throws(() => badConfig({ releases: [...artifacts, { ...artifacts[0], id: 'leak', track: 'public-preview' }] }), /receipt/);
});

test('browser crash listener sends enum and release only after opt-in and stops immediately on revoke', async () => {
  const target = new EventTarget();
  const sent = [];
  const module = createCrashCapture({ target, release: 'build-closed-beta', request: async (path, opts) => {
    const payload = JSON.parse(opts.body);
    sent.push({ path, payload });
    return new Response(JSON.stringify({ enabled: payload.enabled }));
  } });
  const event = new Event('error');
  Object.defineProperty(event, 'message', { get() { throw Error('private field touched'); } });
  target.dispatchEvent(event);
  assert.equal(sent.length, 0);
  await module.setEnabled(true);
  target.dispatchEvent(event);
  assert.deepEqual(sent.map((item) => item.payload), [{ enabled: true }, { kind: 'runtime-error', release: 'build-closed-beta' }]);
  await module.setEnabled(false);
  target.dispatchEvent(event);
  assert.deepEqual(sent.at(-1)?.payload, { enabled: false });
  module.dispose();
});


test('game boot checks session and exact release before enabling even public preview capture', async () => {
  const target = new EventTarget();
  const release = 'public-sample';
  const sent = [];
  let catalog = { releases: [{ id: release }], tester: null };
  const request = async (path, args) => {
    if (path.endsWith('catalog')) return new Response(JSON.stringify(catalog));
    sent.push(JSON.parse(args.body));
    return new Response('{}');
  };
  assert.equal(await connectAuthenticatedCrashCapture({ target, request, release }), null);
  target.dispatchEvent(new Event('error'));
  assert.deepEqual(sent, []);
  catalog = { releases: [{ id: release }], tester: { track: 'public-preview', crashConsent: true } };
  assert.equal(await connectAuthenticatedCrashCapture({ target, request, release: 'other-track' }), null);
  const capture = await connectAuthenticatedCrashCapture({ target, request, release });
  assert.ok(capture);
  target.dispatchEvent(new Event('error'));
  capture.dispose();
  assert.deepEqual(sent, [{ kind: 'runtime-error', release }]);
});


test('static success cannot opt into crash capture and dispose cancels pending enablement', async () => {
  const target = new EventTarget();
  let captured = 0;
  let consentResult = new Response('{}');
  const request = async (path) => {
    if (path.endsWith('/consent')) return consentResult;
    captured++;
    return new Response('{}');
  };
  const capture = createCrashCapture({ target, request });
  await assert.rejects(capture.setEnabled(true), /unconfirmed/);
  target.dispatchEvent(new Event('error'));
  consentResult = new Response('{"enabled":true}');
  const enable = capture.setEnabled(true);
  capture.dispose();
  await enable;
  target.dispatchEvent(new Event('error'));
  assert.equal(captured, 0);
});
