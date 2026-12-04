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
  assert.ok(main.includes("cameraButton.addEventListener('click', cycleCamera)"));
  assert.ok(main.includes("if (key === 'c') cycleCamera()"));
  assert.ok(main.includes('updateCamera(dt)'));
  assert.ok(main.includes('camPosition.lerp(desiredCamPosition, follow)'));
});

test('camera selector remains readable and touch-friendly on mobile', () => {
  assert.ok(css.includes('.camera-chip {') && css.includes('min-width:96px'));
  assert.ok(css.includes('--touch: 44px'));
});
