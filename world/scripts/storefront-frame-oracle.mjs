/** QA-only completed-frame comparison. Never select a cheaper frame after seeing counts. */
import assert from 'node:assert/strict';

export const SETTLE_FRAMES=3, MEASURE_FRAMES=6;
const finite=x=>Number.isFinite(x);
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
const quaternionAngle=(a,b)=>2*Math.acos(Math.min(1,Math.abs(a.reduce((sum,x,i)=>sum+x*b[i],0))));
const sameQuality=(a,b)=>JSON.stringify(a.quality)===JSON.stringify(b.quality);
const position=p=>[p.x,p.y,p.z];
const sampleValid=s=>Number.isInteger(s.serial)&&s.serial>0&&finite(s.calls)&&s.calls>0&&finite(s.triangles)&&s.triangles>0&&s.player?.mode==='foot'&&s.player.speed===0&&s.player.bodyRole==='idle'&&s.player.animation?.weight>=.95&&s.quality?.profile==='mobile-low'&&!s.quality.shadows&&!s.quality.post&&!s.quality.ambientOcclusion;
const samePose=(a,b,{player=.012,camera=.025,rotation=.006,heading=.025}={})=>
 distance(position(a.player),position(b.player))<=player&&angle(a.player.heading,b.player.heading)<=heading&&a.player.bodyRole===b.player.bodyRole&&a.player.animation?.clip===b.player.animation?.clip&&
 distance(a.camera.position,b.camera.position)<=camera&&quaternionAngle(a.camera.quaternion,b.camera.quaternion)<=rotation&&
 a.camera.near===b.camera.near&&a.camera.far===b.camera.far&&a.camera.fov===b.camera.fov;
const stable=(a,b)=>sameQuality(a,b)&&samePose(a,b);
const compatible=(a,b)=>sameQuality(a,b)&&samePose(a,b,{player:.18,camera:.25,rotation:.03,heading:.15});
export function assertBudget(before,after,label){
 assert(after.calls<=before.calls+Math.max(40,before.calls*.1),label+' frame draw-call increase exceeds bounded software tolerance');
 assert(after.triangles<=before.triangles+Math.max(6000,before.triangles*.1),label+' frame triangles increase exceeds bounded software tolerance');
}
export function validateCapture(c,label){
 assert.equal(c.samples.length,SETTLE_FRAMES+MEASURE_FRAMES,label+' fixed sample count');
 assert.equal(c.beforeSet.serial,c.afterSet.serial,label+' camera-only action does not render');
 assert.equal(c.beforeSet.calls,c.afterSet.calls,label+' camera-only action does not reset counters');
 assert.equal(c.beforeSet.triangles,c.afterSet.triangles);
 let previous=c.afterSet.serial;
 for(const s of c.samples){
  assert.equal(s.serial,previous+1,label+' distinct consecutive completed renderer frames');
  previous=s.serial;
 }
 const measured=c.samples.slice(SETTLE_FRAMES);
 const representative=measured[0];
 for(const [i,s] of measured.entries()){
  assert(sampleValid(s),label+' measured '+i+' stationary actual mobile-low frame');
  assert(stable(representative,s),label+' nonmatching camera, pose or quality in measured '+i);
 }
 for(const s of [c.beforeScreenshot,c.afterScreenshot]){
  assert(sampleValid(s),label+' screenshot-bracket actual frame');
  assert(stable(representative,s),label+' unstable screenshot bracket');
 }
 assert(c.beforeScreenshot.serial>=measured.at(-1).serial&&c.afterScreenshot.serial>=c.beforeScreenshot.serial,label+' chronological screenshot bracket');
 // The compositor screenshot can span several naturally advancing frames.
 // Both endpoint counters remain independent budget samples; never assert the
 // screenshot depicts either exact serial, or discard an endpoint outlier.
 assert.deepEqual(c.screenshotInterval,{firstSerial:c.beforeScreenshot.serial,lastSerial:c.afterScreenshot.serial,exactMetricFrame:false},label+' honest screenshot interval');
 return [...measured,c.beforeScreenshot,c.afterScreenshot];
}
export function compareCapture(before,after,label){
 const b=validateCapture(before,label+' before'),a=validateCapture(after,label+' after');
 assert.equal(a.length,b.length);
 const pairs=[];
 for(let i=0;i<a.length;i++){
  assert(compatible(b[i],a[i]),label+' measured pair '+i+' has nonmatching actual camera, player or graphics quality');
  assertBudget(b[i],a[i],label+' measured pair '+i);
  pairs.push({index:i,before:b[i],after:a[i],deltaCalls:a[i].calls-b[i].calls,deltaTriangles:a[i].triangles-b[i].triangles});
 }
 // Keep and assess every valid matched transitional render as well, not just
 // the later steady renders. Unmatched transients are retained as diagnostics.
 const transition=[];
 for(let i=0;i<SETTLE_FRAMES;i++){
  const x=before.samples[i],y=after.samples[i],matched=sampleValid(x)&&sampleValid(y)&&compatible(x,y);
  if(matched)assertBudget(x,y,label+' matched transition pair '+i);
  transition.push({index:i,matched,before:x,after:y,deltaCalls:y.calls-x.calls,deltaTriangles:y.triangles-x.triangles});
 }
 const maxima=items=>({calls:Math.max(...items.map(s=>s.calls)),triangles:Math.max(...items.map(s=>s.triangles))});
 const beforeMax=maxima(b),afterMax=maxima(a);
 assertBudget(beforeMax,afterMax,label+' stage maxima');
 return {pairs,transition,beforeMax,afterMax,screenshotIntervals:{before:before.screenshotInterval,after:after.screenshotInterval}};
}
