import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');

test('TGG World opens on the immersive console-style title screen', async () => {
  assert.match(html, /class="overlay launch-overlay"/);
  assert.match(html, /id="launchTitle">MAKE/);
  assert.match(html, /class="launch-mission"/);
  assert.match(html, /id="bootError" class="boot-error"/);
  assert.match(html, /unhandledrejection/);
  assert.match(await readFile(new URL('../src/main.js', import.meta.url), 'utf8'), /isTextEntry/);
  assert.match(await readFile(new URL('../src/main.js', import.meta.url), 'utf8'), /\['enter', ' '\]/);
  assert.match(await readFile(new URL('../src/main.js', import.meta.url), 'utf8'), /if \(!overlayStart\.classList\.contains\('hidden'\)\)/);
  assert.match(html, /id="btnStart" class="cta launch-cta"/);
  assert.match(html, /href="\.\/cargo-mission\.html"/);
});

test('launch screen preserves the profile creator insertion point and truthful first-slice status', () => {
  assert.match(html, /id="btnStart"/);
  assert.match(html, /Additional careers, economy systems and story chapters are still in development/);
  assert.match(css, /#playerProfileCreator\s*\{/);
});

test('launch screen has responsive phone layout and respects reduced motion', () => {
  assert.match(css, /@media\s*\(max-width:\s*680px\)/);
  assert.match(css, /@media\s*\(max-width:\s*420px\)/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\.boot-error\[hidden\]/);
});
