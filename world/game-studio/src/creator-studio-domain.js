/** Original TGG Creator Studio; no script execution, career, network or publish authority. */
import {FAMILY_BUILD_UNIT,emptyRoom,catalogFurniture,footprint} from '../../src/world/life/furniture-room.js';
import {compileWorldPrompt} from './prompt-to-world.js';
import {findMomStudioReview,simulateArtRoute,WALK_START,WALK_GOAL} from './mom-studio-art-review-domain.js';
import {FOOT_PHYSICS_VERSION,buildSurfaceIndex,stepFoot,blockedByCapsule} from '../../src/world/game/foot-physics.js';

const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const clean=s=>typeof s==='string'&&s.trim()===s&&!/[\x00-\x1f]/.test(s);
const fail=reason=>({ok:false,reason});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const CREATOR_STORAGE='tgg.creator-studio.draft.v1';
export const CREATOR_SCHEMA='tgg.creator.project.v1';
export const CREATOR_SCENE='chester-family-house-training';
export const DEFAULT_PROMPT='living room with side table and floor lamp; budget $400';
export function newCreatorProject(){return {schema:CREATOR_SCHEMA,id:'chester-training',title:'Chester House Walk Challenge',scene:CREATOR_SCENE,prompt:'',rules:{objective:'checkpoint',seconds:30,speed:2.75}};}
export function validateCreatorProject(input){
 let p=input;
 if(typeof p==='string'){if(p.length>20000)return fail('Draft exceeds 20 KB.');try{p=JSON.parse(p);}catch{return fail('Invalid JSON.');}}
 if(!exact(p,['schema','id','title','scene','prompt','rules'])||p.schema!==CREATOR_SCHEMA||p.scene!==CREATOR_SCENE)return fail('Only the original detached Chester creator template is supported.');
 if(!clean(p.id)||!/^[a-z0-9-]{1,40}$/.test(p.id)||!clean(p.title)||p.title.length<3||p.title.length>70||!clean(p.prompt)||p.prompt.length>240)return fail('Invalid project identity, title or scene prompt.');
 const r=p.rules;
 if(!exact(r,['objective','seconds','speed'])||!['reach','checkpoint'].includes(r.objective)||!Number.isInteger(r.seconds)||r.seconds<10||r.seconds>90||![1.5,2,2.75].includes(r.speed))return fail('Unsupported gameplay rule: select an objective, 10–90 seconds and listed walk speed.');
 return {ok:true,project:{schema:CREATOR_SCHEMA,id:p.id,title:p.title,scene:CREATOR_SCENE,prompt:p.prompt,rules:{objective:r.objective,seconds:r.seconds,speed:r.speed}}};
}
export function creatorCommand(project,command){
 const v=validateCreatorProject(project);if(!v.ok)return v;
 if(!exact(command,['type','value']))return fail('Unknown or executable commands are not allowed.');
 const p=v.project;
 if(command.type==='rename')p.title=command.value;
 else if(command.type==='scene-prompt')p.prompt=command.value;
 else if(command.type==='rules')p.rules=command.value;
 else return fail('Only rename, scene-prompt, and rules commands can edit this draft.');
 return validateCreatorProject(p);
}
export function compileCreatorScene(project,home,canonicalPlan){
 const v=validateCreatorProject(project);if(!v.ok)return v;
 if(!home?.colliders?.length||!home?.grounds?.length)return fail('Existing authored Chester collision or ground missing.');
 const p=v.project,plan=canonicalPlan??findMomStudioReview(home);
 if(!plan.ok)return fail('Existing protected house route unavailable.');
 let items=[],cost=0;
 if(p.prompt){
  const compiled=compileWorldPrompt(p.prompt,{room:emptyRoom(FAMILY_BUILD_UNIT),colliders:home.colliders,availableCash:4000});
  if(!compiled.ok)return compiled;
  if(compiled.plan.room.finishes?.wall!=='original'&&compiled.plan.room.finishes?.wall!==undefined||compiled.plan.room.finishes?.floor!=='original'&&compiled.plan.room.finishes?.floor!==undefined)return fail('Creator template supports props, not surface changes; use existing Build/Buy for finishes.');
  items=compiled.plan.room.items;cost=compiled.plan.cost;
 }
 const colliders=[...home.colliders,...items.map(i=>({...footprint(i),minY:0,maxY:catalogFurniture(i.catalogId).h,tag:'creator-prop'}))];
 const path=plan.baseline;
 const result=simulateArtRoute(path,colliders,home.grounds);
 if(!result.ok)return fail('Proposed scene blocks the protected route: '+result.reason);
 const sample=result.samples[Math.floor(result.samples.length/2)];
 const checkpoint={x:sample.x,z:sample.z};
 if(!checkpoint||dist(checkpoint,WALK_START)<.5||dist(checkpoint,WALK_GOAL)<.5)return fail('Stable creator checkpoint unavailable.');
 return {ok:true,project:p,key:JSON.stringify(p),items,cost,path,checkpoint,goal:WALK_GOAL,start:WALK_START,routeMetres:result.travelMetres,world:{colliders,surfaces:buildSurfaceIndex(home.grounds),floorY:0}};
}
export function createCreatorPlay(scene){
 if(!scene?.ok)return null;
 return {key:scene.key,walker:{...scene.start,vy:0,grounded:true},ticks:0,checkpoint:false,status:'running',pathIndex:0,travel:0,overlaps:0,blockedTicks:0};
}
export function tickCreatorPlay(scene,state,input={x:0,z:0},guided=false){
 if(!scene?.ok||state?.status!=='running'||state.key!==scene.key)return state;
 const next={...state};let dx=input.x,dz=input.z;
 if(guided){
  while(next.pathIndex<scene.path.length&&dist(state.walker,scene.path[next.pathIndex])<.055)next.pathIndex++;
  const target=scene.path[next.pathIndex]??scene.goal;dx=target.x-state.walker.x;dz=target.z-state.walker.z;
 }
 if(!Number.isFinite(dx)||!Number.isFinite(dz)){dx=0;dz=0;}
 const mag=Math.hypot(dx,dz),speed=guided?Math.min(scene.project.rules.speed,mag*60):scene.project.rules.speed;
 next.walker=stepFoot(state.walker,{dirX:mag?dx/mag:0,dirZ:mag?dz/mag:0,speed},scene.world,1/60);
 next.ticks++;next.travel+=dist(state.walker,next.walker);if(next.walker.blocked)next.blockedTicks++;
 if(blockedByCapsule(scene.world.colliders,next.walker.x,next.walker.z,next.walker.y)){next.overlaps++;next.status='collision-hold';}
 if(dist(next.walker,scene.checkpoint)<.48)next.checkpoint=true;
 if(next.status==='running'&&dist(next.walker,scene.goal)<.48&&next.walker.grounded&&(scene.project.rules.objective==='reach'||next.checkpoint))next.status='passed';
 if(next.status==='running'&&next.ticks>=scene.project.rules.seconds*60)next.status='time-limit';
 return next;
}
export function creatorPlayReceipt(scene,state){
 if(!scene?.ok||!state||state.key!==scene.key)return null;
 return {schema:'tgg.creator.playtest.v1',projectKey:state.key,template:CREATOR_SCENE,status:state.status,elapsedSeconds:Number((state.ticks/60).toFixed(2)),travelMetres:Number(state.travel.toFixed(3)),checkpointReached:state.checkpoint,grounded:state.walker.grounded,overlaps:state.overlaps,blockedTicks:state.blockedTicks,solverVersion:FOOT_PHYSICS_VERSION,nativeCertified:false,careerWrites:0};
}
export function creatorChecklist(scene,receipt){const verified=!!scene?.ok&&receipt?.projectKey===scene.key&&receipt.status==='passed'&&receipt.overlaps===0&&receipt.grounded;
 return [{label:'Manifest and original asset allowlist',pass:!!scene?.ok},{label:'Authored collision route verified',pass:!!scene?.ok},{label:'Exact draft disposable playtest passed',pass:verified},{label:'Native/device certification (not performed)',pass:false},{label:'Public release requires separate authorization (disabled)',pass:false}];}
