import test from 'node:test';
import assert from 'node:assert/strict';
import { WALNUT_CROSSING as C, buildWalnutRailroad, walnutRailroadState } from '../src/world/game/chester-walnut-railroad.js';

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
