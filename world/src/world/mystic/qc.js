/**
 * Adventure QC.
 *
 * Not a checklist of assertions about data — it actually plays each realm from a
 * fixed seed with the same engines the browser uses: roll the board, walk the
 * route, fail the lock until the companion steadies it, take the seal, walk back
 * and escape. If a realm cannot be finished, this reports why before a player
 * finds out.
 */
import { REALMS } from './atlas.js';
import { createBoardRun, rollAndMove } from './board.js';
import { seedFrom } from './dice.js';
import { attemptPuzzle } from './puzzle.js';
import { createRealm, realmEnvironment } from './realms.js';
import {
  beginPuzzle,
  escapeRealm,
  moveExpedition,
  reachable,
  route,
  takeSeal,
  tileAt,
  TILE,
} from './expedition.js';

function playBoard(realm, seed) {
  let run = createBoardRun({ realm, characterId: 'warden', seed });
  for (let i = 0; i < 40; i += 1) {
    run = rollAndMove(run, realm).run;
    if (run.status === 'portal') return { ok: true, rolls: run.rolls, threat: run.threat };
    if (run.status === 'overrun') return { ok: false, reason: 'board overrun', rolls: run.rolls, threat: run.threat };
  }
  return { ok: false, reason: 'portal never reached', rolls: run.rolls, threat: run.threat };
}

/** Walk the shortest route with the real physics, one tile per step. */
function walkTo(state, target) {
  let cursor = state;
  const path = route(cursor.map, cursor.player, target);
  if (!path) return { ok: false, reason: 'no route', state: cursor };
  for (const step of path) {
    const dx = Math.sign(step.x + 0.5 - cursor.player.x);
    const dy = Math.sign(step.y + 0.5 - cursor.player.y);
    cursor = moveExpedition(cursor, dx, dy).state;
    if (cursor.phase === 'exhausted') return { ok: false, reason: 'exhausted before the shrine', state: cursor };
  }
  return { ok: true, state: cursor };
}

/** Play the lock the way a player who cannot see the target would: keep trying,
 * and let the companion steady one ring every third failed attempt. */
function solvePuzzle(puzzle) {
  let current = puzzle;
  for (let i = 0; i < 40 && !current.solved; i += 1) {
    current = attemptPuzzle(current).puzzle;
  }
  return current;
}

export function playRealm(realm, seed = seedFrom(realm.id)) {
  const board = playBoard(realm, seed);
  if (!board.ok) return { realmId: realm.id, ok: false, ...board, stage: 'board' };

  let state = createRealm({ realm, seed: seed ^ 0x2545f491, heroId: 'warden' });
  if (!reachable(state.map, state.map.start, state.map.shrine)) {
    return { realmId: realm.id, ok: false, reason: 'shrine unreachable', stage: 'worldgen' };
  }

  const outbound = walkTo(state, state.map.shrine);
  if (!outbound.ok) return { realmId: realm.id, ok: false, reason: outbound.reason, stage: 'explore' };
  state = outbound.state;
  if (tileAt(state.map, state.player.x, state.player.y) !== TILE.shrine) {
    return { realmId: realm.id, ok: false, reason: 'shrine not reached', stage: 'explore' };
  }

  state = beginPuzzle(state);
  const puzzle = solvePuzzle(state.puzzle);
  if (!puzzle.solved) return { realmId: realm.id, ok: false, reason: 'lock unsolvable', stage: 'puzzle' };
  state = { ...state, puzzle };

  const taken = takeSeal(state);
  if (!taken.taken) return { realmId: realm.id, ok: false, reason: 'seal not taken', stage: 'seal' };
  state = taken.state;

  const home = walkTo(state, state.map.start);
  if (!home.ok) return { realmId: realm.id, ok: false, reason: home.reason, stage: 'escape' };
  state = home.state;

  const escaped = escapeRealm(state);
  if (!escaped.escaped) return { realmId: realm.id, ok: false, reason: escaped.text, stage: 'escape' };

  return {
    realmId: realm.id,
    environment: state.map.kind || 'jungle',
    distinct: Boolean(realmEnvironment(realm.id)),
    ok: true,
    stage: 'cleared',
    boardRolls: board.rolls,
    boardThreat: board.threat,
    steps: state.steps,
    threat: Math.round(state.threat * 10) / 10,
    assists: puzzle.assisted,
  };
}

export function runAdventureQC() {
  const results = REALMS.map((realm) => playRealm(realm));
  const failed = results.filter((row) => !row.ok);
  return {
    realms: results.length,
    cleared: results.length - failed.length,
    failed: failed.map((row) => ({ realmId: row.realmId, stage: row.stage, reason: row.reason })),
    results,
    ok: failed.length === 0,
  };
}
