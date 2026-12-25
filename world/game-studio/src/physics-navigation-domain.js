/** A small, disposable diagnostic fixture. Uses the actual TGG World walker,
 * door collider and existing interaction-route planner, not a second physics
 * engine. Metres, y up. No real city coordinates, storage or runtime mutation. */
import { FOOT, FOOT_PHYSICS_VERSION, buildSurfaceIndex, blockedByCapsule, stepFoot } from '../../src/world/game/foot-physics.js';
import { doorPanels } from '../../src/world/game/door-collision.js';
import { planKitchenWalk } from '../../src/world/game/live-kitchen-sequence.js';
import { furniturePathClear } from '../../src/world/game/furniture-seating.js';

export const DT=1/60, WALK_SPEED=2.75, MAX_TICKS=1800;
const freeze=Object.freeze;
const box=(tag,minX,maxX,minZ,maxZ,maxY)=>freeze({tag,minX,maxX,minZ,maxZ,minY:0,maxY});
export const START=freeze({x:-5.5,y:0,z:0,vy:0,grounded:true});
export const GOAL=freeze({x:5.5,z:0});
export const DOOR=freeze({id:'lab-door',hingeX:1,hingeZ:-1.1,width:2.2,height:2.1,heading:Math.PI/2,swing:Math.PI/2,hingeSide:1,thickness:.08,solidLeaf:true});
export const LAB_SOLIDS=freeze([
 box('west-wall',-7,-6.8,-4,4,1.05),box('east-wall',6.8,7,-4,4,1.05),
 box('north-wall',-6.8,6.8,-4,-3.8,1.05),box('south-wall',-6.8,6.8,3.8,4,1.05),
 box('partition-north',.9,1.1,-3.8,-1.1,1.65),box('partition-south',.9,1.1,1.1,3.8,1.65),
 box('workbench',-3.5,-2.1,-1,1,1.1)
]);
export const LAB_SURFACES=freeze([
 freeze({minX:-6.8,maxX:6.8,minZ:-3.8,maxZ:3.8,top:0,kind:'lab floor'}),
 freeze({minX:3.7,maxX:6.8,minZ:-2.5,maxZ:2.5,top:.22,kind:'lab curb'})
]);
const WAYPOINTS=freeze([
 {x:-4.15,z:-1.65},{x:-1.45,z:-1.65},
 {x:-4.15,z:1.65},{x:-1.45,z:1.65},
 {x:.3,z:0},{x:1.8,z:0},{x:3.2,z:0}
].map(freeze));
export function labWorld(open=false) {
 const colliders=[...LAB_SOLIDS,...doorPanels([{...DOOR,open:open?1:0}])];
 return {colliders,surfaces:buildSurfaceIndex(LAB_SURFACES),floorY:0};
}
export function makeLab(open=false) {
 const world=labWorld(open);
 return {open:Boolean(open),world,walker:{...START},path:[],index:0,mode:'idle',
  status:'ready',reason:'Choose a diagnostic.',ticks:0,travel:0,blockedTicks:0,
  samples:0,overlaps:0,landed:false,maxFeetY:0,lastSurface:'lab floor'};
}
export function routeLab(open) {
 const world=labWorld(open);
 // This is the original TGG interaction path finder: visibility edges are
 // sampled against actual capsule solids, including the oriented door leaf.
 return planKitchenWalk(START,GOAL,WAYPOINTS,world.colliders);
}
export function startDiagnostic(open,mode) {
 const state=makeLab(open);
 if(!['route','direct','drop'].includes(mode))throw new TypeError('Unknown lab diagnostic.');
 state.mode=mode;
 if(mode==='drop'){
  state.walker={...START,y:1.25,grounded:false};
  state.maxFeetY=1.25;
 }else{
  state.path=mode==='route'?(routeLab(open)||[]):[{...GOAL}];
  if(state.path.length===0){
   state.status='blocked';
   state.reason='No collision-clear route with this door state.';
   return state;
  }
 }
 state.status='running';
 state.reason=mode==='drop'?'Gravity and landing probe.':'Walking through the existing TGG foot solver.';
 return state;
}
const length=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function validateRoute(path,open){
 if(!Array.isArray(path)||!path.length||length(path.at(-1),GOAL)>.001)return false;
 const world=labWorld(open);
 return [{...START},...path].slice(0,-1).every((a,i)=>furniturePathClear(a,path[i],world.colliders,{feetY:0}));
}
/** Advance exactly one fixed tick (the real solver itself sweeps substeps).
 * No direct coordinate snaps or teleports after initial/reset placement. */
export function tickDiagnostic(state) {
 if(state.status!=='running')return state;
 const before=state.walker,target=state.path[state.index];
 const gap=target?length(before,target):0;
 const input=target&&gap>0.00001?{
  dirX:(target.x-before.x)/gap,dirZ:(target.z-before.z)/gap,speed:Math.min(WALK_SPEED,gap/DT)
 }:{dirX:0,dirZ:0,speed:0};
 const walker=stepFoot(before,input,state.world,DT);
 const overlap=!!blockedByCapsule(state.world.colliders,walker.x,walker.z,walker.y);
 let next={...state,walker,ticks:state.ticks+1,travel:state.travel+length(before,walker),
  samples:state.samples+1,overlaps:state.overlaps+Number(overlap),
  blockedTicks:state.blockedTicks+Number(walker.blocked),landed:state.landed||walker.landed,
  maxFeetY:Math.max(state.maxFeetY,walker.y),lastSurface:walker.surface??state.lastSurface};
 const finish=(status,reason)=>({...next,status,reason});
 if(overlap||walker.depenetrated)return finish('blocked','Capsule safety check stopped the diagnostic.');
 if(state.mode==='drop'&&walker.grounded&&next.landed)return finish('complete','Gravity probe landed on the authored floor.');
 if(walker.blocked)return finish('blocked','Swept capsule stopped at a solid obstacle.');
 if(target&&length(walker,target)<.001){
  next={...next,index:next.index+1};
  if(next.index===next.path.length&&walker.grounded)return finish('complete','Walk reached the target and remained grounded.');
 }
 if(next.index===next.path.length&&state.mode!=='drop'&&walker.grounded)return finish('complete','Walk reached the target and remained grounded.');
 if(next.ticks>=MAX_TICKS)return finish('blocked','Bounded diagnostic limit reached.');
 return next;
}
export function diagnosticReceipt(state) {
 const path=[START,...state.path];
 return {
  schema:'tgg.physics-navigation.review.v1',scope:'disposable-lab-only',
  solverVersion:FOOT_PHYSICS_VERSION,mode:state.mode,doorOpen:state.open,status:state.status,
  reason:state.reason,ticks:state.ticks,plannedMetres:Number(path.slice(1).reduce((s,p,i)=>s+length(path[i],p),0).toFixed(3)),
  travelledMetres:Number(state.travel.toFixed(3)),blockedTicks:state.blockedTicks,
  collisionSamples:state.samples,overlapSamples:state.overlaps,landed:state.landed,
  grounded:state.walker.grounded,feetY:Number(state.walker.y.toFixed(3)),
  maxFeetY:Number(state.maxFeetY.toFixed(3)),groundSurface:state.lastSurface,
  point:{x:Number(state.walker.x.toFixed(3)),z:Number(state.walker.z.toFixed(3))},
  radius:FOOT.radius,stepHeight:FOOT.stepHeight,
  nativeCertification:false,careerWrites:0
 };
}
