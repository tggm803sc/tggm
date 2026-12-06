import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

test('mission HUD exposes a compact accessible weather status', () => {
  assert.ok(html.includes('id="weatherStatus"'));
  assert.ok(html.includes('aria-live="polite"'));
  assert.ok(css.includes('.weather-status'));
  assert.ok(css.includes('.weather-status[data-weather="clear"]'));
  assert.ok(css.includes('.weather-status[data-weather="storm"]'));
});

test('HUD weather label is derived from the same deterministic weather sample', () => {
  assert.ok(main.includes("const weatherStatusText = document.getElementById('weatherStatus')"));
  assert.ok(main.includes('const weather = sampleWeather(time)'));
  assert.ok(main.includes("weatherStatusText.textContent = label"));
  assert.ok(main.includes("weatherStatusText.dataset.weather = label.toLowerCase()"));
});
