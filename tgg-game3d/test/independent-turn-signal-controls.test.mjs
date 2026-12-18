import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('player turn signals have independent state and mutually exclusive direction', async () => {
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('signalLeft: false, signalRight: false'));
  assert.ok(main.includes("input[key] = !input[key]"));
  assert.ok(main.includes('if (input[key]) input[other] = false'));
  assert.ok(main.includes("setTurnSignal('left')"));
  assert.ok(main.includes("setTurnSignal('right')"));
  assert.ok(main.includes("if (!event.repeat && key === 'q')"));
  assert.ok(main.includes("if (!event.repeat && key === 'e')"));
});

test('touch signal buttons expose accessible toggle state', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  assert.ok(html.includes('id="btnSignalLeft"'));
  assert.ok(html.includes('id="btnSignalRight"'));
  assert.ok(html.includes('aria-pressed="false"'));
  assert.ok(css.includes('.signal-pad'));
  assert.ok(css.includes('.signal-btn[aria-pressed="true"]'));
  assert.match(css, /\.signal-btn\s*\{[^}]*width:\s*46px/s);
  assert.match(css, /\.signal-btn\s*\{[^}]*height:\s*46px/s);
});

test('vehicle indicators prefer independent signal state over steering input', async () => {
  const car = await readFile(new URL('../src/car.js', import.meta.url), 'utf8');
  assert.ok(car.includes('Boolean(input.signalLeft ?? input.left)'));
  assert.ok(car.includes('Boolean(input.signalRight ?? input.right)'));
});
