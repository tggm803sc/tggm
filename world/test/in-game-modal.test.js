import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameAlert, gameConfirm, gamePrompt } from '../src/ui/game-dialog.js';

test('native dialog replacements resolve safely without a browser', async () => {
  assert.equal(await gameConfirm('Destroy?'), false);
  assert.equal(await gamePrompt('Name'), null);
  assert.equal(await gameAlert('Information'), false);
});

test('shipped applications do not call browser-native modal APIs', async () => {
  async function audit(folder) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), folder);
      if (entry.isDirectory()) await audit(url);
      else if (entry.isFile() && /\.(m?js|html)$/.test(entry.name) && !/\.min\.js$/.test(entry.name)) {
        const text = await readFile(url, 'utf8');
        assert.doesNotMatch(text, /(?<![\w$.])(?:(?:window|globalThis)\.)?(?:confirm|alert|prompt)\s*(?:\?\.)?\(/, url.pathname);
      }
    }
  }
  await audit(new URL('../src/', import.meta.url));
  await audit(new URL('../game-studio/src/', import.meta.url));
});
