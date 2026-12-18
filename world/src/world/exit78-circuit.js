// Fictional oval built beside the existing Exit 78 sprint. Coordinates are
// game units, not a map of the public interstate.
const point = (x, z) => Object.freeze({ x, z });
const arc = (z, from) => Array.from({ length: 17 }, (_, i) => {
  const a = from + i * Math.PI / 16;
  return point(55 + Math.cos(a) * 30, z + Math.sin(a) * 30);
});
const gate = (x, z, dx, dz) => Object.freeze({ x, z, dx, dz });

export const EXIT78_CIRCUIT = Object.freeze({
  id: 'exit78-closed-circuit', title: 'Goldline Circuit', scene: 'scene-corridor',
  start: Object.freeze({ x: 25, z: 190, radius: 5 }),
  centerline: Object.freeze([point(25, 190), ...arc(135, Math.PI), ...arc(191, 0), point(25, 190)]),
  gates: Object.freeze([
    gate(25, 163, 0, -1), gate(55, 105, 1, 0),
    gate(85, 165, 0, 1), gate(55, 221, -1, 0), gate(25, 190, 0, -1),
  ]),
  halfWidth: 7.5, maxSeconds: 100, nitrousSeconds: 3.5,
});

export const circuitLegs = Object.freeze(EXIT78_CIRCUIT.centerline.slice(1).map((end, i) => {
  const start = EXIT78_CIRCUIT.centerline[i];
  const x = end.x - start.x, z = end.z - start.z;
  const length = Math.hypot(x, z);
  return Object.freeze({ start, end, dx: x / length, dz: z / length, length });
}));
export const circuitLength = circuitLegs.reduce((total, leg) => total + leg.length, 0);

export function onCircuit({ x, z }) {
  return circuitLegs.some(({ start, dx, dz, length }) => {
    const px = x - start.x, pz = z - start.z;
    const along = Math.min(length, Math.max(0, px * dx + pz * dz));
    return Math.hypot(px - dx * along, pz - dz * along) <= EXIT78_CIRCUIT.halfWidth;
  });
}

export function crossedCircuitGate(previous, current, index) {
  const g = EXIT78_CIRCUIT.gates[index];
  if (!g) return false;
  const before = (previous.x - g.x) * g.dx + (previous.z - g.z) * g.dz;
  const after = (current.x - g.x) * g.dx + (current.z - g.z) * g.dz;
  if (before >= 0 || after < 0) return false;
  const frac = -before / (after - before);
  const x = previous.x + (current.x - previous.x) * frac - g.x;
  const z = previous.z + (current.z - previous.z) * frac - g.z;
  return Math.abs(x * g.dz - z * g.dx) <= EXIT78_CIRCUIT.halfWidth;
}

export function circuitGhost(progress, offset = 3.1) {
  let distance = Math.max(0, Math.min(1, progress)) * circuitLength;
  for (const leg of circuitLegs) {
    if (distance <= leg.length) {
      return { x: leg.start.x + leg.dx * distance - leg.dz * offset,
        z: leg.start.z + leg.dz * distance + leg.dx * offset,
        heading: Math.atan2(leg.dx, leg.dz) };
    }
    distance -= leg.length;
  }
  return { x: 25 + offset, z: 190, heading: Math.PI };
}
