/**
 * TGG AI Production Agency — code project scaffold factory.
 *
 * A code project is not a markdown document. The build stage writes real,
 * runnable source files into the project namespace, and the test stage executes
 * the generated test suite and records the result. The agency cannot start a
 * Node process, so the suite runs in an isolated JavaScript scope with browser
 * and network globals shadowed. Every generated test file is also valid
 * `node --test` input once the files are written to disk.
 *
 * Nothing here claims a browser or a device was launched: the evidence says
 * "executed in the agency's isolated JavaScript scope".
 */

export const CODE_KINDS = ['web', 'game', 'app', 'backend', 'desktop', 'mobile'];

export const SCAFFOLD_LAYOUTS = {
  web: {
    label: 'Static web app',
    entry: 'src/index.html',
    files: ['src/core.js', 'src/app.js', 'src/index.html', 'src/styles.css', 'test/scaffold.test.js'],
    testFile: 'test/scaffold.test.js',
    runtime: 'Open src/index.html in a browser.',
  },
  app: {
    label: 'Single-page application',
    entry: 'src/index.html',
    files: ['src/store.js', 'src/app.js', 'src/index.html', 'src/styles.css', 'test/scaffold.test.js'],
    testFile: 'test/scaffold.test.js',
    runtime: 'Open src/index.html in a browser.',
  },
  game: {
    label: 'Canvas game',
    entry: 'src/index.html',
    files: ['src/game.js', 'src/app.js', 'src/index.html', 'src/styles.css', 'test/scaffold.test.js'],
    testFile: 'test/scaffold.test.js',
    runtime: 'Open src/index.html in a browser and play with the arrow keys.',
  },
  mobile: {
    label: 'Mobile app shell',
    entry: 'src/index.html',
    files: ['src/store.js', 'src/app.js', 'src/index.html', 'src/styles.css', 'src/manifest.webmanifest', 'test/scaffold.test.js'],
    testFile: 'test/scaffold.test.js',
    runtime: 'Open src/index.html on a phone, or serve the folder and install it from the manifest.',
  },
  desktop: {
    label: 'Desktop UI shell',
    entry: 'src/index.html',
    files: ['src/store.js', 'src/app.js', 'src/index.html', 'src/styles.css', 'package.json', 'test/scaffold.test.js'],
    testFile: 'test/scaffold.test.js',
    runtime: 'Open src/index.html in the target desktop webview after wiring the host wrapper.',
  },
  backend: {
    label: 'Node HTTP service',
    entry: 'src/server.js',
    files: ['src/router.js', 'src/server.js', 'test/scaffold.test.js', 'package.json'],
    testFile: 'test/scaffold.test.js',
    runtime: 'Run `npm start` inside the project folder, then request /health.',
  },
};

export function isCodeKind(kind) {
  return CODE_KINDS.includes(kind);
}

export function scaffoldLayout(kind) {
  return SCAFFOLD_LAYOUTS[kind] || null;
}

/** The write paths a code build stage owns, inside the project namespace. */
export function scaffoldWrites(projectId, kind) {
  const layout = scaffoldLayout(kind);
  if (!layout) return [];
  return layout.files.map((path) => `${projectId}/${path}`);
}

export function scaffoldTestPath(projectId, kind) {
  const layout = scaffoldLayout(kind);
  return layout ? `${projectId}/${layout.testFile}` : null;
}

function sourceCore(project) {
  const title = JSON.stringify(project.name);
  return `/**
 * ${project.name} — board model.
 * Pure state transitions; the DOM layer in app.js only renders this.
 */

export function createBoard(title = ${title}) {
  return { title, cards: [], nextId: 1 };
}

export function addCard(board, text) {
  const label = String(text || '').trim();
  if (!label) throw new Error('A card needs text.');
  return {
    ...board,
    nextId: board.nextId + 1,
    cards: [...board.cards, { id: board.nextId, text: label, done: false }],
  };
}

export function toggleCard(board, id) {
  return {
    ...board,
    cards: board.cards.map((card) => (card.id === id ? { ...card, done: !card.done } : card)),
  };
}

export function boardSummary(board) {
  const done = board.cards.filter((card) => card.done).length;
  return done + '/' + board.cards.length + ' done';
}
`;
}

function sourceStore(project) {
  const title = JSON.stringify(project.name);
  return `/**
 * ${project.name} — application store.
 * A reducer with no framework dependency, so the state can be tested alone.
 */

export const initialState = { title: ${title}, items: [], filter: 'all', nextId: 1 };

export function reducer(state = initialState, action = {}) {
  switch (action.type) {
    case 'add': {
      const text = String(action.text || '').trim();
      if (!text) return state;
      return { ...state, nextId: state.nextId + 1, items: [...state.items, { id: state.nextId, text, done: false }] };
    }
    case 'toggle':
      return { ...state, items: state.items.map((item) => (item.id === action.id ? { ...item, done: !item.done } : item)) };
    case 'filter':
      return { ...state, filter: ['all', 'open', 'done'].includes(action.filter) ? action.filter : 'all' };
    default:
      return state;
  }
}

export function visibleItems(state) {
  if (state.filter === 'open') return state.items.filter((item) => !item.done);
  if (state.filter === 'done') return state.items.filter((item) => item.done);
  return state.items;
}

export function progress(state) {
  if (!state.items.length) return 0;
  return Math.round((state.items.filter((item) => item.done).length / state.items.length) * 100);
}
`;
}

function sourceGame(project) {
  const title = JSON.stringify(project.name);
  return `/**
 * ${project.name} — deterministic game loop.
 * The renderer reads this state; all rules are testable without a canvas.
 */

export function createGame(seed = 1) {
  return { title: ${title}, seed, tick: 0, score: 0, lives: 3, targets: [], over: false, nextId: 1 };
}

export function spawnTarget(game) {
  if (game.over) return game;
  const lane = (game.seed + game.tick * 7) % 3;
  return {
    ...game,
    nextId: game.nextId + 1,
    targets: [...game.targets, { id: game.nextId, lane, x: 20 + (game.tick % 5) * 10, hit: false }],
  };
}

export function step(game, delta = 1) {
  if (game.over) return game;
  const moved = game.targets.map((target) => ({ ...target, x: target.x - 40 * delta }));
  const escaped = moved.filter((target) => !target.hit && target.x < -10).length;
  const lives = Math.max(0, game.lives - escaped);
  const targets = moved.filter((target) => target.x >= -10);
  const next = { ...game, tick: game.tick + 1, targets, lives };
  if (lives === 0) next.over = true;
  return next;
}

export function hit(game, id) {
  const target = game.targets.find((entry) => entry.id === id && !entry.hit);
  if (!target || game.over) return game;
  return {
    ...game,
    score: game.score + 10,
    targets: game.targets.map((entry) => (entry.id === id ? { ...entry, hit: true } : entry)),
  };
}
`;
}

function sourceRouter(project) {
  const title = JSON.stringify(project.name);
  return `/**
 * ${project.name} — HTTP router.
 * Framework-free so the routes can be exercised without opening a port.
 */

export function createRouter(title = ${title}) {
  const routes = new Map();
  const add = (method, path, handler) => routes.set(method.toUpperCase() + ' ' + path, handler);
  add('GET', '/health', () => ({ status: 200, body: { ok: true, service: title } }));
  add('GET', '/', () => ({ status: 200, body: { service: title, routes: ['/health'] } }));
  return { title, routes, add };
}

export function handle(router, request = {}) {
  const method = String(request.method || 'GET').toUpperCase();
  const path = String(request.path || '/').split('?')[0];
  const handler = router.routes.get(method + ' ' + path);
  if (!handler) return { status: 404, body: { error: 'Not found', method, path } };
  try {
    return handler(request);
  } catch (error) {
    return { status: 500, body: { error: error.message } };
  }
}
`;
}

function tests(kind, project) {
  const ns = project.id;
  if (kind === 'game') {
    return `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, hit, spawnTarget, step } from '../src/game.js';

test('a new game starts with three lives and no score', () => {
  const game = createGame(2);
  assert.equal(game.lives, 3);
  assert.equal(game.score, 0);
  assert.equal(game.over, false);
});

test('spawning adds a target in a valid lane', () => {
  const game = spawnTarget(createGame(1));
  assert.equal(game.targets.length, 1);
  assert.ok(game.targets[0].lane >= 0 && game.targets[0].lane <= 2);
});

test('hitting a target scores once and never twice', () => {
  const game = spawnTarget(createGame(1));
  const scored = hit(game, game.targets[0].id);
  assert.equal(scored.score, 10);
  assert.equal(hit(scored, game.targets[0].id).score, 10);
});

test('missed targets cost lives and end the run at zero', () => {
  let game = createGame(1);
  for (let i = 0; i < 3; i += 1) {
    game = spawnTarget(game);
    game = step(game, 2);
  }
  assert.equal(game.lives, 0);
  assert.equal(game.over, true);
});
`;
  }
  if (kind === 'backend') {
    return `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRouter, handle } from '../src/router.js';

test('health answers 200 with the service name', () => {
  const router = createRouter(${JSON.stringify(project.name)});
  const response = handle(router, { method: 'GET', path: '/health' });
  assert.equal(response.status, 200);
  assert.equal(response.body.ok, true);
});

test('an unknown route returns 404 and names the path', () => {
  const response = handle(createRouter('test'), { method: 'GET', path: '/missing' });
  assert.equal(response.status, 404);
  assert.match(response.body.error, /Not found/);
});

test('a thrown handler becomes a 500 instead of crashing', () => {
  const router = createRouter('test');
  router.add('GET', '/boom', () => { throw new Error('exploded'); });
  const response = handle(router, { method: 'GET', path: '/boom' });
  assert.equal(response.status, 500);
  assert.match(response.body.error, /exploded/);
});
`;
  }
  if (['app', 'mobile', 'desktop'].includes(kind)) {
    return `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, progress, reducer, visibleItems } from '../src/store.js';

test('adding an item stores trimmed text and increments the id', () => {
  const state = reducer(initialState, { type: 'add', text: '  ship it  ' });
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].text, 'ship it');
  assert.equal(state.nextId, 2);
});

test('blank input is ignored instead of creating an empty row', () => {
  assert.equal(reducer(initialState, { type: 'add', text: '   ' }).items.length, 0);
});

test('toggling flips only the matching item', () => {
  let state = reducer(initialState, { type: 'add', text: 'a' });
  state = reducer(state, { type: 'add', text: 'b' });
  state = reducer(state, { type: 'toggle', id: 1 });
  assert.equal(state.items[0].done, true);
  assert.equal(state.items[1].done, false);
});

test('filters and progress follow the real items', () => {
  let state = reducer(initialState, { type: 'add', text: 'a' });
  state = reducer(state, { type: 'add', text: 'b' });
  state = reducer(state, { type: 'toggle', id: 1 });
  assert.equal(visibleItems({ ...state, filter: 'done' }).length, 1);
  assert.equal(progress(state), 50);
});
`;
  }
  return `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addCard, boardSummary, createBoard, toggleCard } from '../src/core.js';

test('a new board is empty and named', () => {
  const board = createBoard('${String(project.name).replace(/'/g, "\\'")}');
  assert.equal(board.cards.length, 0);
  assert.equal(board.title, ${JSON.stringify(project.name)});
});

test('adding a card trims text and assigns the next id', () => {
  const board = addCard(createBoard('b'), '  first  ');
  assert.equal(board.cards.length, 1);
  assert.equal(board.cards[0].text, 'first');
  assert.equal(board.nextId, 2);
});

test('empty cards are refused', () => {
  assert.throws(() => addCard(createBoard('b'), '  '), /needs text/);
});

test('toggling updates the summary', () => {
  let board = addCard(createBoard('b'), 'one');
  board = addCard(board, 'two');
  board = toggleCard(board, 1);
  assert.equal(boardSummary(board), '1/2 done');
});
`;
}

function html(project, kind) {
  const title = String(project.name).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mobileLike = ['app', 'mobile', 'desktop'].includes(kind);
  const heading = kind === 'game' ? 'Score' : mobileLike ? 'Work queue' : 'Board';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main>
    <header>
      <h1>${title}</h1>
      <p id="status">Ready.</p>
    </header>
    <section aria-label="${heading}">
      ${kind === 'game' ? '<canvas id="stage" width="640" height="360"></canvas>' : '<form id="add-form"><input id="add-input" aria-label="New item" placeholder="Add an item" /><button type="submit">Add</button></form><ul id="list"></ul>'}
    </section>
  </main>
  <script type="module" src="./app.js"></script>
</body>
</html>
`;
}

function styles(project) {
  const accent = project.kind === 'game' ? '#7cf6c9' : ['app', 'mobile', 'desktop'].includes(project.kind) ? '#f0a35e' : '#ff8fb4';
  return `:root { color-scheme: dark; --accent: ${accent}; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; background: #0d1117; color: #e6e2d6; font: 16px/1.5 system-ui, sans-serif; }
main { width: min(760px, 100% - 2rem); margin: 2rem auto; }
h1 { font-size: clamp(1.4rem, 4vw, 2.2rem); margin: 0 0 .25rem; }
header p { color: #9aa4b2; margin: 0 0 1.5rem; }
form { display: flex; gap: .5rem; margin-bottom: 1rem; }
input { flex: 1; padding: .7rem .8rem; border-radius: .5rem; border: 1px solid #2a3644; background: #111923; color: inherit; }
button { padding: .7rem 1rem; border-radius: .5rem; border: 0; background: var(--accent); color: #101318; font-weight: 700; cursor: pointer; }
ul { list-style: none; padding: 0; display: grid; gap: .5rem; }
li { display: flex; align-items: center; gap: .7rem; padding: .7rem .8rem; background: #131c26; border: 1px solid #223040; border-radius: .5rem; }
li.done span { text-decoration: line-through; color: #7d8896; }
li span { flex: 1; }
canvas { width: 100%; height: auto; border-radius: .6rem; background: #0a0f16; border: 1px solid #223040; }
`;
}

function appSource(project, kind) {
  if (kind === 'game') {
    return `import { createGame, hit, spawnTarget, step } from './game.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
let game = createGame(1);
let last = 0;
let spawnTimer = 0;

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const laneHeight = canvas.height / 3;
  for (let lane = 0; lane < 3; lane += 1) {
    ctx.fillStyle = lane % 2 ? '#101923' : '#0d151d';
    ctx.fillRect(0, lane * laneHeight, canvas.width, laneHeight);
  }
  game.targets.forEach((target) => {
    if (target.hit) return;
    ctx.fillStyle = '#7cf6c9';
    ctx.beginPath();
    ctx.arc(target.x, target.lane * laneHeight + laneHeight / 2, 16, 0, Math.PI * 2);
    ctx.fill();
  });
  status.textContent = game.over ? 'Game over · score ' + game.score + ' · reload to run again' : 'Score ' + game.score + ' · lives ' + game.lives;
}

function frame(now) {
  const delta = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  spawnTimer += delta;
  if (spawnTimer > 0.9) {
    spawnTimer = 0;
    game = spawnTarget(game);
  }
  game = step(game, delta);
  draw();
  requestAnimationFrame(frame);
}

canvas.addEventListener('pointerdown', (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * (canvas.width / rect.width);
  const closest = game.targets.filter((target) => !target.hit).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  if (closest) game = hit(game, closest.id);
});

draw();
requestAnimationFrame(frame);
`;
  }
  if (['app', 'mobile', 'desktop'].includes(kind)) {
    return `import { initialState, progress, reducer, visibleItems } from './store.js';

const form = document.getElementById('add-form');
const input = document.getElementById('add-input');
const list = document.getElementById('list');
const status = document.getElementById('status');
let state = initialState;

function render() {
  list.innerHTML = '';
  visibleItems(state).forEach((item) => {
    const row = document.createElement('li');
    if (item.done) row.className = 'done';
    const label = document.createElement('span');
    label.textContent = item.text;
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = item.done;
    check.setAttribute('aria-label', 'Toggle ' + item.text);
    check.addEventListener('change', () => {
      state = reducer(state, { type: 'toggle', id: item.id });
      render();
    });
    row.append(check, label);
    list.append(row);
  });
  status.textContent = progress(state) + '% complete · ' + state.items.length + ' item(s)';
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  state = reducer(state, { type: 'add', text: input.value });
  input.value = '';
  render();
});

render();
`;
  }
  return `import { addCard, boardSummary, createBoard, toggleCard } from './core.js';

const form = document.getElementById('add-form');
const input = document.getElementById('add-input');
const list = document.getElementById('list');
const status = document.getElementById('status');
let board = createBoard(${JSON.stringify(project.name)});

function render() {
  list.innerHTML = '';
  board.cards.forEach((card) => {
    const row = document.createElement('li');
    if (card.done) row.className = 'done';
    const label = document.createElement('span');
    label.textContent = card.text;
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = card.done;
    check.addEventListener('change', () => {
      board = toggleCard(board, card.id);
      render();
    });
    row.append(check, label);
    list.append(row);
  });
  status.textContent = boardSummary(board);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    board = addCard(board, input.value);
    input.value = '';
  } catch (error) {
    status.textContent = error.message;
  }
  render();
});

render();
`;
}

function serverSource(project) {
  return `import { createServer } from 'node:http';
import { createRouter, handle } from './router.js';

const router = createRouter(${JSON.stringify(project.name)});
const port = Number(process.env.PORT || 8080);

createServer((request, response) => {
  const result = handle(router, { method: request.method, path: request.url });
  response.writeHead(result.status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(result.body));
}).listen(port, () => {
  console.log(${JSON.stringify(project.name)} + ' listening on http://localhost:' + port);
});
`;
}

function packageJson(project) {
  return `${JSON.stringify(
    {
      name: project.id,
      private: true,
      version: '0.1.0',
      type: 'module',
      scripts: { start: 'node src/server.js', test: 'node --test' },
    },
    null,
    2,
  )}\n`;
}

function desktopPackage(project) {
  return `${JSON.stringify(
    {
      name: project.id,
      private: true,
      version: '0.1.0',
      description: `${project.name} desktop UI shell. The host webview wrapper is not bundled.`,
      type: 'module',
      main: 'src/index.html',
      scripts: { test: 'node --test' },
    },
    null,
    2,
  )}\n`;
}

function mobileManifest(project) {
  return `${JSON.stringify(
    {
      name: project.name,
      short_name: String(project.name).slice(0, 12),
      start_url: './index.html',
      scope: './',
      display: 'standalone',
      background_color: '#0d1117',
      theme_color: '#f0a35e',
    },
    null,
    2,
  )}\n`;
}

/**
 * Build the scaffold files for a code project. Every path is prefixed with the
 * project namespace so two projects can never overwrite each other.
 */
export function buildScaffold(project) {
  const kind = project.kind;
  const layout = scaffoldLayout(kind);
  if (!layout) throw new Error(`No code scaffold for project kind ${kind}.`);
  const ns = project.id;
  const write = (path, content) => ({ path: `${ns}/${path}`, content });
  const files = [];
  if (kind === 'web') files.push(write('src/core.js', sourceCore(project)));
  if (['app', 'mobile', 'desktop'].includes(kind)) files.push(write('src/store.js', sourceStore(project)));
  if (kind === 'game') files.push(write('src/game.js', sourceGame(project)));
  if (kind === 'backend') {
    files.push(write('src/router.js', sourceRouter(project)));
    files.push(write('src/server.js', serverSource(project)));
    files.push(write('package.json', packageJson(project)));
  }
  if (kind !== 'backend') {
    files.push(write('src/app.js', appSource(project, kind)));
    files.push(write('src/index.html', html(project, kind)));
    files.push(write('src/styles.css', styles(project)));
  }
  if (kind === 'mobile') files.push(write('src/manifest.webmanifest', mobileManifest(project)));
  if (kind === 'desktop') files.push(write('package.json', desktopPackage(project)));
  files.push(write(layout.testFile, tests(kind, project)));
  return { kind, layout, files };
}

/** Render several files into one reviewable artifact body. */
export function filesToMarkdown(project, files) {
  const lines = [
    `# Code scaffold — ${project.name}`,
    '',
    `Project \`${project.id}\` · ${files.length} file(s) · each path is inside the project namespace.`,
    '',
    '## Files',
    '',
    ...files.map((file) => `- \`${file.path}\``),
    '',
  ];
  files.forEach((file) => {
    const extension = file.path.split('.').pop();
    lines.push(`## ${file.path}`, '', '```' + extension, file.content.replace(/```/g, '``\\`'), '```', '');
  });
  return lines.join('\n');
}

// -------------------------------------------------------------- test runner ---

const MAX_RESULTS = 200;

function sandboxHarness() {
  return `
var __results = [];
function test(name, fn) {
  if (__results.length >= ${MAX_RESULTS}) return;
  try {
    fn();
    __results.push({ name: String(name), pass: true, detail: 'ok' });
  } catch (error) {
    __results.push({ name: String(name), pass: false, detail: String(error && error.message || error) });
  }
}
function assert(value, message) {
  if (!value) throw new Error(message || 'assertion failed');
}
assert.ok = assert;
assert.equal = function (actual, expected, message) {
  if (actual !== expected) throw new Error((message || 'values differ') + ': expected ' + String(expected) + ', got ' + String(actual));
};
assert.notEqual = function (actual, expected, message) {
  if (actual === expected) throw new Error(message || 'values should differ');
};
assert.deepEqual = function (actual, expected, message) {
  var a = JSON.stringify(actual);
  var b = JSON.stringify(expected);
  if (a !== b) throw new Error((message || 'deep values differ') + ': expected ' + b + ', got ' + a);
};
assert.match = function (value, pattern, message) {
  if (!pattern.test(String(value))) throw new Error(message || 'value did not match ' + String(pattern));
};
assert.throws = function (fn, pattern, message) {
  var threw = false;
  try { fn(); } catch (error) {
    threw = true;
    if (pattern && !pattern.test(String(error && error.message || error))) throw new Error(message || 'wrong error: ' + error.message);
  }
  if (!threw) throw new Error(message || 'expected the function to throw');
};
`;
}

/** Remove ESM syntax so the sources and tests share one scope in the sandbox. */
export function stripForSandbox(source) {
  return String(source)
    .replace(/^\s*import\s+[^;]+;\s*$/gm, '')
    .replace(/^\s*export\s+default\s+/gm, '')
    .replace(/^\s*export\s+/gm, '');
}

/**
 * Execute the generated suite. Synchronous by design: the scaffold contains no
 * timers or loops, and a returned result is required before a task can review.
 */
export function runScaffoldTests(files, { testFile = null } = {}) {
  const list = Array.isArray(files) ? files : [];
  const suite = testFile
    ? list.find((file) => file.path === testFile || file.path.endsWith(`/${testFile}`))
    : list.find((file) => /\/test\/[^/]+\.test\.js$/.test(file.path));
  if (!suite) {
    return { ok: false, passed: 0, failed: 0, total: 0, results: [], error: 'No generated test file found.' };
  }
  // Only pure modules run in the sandbox. The DOM entry point and the Node
  // listener are runnable, but they must not be evaluated by the test runner.
  const sources = list.filter((file) => /\/src\/[^/]+\.js$/.test(file.path) && !/\/(app|server)\.js$/.test(file.path));
  const code = [
    sandboxHarness(),
    ...sources.map((file) => stripForSandbox(file.content)),
    stripForSandbox(suite.content),
    'return { results: __results };',
  ].join('\n');
  const started = Date.now();
  let results = [];
  let error = null;
  try {
    // Browser and network globals are shadowed; generated code cannot reach them.
    const run = new Function('window', 'document', 'localStorage', 'sessionStorage', 'fetch', 'XMLHttpRequest', 'WebSocket', 'navigator', code);
    const output = run(undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined);
    results = Array.isArray(output?.results) ? output.results : [];
  } catch (caught) {
    error = String(caught?.message || caught);
  }
  const passed = results.filter((result) => result.pass).length;
  const failed = results.length - passed;
  return {
    ok: !error && results.length > 0 && failed === 0,
    passed,
    failed,
    total: results.length,
    results,
    error,
    durationMs: Date.now() - started,
    runner: 'agency-isolated-js-scope',
    testFile: suite.path,
  };
}

/** Find the newest build artifact that carries scaffold files. */
export function latestScaffoldArtifact(state, projectId) {
  const build = state.tasks
    .filter((task) => task.projectId === projectId && task.kind === 'build')
    .flatMap((task) => task.artifacts)
    .filter((artifact) => Array.isArray(artifact.files) && artifact.files.length);
  return build[build.length - 1] || null;
}
