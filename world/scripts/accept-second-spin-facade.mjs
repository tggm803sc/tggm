/** Original Second Spin exterior-only art: pinned before/after normal browser and static physical parity. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {Box3} from 'three';
import {buildNeighbourhood} from '../src/world/game/chester.js';
import {CHESTER_CAREER_STAGES,chesterCareerPoint} from '../src/world/chester-career-route.js';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {SETTLE_FRAMES,MEASURE_FRAMES,validateCapture,compareCapture} from './storefront-frame-oracle.mjs';
const [mode,entry,out,variant]=process.argv.slice(2);
const hash=v=>createHash('sha256').update(typeof v==='string'||Buffer.isBuffer(v)?v:JSON.stringify(v)).digest('hex');
const close=(a,b)=>Math.abs(a-b)<1e-5;
if(mode==='compare'){
 const a=JSON.parse(await readFile(entry+'/receipt.json','utf8')),b=JSON.parse(await readFile(out+'/receipt.json','utf8'));
 assert.deepEqual(a.physical,b.physical,'exact roads, colliders, grounds, doors, parking, story marker/anchors unchanged');
 assert.equal(b.static.meshes-a.static.meshes,1,'one visual-only additional batch');assert.equal(b.static.triangles-a.static.triangles,108,'nine boxes in one batch');
 assert.deepEqual(a.static.bodyBounds,b.static.bodyBounds);assert.deepEqual(a.static.displayBounds,b.static.displayBounds);
 assert.equal(a.static.bodyColor,b.static.bodyColor,'original purple identity unchanged');
 assert.notEqual(a.screenshot.sha256,b.screenshot.sha256);
 const match=compareCapture(a.frames,b.frames,'Second Spin exterior');
 const provenance=JSON.parse(await readFile(entry+'/../variant-provenance.json','utf8'));
 const [beforeSource,afterSource]=provenance.hashes;
 assert.equal(beforeSource.head,afterSource.head,'same tested candidate commit');
 // House integration retains the house changes in both lanes; pin the actual
 // forward-round-tripped combined candidate rather than the upstream pre-house blobs.
 assert.equal(beforeSource.facadeBlob,'d0dd368fb3146ca0a00093c93be70a4c7a62b1fe');
 assert.equal(afterSource.facadeBlob,'c74c3f9e9d80964b6993bdf6401eaa2a1af3a7a9');
 assert.equal(beforeSource.trackedChanges,'world/src/world/game/chester.js');
 assert.equal(afterSource.trackedChanges,'');
 assert.equal(beforeSource.sessionSha256,afterSource.sessionSha256);
 assert.equal(beforeSource.unusedOrUsedArtBlob,afterSource.unusedOrUsedArtBlob);
 const report={status:'PASS',originalExteriorOnly:true,sourceProvenance:provenance,geometryDelta:{meshes:1,triangles:108},baseline:a,candidate:b,matched:match};
 await writeFile(variant,JSON.stringify(report,null,2));
 console.log('PASS SECOND SPIN MATCHED '+JSON.stringify({geometry:report.geometryDelta,actualBefore:match.beforeMax,actualAfter:match.afterMax,pairs:match.pairs.length,transient:match.transition.map(x=>x.matched),screens:[a.screenshot,b.screenshot],marker:a.physical.cue}));
 process.exit(0);
}
assert.equal(mode,'capture');assert.ok(['baseline','candidate'].includes(variant));const url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const scene=buildNeighbourhood({settings:{mobile:true,detail:'low',quality:'low',dynamicLights:0}});scene.root.updateMatrixWorld(true);
let meshes=0,triangles=0,body=null,display=null;
scene.root.traverse(m=>{if(!m.isMesh)return;meshes++;triangles+=(m.geometry?.index?.count??m.geometry?.attributes.position?.count??0)/3*(m.isInstancedMesh?m.count:1);
 if(close(m.position.x,34)&&close(m.position.y,1.6)&&close(m.position.z,23))body=m;
 if(close(m.position.x,33.6)&&close(m.position.y,1.65)&&close(m.position.z,18.97))display=m;
});
assert(body&&display,'existing exact filled facade and window band');
const bounds=o=>{const b=new Box3().setFromObject(o);return {min:b.min.toArray(),max:b.max.toArray()};};
const art=scene.root.getObjectByName('chester-second-spin-facade-dressing');
if(variant==='candidate'){assert.equal(art?.userData.artReceipt.triangles,108);assert.equal(art.userData.artReceipt.nonEnterable,true);assert.equal(display.material.transparent,false);}
else assert.equal(art,undefined);
const cue=chesterCareerPoint(CHESTER_CAREER_STAGES.find(s=>s.id==='second-spin').site,'scene-neighborhood');
assert.deepEqual({x:cue.x,z:cue.z},{x:40.3,z:18.5});
assert(!scene.doors.some(d=>d.id.includes('second-spin')));
const report={variant,scope:'existing non-enterable original Second Spin facade only; actual playable exterior sidewalk cue separate',static:{meshes,triangles,bodyBounds:bounds(body),displayBounds:bounds(display),bodyColor:body.material.color.getHexString(),art:art?.userData.artReceipt??null},physical:{cue,roads:hash(scene.map.roads),buildings:hash(scene.map.buildings),zones:hash(scene.map.zones),grounds:hash(scene.grounds),colliders:hash(scene.colliders),anchors:hash(scene.homeAnchors),doors:hash(scene.doors.map(d=>({id:d.id,position:d.group.position.toArray(),rotation:d.group.rotation.toArray(),hingeSide:d.hingeSide}))),parking:hash(['chester-market-parking','chester-market-parking-access'].map(n=>bounds(scene.root.getObjectByName(n))))}};
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-save-not-second-spin-facade';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Second Spin Facade QA'}),backgroundId:'graft',careerId:'producer',now:10});
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=3;save.world.hour=9;
const start={x:34,z:17.97,y:.12,heading:0};
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:start,vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{window.__TGG_GEO__=true;});
 let external=[],errors=[];await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 await page.goto(entry,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose?.().scene==='scene-neighborhood'&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok));
 // A desktop viewport can override a saved preference. Select the actual
 // existing mobile-low profile explicitly (same as the verified shop QA),
 // and measure only its naturally settled renderer state, never PC output.
 await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
 await page.waitForFunction(()=>{const s=window.__TGG_WORLD__.session,f=s.debugRenderAudit({frameEvidence:true});return f.player?.speed===0&&f.player.bodyRole==='idle'&&f.player.animation?.weight>=.95&&f.quality?.profile==='mobile-low'&&f.quality.qualityStep===5;},null,{timeout:120000});
 // Same QA lens on the existing public sidewalk, no movement or hidden scene;
 // actual cue-to-court journey is independently run by the original test.
 const frames=await page.evaluate(async({settle,measure})=>{
   const s=window.__TGG_WORLD__.session,p=s.debugPose().player,read=()=>s.debugRenderAudit({frameEvidence:true});
   const beforeSet=read();s.debugSetCamera({yaw:-p.yaw,pitch:.20,distance:8.2});const afterSet=read(),samples=[];let serial=afterSet.serial,started=performance.now();
   while(samples.length<settle+measure){await new Promise(requestAnimationFrame);const row=read();if(row.serial>serial){samples.push(row);serial=row.serial;}if(performance.now()-started>65000)return {beforeSet,afterSet,samples,error:'completed frame deadline'};}
   return {beforeSet,afterSet,samples};
 },{settle:SETTLE_FRAMES,measure:MEASURE_FRAMES});
 report.frames=frames;await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));assert(!frames.error,frames.error);
 frames.beforeScreenshot=await page.evaluate(()=>window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true}));
 const png=await page.screenshot({path:out+'/facade.png'});
 frames.afterScreenshot=await page.evaluate(()=>window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true}));
 frames.screenshotInterval={firstSerial:frames.beforeScreenshot.serial,lastSerial:frames.afterScreenshot.serial,exactMetricFrame:false};
 report.screenshot={sha256:hash(png),bytes:png.length};report.errors=errors;report.external=external;
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));
 validateCapture(frames,variant);
 assert.ok(Math.abs(frames.beforeScreenshot.player.x-start.x)<.02&&Math.abs(frames.beforeScreenshot.player.z-start.z)<.02&&close(frames.beforeScreenshot.player.y,.12));
 const actual=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,rep:window.__TGG_WORLD__.save.profile.reputation,ordinary:localStorage.getItem('tgg-world:saves:v1')}));
 assert.equal(actual.cash,save.profile.cash);assert.equal(actual.rep,save.profile.reputation);assert.equal(actual.ordinary,sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);report.passed=true;await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));console.log('PASS SECOND SPIN '+variant+' '+JSON.stringify({static:report.static,frames:frames.samples.map(x=>({serial:x.serial,calls:x.calls,triangles:x.triangles})),screen:report.screenshot}));await context.close();
}finally{await browser.close();}
