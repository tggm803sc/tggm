import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/record-walkthrough-2027.mjs', import.meta.url));

test('walkthrough preflight is read-only and uses the shared browser resolver', () => {
  const temp = mkdtempSync(join(tmpdir(), 'tgg-walkthrough-test-'));
  const output = join(temp, 'not-created');
  const invoke = (overrides = {}, args = []) => spawnSync(process.execPath, [script, '--check-options', ...args], {
    encoding: 'utf8',
    env: { ...process.env, TGG_WORLD_URL: '', TGG_EVIDENCE_DIR: output, TGG_CHROMIUM: '', TGG_CHROME: '', ...overrides },
  });
  try {
    const auto = invoke();
    assert.equal(auto.status, 0, auto.stderr);
    const info = JSON.parse(auto.stdout.split('\n').filter(line => !line.startsWith('[tgg-browser]')).join('\n'));
    assert.equal(info.browserSource, 'shared-resolver');
    assert.equal(info.targetBuild, 'unverified');
    assert.equal(info.normalControlsOnly, false);
    assert.equal(info.physicalAndroid, false);
    const legacy = invoke({ TGG_CHROME: process.execPath });
    assert.equal(legacy.status, 0);
    assert.equal(JSON.parse(legacy.stdout).browserSource, 'TGG_CHROME');
    const canonical = invoke({ TGG_CHROMIUM: process.execPath, TGG_CHROME: join(temp, 'missing') });
    assert.equal(canonical.status, 0);
    assert.equal(JSON.parse(canonical.stdout).browserSource, 'TGG_CHROMIUM');
    const badOverride = invoke({ TGG_CHROMIUM: join(temp, 'missing') });
    assert.notEqual(badOverride.status, 0);
    assert.match(badOverride.stderr, /TGG_CHROMIUM does not point to an existing browser/);
    const badTarget = invoke({}, ['file:///tmp/not-a-web-preview']);
    assert.notEqual(badTarget.status, 0);
    assert.match(badTarget.stderr, /target must be an HTTP/);
    assert.equal(existsSync(output), false);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});
