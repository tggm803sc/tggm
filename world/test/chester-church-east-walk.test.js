import test from 'node:test';import assert from 'node:assert/strict';
import {buildChesterChurchEastWalk,planChurchEastWalk,churchEastContour,CHURCH_EAST_POINTS,CHURCH_EAST_WIDTH} from '../src/world/game/chester-church-east-walk.js';
import {CHURCH_EAST_POINTS as probePoints,churchEastRoadMargin} from '../scripts/chester-church-east-probe.mjs';
import {buildNeighbourhood} from '../src/world/game/chester.js';
import {CHESTER_OUTER_WALK} from '../src/world/game/chester-outer-walk-link.js';
const plan=planChurchEastWalk();
test('exact approved route and 1.50m public footway, stop before junction',()=>{
 assert.deepEqual(CHURCH_EAST_POINTS,probePoints);assert.equal(CHURCH_EAST_WIDTH,1.5);
 assert.deepEqual(plan.points[0],{x:CHESTER_OUTER_WALK.centerX,z:CHESTER_OUTER_WALK.endZ});
 assert.deepEqual(plan.points.at(-1),{x:-100.291,z:-137.549});
 const length=plan.points.slice(1).reduce((n,p,i)=>n+Math.hypot(p.x-plan.points[i].x,p.z-plan.points[i].z),0);
 assert.ok(Math.abs(length-111.938868)<.001);
});
test('six exact 20cm aligned grades, no diagonal AABB or private support',()=>{
 assert.equal(plan.grounds.length,6);assert.equal(plan.grounds[0].maxZ,-54);
 assert.equal(plan.grounds.at(-1).minZ,-55.2);
 const heights=[.101,...plan.grounds.map(g=>g.top),0];assert.ok(heights.slice(1).every((h,i)=>h<=heights[i]&&heights[i]-h<.017));
 plan.grounds.forEach((g,i)=>{assert.equal(g.minX,CHESTER_OUTER_WALK.minX);assert.equal(g.maxX,CHESTER_OUTER_WALK.maxX);assert.ok(Math.abs(g.maxZ-g.minZ-.20)<1e-9);if(i)assert.equal(g.maxZ,plan.grounds[i-1].minZ);});
});
test('one original pavement mesh, no collision or crossing exports',()=>{
 const built=buildChesterChurchEastWalk();assert.deepEqual(Object.keys(built).sort(),['grounds','root']);
 assert.equal(built.root.children.length,1);const m=built.root.children[0];assert.ok(m.isMesh);assert.ok(m.geometry.getAttribute('position').count/3<100);
 assert.ok(m.geometry.getAttribute('normal').array.every(Number.isFinite));assert.deepEqual(built.grounds,plan.grounds);
});
test('full pavement contour stays outside all actual authored road edges',()=>{
 const roads=buildNeighbourhood({settings:{mobile:true,detail:'low'},includeStackhouse:false}).map.roads;
 assert.ok(churchEastRoadMargin(plan.points,roads)>.95);
 const contour=churchEastContour();assert.ok(contour.length>20);
 // The entire segment-swept width has measured >.20m separation; explicit
 // polygon edges additionally checked so joints cannot extend into road.
 assert.ok(churchEastRoadMargin([...contour,contour[0]],roads)>.19);
});
