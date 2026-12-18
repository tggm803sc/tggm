// Offline integration proof: real Chromium input and screenshot, synthetic Ollama responses.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const work = await mkdtemp(join(tmpdir(), 'tgg-vision-qa-'));
const script = name => fileURLToPath(new URL('./' + name, import.meta.url));
const game = createServer((_req, res) => {
  res.setHeader('Content-Type', 'text/html');
  // The old visibility wait on body never completes during this preload.
  // Attach actual game markers after the document exists, while body remains hidden.
  res.end(`<!doctype html>
<body class="w-pad-ready" style="visibility:hidden">
<script>
  setTimeout(() => {
    const canvas = document.createElement('canvas');
    canvas.hidden = true;
    const play = document.createElement('button');
    play.className = 'w-menu-entry';
    play.style.cssText = 'visibility:visible;position:fixed;left:15px;top:15px;width:100px;height:70px';
    play.textContent = 'Play';
    play.onclick = () => console.warn('synthetic tap click confirmed, body ' + getComputedStyle(document.body).visibility);
    document.body.append(canvas, play);
  }, 150);
</script></body>`);
});
const requests = [];
const mock = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (req.method !== 'POST' || req.url !== '/api/generate') { res.writeHead(404).end(); return; }
  const data = JSON.parse(Buffer.concat(chunks));
  requests.push({ model: data.model, image: !!data.images?.[0], stream: data.stream });
  const answers = [
    JSON.stringify({ type: 'click', x: 42, y: 46 }),
    JSON.stringify({ type: 'stop' }),
    'Found a Play button.',
    'One observed element.',
    'Check the Play button remains visible.',
  ];
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ response: answers[requests.length - 1] || 'unexpected request' }));
});
function listen(server, port) {
  return new Promise((done, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', done); });
}
function run(name, args) {
  return new Promise((done, reject) => {
    const child = spawn(process.execPath, [script(name), ...args], { cwd: work, stdio: 'inherit', env: {
      ...process.env, TGG_HEADLESS: '1', TGG_VISION_MODEL: 'qwen3.5:4b', TGG_CRITIC_MODEL: 'tgg:latest', TGG_WORK_MODEL: 'tgg-agent-work:latest',
    } });
    const timer = setTimeout(() => child.kill(), 40000);
    child.once('error', reject);
    child.once('exit', code => { clearTimeout(timer); code === 0 ? done() : reject(new Error(name + ' exited ' + code)); });
  });
}
try {
  await listen(game, 4173);
  await listen(mock, 11434);
  await run('tgg_vision_brain_player.mjs', ['http://127.0.0.1:4173/world.html', 'portrait', '2']);
  const evidence = resolve(work, '.tgg-studio-qa');
  const [runDir] = await readdir(evidence);
  const dir = join(evidence, runDir);
  const proof = JSON.parse(await readFile(join(dir, 'playthrough.json')));
  assert.equal(proof.steps.length, 2);
  assert.equal(proof.steps[0].action.type, 'click');
  assert.equal(proof.steps[1].action.type, 'stop');
  assert.ok(proof.diagnostics.some(x => x.message === 'synthetic tap click confirmed, body hidden'), 'real Chromium tap dispatched with body still hidden');
  await run('run_custom_tgg_brain.mjs', [join(dir, 'playthrough.json')]);
  const report = JSON.parse(await readFile(join(dir, 'critic-report.json')));
  assert.equal(report.advisory, true);
  assert.equal(report.screenshot, 'step-02.png');
  assert.deepEqual(requests.map(x => [x.model, x.image, x.stream]), [
    ['qwen3.5:4b', true, false], ['qwen3.5:4b', true, false], ['qwen3.5:4b', true, false],
    ['tgg:latest', false, false], ['tgg-agent-work:latest', false, false],
  ]);
  console.log('Studio proof: real Chromium touch through hidden-body preload + two screenshots + three-stage advisory report (synthetic Ollama).');
} finally {
  for (const server of [game, mock]) { server.closeAllConnections(); server.close(); }
  await rm(work, { recursive: true, force: true });
}
