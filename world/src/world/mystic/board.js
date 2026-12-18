/**
 * Mystic Board Engine.
 *
 * The board is the prelude: a short ring of cells the player walks with two dice
 * before the realm itself opens. It carries the board-game furniture the
 * franchise needs — cards, hazards, a threat meter, a portal — and it is pure
 * state, so a run can be replayed, saved, resumed and inspected by QC.
 */
import { rollDice } from './dice.js';

export const MAX_THREAT = 12;

export const CELL_LABELS = {
  start: 'Trailhead',
  trail: 'Overgrown Trail',
  card: 'Fallen Card',
  hazard: 'Hazard',
  puzzle: 'Echo Gate',
  camp: 'Camp',
  portal: 'Realm Portal',
  echo: 'Echo',
};

export function createBoardRun({ realm, characterId, seed, threat = 0 }) {
  if (!realm) throw new Error('createBoardRun needs a realm');
  return {
    realmId: realm.id,
    characterId: characterId || 'warden',
    seed: seed >>> 0,
    cell: 0,
    lap: 0,
    threat,
    seal: false,
    hand: [],
    deck: realm.deck.map((card) => card.id),
    discard: [],
    log: [`The Atlas opens on ${realm.title}.`],
    status: 'playing',
    rolls: 0,
  };
}

export function cellKind(realm, index) {
  const cells = realm.board || [];
  if (!cells.length) return 'trail';
  return cells[((index % cells.length) + cells.length) % cells.length];
}

function drawCard(run, realm) {
  const available = run.deck.filter((id) => !run.discard.includes(id));
  const pool = available.length ? available : run.deck;
  if (!pool.length) return null;
  const index = run.seed % pool.length;
  const id = pool[index];
  return realm.deck.find((card) => card.id === id) || null;
}

/**
 * Roll and move. Effects are resolved here and nowhere else: the UI only renders
 * what this function returns, which is what keeps the board and the expedition
 * from disagreeing about threat.
 */
export function rollAndMove(run, realm) {
  if (run.status !== 'playing') return { run, roll: null, events: [{ type: 'closed' }] };
  const roll = rollDice(run.seed, 2);
  const step = roll.total + roll.bonus;
  const total = (realm.board || []).length || 1;
  const raw = run.cell + step;
  const lap = run.lap + Math.floor(raw / total);
  const cell = raw % total;
  const landing = cellKind(realm, cell);

  const next = {
    ...run,
    seed: roll.seed,
    cell,
    lap,
    rolls: run.rolls + 1,
    hand: [...run.hand],
    deck: [...run.deck],
    discard: [...run.discard],
    log: [...run.log],
    status: 'playing',
  };
  const events = [{ type: 'roll', dice: roll.dice, total: roll.total, echo: roll.echo, step }];

  if (roll.echo) {
    next.threat = Math.max(0, next.threat - 1);
    events.push({ type: 'echo', text: 'Doubles. The realm answers and the mist thins.' });
    next.log.push('Doubles: the realm answers.');
  }

  next.log.push(`Moved ${step} to ${CELL_LABELS[landing] || landing}.`);

  if (landing === 'card') {
    const card = drawCard(next, realm);
    if (card) {
      next.discard.push(card.id);
      next.threat = Math.max(0, Math.min(MAX_THREAT, next.threat + (card.threat || 0)));
      if (card.hand) next.hand.push(card.hand);
      events.push({ type: 'card', card });
      next.log.push(`Card: ${card.title}.`);
    }
  } else if (landing === 'hazard') {
    next.threat = Math.min(MAX_THREAT, next.threat + 2);
    events.push({ type: 'hazard', hazard: realm.hazard, text: `${realm.hazard.name} rises.` });
    next.log.push(`${realm.hazard.name} rises.`);
  } else if (landing === 'camp') {
    next.threat = Math.max(0, next.threat - 2);
    events.push({ type: 'camp', text: 'A camp. The threat settles.' });
    next.log.push('Camp: the threat settles.');
  } else if (landing === 'portal') {
    next.status = 'portal';
    events.push({ type: 'portal', realmId: realm.id, text: `The portal to ${realm.title} is open.` });
    next.log.push('The portal opens.');
  } else if (landing === 'start') {
    events.push({ type: 'return', text: 'Back at the trailhead.' });
  }

  if (next.threat >= MAX_THREAT) {
    next.status = 'overrun';
    events.push({ type: 'overrun', text: 'The threat closes the board.' });
    next.log.push('Overrun. The board closes.');
  }

  return { run: next, roll, events };
}

/** A run can only be taken into the realm through an open portal. */
export function canEnterRealm(run) {
  return run?.status === 'portal';
}

export function escapeBoard(run) {
  return {
    ...run,
    status: 'escaped',
    log: [...run.log, 'Escape. The board releases you.'],
  };
}
