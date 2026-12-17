import { ROAD_LINKS } from '../../src/world/world-road-links.js';
import { SCENE_GATES } from '../../src/world/geo/guidance.js';

const entry = ROAD_LINKS.find(link => link.id === 'chester-i77').spawn;
const arrival = SCENE_GATES['scene-corridor'].outbound;

// The ordinary Chester handoff places the driver in the outside northbound
// lane. Stay in that lane until the real Charlotte gate consumes the car.
export const STUDIO_I77_ROUTE = Object.freeze({
  points: Object.freeze([[entry.x, entry.z], [entry.x, 74], [entry.x, 120], [entry.x, arrival.at + 4]].map(Object.freeze)),
  laneError: 1.9,
  handoff: arrival.scene,
});

export function studioTouchSteer(headingError) {
  // The HUD stick's horizontal direction is opposite the game's positive yaw.
  // Use proportional correction, not a full-lock left/right toggle every frame.
  return -Math.max(-0.72, Math.min(0.72, 1.7 * headingError));
}
