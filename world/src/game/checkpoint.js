/** In-run checkpoint state for Play mode and standalone exports (W5-10). */
import { normaliseSpawn } from './spawn-config.js';

const count = (value) => Math.max(0, Math.round(Number(value) || 0));
const clock = (value) => Math.max(0, Number(value) || 0);

export function createCheckpoint(value = {}) {
  const position = normaliseSpawn(value.position, null);
  if (!position) return null;
  return {
    position,
    score: count(value.score),
    collected: count(value.collected),
    total: count(value.total),
    time: clock(value.time),
    won: Boolean(value.won),
    visible: Array.isArray(value.visible) ? value.visible.map(Boolean) : [],
  };
}
