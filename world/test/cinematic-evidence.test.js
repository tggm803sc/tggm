import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { captureCinematicEvidence } from '../scripts/browser/cinematic-evidence.mjs';

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+VprwAAAAASUVORK5CYII=';
const timeout = () => Object.assign(new Error('browser compositor timed out'), { name: 'TimeoutError' });

test('cinematic evidence first captures the viewport with animation allowed', async () => {
  const path = 'frame.png';
  const result = await captureCinematicEvidence({
    screenshot(options) {
      assert.deepEqual(options, { path, animations: 'allow', timeout: 45000 });
    },
    evaluate() { assert.fail('fallback is not required'); },
  }, path);
  assert.equal(result, path);
});

test('screenshot timeout writes PNG evidence explicitly labeled canvas-only', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'cinematic-evidence-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const result = await captureCinematicEvidence({
    screenshot() { throw timeout(); },
    evaluate() { return `data:image/png;base64,${png}`; },
  }, join(dir, 'frame.png'));
  assert.equal(result, join(dir, 'frame-canvas.png'));
  assert.deepEqual(await readFile(result), Buffer.from(png, 'base64'));
});

test('a blank fallback fails and retains both capture errors', async () => {
  await assert.rejects(captureCinematicEvidence({
    screenshot() { throw timeout(); },
    evaluate() { return null; },
  }, 'frame.png'), (error) => error instanceof AggregateError &&
    error.errors[0].name === 'TimeoutError' && /nonblank/.test(error.errors[1].message));
});

test('unrelated viewport capture errors are not hidden by the fallback', async () => {
  const failure = new Error('browser closed');
  await assert.rejects(captureCinematicEvidence({
    screenshot() { throw failure; },
    evaluate() { assert.fail('fallback must not hide non-timeout errors'); },
  }, 'frame.png'), failure);
});
