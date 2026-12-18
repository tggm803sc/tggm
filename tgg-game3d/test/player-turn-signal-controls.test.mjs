import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('player has independent, mutually exclusive left and right signal state', async () => {
  const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(source, /signalLeft: false, signalRight: false/);
  assert.match(source, /function setTurnSignal\(side\)/);
  assert.match(source, /if \(input\[key\]\) input\[other\] = false/);
  assert.match(source, /input\[key\] = !input\[key\]/);
  assert.match(source, /function clearTurnSignals\(\)/);
  assert.match(source, /clearTurnSignals\(\);/);
  assert.match(source, /btnSignalLeft.*setTurnSignal\('left'\)/);
  assert.match(source, /btnSignalRight.*setTurnSignal\('right'\)/);
  assert.match(source, /key === 'q'.*setTurnSignal\('left'\)/);
  assert.match(source, /key === 'e'.*setTurnSignal\('right'\)/);
});

test('mobile signal controls are accessible and reflect pressed state', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(html, /id="btnSignalLeft"[^>]*aria-pressed="false"/);
  assert.match(html, /id="btnSignalRight"[^>]*aria-pressed="false"/);
  assert.match(css, /\.signal-pad/);
  assert.match(css, /\.signal-btn\[aria-pressed="true"\]/);
});
