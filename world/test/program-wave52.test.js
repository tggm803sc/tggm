/**
 * Wave 52 — W1-12 history depth, W1-30 catalog pagination, W1-47 toasts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HISTORY_LIMIT_DEFAULT, HISTORY_LIMIT_OPTIONS, historyLimit } from '../src/core/history-settings.js';
import { app, applyHistoryLimit } from '../src/core/state.js';
import { LIBRARY_PAGE_SIZE, paginateLibraryAssets } from '../src/assets/catalog.js';
import { toast } from '../src/ui/toast.js';

test('history depth clamps to a usable bounded range', () => {
  assert.equal(HISTORY_LIMIT_DEFAULT, 24);
  assert.deepEqual(HISTORY_LIMIT_OPTIONS, [10, 24, 50, 100]);
  assert.equal(historyLimit(undefined), 24);
  assert.equal(historyLimit('12.6'), 13);
  assert.equal(historyLimit(1), 5);
  assert.equal(historyLimit(999), 100);
  assert.equal(historyLimit('nope'), 24);
});

test('applying a smaller history limit trims the oldest undo states', () => {
  app.history.past = Array.from({ length: 30 }, (_, i) => ({ i }));
  applyHistoryLimit(10);
  assert.equal(app.history.limit, 10);
  assert.equal(app.history.past.length, 10);
  assert.equal(app.history.past[0].i, 20);
  applyHistoryLimit(999);
  assert.equal(app.history.limit, 100);
  applyHistoryLimit(HISTORY_LIMIT_DEFAULT);
});

test('catalog pagination clamps pages and reports visible ranges', () => {
  const items = Array.from({ length: 20 }, (_, i) => ({ id: i }));
  const first = paginateLibraryAssets(items);
  assert.equal(LIBRARY_PAGE_SIZE, 8);
  assert.equal(first.page, 1);
  assert.equal(first.pages, 3);
  assert.deepEqual(first.items.map((item) => item.id), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual([first.from, first.to], [1, 8]);

  const second = paginateLibraryAssets(items, { page: 2 });
  assert.equal(second.page, 2);
  assert.deepEqual([second.from, second.to], [9, 16]);
  assert.deepEqual(second.items.map((item) => item.id), [8, 9, 10, 11, 12, 13, 14, 15]);

  const last = paginateLibraryAssets(items, { page: 99 });
  assert.equal(last.page, 3);
  assert.deepEqual([last.from, last.to], [17, 20]);

  const empty = paginateLibraryAssets([]);
  assert.equal(empty.pages, 1);
  assert.equal(empty.from, 0);
  assert.equal(empty.to, 0);
});

function fakeElement(tag = 'div') {
  const el = {
    tag,
    children: [],
    parent: null,
    className: '',
    _text: '',
    listeners: {},
    classList: { add() {}, remove() {} },
    setAttribute() {},
    append(...nodes) {
      nodes.forEach((node) => node && el.appendChild(node));
    },
    appendChild(node) {
      node.parent = el;
      el.children.push(node);
      return node;
    },
    remove() {
      if (!el.parent) return;
      el.parent.children = el.parent.children.filter((child) => child !== el);
      el.parent = null;
    },
    addEventListener(name, fn) {
      el.listeners[name] = fn;
    },
    click() {
      el.listeners.click?.({ stopPropagation() {} });
    },
  };
  Object.defineProperty(el, 'textContent', {
    get: () => el._text,
    set: (value) => {
      el._text = String(value);
      el.children = [];
    },
  });
  return el;
}

test('error toasts can expose a one-click recovery action', () => {
  const body = fakeElement('body');
  globalThis.document = { createElement: (tag) => fakeElement(tag), body };
  globalThis.requestAnimationFrame = (fn) => {
    fn(0);
    return 1;
  };
  let retried = 0;
  const el = toast('Library unavailable', 'error', 1000, { label: 'Retry', onClick: () => { retried += 1; } });
  const action = el.children.find((child) => child.className === 'toast-action');
  assert.equal(action?.textContent, 'Retry');
  action.click();
  assert.equal(retried, 1);
});
