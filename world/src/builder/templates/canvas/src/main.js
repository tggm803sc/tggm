import { WORLD, createGame, gameStatus, loadBest, movePlayer, saveBest, updateGame } from './game.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const bestEl = document.getElementById('best');
const statusEl = document.getElementById('status');
const overlay = document.getElementById('overlay');
const startButton = document.getElementById('start');
const resetButton = document.getElementById('reset');

let game = createGame(Number(new URLSearchParams(location.search).get('seed') || 1));
let best = loadBest(localStorage);
let savedResult = null;
const input = { x: 0, y: 0 };
const keys = new Set();

function resize() {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = WORLD.width * scale;
  canvas.height = WORLD.height * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
resize();
window.addEventListener('resize', resize);

function draw() {
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  const gradient = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  gradient.addColorStop(0, '#0a1016');
  gradient.addColorStop(1, '#131d26');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.strokeStyle = 'rgba(124,246,201,0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < WORLD.width; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD.height); ctx.stroke(); }
  for (let y = 0; y < WORLD.height; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD.width, y); ctx.stroke(); }

  game.pickups.forEach((pickup) => {
    ctx.save();
    ctx.shadowBlur = 18;
    ctx.shadowColor = pickup.kind === 'coin' ? '#f0a35e' : '#7cf6c9';
    ctx.fillStyle = pickup.kind === 'coin' ? '#f0a35e' : '#7cf6c9';
    ctx.beginPath(); ctx.arc(pickup.x, pickup.y, pickup.radius, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });

  game.hazards.forEach((hazard) => {
    const hue = Math.sin(game.time * 4 + hazard.id) * 20;
    ctx.fillStyle = `hsl(${hue + 350} 75% 62%)`;
    ctx.beginPath(); ctx.arc(hazard.x, hazard.y, hazard.radius, 0, Math.PI * 2); ctx.fill();
  });

  ctx.save();
  ctx.translate(game.player.x, game.player.y);
  ctx.rotate(Math.atan2(input.y, input.x) + Math.PI / 2);
  ctx.fillStyle = '#7cf6c9';
  ctx.shadowBlur = 22;
  ctx.shadowColor = '#7cf6c9';
  ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(14, 16); ctx.lineTo(0, 9); ctx.lineTo(-14, 16); ctx.closePath(); ctx.fill();
  ctx.restore();

  game.particles.forEach((particle) => {
    ctx.globalAlpha = Math.max(0, particle.life * 2);
    ctx.fillStyle = particle.color;
    ctx.beginPath(); ctx.arc(particle.x, particle.y, 3 + particle.life * 10, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  });

  scoreEl.textContent = `SCORE ${game.score}`;
  livesEl.textContent = `LIVES ${Math.max(0, game.lives)}`;
  bestEl.textContent = `BEST ${best}`;
  const status = gameStatus(game);
  if (status !== 'playing' && game.result !== savedResult) {
    savedResult = game.result || status;
    best = saveBest(localStorage, game.score);
  }
  statusEl.textContent = status === 'playing' ? `${game.pickups.length} TARGETS LEFT` : status.toUpperCase();
  if (status !== 'playing') {
    overlay.classList.remove('hidden');
    overlay.querySelector('h2').textContent = status === 'won' ? 'SECTOR CLEARED' : 'RUN ENDED';
    overlay.querySelector('p').textContent = `Score ${game.score}. ${status === 'won' ? 'Every target collected.' : 'Start a new run and try again.'}`;
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + input.x;
  const y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + input.y;
  if (x || y) game = movePlayer(game, x, y, dt);
  game = updateGame(game, dt);
  draw();
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', (event) => keys.add(event.code));
window.addEventListener('keyup', (event) => keys.delete(event.code));
canvas.addEventListener('pointermove', (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * WORLD.width;
  const y = ((event.clientY - rect.top) / rect.height) * WORLD.height;
  const dx = x - game.player.x;
  const dy = y - game.player.y;
  const length = Math.hypot(dx, dy) || 1;
  input.x = dx / length;
  input.y = dy / length;
});
canvas.addEventListener('pointerleave', () => { input.x = 0; input.y = 0; });

function start() {
  overlay.classList.add('hidden');
  if (!game.running) {
    game = createGame(Date.now());
    savedResult = null;
  }
}
startButton.addEventListener('click', start);
resetButton.addEventListener('click', () => { game = createGame(Date.now()); savedResult = null; });
requestAnimationFrame(frame);
