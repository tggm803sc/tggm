/** Exact-base/candidate Market patio visual connector proof. Only disposable storage fixture before Continue; normal browser view, no scene hiding or pose/clock writes. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { Box3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildChesterSocialSeats,CHESTER_SOCIAL_SITES } from '../src/world/game/chester-social-seats.js';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [mode,entry,out,variant]=process.argv.slice(2);
const hash=v=>createHash('sha256').update(typeof v==='string'||Buffer.isBuffer(v)?v:JSON.stringify(v)).digest('hex');
const close=(a,b,e=1e-5)=>Math.abs(a-b)<e;
const limits={minX:22.625,maxX:25.025,minZ:19.62,maxZ:21.455};
const patio=CHESTER_SOCIAL_SITES.find(site=>site.id==='market-patio');
if(mode==='compare'){
 const base=JSON.parse(await readFile(entry+'/receipt.json','utf8')),candidate=JSON.parse(await readFile(out+'/receipt.json','utf8'));
 const sourceProvenance=JSON.parse(await readFile(variant.replace(/[^/]+$/,'variant-provenance.json'),'utf8'));
 assert.equal(sourceProvenance.baselineHead,sourceProvenance.candidateHead);
 assert.equal(sourceProvenance.originalModuleCommit,'97175931bc40dd8b1a7185bdc225f38c0f1b6cc2');
 assert.equal(sourceProvenance.originalBlob,'17b6dea42cdf7771d3fd5c887b5c9d791d02ecba');
 assert.equal(sourceProvenance.candidateBlob,'b5194d86834bab692caa0ee937744b35a617d4ca');
 assert.equal(sourceProvenance.baselineOnlyTrackedChange,'world/src/world/game/chester-social-seats.js');
 assert.deepEqual(sourceProvenance.candidateTrackedChanges,[]);
 for(const name of Object.keys(base.static.hashes))assert.equal(candidate.static.hashes[name],base.static.hashes[name],name+' unchanged');
 assert.equal(base.static.meshes,candidate.static.meshes,'no new patio draw mesh');
 assert.equal(candidate.static.triangles-base.static.triangles,12,'one extra box, twelve triangles');
 assert.equal(candidate.static.paleTriangles-base.static.paleTriangles,12);
 assert.equal(candidate.static.material,base.static.material);
 for(const axis of ['x','y'])assert.ok(close(base.static.bounds.min[axis],candidate.static.bounds.min[axis])&&close(base.static.bounds.max[axis],candidate.static.bounds.max[axis]));
 assert.ok(close(base.static.bounds.min.z,limits.maxZ));assert.ok(close(candidate.static.bounds.min.z,limits.minZ));
 assert.deepEqual(candidate.runtime.ground,base.runtime.ground,'actual sample grid and support identical');
 assert.deepEqual(candidate.runtime.colliders,base.runtime.colliders,'actual vicinity colliders identical');
 assert.deepEqual(candidate.runtime.pose.player,base.runtime.pose.player,'exact stationary fixture pose');
 assert.deepEqual(candidate.runtime.pose.camera,base.runtime.pose.camera,'exact original normal camera pose');
 assert.notEqual(candidate.screenshot.sha256,base.screenshot.sha256,'real A/B screenshots differ');
 const pairs=base.runtime.frames.flatMap(b=>candidate.runtime.frames.filter(c=>c.drawCalls===b.drawCalls&&c.triangles===b.triangles+12).map(c=>({before:b,after:c})));
 // Street vehicles and ordinary NPC phase can change total render counts;
 // geometry budget is exact even when no globally matched frame is observed.
 const proof={status:'PASS',sourceProvenance,baseline:base,candidate,geometryDelta:{meshes:0,triangles:12},matchingRenderSamples:pairs.length,matchedRenderPair:pairs[0]??null,gradeUnchanged:true,accessibilityCertified:false};
 await writeFile(variant,JSON.stringify(proof,null,2));
 console.log('PASS MARKET PATIO MATCHED A/B '+JSON.stringify({groundSamples:base.runtime.ground.length,geometryDelta:proof.geometryDelta,matchingRenderSamples:pairs.length,matchedRenderPair:proof.matchedRenderPair,baseline:base.screenshot,candidate:candidate.screenshot}));process.exit(0);
}
assert.equal(mode,'capture');assert.ok(['baseline','candidate'].includes(variant));
const url=new URL(entry);assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const report={variant,scope:'original public patio paving only; existing sidewalk step left unchanged',fixtureOnlyBeforeContinue:true,accessibilityCertified:false,soundOff:true};
const scene=buildNeighbourhood({settings:{mobile:true,detail:'low',quality:'low',dynamicLights:0}});
const social=buildChesterSocialSeats({root:scene.root,colliders:scene.colliders,roads:scene.map.roads,mobile:true});
scene.root.updateMatrixWorld(true);
const group=scene.root.getObjectByName('chester-social-market-patio'),pale=group.getObjectByName('chester-social-market-patio-pale');
const triangles=g=>(g.index?.count??g.attributes.position.count)/3;
const bounds=o=>{const b=new Box3().setFromObject(o);return {min:{x:b.min.x,y:b.min.y,z:b.min.z},max:{x:b.max.x,y:b.max.y,z:b.max.z}};};
let meshCount=0,triangleCount=0;group.traverse(m=>{if(m.isMesh){meshCount++;triangleCount+=triangles(m.geometry);}});
report.static={meshes:meshCount,triangles:triangleCount,paleTriangles:triangles(pale.geometry),material:pale.material.color.getHexString(),bounds:bounds(pale),
 hashes:{
    roads:hash(scene.map.roads),zones:hash(scene.map.zones),buildings:hash(scene.map.buildings),grounds:hash(scene.grounds),colliders:hash(scene.colliders),
    parking:hash(['chester-market-parking','chester-market-parking-access'].map(n=>bounds(scene.root.getObjectByName(n)))),
    doors:hash(scene.doors.map(d=>({id:d.id,position:d.group.position.toArray(),rotation:d.group.rotation.toArray(),hingeSide:d.hingeSide}))),
    seatsAndActorRoutes:hash(CHESTER_SOCIAL_SITES),originalSocialActors:hash(social.snapshot().map(n=>({site:n.site,id:n.id,x:n.x,z:n.z,phase:n.phase})))
 }};
assert.equal(report.static.paleTriangles,variant==='baseline'?12:24);
assert.ok(close(report.static.bounds.min.z,variant==='baseline'?limits.maxZ:limits.minZ));
assert.ok(close(report.static.bounds.max.y,.027));
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-save-not-patio-paving';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Patio Connector QA'}),backgroundId:'graft',careerId:'producer',now:10});
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=3;save.world.hour=13;
const start={x:23.49,z:18.2,y:.12,heading:0};
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:start,vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{window.__TGG_GEO__=true;});
 const errors=[],external=[];await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 await page.goto(entry,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose?.().scene==='scene-neighborhood'&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok));
 // Match real natural patio seating phases, no artificial animation pause.
 await page.waitForFunction(()=>{const s=window.__TGG_WORLD__.session.debugState.chesterSeating?.filter(x=>x.site==='market-patio');return s?.length===2&&s.every(n=>n.phase==='seated');},null,{timeout:120000});
 await page.evaluate(()=>new Promise(resolve=>{let n=0;const f=()=>++n>=6?resolve():requestAnimationFrame(f);requestAnimationFrame(f)}));
 const runtime=await page.evaluate(limits=>{
  const s=window.__TGG_WORLD__.session,colliders=s.debugColliders.filter(b=>b.minX<30&&b.maxX>18&&b.minZ<28&&b.maxZ>15);
  const ground=[];for(let i=0;i<=16;i++)for(let j=0;j<=12;j++){
   const x=limits.minX+i*(limits.maxX-limits.minX)/16,z=limits.minZ+j*(limits.maxZ-limits.minZ)/12;
   ground.push({x,z,top:s.debugGroundAt(x,z)?.top});
  }
  const clearance=colliders.map(b=>({tag:b.tag,distance:Math.hypot(Math.max(limits.minX-b.maxX,b.minX-limits.maxX,0),Math.max(limits.minZ-b.maxZ,b.minZ-limits.maxZ,0))}));
  return {pose:s.debugPose(),colliders,ground,clearance,patrons:s.debugState.chesterSeating?.filter(x=>x.site==='market-patio'),laneBodies:s.debugState.chesterLaneBodies,perf:s.debugState.perf};
 },limits);
 assert.equal(runtime.ground.length,221);assert.ok(runtime.ground.every(g=>Number.isFinite(g.top)&&(g.top===0||g.top===.12)));
 assert.ok(runtime.ground.filter(g=>g.z>limits.minZ+1e-6).every(g=>g.top===0),'all connector ground remains original grade zero');
 assert.ok(runtime.clearance.every(c=>c.distance>=1.22-1e-6),JSON.stringify(runtime.clearance));
 assert.ok(runtime.laneBodies.every(b=>b.maxZ<limits.minZ||b.minZ>limits.maxZ||b.maxX<limits.minX||b.minX>limits.maxX));
 assert.ok(Math.abs(runtime.pose.player.x-start.x)<.02&&Math.abs(runtime.pose.player.z-start.z)<.02&&runtime.pose.player.y===.12);
 const png=await page.screenshot({path:out+'/frontage.png'});report.screenshot={sha256:hash(png),bytes:png.length};
 runtime.frames=await page.evaluate(()=>new Promise(resolve=>{const s=window.__TGG_WORLD__.session,frames=[];const f=()=>{const p=s.debugState.perf;frames.push({drawCalls:p.drawCalls,triangles:p.triangles});if(frames.length>=28)resolve(frames);else requestAnimationFrame(f);};requestAnimationFrame(f);}));
 report.runtime=runtime;report.errors=errors;report.external=external;
 const actual=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,rep:window.__TGG_WORLD__.save.profile.reputation,ordinary:localStorage.getItem('tgg-world:saves:v1')}));
 assert.equal(actual.cash,save.profile.cash);assert.equal(actual.rep,save.profile.reputation);assert.equal(actual.ordinary,sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);report.passed=true;
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));
 console.log('PASS MARKET PATIO '+variant+' '+JSON.stringify({static:report.static,runtime:runtime.pose,groundSamples:runtime.ground.length,minClearance:Math.min(...runtime.clearance.map(x=>x.distance)),screens:report.screenshot,perf:runtime.perf}));
 await context.close();
}finally{await browser.close();}
