import test from 'node:test';
import assert from 'node:assert/strict';

import { installWorldPlayRoute } from '../src/portal-play-route.js';

function fakeWindow() {
  const opened = [];
  const assigned = [];
  return {
    opened,
    assigned,
    location: { assign: (href) => assigned.push(href) },
    open: (url, name, features) => {
      opened.push({ url, name, features });
      return { marker: 'popup' };
    },
  };
}

test('PLAY TGG WORLD moves the current tab into the game instead of a popup', () => {
  const win = fakeWindow();
  assert.equal(installWorldPlayRoute(win), true);
  const result = win.open('./world.html', 'tgg-world');
  assert.deepEqual(win.assigned, ['./world.html']);
  assert.deepEqual(win.opened, [], 'no popup was attempted');
  assert.equal(result, win, 'the caller gets a live window back');
});

test('the route is installed once, not stacked on every call', () => {
  const win = fakeWindow();
  installWorldPlayRoute(win);
  const first = win.open;
  installWorldPlayRoute(win);
  assert.equal(win.open, first);
});

test('a non-game popup still opens a window', () => {
  const win = fakeWindow();
  installWorldPlayRoute(win);
  const result = win.open('./builder.html', 'tgg-auto-builder');
  assert.deepEqual(win.opened, [{ url: './builder.html', name: 'tgg-auto-builder', features: undefined }]);
  assert.deepEqual(win.assigned, []);
  assert.deepEqual(result, { marker: 'popup' });
});

test('a target without open() is left alone', () => {
  assert.equal(installWorldPlayRoute(null), false);
  assert.equal(installWorldPlayRoute({ location: { assign() {} } }), false);
});
