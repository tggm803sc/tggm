import { addItem, filteredItems, loadState, progress, saveState, toggleItem, TYPE_COPY } from './model.js';

const copy = TYPE_COPY.__PROJECT_TYPE__ || TYPE_COPY.website;
const brief = '__BRIEF__';
let state = loadState(localStorage, brief);

const list = document.getElementById('items');
const form = document.getElementById('add-form');
const input = document.getElementById('new-item');
const meter = document.getElementById('meter');
const count = document.getElementById('count');
const title = document.getElementById('project-title');
const summary = document.getElementById('summary');
const filters = document.getElementById('filters');
const reset = document.getElementById('reset');

function render() {
  title.textContent = state.title;
  summary.textContent = brief;
  list.replaceChildren();
  filteredItems(state).forEach((item) => {
    const row = document.createElement('li');
    row.className = item.done ? 'done' : '';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'check';
    button.setAttribute('aria-pressed', String(item.done));
    button.textContent = item.done ? '✓' : '';
    button.addEventListener('click', () => {
      state = toggleItem(state, item.id);
      saveState(localStorage, state);
      render();
    });
    const label = document.createElement('span');
    label.textContent = item.label;
    row.append(button, label);
    list.append(row);
  });
  const done = progress(state);
  meter.style.width = `${done}%`;
  meter.parentElement.setAttribute('aria-valuenow', String(done));
  count.textContent = `${state.items.filter((item) => item.done).length}/${state.items.length} complete · ${done}%`;
  document.querySelectorAll('[data-filter]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.filter === state.filter));
  });
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  state = addItem(state, input.value);
  input.value = '';
  saveState(localStorage, state);
  render();
});

filters.addEventListener('click', (event) => {
  const filter = event.target.closest('[data-filter]')?.dataset.filter;
  if (!filter) return;
  state = { ...state, filter };
  saveState(localStorage, state);
  render();
});

reset.addEventListener('click', () => {
  state = { ...state, items: state.items.map((item) => ({ ...item, done: false })) };
  saveState(localStorage, state);
  render();
});

document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', () => {
    const action = button.dataset.action;
    if (action === 'focus') input.focus();
    if (action === 'clear-done') {
      state = { ...state, items: state.items.filter((item) => !item.done) };
      saveState(localStorage, state);
      render();
    }
  });
});

render();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // The app still works online when the browser or preview host refuses SW registration.
  });
}
