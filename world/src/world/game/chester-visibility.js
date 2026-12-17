import { CHESTER_DOWNTOWN_BOUNDS } from '../geo/chester-downtown.js';
import { CHESTER_BLOCK, TOWN_EXIT } from '../life/neighborhood.js';

// This is an authored high-information scene, not a CVar increase everywhere.
// At the two far corners the camera can still see the Stackhouse property
// while looking back. Fog keeps depth, but doesn't erase the whole property.
const districtReach = Math.ceil(Math.hypot(
  Math.max(Math.abs(CHESTER_BLOCK.west), TOWN_EXIT.to.x, -CHESTER_DOWNTOWN_BOUNDS.minX),
  Math.max(Math.abs(CHESTER_BLOCK.north), CHESTER_BLOCK.south, -CHESTER_DOWNTOWN_BOUNDS.minZ),
));
const CHESTER_FOG_FAR = districtReach + 57;
const CHESTER_CLIP_FAR = CHESTER_FOG_FAR + 28;

export function chesterVisibility(sceneId, { near, far, clip }) {
  if (sceneId!=='scene-neighborhood') return {near,far,clip};
  return {
    near:Math.max(near, districtReach * .67),
    far:Math.max(far, CHESTER_FOG_FAR),
    clip:Math.max(clip, CHESTER_CLIP_FAR),
  };
}
