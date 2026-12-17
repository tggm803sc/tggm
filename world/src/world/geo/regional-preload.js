import { loadGeoPlace } from './dataset.js';
import { gateForScene } from './guidance.js';
import { roadLinksFor } from '../world-road-links.js';

const GEO_FOR_SCENE = Object.freeze({
  'scene-neighborhood': 'chester',
  'scene-corridor': 'i77',
  'scene-apartments': '721-east',
  'scene-district': 'charlotte',
});

export function nextRegionalPreload(sceneId, vehicle, { destination, mobile = false } = {}) {
  if (![vehicle?.x, vehicle?.z, vehicle?.heading, vehicle?.speed].every(Number.isFinite) || vehicle.speed < 2) return null;
  // Allow a longer lead at highway speed without warming distant junctions.
  const reach = Math.min(mobile ? 105 : 170, Math.max(24, vehicle.speed * 4));
  const facing = { x: Math.sin(vehicle.heading), z: Math.cos(vehicle.heading) };
  if (sceneId === 'scene-corridor') {
    const gate = gateForScene(sceneId, { destination });
    if (!gate) return null;
    const sign = gate.sense === 'lte' ? -1 : 1;
    const distance = (gate.at - vehicle[gate.axis]) * sign;
    if (distance >= 0 && distance <= reach && facing[gate.axis] * sign > 0.45) return GEO_FOR_SCENE[gate.scene] || null;
    return null;
  }
  const options = roadLinksFor(sceneId).map(link => {
    const across = link.axis === 'x' ? 'z' : 'x';
    return { link, distance: (link.edge - vehicle[link.axis]) * link.direction, lateral: vehicle[across] };
  }).filter(({ link, distance, lateral }) => GEO_FOR_SCENE[link.to] &&
    distance >= 0 && distance <= reach && facing[link.axis] * link.direction > 0.45 &&
    lateral >= link.crossMin - 4 && lateral <= link.crossMax + 4);
  options.sort((a,b) => a.distance-b.distance);
  return GEO_FOR_SCENE[options[0]?.link.to] || null;
}

/** One predictive fetch at a time. The actual destination builder owns meshes,
 * terrain lifetime and collision; prefetch warms its existing validated cache. */
export function createRegionalPreloader({
  load = loadGeoPlace,
  connection = () => globalThis.navigator?.connection,
  now = () => performance.now(),
} = {}) {
  let pending = null;
  let last = null;
  let retryAt = 0;
  let destroyed = false;
  return {
    update(sceneId, vehicle, options) {
      if (destroyed || pending || now() < retryAt) return null;
      const net = connection();
      if (net?.saveData || /^(slow-)?2g$/.test(net?.effectiveType ?? '')) return null;
      const next = nextRegionalPreload(sceneId, vehicle, options);
      if (!next || next === last) return null;
      pending = next;
      return Promise.resolve().then(() => load(next)).then(() => {
        last = next;
        return next;
      }).catch(() => {
        retryAt = now() + 5000;
        return null;
      }).finally(() => { pending = null; });
    },
    destroy() { destroyed = true; },
  };
}
