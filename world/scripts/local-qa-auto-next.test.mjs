import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import test from 'node:test';
import { batchBrowserEnvironment, BuildProbeTimeout, parseArgs, runBatch, TASKS, verifyBuild } from './local-qa-auto-next.mjs';

import { localQaLaunchMode } from './local-qa-browser-guard.mjs';

const sha = 'a'.repeat(40);
const options = { sha, url: 'http://127.0.0.1:41918/world.html' };
const same = async () => 'entry-hash';
const pass = async () => ({ code: 0 });
const ids = () => TASKS.map(t => t.id);
const states = receipt => receipt.tasks.map(t => t.outcome);

test('CLI rejects arbitrary target, shell inputs, credentials, and short SHAs', () => {
  for (const url of ['https://127.0.0.1:41918/world.html', 'http://localhost:41918/world.html',
    'http://127.0.0.1:41918/world.html?x=1', 'http://127.0.0.1:65536/world.html',
    'http://127.0.0.1:41918@studio.example/world.html', 'http://127.0.0.1:41918/other.html',
    'http://127.0.0.1:41918/world.html#frag', 'http://192.168.1.2:41918/world.html']) {
    assert.throws(() => parseArgs(['--url', url, '--expect-sha', sha]), /dedicated/);
  }
  assert.throws(() => parseArgs(['--url', options.url, '--expect-sha', '1234567']), /full lowercase/);
  assert.throws(() => parseArgs(['--script', 'command']), /Unknown/);
  assert.throws(() => parseArgs(['--url', options.url, '--expect-sha', sha, '--dry-run', '--dry-run']), /repeated/);
});

test('headed preview is explicit; both children get the same fixed launch mode', async () => {
  const flags = ['--url', options.url, '--expect-sha', sha];
  assert.equal(parseArgs(flags).show, undefined);
  assert.equal(parseArgs([...flags, '--show']).show, true);
  assert.throws(() => parseArgs([...flags, '--show', '--show']), /repeated/);
  assert.deepEqual(localQaLaunchMode(batchBrowserEnvironment(false)), { headless: true });
  assert.deepEqual(localQaLaunchMode(batchBrowserEnvironment(true)), { headless: false });
  assert.deepEqual(localQaLaunchMode({ TGG_QA_SHOW: '1' }), {});
  assert.deepEqual(localQaLaunchMode({ ...batchBrowserEnvironment(false), TGG_SHOW: '1' }), { headless: true });
  const dry = await runBatch(parseArgs([...flags, '--dry-run', '--show']));
  assert.equal(dry.browserMode, 'headed');
  assert.equal(dry.outcome, 'dry-run');
});

test('dry-run does not probe, execute, or claim a pass', async () => {
  const unexpected = () => { assert.fail('dry-run must not touch tools'); };
  const receipt = await runBatch({ ...options, dryRun: true }, { verify: unexpected, execute: unexpected, output: unexpected });
  assert.equal(receipt.outcome, 'dry-run');
  assert.equal(receipt.browserMode, 'headless');
  assert.equal(receipt.entrySha256, null);
  assert.deepEqual(states(receipt), ['planned', 'planned', 'planned']);
});

test('normal task failure advances but the overall receipt is still non-green', async () => {
  const called = [];
  const receipt = await runBatch(options, { verify: same, execute: async task => {
    called.push(task.id);
    return { code: called.length === 1 ? 1 : 0 };
  }});
  assert.deepEqual(called, ids());
  assert.equal(receipt.outcome, 'fail');
  assert.deepEqual(states(receipt), ['fail', 'pass', 'pass']);
});

test('a pin mismatch after a task blocks the remaining queue', async () => {
  let n = 0;
  const receipt = await runBatch(options, { verify: async () => ++n === 1 ? 'first' : 'different', execute: pass });
  assert.equal(receipt.outcome, 'stopped');
  assert.match(receipt.reason, /changed/);
  assert.deepEqual(states(receipt), ['interrupted', 'not-run', 'not-run']);
});

test('a bad pin before the first task starts nothing', async () => {
  const receipt = await runBatch(options, { verify: async () => { throw new Error('manifest mismatch'); },
    execute: async () => assert.fail('must not launch a child') });
  assert.equal(receipt.outcome, 'stopped');
  assert.deepEqual(states(receipt), ['not-run', 'not-run', 'not-run']);
});

const waitForStop = signal => new Promise(resolve => {
  if (signal.aborted) resolve({ code: 2 });
  else signal.addEventListener('abort', () => resolve({ code: 2 }), { once: true });
});

test('the active task receives user cancel and later tasks stay skipped', async () => {
  const controller = new AbortController();
  const receipt = await runBatch(options, { verify: same, signal: controller.signal, execute: (_, __, signal) => {
    setImmediate(() => controller.abort(new Error('user stopped')));
    return waitForStop(signal);
  }});
  assert.equal(receipt.reason, 'user stopped');
  assert.deepEqual(states(receipt), ['interrupted', 'not-run', 'not-run']);
});

test('build loss during a long task cancels it without waiting until the next one', async () => {
  let n = 0;
  const receipt = await runBatch(options, { verify: async () => {
    if (++n > 1) throw new Error('local server stopped');
    return 'first';
  }, execute: (_, __, signal) => waitForStop(signal), intervalMs: 2 });
  assert.equal(receipt.reason, 'local server stopped');
  assert.deepEqual(states(receipt), ['interrupted', 'not-run', 'not-run']);
});

test('deadline aborts the run instead of pretending a stalled child failed normally', async () => {
  const receipt = await runBatch(options, { verify: same, execute: (_, __, signal) => waitForStop(signal), attemptMs: 20 });
  assert.match(receipt.reason, /time limit/);
  assert.deepEqual(states(receipt), ['interrupted', 'not-run', 'not-run']);
});

test('real loopback preflight pins HTML, fails wrong revision, and forbids redirects', async t => {
  let mode = 'good';
  let otherHits = 0;
  const html = '<!doctype html><title>Disposable World QA</title>';
  const server = createServer((req, res) => {
    if (req.url === '/tgg-preview-build.json') return res.end(JSON.stringify({ commit: mode === 'wrong' ? 'b'.repeat(40) : sha }));
    if (req.url === '/world.html' && mode === 'redirect') return res.writeHead(302, { location: '/not-the-world' }).end();
    if (req.url === '/world.html') return res.end(html);
    otherHits++;
    res.end();
  });
  t.after(() => server.close());
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const local = { url: 'http://127.0.0.1:' + server.address().port + '/world.html', sha };
  const signal = new AbortController().signal;
  assert.equal(await verifyBuild(local, signal), createHash('sha256').update(html).digest('hex'));
  mode = 'wrong';
  await assert.rejects(verifyBuild(local, signal), /pinned revision/);
  mode = 'redirect';
  await assert.rejects(verifyBuild(local, signal));
  assert.equal(otherHits, 0);
});

test('resuming at south requires a matched extra pin and never credits the earlier check', async () => {
  const flags = ['--url', options.url, '--expect-sha', sha];
  assert.throws(() => parseArgs([...flags, '--start-at', TASKS[1].id]), /trusted --expect-entry-sha256/);
  assert.throws(() => parseArgs([...flags, '--start-at']), /Missing flag value/);
  const entry = 'e'.repeat(64);
  assert.throws(() => parseArgs([...flags, '--start-at', 'custom', '--expect-entry-sha256', entry]), /exact supported task/);
  const later = parseArgs([...flags, '--start-at', TASKS[1].id, '--expect-entry-sha256', entry]);
  const launched = [];
  const receipt = await runBatch(later, {
    verify: async () => entry, execute: async task => { launched.push(task.id); return pass(); },
  });
  assert.deepEqual(launched, [TASKS[1].id, TASKS[2].id]);
  assert.equal(receipt.scope, 'suffix');
  assert.equal(receipt.outcome, 'partial-pass');
  assert.deepEqual(states(receipt), ['not-selected', 'pass', 'pass']);
  const blocked = await runBatch(later, { verify: async () => 'wrong', execute: () => assert.fail('must not run') });
  assert.equal(blocked.reasonCode, 'build-entry-mismatch');
  assert.equal(blocked.buildProbeRetries, 0);
  assert.deepEqual(states(blocked), ['not-selected', 'not-run', 'not-run']);
});

async function serveProbe(t, handler) {
  const server = createServer(handler);
  t.after(() => { server.close(); server.closeAllConnections(); });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return { url: 'http://127.0.0.1:' + server.address().port + '/world.html', sha };
}

test('a late game entry gets one full fresh loopback probe, including the manifest', async t => {
  let manifests = 0, entries = 0;
  const local = await serveProbe(t, (req, res) => {
    if (req.url === '/tgg-preview-build.json') { manifests++; return res.end(JSON.stringify({ commit: sha })); }
    if (++entries === 1) return; // Let the first entry request hit its own fetch deadline.
    res.end('Pinned World');
  });
  const launchManifestCounts = [];
  const receipt = await runBatch(local, {
    verify: (opt, signal) => verifyBuild(opt, signal, { timeoutMs: 400 }),
    execute: async () => { launchManifestCounts.push(manifests); return pass(); },
    probeRetryDelayMs: 0,
  });
  assert.equal(launchManifestCounts[0], 2);
  assert.equal(receipt.buildProbeRetries, 1);
  assert.equal(receipt.outcome, 'pass');
  assert.equal(receipt.reasonCode, null);
});

test('two loopback deadlines stop without launching and name the failing endpoint', async t => {
  const local = await serveProbe(t, (_, __) => {});
  const receipt = await runBatch(local, {
    verify: (opt, signal) => verifyBuild(opt, signal, { timeoutMs: 40 }),
    execute: async () => assert.fail('missing evidence is not a pass'),
    probeRetryDelayMs: 0,
  });
  assert.equal(receipt.outcome, 'stopped');
  assert.equal(receipt.buildProbeRetries, 1);
  assert.equal(receipt.reasonCode, 'build-probe-timeout');
  assert.match(receipt.reason, /timed out reading manifest/);
  assert.deepEqual(states(receipt), ['not-run', 'not-run', 'not-run']);
});

test('a different entry observed after a transient watchdog timeout still stops the active task', async () => {
  let n = 0;
  const receipt = await runBatch(options, {
    verify: async () => {
      if (++n === 2) throw new BuildProbeTimeout('game entry', 40);
      return n > 2 ? 'changed' : 'original';
    },
    execute: (_, __, signal) => waitForStop(signal),
    intervalMs: 1, probeRetryDelayMs: 0,
  });
  assert.equal(receipt.outcome, 'stopped');
  assert.equal(receipt.reasonCode, 'build-entry-mismatch');
  assert.equal(receipt.buildProbeRetries, 1);
  assert.deepEqual(states(receipt), ['interrupted', 'not-run', 'not-run']);
  assert.equal(n, 3);
});

test('wrong manifest and other non-timeout failures are never retried', async t => {
  let requests = 0;
  const local = await serveProbe(t, (_, res) => {
    requests++;
    res.end(JSON.stringify({ commit: 'b'.repeat(40) }));
  });
  const receipt = await runBatch(local, { execute: async () => assert.fail('wrong build') });
  assert.equal(requests, 1);
  assert.equal(receipt.buildProbeRetries, 0);
  assert.equal(receipt.reasonCode, 'build-id-mismatch');
  const unavailable = await runBatch(options, {
    verify: async () => { throw new Error('local server unavailable'); },
    execute: async () => assert.fail('missing server'),
  });
  assert.equal(unavailable.buildProbeRetries, 0);
});

test('Cancel during the one bounded retry delay never starts a new probe', async () => {
  let probes = 0;
  const controller = new AbortController();
  const receipt = await runBatch(options, {
    verify: async () => {
      probes++;
      setTimeout(() => controller.abort(new Error('cancelled by owner')), 5);
      throw new BuildProbeTimeout('manifest', 40);
    },
    execute: async () => assert.fail('user cancelled'),
    probeRetryDelayMs: 200,
    signal: controller.signal,
  });
  assert.equal(receipt.reasonCode, 'user-cancelled');
  assert.equal(receipt.reason, 'cancelled by owner');
  assert.equal(probes, 1);
});
