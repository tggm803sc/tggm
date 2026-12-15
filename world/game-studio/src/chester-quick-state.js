const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const initialRoom = Object.freeze({ chairX: 0, lamp: 25 });
export const spawn = Object.freeze({ x: 1.35, z: 1.1 });
export const roomActions = Object.freeze({ ArrowUp: [0, -0.2], ArrowDown: [0, 0.2], ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0] });

export function editRoom(draft, field, value) {
  if (field !== 'chairX' && field !== 'lamp') return draft;
  if (!Number.isFinite(value)) return draft;
  return { ...draft, [field]: field === 'chairX' ? clamp(value, -0.6, 1) : clamp(value, 0, 100) };
}

export function startRoom(draft) {
  return { scene: Object.freeze({ ...draft }), walker: { ...spawn } };
}

export function moveRoom(run, direction) {
  if (!Object.hasOwn(roomActions, direction)) return run;
  const [dx, dz] = roomActions[direction];
  const x = clamp(run.walker.x + dx, -1.72, 1.72);
  const z = clamp(run.walker.z + dz, -1.55, 1.55);
  if ((Math.abs(x - run.scene.chairX) < 0.36 && Math.abs(z - 0.45) < 0.36) ||
      (Math.abs(x) < 0.87 && Math.abs(z + 0.55) < 0.62)) return run;
  return { ...run, walker: { x, z } };
}
