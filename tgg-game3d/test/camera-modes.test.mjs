import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');

test('driving camera selector exposes all eight requested perspectives', () => {
  for (const mode of ['chase', 'close', 'far', 'hood', 'side', 'cockpit', 'cinematic', 'rear']) {
    assert.ok(main.includes("id: '" + mode + "'"), 'missing camera mode: ' + mode);
  }
  assert.match(html, /id="btnCamera"/);
});

test('camera views can be cycled by HUD control and C key', () => {
  assert.match(main, /cameraButton\\.addEventListener\\('click', cycleCamera\\)/);
  assert.match(main, /if \\(key === 'c'\\) cycleCamera\\(\\)/);
  assert.match(main, /updateCamera\\(dt\\)/);
  assert.match(main, /camPosition\\.lerp\\(desiredCamPosition, follow\\)/);
});

test('camera selector remains readable and touch-friendly on mobile', () => {
  assert.match(css, /\\.camera-chip\\s*\\{[^}]*min-width:\\s*96px/s);
  assert.match(css, /--touch:\\s*44px/);
});
