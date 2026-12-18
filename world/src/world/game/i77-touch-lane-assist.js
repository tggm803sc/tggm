// Gentle steering assistance on the straight, divided I-77 northbound mainline.
// Never snap the vehicle, change throttle, or bypass traffic/collision checks.
export function i77TouchLaneSteer(steer, { vehicle, lanes, touch, braking, sceneId } = {}) {
  if (!touch || braking || sceneId !== 'scene-corridor' || !vehicle ||
      ![vehicle.x, vehicle.z, vehicle.heading, vehicle.speed].every(Number.isFinite) ||
      vehicle.z < 124 || vehicle.z >= 890 || vehicle.speed < 3 ||
      Math.abs(steer) >= 0.27 || !lanes?.length) return steer;
  const yaw = Math.atan2(Math.sin(vehicle.heading), Math.cos(vehicle.heading));
  if (Math.abs(yaw) >= 0.23) return steer;
  let lane = lanes[0];
  for (const candidate of lanes) {
    if (Math.abs(candidate - vehicle.x) < Math.abs(lane - vehicle.x)) lane = candidate;
  }
  const displacement = lane - vehicle.x;
  // Leave the shoulder, middle of a lane change and off-ramp approaches alone.
  if (Math.abs(displacement) > 1.98) return steer;
  const desiredYaw = Math.atan2(displacement, Math.max(7, vehicle.speed * 0.68));
  const correction = Math.max(-0.19, Math.min(0.19, (desiredYaw - yaw) * 1.8));
  const strength = 1 - Math.abs(steer) / 0.27;
  return steer + correction * strength;
}
