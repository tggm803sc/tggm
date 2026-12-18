import { CHESTER_DOWNTOWN_BOUNDS } from '../geo/chester-downtown.js';
import { CHESTER_BLOCK, TOWN_EXIT } from '../life/neighborhood.js';
import { CHESTER_SC9_POINTS } from '../life/chester-sc9-route.js';

// The visible envelope is measured between opposite authored Chester
// corners, not from the origin to the old 24m neighborhood stub. The scene
// keeps downtown, the square, the bypass and yards resident. Ordinary
// frustum culling and our Mobile Low per-layer budgets still apply.
const west=Math.min(CHESTER_BLOCK.west,CHESTER_DOWNTOWN_BOUNDS.minX);
const east=Math.max(CHESTER_BLOCK.east,TOWN_EXIT.triggerX);
const north=Math.min(CHESTER_BLOCK.north,CHESTER_DOWNTOWN_BOUNDS.minZ);
const south=Math.max(CHESTER_BLOCK.south,...CHESTER_SC9_POINTS.map(p=>p.z));
const districtReach=Math.ceil(Math.hypot(east-west,south-north));
const CHESTER_FOG_FAR=districtReach+96;
const CHESTER_CLIP_FAR=CHESTER_FOG_FAR+32;

export function chesterVisibility(sceneId,{near,far,clip}) {
  if(sceneId!=='scene-neighborhood')return {near,far,clip};
  return {
    near:Math.max(near,districtReach*.58),
    far:Math.max(far,CHESTER_FOG_FAR),
    clip:Math.max(clip,CHESTER_CLIP_FAR),
  };
}
