import test from 'node:test';
import assert from 'node:assert/strict';
import { addItem, createState, filteredItems, loadState, progress, saveState, toggleItem } from '../src/model.js';

function memoryStore() {
  const map = new Map();
  return { getItem: (key) => map.get(key) || null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key) };
}

test('new state starts with a working board and zero duplicate ids', () => {
  const state = createState('A real generated project');
  assert.equal(state.items.length, 3);
  assert.equal(new Set(state.items.map((item) => item.id)).size, 3);
  assert.equal(progress(state), 33);
});

test('adding and toggling items changes progress', () => {
  let state = createState();
  state = addItem(state, 'Run a browser check');
  assert.equal(state.items.length, 4);
  const last = state.items[state.items.length - 1];
  state = toggleItem(state, last.id);
  assert.equal(state.items.find((item) => item.id === last.id).done, true);
  assert.ok(progress(state) > 33);
});

test('filters return only matching items', () => {
  const state = createState();
  assert.equal(filteredItems({ ...state, filter: 'done' }).length, 1);
  assert.equal(filteredItems({ ...state, filter: 'open' }).length, 2);
});

test('state persists to storage and restores', () => {
  const store = memoryStore();
  let state = createState('Persistent brief');
  state = addItem(state, 'Ship the build');
  assert.equal(saveState(store, state), true);
  const loaded = loadState(store, 'other brief');
  assert.equal(loaded.items.length, 4);
  assert.equal(loaded.title, state.title);
});

test('empty input is ignored safely', () => {
  const state = createState();
  assert.equal(addItem(state, '   ').items.length, state.items.length);
});
