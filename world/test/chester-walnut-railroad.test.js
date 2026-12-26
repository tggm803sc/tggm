import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Vector3,Quaternion} from 'three';
import { WALNUT_CROSSING as C, buildWalnutRailroad, walnutRailroadState, WALNUT_TERMINALS } from '../src/world/game/chester-walnut-railroad.js';

test('Walnut phases warn, alternately flash, lower both gates, pass freight, then reopen',()=>{
  assert.equal(walnutRailroadState(20.99).stage,'open');
  assert.deepEqual([21.01,21.45,21.86].map(t=>walnutRailroadState(t).lamp),[0,1,0]);
  assert.equal(walnutRailroadState(25.6).stage,'lowering');
  assert.equal(walnutRailroadState(25.6).blocked,false);
  assert.equal(walnutRailroadState(27).blocked,true);
  assert.equal(walnutRailroadState(40).stage,'freight');
  assert.ok(walnutRailroadState(40).leadX>walnutRailroadState(36).leadX);
  assert.equal(walnutRailroadState(52).stage,'raising');
  assert.equal(walnutRailroadState(54).blocked,false);
  assert.equal(walnutRailroadState(C.period+21.45).lamp,walnutRailroadState(21.45).lamp);
});

test('traffic stopping boxes follow the gates and freight, not permanent road collisions',()=>{
  const r=buildWalnutRailroad({mobile:true});
  const at=(x,z)=>({vehicle:{x,z}});
  const outs=at(C.x,C.z-10);
  assert.ok(r.colliders.every(a=>a.maxX<C.x-C.roadWidth/2||a.minX>C.x+C.roadWidth/2));
  assert.deepEqual(r.obstacleBoxes(),[]);
  r.update(22,outs);
  assert.deepEqual(r.obstacleBoxes(),[]);
  const arm=r.root.getObjectByName('walnut-animated-arm-1');
  assert.ok(arm.rotation.z>1);
  r.update(5,outs);
  assert.equal(r.obstacleBoxes().filter(b=>b.tag==='walnut-closed-crossing-gate').length,2);
  r.update(10,outs);
  assert.ok(r.obstacleBoxes().some(b=>b.tag==='walnut-moving-freight'&&b.minX<C.x&&b.maxX>C.x));
  assert.ok(Math.abs(arm.rotation.z)<.001);
  r.update(.01,at(C.x,C.z+2.5));
  assert.equal(r.obstacleBoxes().filter(b=>b.tag==='walnut-closed-crossing-gate').length,1,'do not trap traffic inside crossed gate');
  r.update(17);
  assert.deepEqual(r.obstacleBoxes(),[]);
  assert.ok(arm.rotation.z>1);
});

test('the bell is cadence-limited, gated by distance and silent when open',()=>{
  const r=buildWalnutRailroad(), heard=[];
  const movement={player:{x:C.x,z:C.z+12},onBell:e=>heard.push(e)};
  r.update(20,movement);assert.equal(heard.length,0);
  r.update(1.05,movement);r.update(.1,movement);assert.equal(heard.length,1);
  r.update(.4,movement);assert.equal(heard.length,2);
  assert.ok(heard.every(e=>e.x===C.x&&e.z===C.z&&e.gain>0&&e.gain<=1));
  r.update(.7,{...movement,player:{x:C.x,z:C.z+180}});assert.equal(heard.length,2);
  r.update(40,movement);assert.equal(heard.length,2);
});

test('Mobile Low uses instanced detail, fewer moving freight cars and preserves two rails',()=>{
  const mobile=buildWalnutRailroad({mobile:true}), high=buildWalnutRailroad();
  const root=mobile.root;
  assert.equal(root.getObjectByName('walnut-double-steel-rails').count,4);
  assert.ok(root.getObjectByName('walnut-wood-sleepers').isInstancedMesh);
  assert.ok(root.getObjectByName('walnut-wood-sleepers').count<high.root.getObjectByName('walnut-wood-sleepers').count);
  assert.equal(root.children.filter(c=>c.name.startsWith('walnut-freight-car-')).length,2);
  assert.ok(root.children.some(c=>c.name==='walnut-freight-locomotive'));
  assert.equal(root.children.filter(c=>c.isLight).length,0);
});

test('both freight consists remain visible and inside authored track across two complete cycles, including reversal',()=>{
 for(const mobile of [false,true]){
   const r=buildWalnutRailroad({mobile});let previous=null,forwardCross=false,reverseCross=false;
   for(let i=0;i<=C.period*2*4;i++){
     if(i)r.update(.25);
     const s=r.snapshot();assert.equal(s.units.length,mobile?3:4);
     for(const u of s.units){assert.ok(u.visible);assert.ok(u.minX-.46>C.west&&u.maxX+.46<C.east,JSON.stringify(u));assert.equal(u.z,C.z);}
     if(previous)assert.ok(Math.abs(s.trainX-previous.trainX)<1.5,'no endpoint pop or discontinuity');
     const crossing=s.units.some(u=>u.minX<C.x+C.roadWidth/2&&u.maxX>C.x-C.roadWidth/2);
     if(crossing){assert.ok(s.blocked,'train never crosses while gates open');if(s.direction===1)forwardCross=true;else reverseCross=true;}
     previous=s;
   }
   assert.ok(forwardCross&&reverseCross);
 }
 assert.equal(walnutRailroadState(0).trainX,WALNUT_TERMINALS.west);
 assert.equal(walnutRailroadState(54).trainX,WALNUT_TERMINALS.east);
 assert.equal(walnutRailroadState(80).trainX,WALNUT_TERMINALS.east);
 assert.equal(walnutRailroadState(134).trainX,WALNUT_TERMINALS.west);
});

test('crossing has two continuous steel tracks, flush in-road railheads and flange channels without road colliders',()=>{
 const r=buildWalnutRailroad({mobile:true}),root=r.root,matrix=new Matrix4();
 const parts=name=>{
   const mesh=root.getObjectByName(name);assert.ok(mesh?.isInstancedMesh,name);
   return Array.from({length:mesh.count},(_,i)=>{mesh.getMatrixAt(i,matrix);const p=new Vector3(),scale=new Vector3();matrix.decompose(p,new Quaternion(),scale);return {p,scale};});
 };
 const rails=parts('walnut-double-steel-rails');assert.equal(rails.length,4);
 for(const {p,scale} of rails){assert.ok(Math.abs(p.x-scale.x/2-C.west)<.0001);assert.ok(Math.abs(p.x+scale.x/2-C.east)<.0001);}
 const channels=parts('walnut-crossing-flangeways'),inlays=parts('walnut-crossing-steel-inlays');
 assert.equal(channels.length,2);assert.equal(inlays.length,2);
 for(const [i,{p,scale}] of inlays.entries()){
   assert.ok(scale.x>C.roadWidth);assert.ok(Math.abs(p.x-C.x)<.0001);
   assert.ok(Math.abs(p.z-channels[i].p.z)<.0001);assert.ok(Math.abs(Math.abs(p.z-C.z)-C.gauge/2)<.0001);
   assert.ok(p.y+scale.y/2-.074<.035,'visual railhead nearly flush with actual road asphalt');
 }
 const approaches=parts('walnut-ballast-bed');assert.equal(approaches.length,2);
 assert.ok(approaches.every(({p,scale})=>Math.abs(p.x-C.x)>scale.x/2+C.roadWidth/2));
 assert.ok(root.getObjectByName('walnut-freight-terminal-buffers'));
 assert.ok(r.colliders.every(a=>a.maxX<C.x-C.roadWidth/2||a.minX>C.x+C.roadWidth/2));
 assert.deepEqual(r.obstacleBoxes(),[],'parked train is away from open crossing');
});
