/**
 * Portal Engine + Cinematic Engine.
 *
 * Portals are gated by seals, not by menus: the Atlas opens the next realm only
 * when the previous seal is carried. The cinematic list is data — the UI plays
 * the cards in order with a fade and a caption, so a realm's opening is authored
 * once and never drifts between board, expedition and recap.
 */
import { REALMS, realmById, unlockedRealms } from './atlas.js';

export function portalFor(realmId) {
  const realm = realmById(realmId);
  if (!realm) return null;
  return {
    id: `portal-${realm.id}`,
    realmId: realm.id,
    label: `Portal of ${realm.title}`,
    accent: realm.palette.accent,
    haze: realm.palette.haze,
  };
}

/** Gate check: the Atlas opens realms in order as seals accumulate. */
export function canOpenPortal(realmId, seals = []) {
  const realm = realmById(realmId);
  if (!realm) return { ok: false, reason: 'Unknown realm.' };
  const open = unlockedRealms(seals).some((row) => row.id === realmId);
  if (open) return { ok: true };
  const missing = (realm.unlock?.sealsRequired ?? 0) - new Set(seals).size;
  return { ok: false, reason: `The Atlas needs ${missing} more seal${missing === 1 ? '' : 's'}.` };
}

/** Where the player is offered next, so the book always has a next page. */
export function nextPortal(seals = []) {
  const open = unlockedRealms(seals);
  const next = REALMS.find((row) => !open.some((entry) => entry.id === row.id));
  return next ? portalFor(next.id) : null;
}

/**
 * Shot list for a realm, in the order the adventure shows it. `hold` is
 * milliseconds; `card` is the line the cinematic layer prints.
 */
export function cinematicFor(beat, realm) {
  const shots = {
    atlas: [
      { card: 'The Atlas of Echoes opens itself to the page you were thinking of.', hold: 2200, tint: '#0b1220' },
    ],
    board: [
      { card: `${realm.numeral} · ${realm.title}`, hold: 1600, tint: '#0b1220' },
      { card: realm.tagline, hold: 2400, tint: realm.palette.sky },
    ],
    portal: [
      { card: 'Two dice. One door.', hold: 1200, tint: realm.palette.sky },
      { card: `The air smells of ${realm.biome === 'jungle' ? 'wet bark' : realm.biome}.`, hold: 2000, tint: realm.palette.haze },
    ],
    hazard: [
      { card: realm.hazard.name, hold: 1600, tint: realm.palette.accent },
      { card: `${realm.guardian.name}: “${realm.guardian.line}”`, hold: 2600, tint: realm.palette.sky },
    ],
    seal: [
      { card: `${realm.seal.name} recovered.`, hold: 2200, tint: realm.palette.accent },
      { card: 'The realm lets go of the trail behind you.', hold: 2000, tint: realm.palette.ground },
    ],
    return: [
      { card: 'TGG World. The porch light is still on.', hold: 2400, tint: '#101820' },
    ],
  };
  return (shots[beat] || []).map((shot) => ({ ...shot, realmId: realm.id }));
}

export function totalHold(shots) {
  return (shots || []).reduce((sum, shot) => sum + (shot.hold || 0), 0);
}
