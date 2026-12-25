import test from 'node:test';
import assert from 'node:assert/strict';
import { renderProceduralStems,createProceduralPreview,PREVIEW_STEMS } from '../src/world/studio-procedural-beat.js';
class MockContext{
 static instances=[];
 constructor(){this.state='running';this.currentTime=4;this.destination={};this.sources=[];this.gains=[];MockContext.instances.push(this);}
 createGain(){const gain={gain:{value:0,setTargetAtTime(v){this.value=v;}},connect(){},disconnect(){this.disconnected=true;}};this.gains.push(gain);return gain;}
 createBuffer(_,n,rate){const values=new Float32Array(n);return {duration:n/rate,getChannelData:()=>values};}
 createBufferSource(){const source={connect(){},disconnect(){this.disconnected=true;},start(at){this.startAt=at;},stop(at){this.stopAt=at;}};this.sources.push(source);return source;}
 close(){this.state='closed';return Promise.resolve();}
}
test('original default 136 BPM four bars: deterministic, finite five separate non-silent stems',()=>{
 const a=renderProceduralStems(),b=renderProceduralStems(136);
 assert.equal(a.bpm,136);assert.ok(Math.abs(a.duration-16*60/136)<1/22050);
 assert.deepEqual(Object.keys(a.stems),PREVIEW_STEMS);
 for(const id of PREVIEW_STEMS){
  assert.equal(a.stems[id].length,a.length);assert.deepEqual(a.stems[id],b.stems[id]);
  assert.ok(a.stems[id].every(Number.isFinite));assert.ok(a.stems[id].some(v=>Math.abs(v)>.01));
 }
 for(let i=0;i<a.length;i++)assert.ok(Math.abs(PREVIEW_STEMS.reduce((n,id)=>n+a.stems[id][i],0)*.55)<=1);
});
test('tempo bounds and invalid values are safe',()=>{
 assert.equal(renderProceduralStems(-50).bpm,40);
 assert.equal(renderProceduralStems(900).bpm,220);
 assert.equal(renderProceduralStems(NaN).bpm,136);
});
test('no context before click; all sources share start time, loop and hard stop',async()=>{
 MockContext.instances=[];const preview=createProceduralPreview({AudioContextClass:MockContext});
 assert.equal(MockContext.instances.length,0);assert.equal(preview.active,false);
 assert.ok((await preview.play()).ok);
 const c=MockContext.instances[0];assert.equal(c.sources.length,5);
 for(const source of c.sources){assert.equal(source.startAt,4.04);assert.ok(Math.abs(source.stopAt-94.04)<1e-10);assert.equal(source.loop,true);}
 preview.setVolume('snare',.25);assert.equal(c.gains[2].gain.value,.25);
 preview.setMute('snare',true);assert.equal(c.gains[2].gain.value,0);
 preview.setMute('snare',false);assert.equal(c.gains[2].gain.value,.25);
 preview.setMaster(.5);assert.equal(c.gains[0].gain.value,.275);
 assert.equal(preview.setVolume('invalid',1),false);
 preview.stop();assert.equal(c.state,'closed');assert.ok(c.sources.every(s=>s.disconnected));assert.equal(preview.active,false);
});
test('replay closes former context, source end tears down, and unsupported audio fails safely',async()=>{
 MockContext.instances=[];const p=createProceduralPreview({AudioContextClass:MockContext});
 await p.play();await p.play(100);assert.equal(MockContext.instances[0].state,'closed');
 const c=MockContext.instances[1];c.sources[0].onended();assert.equal(c.state,'closed');assert.equal(p.active,false);
 assert.equal((await createProceduralPreview({AudioContextClass:null}).play()).ok,false);
});
test('stop invalidates suspended resume, never schedules stale playback',async()=>{
 let resolveResume;
 class Suspended extends MockContext{constructor(){super();this.state='suspended';}resume(){return new Promise(resolve=>{resolveResume=()=>{this.state='running';resolve();};});}}
 MockContext.instances=[];const p=createProceduralPreview({AudioContextClass:Suspended});
 const pending=p.play();p.stop();resolveResume();
 assert.equal((await pending).ok,false);assert.equal(MockContext.instances[0].sources.length,0);assert.equal(p.active,false);
});
