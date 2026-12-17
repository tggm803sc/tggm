/** Live-mode interactions for actual purchased instances, not catalog entries.
 * Uses the active room and world collider set; never moves the foot capsule. */
import { FURNITURE_CATALOG, footprint } from '../life/furniture-room.js';
import { readSlice, writeSlice } from '../life/life-save.js';
import { DEFAULT_NEEDS, needEffects } from '../life/needs.js';
import { FOOT, blockedByCapsule } from './foot-physics.js';
import { availableFurnitureSeat } from './furniture-seating.js';

const TYPES = Object.freeze({
  'tgg-build-bed': 'bed', 'tgg-build-fridge': 'drink', 'tgg-compact-fridge': 'drink',
  'tgg-build-sink': 'wash', 'tgg-build-shower': 'wash',
  'tgg-build-turntable': 'listen', 'tgg-build-speakers': 'listen', 'studio-monitor-stand': 'listen',
  'flat-screen-tv': 'watch',
});
const USES = Object.freeze({
  drink: { label: 'Get a cold drink', receipt: 'Had a cold drink.', effects: { hunger: 2, comfort: 2 } },
  wash: { label: 'Wash up', receipt: 'Washed up.', effects: { comfort: 4, stress: -2 } },
  listen: { label: 'Listen to the mix', receipt: 'Took a moment to listen to the mix.', effects: { mood: 2, inspiration: 4 } },
  watch: { label: 'Take a TV break', receipt: 'Took a short TV break.', effects: { mood: 3, stress: -2 } },
});
export const BUILT_USE_COOLDOWN_MS = 120_000;
const definitions = new Map(FURNITURE_CATALOG.map(item => [item.id, item]));

export function availableBuiltObjectUse(room, player, colliders = [], radius = 0.52) {
  if (!Array.isArray(room?.items) || ![player?.x, player?.z].every(Number.isFinite)) return null;
  const feet = player.y || 0;
  if (blockedByCapsule(colliders, player.x, player.z, feet)) return null;
  let nearest = radius;
  let choice = null;
  for (const item of room.items) {
    const kind = Object.hasOwn(TYPES, item?.catalogId) ? TYPES[item.catalogId] : null;
    const def = definitions.get(item?.catalogId);
    if (!kind || !def || ![item.x, item.z, item.rotation].every(Number.isFinite)) continue;
    const heading = item.rotation * Math.PI / 180;
    const box = footprint(item);
    const dirs = kind === 'bed' ? [[Math.cos(heading), -Math.sin(heading)], [-Math.cos(heading), Math.sin(heading)]]
      : [[Math.sin(heading), Math.cos(heading)]];
    for (const [dx, dz] of dirs) {
      const pad = FOOT.radius + 0.055;
      const tx = Math.abs(dx) < 1e-9 ? Infinity : ((dx > 0 ? box.maxX + pad : box.minX - pad) - item.x) / dx;
      const tz = Math.abs(dz) < 1e-9 ? Infinity : ((dz > 0 ? box.maxZ + pad : box.minZ - pad) - item.z) / dz;
      const distance = Math.min(tx, tz);
      const x = item.x + dx * distance, z = item.z + dz * distance;
      const gap = Math.hypot(player.x - x, player.z - z);
      if (gap > nearest || blockedByCapsule(colliders, x, z, feet)) continue;
      // The approach itself must be reachable from the capsule’s current
      // position; no using the object remotely through a wall or another prop.
      let clear = true;
      for (let step = 1; step <= 6; step++) {
        const t = step / 6;
        if (blockedByCapsule(colliders, player.x + (x - player.x) * t, player.z + (z - player.z) * t, feet)) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      let seat = null;
      if (kind === 'bed') {
        seat = { id: 'bought-rest:' + item.id, label: 'bed', kind: 'sleep', x: item.x, z: item.z,
          y: 0.448 * def.h, heading: heading + Math.PI, approachX: x, approachZ: z, colliderTag: box.tag };
        if (!availableFurnitureSeat([seat], player, colliders, radius)) continue;
      }
      nearest = gap;
      choice = { kind, itemId: item.id, catalogId: item.catalogId, seat,
        label: seat ? 'Rest on the bed' : USES[kind].label };
    }
  }
  return choice;
}

/** Small, bounded existing needs effects. Shared per action across owned
 * objects/rooms and persisted with the career, not reset by Continue. */
export function useBuiltObject(save, selected, { at = Date.now() } = {}) {
  if (!save || !Number.isFinite(at) || !selected || !Object.hasOwn(TYPES, selected.catalogId) ||
      TYPES[selected.catalogId] !== selected.kind || !Object.hasOwn(USES, selected.kind)) return { ok: false, save };
  const activity = readSlice(save, 'activities', () => ({ stats: DEFAULT_NEEDS }));
  const prior = activity.builtUseAt?.[selected.kind];
  if (Number.isFinite(prior) && at - prior < BUILT_USE_COOLDOWN_MS) {
    return { ok: false, save, message: 'You did that recently.' };
  }
  const use = USES[selected.kind];
  return { ok: true, message: use.receipt, save: writeSlice(save, 'activities', {
    ...activity, stats: needEffects(activity.stats, use.effects),
    builtUseAt: { ...activity.builtUseAt, [selected.kind]: at },
  }, 'life-needs:built-' + selected.kind, at) };
}
