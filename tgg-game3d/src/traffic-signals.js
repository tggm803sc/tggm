// Helpers for deterministic, pre-turn traffic indicator behavior.
export function resolveTurnSignalSide(axis, direction, nextAxis, nextDirection) {
  if (!['x', 'z'].includes(axis) || !['x', 'z'].includes(nextAxis) || axis === nextAxis) return 0;
  const headingX = axis === 'z' ? 0 : direction;
  const headingZ = axis === 'z' ? direction : 0;
  const nextX = nextAxis === 'x' ? nextDirection : 0;
  const nextZ = nextAxis === 'z' ? nextDirection : 0;
  const rightX = headingZ;
  const rightZ = -headingX;
  const dotRight = nextX * rightX + nextZ * rightZ;
  return dotRight > 0 ? 1 : -1;
}

export function isTrafficSignalLit(elapsedSeconds, frequencyHz = 1.25) {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) return false;
  const frequency = Number.isFinite(frequencyHz) ? Math.max(0.25, Math.min(3, frequencyHz)) : 1.25;
  return (elapsedSeconds * frequency) % 1 < 0.52;
}
