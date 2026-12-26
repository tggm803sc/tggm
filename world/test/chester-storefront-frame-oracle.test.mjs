import test from 'node:test';
import assert from 'node:assert/strict';
import {compareCapture,validateCapture,assertBudget,SETTLE_FRAMES,MEASURE_FRAMES} from '../scripts/storefront-frame-oracle.mjs';
const frame=(serial,calls=177,triangles=230386)=>({serial,calls,triangles,player:{x:-16.5,y:.12,z:16.93,heading:0,speed:0,bodyRole:'idle',animation:{clip:'idle',phase:.33,weight:1},mode:'foot'},camera:{position:[-16.5,2.3,12],quaternion:[0,0,0,1],near:.1,far:90,fov:60},quality:{profile:'mobile-low',buffer:{width:800,height:533},pixelRatio:.833,adaptiveScale:.75,qualityStep:5,drawDistance:90,detail:'low',shadows:false,post:false,ambientOcclusion:false}});
function capture(calls,triangles){
 const beforeSet=frame(10,1036,372240),afterSet={...structuredClone(beforeSet),camera:{...beforeSet.camera,position:[-16.5,2.3,12]}};
 const samples=Array.from({length:SETTLE_FRAMES+MEASURE_FRAMES},(_,i)=>frame(11+i,calls,triangles));
 return {beforeSet,afterSet,samples,beforeScreenshot:frame(20,calls,triangles),afterScreenshot:frame(21,calls,triangles),screenshotInterval:{firstSerial:20,lastSerial:21,exactMetricFrame:false}};
}
test('matched original budget passes +1 draw and +516 tris with every sample and preserved warm-up entries',()=>{
 const r=compareCapture(capture(177,230386),capture(178,230902),'Counter exterior');
 assert.equal(r.pairs.length,MEASURE_FRAMES+2);assert.equal(r.transition.length,SETTLE_FRAMES);
 assert.equal(r.afterMax.calls-r.beforeMax.calls,1);assert.equal(r.afterMax.triangles-r.beforeMax.triangles,516);
});
test('original #1314 failed draw/triangle sample would still be rejected',()=>{
 assert.throws(()=>assertBudget(frame(10,177,230386),frame(10,1036,372240),'original failure'),/draw-call increase/);
 const after=capture(178,230902);after.samples[SETTLE_FRAMES+2]=frame(11+SETTLE_FRAMES+2,1036,372240);
 assert.throws(()=>compareCapture(capture(177,230386),after,'single outlier'),/measured pair 2/);
});
test('matched transitional outlier is not dropped as warm-up',()=>{
 const after=capture(178,230902);after.samples[0]=frame(11,1036,372240);
 assert.throws(()=>compareCapture(capture(177,230386),after,'transition outlier'),/matched transition pair 0/);
});
test('new camera serial alone cannot make old counters a completed frame',()=>{
 const a=capture(178,230902);a.samples[0].serial=a.afterSet.serial;
 assert.throws(()=>validateCapture(a,'stale'),/consecutive completed renderer frames/);
});
test('mismatched render quality, moving pose and screenshot outlier fail rather than choosing a cheap sample',()=>{
 const before=capture(177,230386),after=capture(178,230902);
 after.samples[SETTLE_FRAMES].quality.qualityStep=2;assert.throws(()=>compareCapture(before,after,'quality'),/nonmatching camera, pose or quality/);
 const moving=capture(178,230902);moving.samples[SETTLE_FRAMES].player.speed=.1;assert.throws(()=>validateCapture(moving,'moving'),/stationary actual/);
 const changed=capture(178,230902);changed.afterScreenshot.calls=1036;assert.throws(()=>compareCapture(before,changed,'screenshot'),/measured pair 7/);
 const invalid= capture(178,230902);invalid.screenshotInterval.exactMetricFrame=true;assert.throws(()=>validateCapture(invalid,'false photo frame'),/honest screenshot interval/);
});

test('natural +1 draw between screenshot endpoint serials is retained and checked, not a false exact frame',()=>{
 const before=capture(177,230386),after=capture(178,230902);after.afterScreenshot.calls=179;
 const result=compareCapture(before,after,'natural screenshot interval');
 assert.equal(result.pairs.at(-1).after.calls,179);assert.equal(result.afterMax.calls,179);
 assert.deepEqual(result.screenshotIntervals.after,{firstSerial:20,lastSerial:21,exactMetricFrame:false});
});
