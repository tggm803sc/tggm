import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PREVIEW_AUTOSAVE_MS, startPreviewAutosave } from '../src/world/game/beta-autosave.js';

test('preview checkpoints every 60 seconds, flushes on leave, and unregisters at teardown', () => {
  let saves = 0, id, tick, delay;
  const page = new EventTarget();
  const dispose = startPreviewAutosave(() => saves++, {
    start(fn, ms) { tick = fn; delay = ms; return 42; },
    stop(handle) { id = handle; },
    page,
  });
  assert.equal(PREVIEW_AUTOSAVE_MS, 60_000);
  assert.equal(delay, 60_000);
  assert.equal(saves, 0);
  tick(); tick();
  page.dispatchEvent(new Event('pagehide'));
  assert.equal(saves, 3);
  dispose();
  assert.equal(id, 42);
  page.dispatchEvent(new Event('pagehide'));
  assert.equal(saves, 3);
});

test('regular, mission-test and shared-room saves use different keys', async () => {
  const read = async (url, child, suffix) => {
    globalThis.location = new URL(url);
    globalThis.window = {};
    globalThis.window.parent = child ? {} : globalThis.window;
    return (await import('../src/world/save.js?' + suffix)).SAVE_KEY;
  };
  try {
    const plain = await read('http://localhost/world.html', false, 'normal');
    const mission = await read('http://localhost/world.html?mission-preview=digital-mindset', false, 'mission');
    const room = await read('http://localhost/world.html?mission-preview=digital-mindset&beta-room=' + 'a'.repeat(32), true, 'room');
    assert.equal(plain, 'tgg-world:saves:v1');
    assert.equal(new Set([plain, mission, room]).size, 3);
  } finally {
    delete globalThis.location; delete globalThis.window;
  }
});
