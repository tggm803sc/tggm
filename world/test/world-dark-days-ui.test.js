import assert from 'node:assert/strict';
import test from 'node:test';
import { installDom } from './fixtures/headless-dom.js';
import { mountDarkDaysScene } from '../src/world/game/dark-days-ui.js';

function fixture() {
  const dom = installDom();
  const { document } = dom;
  const create = document.createElement;
  document.defaultView = create('aside'); // captures listeners without a renderer
  document.activeElement = document.body;
  document.createElement = (tag) => {
    const node = create(tag);
    node.ownerDocument = document;
    node.focus = () => { document.activeElement = node; };
    return node;
  };
  const container = document.createElement('main');
  const opener = document.createElement('button');
  document.body.append(opener, container);
  opener.focus();
  const press = (key, extra = {}) => {
    let prevented = false;
    document.defaultView.dispatchEvent({
      type: 'keydown', key, ...extra,
      preventDefault() { prevented = true; },
      stopPropagation() {},
    });
    return prevented;
  };
  return { container, document, opener, press, restore: dom.restore };
}

test('a Dark Days stage presents literal copy, traps focus, and accepts only one real choice', () => {
  const { container, document, opener, press, restore } = fixture();
  const selected = [];
  let canceled = 0;
  const dispose = mountDarkDaysScene({
    container, step: 'hook', title: '<untrusted-title>', chapter: 'Track 01',
    detail: '<img onerror="never execute">',
    options: [
      { id: 'left', label: 'First take', detail: '<em>literal</em>' },
      { id: 'right', label: 'Second take' },
      { id: 'left', label: 'Ignore duplicate' },
    ],
    onSelect: (option) => { selected.push(option); },
    onCancel: () => { canceled += 1; },
  });
  try {
    const dialog = container.querySelector('.tgg-dd');
    const options = dialog.querySelectorAll('.tgg-dd-choice');
    assert.equal(dialog.getAttribute('role'), 'dialog');
    assert.equal(dialog.getAttribute('aria-modal'), 'true');
    assert.equal(dialog.querySelector('.tgg-dd-title').textContent, '<untrusted-title>');
    assert.equal(dialog.querySelector('.tgg-dd-detail').innerHTML, '');
    assert.match(dialog.querySelector('.tgg-dd-detail').textContent, /<img/);
    assert.equal(dialog.querySelectorAll('li')[1].getAttribute('aria-current'), 'step');
    assert.equal(options.length, 2);
    assert.equal(options[0].getAttribute('aria-keyshortcuts'), '1');
    assert.equal(document.activeElement, options[0]);
    assert.equal(press('Tab'), true);
    assert.equal(document.activeElement, options[1]);
    assert.equal(press('Tab'), true);
    assert.equal(document.activeElement, dialog.querySelector('.tgg-dd-cancel'));
    assert.equal(press('Tab'), true);
    assert.equal(document.activeElement, options[0]);
    assert.equal(press('2', { repeat: true }), true);
    assert.deepEqual(selected, []);
    assert.equal(press('2'), true);
    options[0].click(); // ordinary tap/click path
    press('Escape');
    assert.deepEqual(selected, ['right']);
    assert.equal(canceled, 0);
  } finally {
    dispose();
    dispose();
    assert.equal(container.children.length, 0);
    assert.equal(document.activeElement, opener);
    assert.equal(press('2'), false);
    restore();
  }
});

test('optional display timer is read-only, and Escape cancels exactly once', () => {
  const { container, press, restore } = fixture();
  const selected = [];
  let canceled = 0;
  const dispose = mountDarkDaysScene({
    container, step: 'consequence', title: 'Decisions', getTimeLeftMs: () => 0,
    options: [{ id: 'continue', label: 'Continue' }],
    onSelect: (option) => { selected.push(option); },
    onCancel: () => { canceled += 1; },
  });
  try {
    const timer = container.querySelector('.tgg-dd-timer');
    assert.equal(timer.hidden, false);
    assert.match(timer.textContent, /Time is up/);
    assert.deepEqual(selected, []);
    assert.equal(press('Escape'), true);
    container.querySelector('.tgg-dd-cancel').click();
    assert.equal(canceled, 1);
    assert.deepEqual(selected, []);
  } finally {
    dispose();
    restore();
  }
});
