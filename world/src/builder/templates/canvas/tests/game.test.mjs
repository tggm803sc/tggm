import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, gameStatus, loadBest, movePlayer, saveBest, spawnPickup, updateGame, WORLD } from '../src/game.js';

test('player movement clamps to the world', () => {
  let game = createGame();
  game = movePlayer(game, -1, 0, 100);
  assert.equal(game.player.x, 18);
  game = movePlayer(game, 1, 0, 100);
  assert.equal(game.player.x, WORLD.width - 18);
});

test('collecting every pickup wins the run', () => {
  let game = createGame();
  game = { ...game, pickups: [{ ...game.pickups[0], x: game.player.x, y: game.player.y }] };
  game = updateGame(game, 0.016);
  assert.equal(game.pickups.length, 0);
  assert.equal(gameStatus(game), 'won');
  assert.ok(game.score >= 10);
});

test('hazards remove a life and restart away from the player', () => {
  let game = createGame();
  game = { ...game, hazards: [{ id: 9, x: game.player.x, y: game.player.y, radius: 18, vx: 0, vy: 0 }] };
  game = updateGame(game, 0.016);
  assert.equal(game.lives, 2);
  assert.ok(game.hazards[0].y < 200);
});

test('spawned pickups receive unique ids', () => {
  let game = createGame();
  game = spawnPickup(game, 100, 100);
  game = spawnPickup(game, 120, 100);
  assert.equal(new Set(game.pickups.map((pickup) => pickup.id)).size, game.pickups.length);
});

test('best score persists without lowering an existing record', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  assert.equal(loadBest(storage), 0);
  assert.equal(saveBest(storage, 120), 120);
  assert.equal(saveBest(storage, 80), 120);
  assert.equal(loadBest(storage), 120);
});
