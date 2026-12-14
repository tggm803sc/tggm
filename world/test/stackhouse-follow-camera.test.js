import test from 'node:test';
import assert from 'node:assert/strict';
import { traceStackhouseLens, resolveStackhouseFollow, clampStackhouseEasing } from '../src/world/game/stackhouse-follow-camera.js';
const a={x:0,y:1.25,z:0}, desired={x:0,y:4,z:-2.5}, heading=0;
const rear={minX:-2,maxX:2,minZ:-.65,maxZ:-.53,maxY:2.75};
const left={minX:-.95,maxX:-.82,minZ:-3,maxZ:3,maxY:2.75};
const right={minX:.82,maxX:.95,minZ:-3,maxZ:3,maxY:2.75};
test('under a raised porch roof is clear, the same ray through its slab is blocked',()=>{
  const roof={minX:-3,maxX:3,minZ:-3,maxZ:3,minY:2.32,maxY:2.48};
  assert.equal(traceStackhouseLens(a,{x:0,y:1.86,z:-2.5},[roof]).collided,false);
  assert.equal(traceStackhouseLens(a,{x:0,y:2.6,z:-2.5},[roof]).collided,true);
});
test('corridor with both shoulders close keeps a readable, collision-checked angle',()=>{
  const colliders=[rear,left,right];
  const x=resolveStackhouseFollow({anchor:a,desired,heading,colliders,ceiling:2.75,lead:{x:0,z:.35}});
  assert.ok(x.collision.boom>=.9);
  assert.equal(x.hideBody,false);
  assert.ok(x.position.y<=2.45);
  assert.equal(traceStackhouseLens(a,x.position,colliders).collided,false);
  assert.ok(x.aim.z>.2);
});
test('easing never puts the actual lens into a blocker',()=>{
  const colliders=[rear,left,right];
  const x=clampStackhouseEasing(a,{x:0,y:1.7,z:-1.2},{x:.3,y:2,z:1.4},colliders);
  assert.equal(traceStackhouseLens(a,x,colliders).collided,false);
  assert.ok(x.z>rear.maxZ);
});
