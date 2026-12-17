import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildChesterFrontYards, chesterFrontYardPlan } from '../src/world/game/chester-front-yards.js';
import { HOUSES, STREETS, STORES, chesterResidentialLot } from '../src/world/life/neighborhood.js';
import { CHESTER_HOUSE_SETBACK } from '../src/world/life/chester-property-layout.js';

const nearRoad=(b,pad=0)=>b.max.z>7.5-pad&&b.min.z<16.5+pad;
const overlap=(a,b)=>a.maxX>b.minX&&a.minX<b.maxX&&a.maxZ>b.minZ&&a.minZ<b.maxZ;
const centerline=(x,w,start,end)=>({minX:x-w/2,maxX:x+w/2,minZ:start,maxZ:end});

test('six decked-out parked cars are on grounded driveways, not on the road, walks, or houses',()=>{
  assert.equal(CHESTER_HOUSE_SETBACK,17);
  const scene=buildChesterFrontYards({batch:false});
  const plan=chesterFrontYardPlan();
  const cars=plan.filter(p=>p.kind==='parked');
  assert.equal(cars.length,6);
  assert.equal(plan.filter(p=>p.kind==='porch').length,7);
  assert.ok(plan.filter(p=>p.kind==='hoop').length>=4);
  assert.equal(new Set(cars.map(p=>p.vehicle)).size,3);
  for (const p of cars) {
    const row=HOUSES.find(h=>p.id==='parked-'+h.id);
    const {drive,front}=chesterResidentialLot(row);
    const node=scene.root.getObjectByName('chester-yard-'+p.id);
    const bounds=new Box3().setFromObject(node);
    assert.ok(bounds.min.y>=.05&&bounds.min.y<.12,p.id);
    const pad=new Box3().setFromObject(scene.root.getObjectByName('chester-yard-pad-'+p.id));
    assert.ok(bounds.min.x>pad.min.x&&bounds.max.x<pad.max.x,p.id+' is centered in its parking bay');
    assert.ok(p.x>drive.x?bounds.min.x>drive.x+drive.width/2:bounds.max.x<drive.x-drive.width/2,p.id+' leaves the full driveway clear');
    assert.ok(pad.min.x<=p.driveEdge&&pad.max.x>=p.driveEdge,p.id+' bay touches the driveway');
    assert.ok(bounds.min.z>drive.minZ&&bounds.max.z<drive.maxZ,p.id+' is longitudinally inside the paving');
    assert.ok(!nearRoad(bounds,3.12),p.id+' does not block the sidewalk or encroach on Main');
    assert.ok(p.toward>0?bounds.min.z>front:bounds.max.z<front);
  }
});

test('solid exterior additions stay clear of sidewalks, family paths, storefronts and each other',()=>{
  const s=buildChesterFrontYards({batch:false});
  const main=STREETS[0],northEdge=main.from.z-main.width/2;
  const paths=[centerline(0,2.5,-10,northEdge),centerline(-5.6,5.4,-10,northEdge),
    centerline(12.2,2.8,-10,northEdge),centerline(-2,3.6,-6.88,-5.53)];
  for (const [index,a] of s.colliders.entries()) {
    assert.ok(!paths.some(b=>overlap(a,b)),a.tag+' blocks a family entrance or vehicle route');
    assert.ok(!s.colliders.slice(index+1).some(b=>overlap(a,b)),a.tag+' collides with another yard asset');
    for (const store of STORES) assert.ok(!overlap(a,centerline(store.x,store.w,store.z-store.d/2,store.z+store.d/2)),a.tag+' reaches a store');
    const b=new Box3().setFromObject(s.root.getObjectByName(a.tag.replace(':','-')));
    assert.ok(!nearRoad(b,3.12),a.tag+' overlaps road or sidewalk');
  }
  const batched=buildChesterFrontYards();
  assert.ok(batched.budget.after<.53*batched.budget.before,'static meshes must batch to protect game rendering');
});

test('Stackhouse hoop rims face into the garage driveway rather than the grass',()=>{
  const {root,colliders}=buildChesterFrontYards({batch:false});
  root.updateMatrixWorld(true);
  const pole=root.getObjectByName('chester-yard-hoop-stackhouse');
  const rim=new Box3().setFromObject(root.getObjectByName('hoop-stackhouse-rim'));
  assert.ok(pole.position.x<10.8&&rim.min.x>10.7&&rim.max.x<13.6,'rim projects east over concrete');
  assert.ok(colliders.find(c=>c.tag==='chester-yard:hoop-stackhouse').maxX<10.8,'hoop base never blocks the open fence gate');
});
