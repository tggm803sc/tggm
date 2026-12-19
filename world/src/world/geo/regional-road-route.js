// Route only over built handoffs. Corridor gates are already owned by the
// interstate guidance; other edges are the same ROAD_LINKS the driver crosses.
import { ROAD_LINKS } from '../world-road-links.js';
import { SCENE_GATES } from './guidance.js';

const corridor = 'scene-corridor';
const EDGES = Object.freeze([
  // The required story route must still visit 721 East. Optional free-roam
  // exits are offered directly on the local map after their own unlock.
  ...ROAD_LINKS.filter(link=>!link.feature),
  ...Object.values(SCENE_GATES[corridor]).map(gate => Object.freeze({
    from: corridor, to: gate.scene, id: null, label: gate.label,
  })),
]);

export function regionalRoadRoute(from, to) {
  if (typeof from !== 'string' || typeof to !== 'string') return null;
  if (from === to) return [];
  const queue = [{ scene: from, route: [] }];
  const visited = new Set([from]);
  for (let i = 0; i < queue.length; i += 1) {
    const { scene, route } = queue[i];
    for (const edge of EDGES) {
      if (edge.from !== scene || visited.has(edge.to)) continue;
      const next = [...route, edge];
      if (edge.to === to) return next;
      visited.add(edge.to);
      queue.push({ scene: edge.to, route: next });
    }
  }
  return null;
}
