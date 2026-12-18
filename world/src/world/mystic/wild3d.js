/**
 * Wild Kingdom, in three dimensions.
 *
 * The 2D expedition engine proved the adventure loop. This module is the
 * headless half of the 3D version: where the three pedestals stand, which
 * animals are where, what the chest holds, when a wildlife encounter fires, and
 * when the shrine will give up its seal. The THREE scene reads these positions
 * and the session calls these functions, so the 3D realm can be tested without a
 * browser and the logic cannot drift from the geometry.
 *
 * The same seal id as the 2D realm is used on purpose: finishing Wild Kingdom in
 * 3D is finishing Wild Kingdom, not a second collectible.
 */
import { seedFrom, stream } from './dice.js';

export const WILD_KINGDOM = Object.freeze({
  id: 'wild-kingdom',
  title: 'Wild Kingdom',
  seed: 0x5eed1e,
  shrine: { x: 0, z: -18, radius: 2.6 },
  portal: { x: 0, z: 20, radius: 2.4 },
  chest: { x: -14, z: -4, radius: 1.9, cash: 260 },
  pedestals: [
    { id: 'sun', x: -13, z: 8, radius: 1.9, label: 'Sun pedestal', rune: 'sun' },
    { id: 'rain', x: 14, z: 2, radius: 1.9, label: 'Rain pedestal', rune: 'rain' },
    { id: 'root', x: 4, z: -11, radius: 1.9, label: 'Root pedestal', rune: 'root' },
  ],
  wildlife: [
    { id: 'lion', kind: 'lion', x: 10, z: 10, radius: 3.2, line: 'A lioness watches from the grass and does not move.' },
    { id: 'elephant', kind: 'elephant', x: -18, z: 2, radius: 4.2, line: 'An elephant tests the air, decides you are not a problem.' },
    { id: 'giraffe', kind: 'giraffe', x: 18, z: -8, radius: 3.6, line: 'A giraffe bends down to look at you from above.' },
    { id: 'parrot', kind: 'parrot', x: -6, z: 15, radius: 2.4, line: 'A parrot repeats the last thing you said, badly.' },
    { id: 'antelope', kind: 'antelope', x: 2, z: 4, radius: 3.0, line: 'Antelope lift their heads together, then go back to eating.' },
  ],
});

export function defaultWildRun({ seed = WILD_KINGDOM.seed } = {}) {
  return {
    realmId: WILD_KINGDOM.id,
    seed: seed >>> 0,
    phase: 'explore',
    threat: 0,
    maxThreat: 12,
    pedestals: WILD_KINGDOM.pedestals.map((row) => ({ ...row, active: false })),
    wildlife: WILD_KINGDOM.wildlife.map((row) => ({ ...row, seen: false })),
    chest: { taken: false, cash: WILD_KINGDOM.chest.cash },
    seal: { id: 'seal-wild', name: 'Seal of the Long Grass', taken: false },
    encounters: 0,
    log: ['The portal sets you down in tall grass. Something is already awake.'],
  };
}

export function pedestalCount(run) {
  return run.pedestals.filter((row) => row.active).length;
}

export function shrineReady(run) {
  return pedestalCount(run) >= run.pedestals.length;
}

export function activatePedestal(run, id) {
  if (run.seal.taken) return { run, activated: false, text: 'The shrine is already open.' };
  const target = run.pedestals.find((row) => row.id === id);
  if (!target) return { run, activated: false, text: 'That is not a pedestal.' };
  if (target.active) return { run, activated: false, already: true, text: `${target.label} is already lit.` };
  const pedestals = run.pedestals.map((row) => (row.id === id ? { ...row, active: true } : row));
  const next = {
    ...run,
    pedestals,
    log: [...run.log, `${target.label} turns over. ${pedestals.filter((row) => row.active).length}/3 lit.`],
  };
  const ready = shrineReady(next);
  return {
    run: next,
    activated: true,
    ready,
    text: ready
      ? 'Three runes lit. The shrine at the centre of the grass is open.'
      : `${target.label} lit · ${pedestals.filter((row) => row.active).length}/3`,
  };
}

/**
 * Wildlife encounters.
 *
 * Proximity, not collision: coming within an animal's radius raises the threat
 * once, and the animal is marked seen. Re-entering the radius does not farm
 * threat, which is what makes the counter mean something.
 */
export function encounter(run, player) {
  let threat = run.threat;
  let encounters = run.encounters;
  const fired = [];
  const wildlife = run.wildlife.map((animal) => {
    if (animal.seen) return animal;
    const distance = Math.hypot(player.x - animal.x, player.z - animal.z);
    if (distance > animal.radius) return animal;
    threat = Math.min(run.maxThreat, threat + 2);
    encounters += 1;
    fired.push({ ...animal, text: animal.line });
    return { ...animal, seen: true };
  });
  if (!fired.length) return { run, fired };
  return {
    run: {
      ...run,
      wildlife,
      threat,
      encounters,
      log: [...run.log, ...fired.map((animal) => animal.text)],
    },
    fired,
  };
}

export function openChest(run) {
  if (run.chest.taken) return { run, opened: false, cash: 0, text: 'The chest is empty.' };
  const next = {
    ...run,
    chest: { ...run.chest, taken: true },
    log: [...run.log, `The chest holds $${run.chest.cash} in old notes and a brass key.`],
  };
  return { run: next, opened: true, cash: run.chest.cash, text: `$${run.chest.cash} and a brass key` };
}

export function takeSeal(run) {
  if (run.seal.taken) return { run, taken: false, already: true, text: 'The seal is already yours.' };
  if (!shrineReady(run)) {
    return { run, taken: false, text: `The shrine needs three runes. ${pedestalCount(run)}/3 lit.` };
  }
  const next = {
    ...run,
    seal: { ...run.seal, taken: true },
    phase: 'return',
    log: [...run.log, `${run.seal.name} is in your hands. The portal home is open.`],
  };
  return { run: next, taken: true, text: `${run.seal.name} recovered · take the portal home` };
}

export function wildSummary(run) {
  return {
    realmId: run.realmId,
    phase: run.phase,
    threat: run.threat,
    maxThreat: run.maxThreat,
    runes: pedestalCount(run),
    runesTotal: run.pedestals.length,
    shrineReady: shrineReady(run),
    chestTaken: run.chest.taken,
    sealTaken: run.seal.taken,
    encounters: run.encounters,
    pedestals: run.pedestals.map((row) => ({ ...row })),
    log: run.log.slice(-6),
  };
}

/** The scene positions in one list, so the builder and the session agree. */
export function wildLandmarks() {
  return {
    shrine: { ...WILD_KINGDOM.shrine },
    portal: { ...WILD_KINGDOM.portal },
    chest: { ...WILD_KINGDOM.chest },
    pedestals: WILD_KINGDOM.pedestals.map((row) => ({ ...row })),
    wildlife: WILD_KINGDOM.wildlife.map((row) => ({ ...row })),
  };
}

/** Seeded scatter for trees and rocks, so the scene is stable across reloads. */
export function wildScatter({ count = 90, seed = seedFrom('wild-kingdom-3d'), width = 62, depth = 52 } = {}) {
  const rng = stream(seed >>> 0);
  const items = [];
  const reserved = [
    WILD_KINGDOM.shrine,
    WILD_KINGDOM.portal,
    WILD_KINGDOM.chest,
    ...WILD_KINGDOM.pedestals,
    ...WILD_KINGDOM.wildlife,
  ];
  let guard = 0;
  while (items.length < count && guard < count * 12) {
    guard += 1;
    const x = (rng.next() - 0.5) * width;
    const z = (rng.next() - 0.5) * depth;
    if (Math.abs(x) < 4 && Math.abs(z) < 18) continue; // keep the trail clear
    if (reserved.some((row) => Math.hypot(x - row.x, z - row.z) < (row.radius || 2) + 2)) continue;
    items.push({ x, z, scale: 0.7 + rng.next() * 0.7, kind: rng.next() > 0.72 ? 'rock' : 'tree' });
  }
  return items;
}
