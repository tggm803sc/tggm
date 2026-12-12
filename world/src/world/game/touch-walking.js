/** Game camera's forward/right basis (local forward is +z). */
export function touchWalkVector(right, forward, cameraHeading) {
  const sin = Math.sin(cameraHeading);
  const cos = Math.cos(cameraHeading);
  return { x: sin * forward - cos * right, z: cos * forward + sin * right };
}
