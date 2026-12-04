import assert from 'node:assert/strict';
import test from 'node:test';

import { installDom } from './fixtures/headless-dom.js';
import { mountCinematicIntro } from '../src/world/ui/cinematic-intro.js';

test('the title cinematic can be skipped and completes exactly once', () => {
  const dom = installDom();
  try {
    const root = dom.createElement('main');
    let completed = 0;
    const intro = mountCinematicIntro(root, { onComplete() { completed += 1; } });
    assert.ok(root.querySelector('.w-cinematic-intro'));
    root.querySelectorAll('button').find((button) => button.textContent === 'SKIP INTRO').click();
    assert.equal(completed, 1);
    assert.equal(root.querySelector('.w-cinematic-intro'), null);
    intro.finish();
    assert.equal(completed, 1, 'skip and animation completion must not route twice');
  } finally {
    dom.restore();
  }
});

test('the cinematic animation end routes into the next game screen', () => {
  const dom = installDom();
  try {
    const root = dom.createElement('main');
    let completed = false;
    const intro = mountCinematicIntro(root, { onComplete() { completed = true; } });
    intro.element.dispatchEvent({ type: 'animationend' });
    assert.equal(completed, true);
    assert.equal(root.querySelector('.w-cinematic-intro'), null);
  } finally {
    dom.restore();
  }
});
