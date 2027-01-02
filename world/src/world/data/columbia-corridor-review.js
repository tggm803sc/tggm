import { SOUTHERN_I77, SOUTHERN_MOUTH } from './i77-southern.js';
import { i277Unlocked } from './i277-connector.js';
export const COLUMBIA_APPROACH='scene-corridor-columbia';
export const COLUMBIA_ARRIVAL='scene-columbia-arrival';
// This review-only feature is available along the authored southern roadway.
// The public regional destination stays planned until actual drive/arrival QA.
export const COLUMBIA_REVIEW_FEATURE='i77-columbia-review';
export const COLUMBIA_APPROACH_SB=Object.freeze({x:28,zNorth:520,zSouth:-8});
export const COLUMBIA_APPROACH_NB=Object.freeze({x:5,zNorth:520,zSouth:-8});
const pos=(x,z,heading)=>Object.freeze({x,z,heading});
const link=(id,from,to,label,x,z,edge,direction,crossMin,crossMax,spawn)=>Object.freeze({
 id,from,to,feature:COLUMBIA_REVIEW_FEATURE,label,detail:'Follow the signed paved lane; this is a compressed original game corridor.',
 x,z,radius:6,axis:'z',edge,direction,crossMin,crossMax,spawn,stage:'corridor',
});
export const COLUMBIA_REVIEW_LINKS=Object.freeze([
 link('great-falls-columbia',SOUTHERN_I77,COLUMBIA_APPROACH,'I-77 South / Columbia',28,-12,-12,-1,24.3,31.7,pos(28,506,Math.PI)),
 link('columbia-great-falls',COLUMBIA_APPROACH,SOUTHERN_I77,'I-77 North / Chester',5,513,513,1,1.3,8.7,pos(5,-5,0)),
 link('columbia-approach-arrival',COLUMBIA_APPROACH,COLUMBIA_ARRIVAL,'Columbia arrival district',28,0,0,-1,24.3,31.7,pos(4,75,Math.PI)),
 link('columbia-arrival-return',COLUMBIA_ARRIVAL,COLUMBIA_APPROACH,'I-77 North / Chester',-4,82,82,1,-7.1,-.9,pos(5,9,0)),
]);
export function isColumbiaReviewScene(id){return id===SOUTHERN_I77||id===COLUMBIA_APPROACH||id===COLUMBIA_ARRIVAL;}

// Guidance only. Does not open a destination or move a vehicle.
export function columbiaRoadExit(sceneId, links, { x, heading, targetId } = {}) {
  if (!isColumbiaReviewScene(sceneId) || !Array.isArray(links)) return null;
  const explicit = links.find(link => targetId === 'road:' + link.id);
  if (explicit) return explicit;
  if (sceneId === COLUMBIA_ARRIVAL)
    return links.find(link => link.id === 'columbia-arrival-return') || null;
  const northLane = Number.isFinite(x)
    ? x < 16.5
    : Number.isFinite(heading) && Math.cos(heading) > 0;
  const id = sceneId === SOUTHERN_I77
    ? (northLane ? 'i77-north-exit65-return' : 'great-falls-columbia')
    : (northLane ? 'columbia-great-falls' : 'columbia-approach-arrival');
  return links.find(link => link.id === id) || null;
}

export const COLUMBIA_REVIEW_PLAN = 'route:columbia-review';
export function canPlanColumbiaReview({ sceneId, missionId, save } = {}) {
  return sceneId === 'scene-neighborhood' && !missionId && i277Unlocked(save);
}
// This is a lane choice at the already-crossed Chester gate, not a map travel action.
export function columbiaDepartureSpawn({ planned, seated, sceneId, missionId, save } = {}) {
  if (!planned || !seated || !canPlanColumbiaReview({sceneId,missionId,save})) return null;
  return { ...SOUTHERN_MOUTH[0], heading: Math.PI };
}

// Match ordinary free-roam vehicle interaction range, without granting new
// travel or mission access. Missing vehicles and invalid poses fail closed.
export function canEnterColumbiaReviewVehicle({sceneId,mode,missionId,player,vehicle}={}) {
  if (!isColumbiaReviewScene(sceneId) || mode !== 'foot' || missionId || !player || !vehicle) return false;
  if (![player.x,player.z,vehicle.x,vehicle.z].every(Number.isFinite)) return false;
  return Math.hypot(player.x-vehicle.x,player.z-vehicle.z) <= 4.6;
}
