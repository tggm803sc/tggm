// Display guard only: this does not take over vehicle collisions or motion.
export function parkedCargoFitsGarage(car, dimensions, garage) {
  if (garage?.id !== 'garage') return false;
  const { x, z, heading } = car || {};
  const { width, length } = dimensions || {};
  if (![x,z,heading,width,length].every(Number.isFinite) || width <= 0 || length <= 0) return false;
  const sin = Math.abs(Math.sin(heading));
  const cos = Math.abs(Math.cos(heading));
  // Retain clearance for the painted bumper/door beyond the nominal shell.
  const halfWidth = width / 2 + 0.12;
  const halfLength = length / 2 + 0.18;
  const extentX = cos * halfWidth + sin * halfLength;
  const extentZ = sin * halfWidth + cos * halfLength;
  return x - extentX >= garage.minX && x + extentX <= garage.maxX &&
    z - extentZ >= garage.minZ && z + extentZ <= garage.maxZ;
}
