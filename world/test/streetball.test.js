import assert from 'node:assert/strict';
import test from 'node:test';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import {
  createStreetballGame, stepStreetballGame, settleStreetballGame, readStreetball,
  streetballCarryover, tickStreetballCarryover, STREETBALL_BOUNDS,
} from '../src/world/streetball.js';

const dt = 0.025;
const clampAxis = (d) => Math.max(-1, Math.min(1, d * 5));
function playTestMatch({ seed = 2027, courtId = 'chester', mode = '1v1', passing = false } = {}) {
  let game = createStreetballGame({ courtId, mode, seed });
  for (let i = 0; i < 5000 && game.phase === 'playing'; i += 1) {
    const jordan = game.actors.find((a) => a.id === game.playerId);
    const nearestOpponent = Math.min(...game.actors.filter((a) => a.team === 'away')
      .map((a) => Math.hypot(a.x - jordan.x, a.z - jordan.z)));
    let control = {};
    if (game.ball.ownerId === game.playerId) {
      if (game.shot.active) control = { shoot: game.shot.meter < game.shot.sweetSpot };
      else if (Math.abs(jordan.x - 5.8) < 0.08 && Math.abs(jordan.z + 10) < 0.08) control = { shoot: true };
      else if (passing && game.elapsedPossession > 1.2) control = { pass: true };
      else control = {
        moveX: clampAxis(5.8 - jordan.x), moveZ: clampAxis(-10 - jordan.z),
        dribble: nearestOpponent < 2.22 && game.dribbleCooldown <= 0,
      };
    }
    game = stepStreetballGame(game, control, dt);
  }
  assert.equal(game.phase, 'finished', 'a real input sequence completes the pickup game');
  return game;
}

test('both courts support one or three actors on each team and reject unknown match types', () => {
  assert.equal(createStreetballGame({ courtId: 'chester' }).actors.length, 2);
  assert.equal(createStreetballGame({ courtId: 'west-end', mode: '3v3' }).actors.length, 6);
  assert.throws(() => createStreetballGame({ courtId: '__proto__' }), /court/);
  assert.throws(() => createStreetballGame({ mode: '5v5' }), /format/);
});

test('simulation is deterministic, charges and releases shots, and doesn’t mutate snapshots', () => {
  const before = createStreetballGame({ seed: 10 });
  const beforeJSON = JSON.stringify(before);
  const moved = stepStreetballGame(before, { moveX: 1, moveZ: -1, shoot: true }, 0.25);
  assert.equal(JSON.stringify(before), beforeJSON);
  assert(moved.actors[0].x > 0 && moved.actors[0].z < 0);
  assert(moved.shot.active && moved.shot.meter > 0);
  const released = stepStreetballGame(moved, {}, dt);
  assert.equal(released.flight.kind, 'shot');
  assert.equal(released.ball.ownerId, null);
  assert.equal(released.stats.shots, 1);
  assert.deepEqual(playTestMatch(), playTestMatch());
});

test('holding direction stays in bounds; an idle possession expires and CPU converts without user input', () => {
  let game = createStreetballGame({ seed: 2027 });
  for (let i = 0; i < 56; i += 1) game = stepStreetballGame(game, { moveX: 500, moveZ: -500 }, 0.25);
  assert.equal(game.possession, 'away');
  for (const a of game.actors) {
    assert(a.x >= STREETBALL_BOUNDS.minX && a.x <= STREETBALL_BOUNDS.maxX);
    assert(a.z >= STREETBALL_BOUNDS.minZ && a.z <= STREETBALL_BOUNDS.maxZ);
  }
  for (let i = 0; i < 60; i += 1) game = stepStreetballGame(game, {}, 0.25);
  assert(game.score.away > 0);
  assert.equal(game.score.home, 0);
});

test('one-on-one input can win at the corner and use the crossover; three-on-three passes become assists', () => {
  const solo = playTestMatch();
  assert.equal(solo.result.won, true);
  assert(solo.result.stats.cornerMakes >= 2);
  assert(solo.result.stats.breakers >= 3);
  const team = playTestMatch({ courtId: 'west-end', mode: '3v3', passing: true });
  assert.equal(team.result.won, true);
  assert(team.result.stats.assists >= 2);
  assert(team.result.stats.passes >= team.result.stats.assists);
});

test('results settle once across real career Save → Reload; badge mastery stays unique across games', () => {
  const first = playTestMatch();
  const team = playTestMatch({ courtId: 'west-end', mode: '3v3', passing: true });
  const second = playTestMatch({ seed: 2028 });
  const created = createCareerSave({ profile: { id: 'streetball-sandbox', name: 'Jordan', careerId: 'artist', districtId: 'chester' }, now: 1000 }).save;
  const pregame = settleStreetballGame(created, createStreetballGame({ seed: 70 }));
  assert.equal(pregame.ok, false);
  const afterFirst = settleStreetballGame(created, first);
  assert.deepEqual(afterFirst.unlocked, ['corner-specialist', 'ankle-breaker']);
  const afterTeam = settleStreetballGame(afterFirst.save, team);
  assert.deepEqual(afterTeam.unlocked, ['floor-general']);
  const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  assert.equal(writeSave(afterTeam.save, storage).ok, true);
  const reload = loadSave(created.slot, storage);
  assert.equal(reload.ok, true);
  const duplicate = settleStreetballGame(reload.save, team);
  assert.equal(duplicate.already, true);
  assert.equal(duplicate.save, reload.save);
  const afterSecond = settleStreetballGame(duplicate.save, second);
  assert.equal(afterSecond.unlocked.length, 0);
  assert.deepEqual(readStreetball(afterSecond.save).badges, ['corner-specialist', 'ankle-breaker', 'floor-general']);
  assert.equal(readStreetball(afterSecond.save).games, 3);
  assert.equal(readStreetball(afterTeam.save).rep, 12);
});

test('free-roam carryover is temporary, bounded, and never rewrites unrelated save slices', () => {
  const save = { world: { unrelated: { keep: true } } };
  const stamped = settleStreetballGame(save, playTestMatch()).save;
  const effect = streetballCarryover(stamped);
  assert.equal(effect.remainingSeconds, 180);
  assert(effect.staminaMultiplier >= 0.94 && effect.staminaMultiplier <= 1.06);
  assert(effect.agilityMultiplier >= 1 && effect.agilityMultiplier <= 1.07);
  const advanced = tickStreetballCarryover(stamped, 10);
  assert.equal(streetballCarryover(advanced).remainingSeconds, 170);
  const rested = tickStreetballCarryover(advanced, 180);
  assert.deepEqual(streetballCarryover(rested), { remainingSeconds: 0, staminaMultiplier: 1, agilityMultiplier: 1 });
  assert.equal(tickStreetballCarryover(rested, 10), rested);
  assert.equal(rested.world.unrelated, save.world.unrelated);
});
