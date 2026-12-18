import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('offline shell precaches every player identity and avatar entry bundle', async () => {
  const source = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  const shell = source.match(/const SHELL = \[([\s\S]*?)\];/);
  assert.ok(shell, 'service worker shell list exists');
  for (const asset of ['./index.html', './game.js', './career.js', './profile.js', './character-studio.js']) {
    assert.ok(shell[1].includes(`'${asset}'`), `${asset} is precached for offline launch`);
  }
});

test('service worker versions its cache and removes stale releases', async () => {
  const source = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(source, /const VERSION = '__TGG_VERSION__'/);
  assert.match(source, /keys\.filter\(\(key\) => key !== CACHE\)/);
});
