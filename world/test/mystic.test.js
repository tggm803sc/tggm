import test from 'node:test';
import assert from 'node:assert/strict';

import { REALMS, REALM_IDS, atlasSummary, realmById, unlockedRealms } from '../src/world/mystic/atlas.js';
import { rollDice, seedFrom } from '../src/world/mystic/dice.js';
import { createBoardRun, rollAndMove, canEnterRealm, MAX_THREAT } from '../src/world/mystic/board.js';
import { attemptPuzzle, createPuzzle, readHint, turnDial } from '../src/world/mystic/puzzle.js';
import {
  buildJungle,
  createJungleRealm,
  moveExpedition,
  beginPuzzle,
  takeSeal,
  escapeRealm,
  isWalkable,
  reachable,
  route,
  tileAt,
  TILE,
} from '../src/world/mystic/expedition.js';
import { runAdventureQC } from '../src/world/mystic/qc.js';
import { openRun, recordClear, readMystic, markDiscovered } from '../src/world/mystic/save.js';

const realm = realmById('awakening');

function baseSave() {
  return {
    version: 4,
    player: { name: 'Nia Stackhouse' },
    world: {
      entry: { mode: 'new-life', stage: 'family-home', movingDay: { done: ['ride', 'wake'] } },
      garage: { activeVehicleId: 'compact-sedan' },
    },
    progress: { level: 3, missionsCompleted: [] },
  };
}

test('the Atlas holds twelve original realms and the 2027 expansions, each with its own seal', () => {
  assert.equal(REALMS.filter((row) => !row.expansion).length, 12);
  assert.equal(REALMS.filter((row) => row.expansion).length, 5);
  assert.equal(new Set(REALM_IDS).size, REALMS.length);
  assert.equal(new Set(REALMS.map((row) => row.seal.id)).size, REALMS.length);
  for (const row of REALMS) {
    assert.ok(row.title.length > 2, row.id);
    assert.ok(row.tagline.length > 10, row.id);
    assert.ok(row.hazard.name.length > 3, row.id);
    assert.ok(row.guardian.line.length > 5, row.id);
    assert.ok(row.board.includes('portal'), row.id);
    assert.ok(row.deck.length >= 3, row.id);
    assert.match(row.palette.accent, /^#[0-9a-f]{6}$/i, row.id);
  }
});

test('a realm never opens before its seal requirement, and the opening two are open', () => {
  for (const row of REALMS) {
    const before = Math.max(0, row.unlock.sealsRequired - 1);
    const fakeSeals = Array.from({ length: before }, (_, index) => `seal-fake-${index}`);
    if (row.unlock.sealsRequired > 0) {
      assert.equal(unlockedRealms(fakeSeals).some((entry) => entry.id === row.id), false, row.id);
    }
  }
  const open = unlockedRealms([]).map((row) => row.id);
  assert.ok(open.includes('awakening'));
  assert.ok(open.includes('forgotten-sands'));
  assert.equal(open.includes('wild-kingdom'), false);
  const summary = atlasSummary({ seals: ['seal-awakening'], runs: { awakening: 2 } });
  assert.equal(summary.find((row) => row.id === 'awakening').completed, true);
  assert.equal(summary.find((row) => row.id === 'wild-kingdom').unlocked, true);
  assert.equal(summary.find((row) => row.id === 'outer-reach').unlocked, true);
  assert.equal(summary.find((row) => row.id === 'frozen-dominion').unlocked, false);
});

test('dice are deterministic from a seed and doubles are an echo', () => {
  const a = rollDice(seedFrom('nia'), 2);
  const b = rollDice(seedFrom('nia'), 2);
  assert.deepEqual(a, b);
  assert.equal(a.total, a.dice[0] + a.dice[1]);
  assert.equal(a.bonus, a.echo ? 2 : 0);
  const different = rollDice(seedFrom('nia') + 1, 2);
  assert.notDeepEqual(different.dice, a.dice);
  for (const value of a.dice) assert.ok(value >= 1 && value <= 6);
});

test('the board moves a token, resolves landings and opens a portal', () => {
  let run = createBoardRun({ realm, characterId: 'warden', seed: seedFrom('board-test') });
  assert.equal(run.cell, 0);
  const first = rollAndMove(run, realm);
  assert.equal(first.run.rolls, 1);
  assert.ok(first.run.cell >= 1 && first.run.cell < realm.board.length);
  assert.ok(first.run.threat <= MAX_THREAT);
  run = first.run;
  for (let i = 0; i < 40 && run.status === 'playing'; i += 1) run = rollAndMove(run, realm).run;
  assert.equal(run.status, 'portal');
  assert.equal(canEnterRealm(run), true);
  assert.ok(run.log.length > 2);
});

test('a threat-meter run can be overrun, which is an escape condition', () => {
  let run = createBoardRun({ realm, characterId: 'warden', seed: seedFrom('overrun'), threat: MAX_THREAT - 1 });
  let status = run.status;
  for (let i = 0; i < 12 && status === 'playing'; i += 1) {
    run = rollAndMove(run, realm).run;
    status = run.status;
  }
  assert.notEqual(run.status, 'playing');
  assert.ok(['overrun', 'portal'].includes(run.status));
});

test('the Echo Lock is solvable by turning rings, and the companion steadies a stuck player', () => {
  const puzzle = createPuzzle(seedFrom('lock'));
  assert.equal(puzzle.solved, false);
  assert.equal(puzzle.dials.length, 4);

  let solved = puzzle;
  for (let index = 0; index < 4; index += 1) {
    for (let turns = 0; turns < 4 && solved.dials[index] !== solved.target[index]; turns += 1) {
      solved = turnDial(solved, index, 1);
    }
  }
  assert.equal(solved.solved, true);

  // A player who never finds it is helped, not dead-ended.
  let stuck = createPuzzle(seedFrom('stuck'));
  for (let i = 0; i < 3; i += 1) stuck = attemptPuzzle(stuck).puzzle;
  assert.equal(stuck.assisted, 1);

  const hint = readHint(puzzle);
  assert.ok(Number.isInteger(hint.hint.index));
});

test('the jungle is generated deterministically and the shrine is reachable', () => {
  const a = buildJungle(seedFrom('jungle'));
  const b = buildJungle(seedFrom('jungle'));
  assert.deepEqual(a.tiles, b.tiles);
  assert.equal(tileAt(a, a.start.x, a.start.y), TILE.portal);
  assert.equal(tileAt(a, a.shrine.x, a.shrine.y), TILE.shrine);
  assert.ok(reachable(a, a.start, a.shrine));
  assert.ok(reachable(a, a.shrine, a.start));
  assert.equal(isWalkable(a, 0, 0), false);
});

test('adventure physics blocks solid ground and the mist raises threat', () => {
  const state = createJungleRealm({ realm, seed: seedFrom('walk'), heroId: 'warden' });
  let blocked = null;
  let cursorWest = state;
  for (let i = 0; i < 12 && !blocked; i += 1) {
    const attempt = moveExpedition(cursorWest, -1, 0);
    if (attempt.events[0].type === 'blocked') {
      blocked = attempt;
      // Physics: a blocked step changes nothing at all.
      assert.equal(attempt.state.player.x, cursorWest.player.x);
      assert.equal(attempt.state.steps, cursorWest.steps);
    } else {
      cursorWest = attempt.state;
    }
  }
  // The trailhead sits near the western treeline, so a walk west must hit it.
  assert.ok(blocked, 'the treeline blocks the explorer');

  // Walk the real route into the mist band; the hazard must fire on entry.
  let mistPoint = null;
  for (let y = 1; y < state.map.height - 1 && !mistPoint; y += 1) {
    for (let x = 1; x < state.map.width - 1 && !mistPoint; x += 1) {
      if (tileAt(state.map, x, y) === TILE.mist) mistPoint = { x, y };
    }
  }
  assert.ok(mistPoint, 'the realm generates a mist band');
  const path = route(state.map, state.player, mistPoint);
  assert.ok(path, 'the mist is reachable from the trailhead');

  let cursor = state;
  let misted = false;
  for (const point of path) {
    const dx = Math.sign(point.x + 0.5 - cursor.player.x);
    const dy = Math.sign(point.y + 0.5 - cursor.player.y);
    const result = moveExpedition(cursor, dx, dy);
    cursor = result.state;
    if (result.events.some((event) => event.type === 'hazard')) misted = true;
  }
  assert.equal(misted, true);
  assert.equal(cursor.hazard.active, true);
  assert.ok(cursor.threat >= 2);
});

test('the seal cannot be taken before the lock opens, and escaping needs the portal', () => {
  let state = createJungleRealm({ realm, seed: seedFrom('seal'), heroId: 'warden' });
  assert.equal(takeSeal(state).taken, false);
  state = beginPuzzle(state);
  let puzzle = state.puzzle;
  for (let index = 0; index < 4; index += 1) {
    for (let turns = 0; turns < 4 && puzzle.dials[index] !== puzzle.target[index]; turns += 1) {
      puzzle = turnDial(puzzle, index, 1);
    }
  }
  state = { ...state, puzzle };
  const taken = takeSeal(state);
  assert.equal(taken.taken, true);
  state = taken.state;

  // Standing at the altar is not standing at the portal: the way out is walked.
  const atShrine = { ...state, player: { ...state.player, x: state.map.shrine.x + 0.5, y: state.map.shrine.y + 0.5 } };
  const escaped = escapeRealm(atShrine);
  assert.equal(escaped.escaped, false, 'must walk back to the portal');

  const atPortalState = { ...state, player: { ...state.player, x: state.map.start.x + 0.5, y: state.map.start.y + 0.5 } };
  assert.equal(escapeRealm(atPortalState).escaped, true);
});

test('save and reload keep adventure seals and leave the main world alone', () => {
  const save = markDiscovered(baseSave());
  assert.ok(readMystic(save).discoveredAt);

  let next = openRun(save, { realmId: 'awakening', seed: 42, characterId: 'warden', board: { cell: 3 } });
  assert.equal(readMystic(next).active.realmId, 'awakening');

  const cleared = recordClear(next, { realmId: 'awakening', sealId: 'seal-awakening', seed: 42, characterId: 'warden' });
  next = cleared.save;
  const mystic = readMystic(next);
  assert.deepEqual(mystic.seals, ['seal-awakening']);
  assert.equal(mystic.active, null);
  assert.equal(mystic.runs.awakening, 1);

  // The career is not touched by an adventure.
  assert.equal(next.world.entry.stage, 'family-home');
  assert.deepEqual(next.world.entry.movingDay.done, ['ride', 'wake']);
  assert.equal(next.world.garage.activeVehicleId, 'compact-sedan');

  // Reload: the same save parses back into the same Atlas state.
  const reloaded = JSON.parse(JSON.stringify(next));
  assert.deepEqual(readMystic(reloaded).seals, ['seal-awakening']);
});

test('Adventure QC clears every realm headlessly, including the six distinct environments', () => {
  const report = runAdventureQC();
  assert.equal(report.realms, REALMS.length);
  assert.equal(report.cleared, REALMS.length, JSON.stringify(report.failed, null, 2));
  assert.equal(report.ok, true);
  assert.equal(report.results.filter((row) => row.distinct).length, 6);
  for (const row of report.results) {
    assert.ok(row.steps > 0, row.realmId);
    assert.ok(row.boardRolls > 0, row.realmId);
  }
});
