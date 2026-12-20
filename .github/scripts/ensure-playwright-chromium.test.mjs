import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureChromium, missingLibraries } from './ensure-playwright-chromium.mjs';

const quiet = () => {};
test('preinstalled runner libraries avoid apt refresh and still require real probe', async () => {
  const calls = [];
  const result = await ensureChromium({
    install: args => calls.push(args.join(' ')),
    probe: async () => calls.push('probe'), log: quiet,
  });
  assert.equal(result, 'existing-libraries');
  assert.deepEqual(calls, ['install chromium', 'probe']);
});
test('only missing libraries trigger exactly one dependency install and another launch', async () => {
  const calls = [];
  let probes = 0;
  const result = await ensureChromium({
    install: args => calls.push(args.join(' ')),
    probe: async () => {
      calls.push('probe');
      if (++probes === 1) throw new Error('Host system is missing dependencies to run browsers.');
    },
    log: quiet,
  });
  assert.equal(result, 'installed-libraries');
  assert.deepEqual(calls, ['install chromium', 'probe', 'install --with-deps chromium', 'probe']);
});
test('network/install error is not a browser pass and never retries apt', async () => {
  let probes = 0;
  let installs = 0;
  await assert.rejects(ensureChromium({
    install() { installs++; throw new Error('403 Forbidden'); },
    probe: async () => { probes++; }, log: quiet,
  }), /403 Forbidden/);
  assert.equal(installs, 1);
  assert.equal(probes, 0);
});
test('an unrelated browser crash is not swallowed or sent to apt', async () => {
  const calls = [];
  await assert.rejects(ensureChromium({
    install: args => calls.push(args.join(' ')),
    probe: async () => { throw new Error('Browser closed unexpectedly'); }, log: quiet,
  }), /Browser closed unexpectedly/);
  assert.deepEqual(calls, ['install chromium']);
});
test('a failed dependency install or second launch fails closed', async () => {
  for (const failInstall of [true, false]) {
    let installs = 0;
    let probes = 0;
    await assert.rejects(ensureChromium({
      install() {
        if (++installs === 2 && failInstall) throw new Error('dependency install failed');
      },
      probe: async () => { probes++; throw new Error('error while loading shared libraries'); },
      log: quiet,
    }), /dependency install failed|shared libraries/);
    assert.equal(installs, 2);
    assert.equal(probes, failInstall ? 1 : 2);
  }
});
test('403 and generic timeouts cannot masquerade as missing system libraries', () => {
  assert.equal(missingLibraries(new Error('403 Forbidden')), false);
  assert.equal(missingLibraries(new Error('Timeout 20000ms')), false);
  assert.equal(missingLibraries(new Error('libfoo.so: cannot open shared object file')), true);
});
