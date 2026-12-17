import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Matrix4 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { CHESTER_BLOCK, HOUSES, STREETS, TOWN_EXIT, chesterResidentialLot } from '../src/world/life/neighborhood.js';
import { crossedRoadLink } from '../src/world/world-road-links.js';

const chester = buildNeighbourhood({ settings: { mobile: true, quality: 'low' } });
chester.root.updateMatrixWorld(true);

function instanceBounds(name) {
  const mesh = chester.root.getObjectByName(name);
  assert.ok(mesh?.isInstancedMesh, name);
  mesh.geometry.computeBoundingBox();
  const transform = new Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, transform);
    transform.premultiply(mesh.matrixWorld);
    return mesh.geometry.boundingBox.clone().applyMatrix4(transform);
  });
}
const covers = (bounds, x, z) => bounds.some(({ min, max }) => (
  x > min.x + 1e-6 && x < max.x - 1e-6 && z > min.z + 1e-6 && z < max.z - 1e-6
));

test('Chester street mouths are open without losing the opposite sidewalk at T-junctions', () => {
  const sidewalks = instanceBounds('chester-cut-sidewalks');
  const kerbs = instanceBounds('chester-main-kerbs');
  const junctions = [CHESTER_BLOCK.westJunction, CHESTER_BLOCK.eastJunction];
  for (const [x, z] of [[-5.6, 6.5], [0, 17.8], ...junctions.map(x=>[x,17.8]), [-4.7, 12], [4.7, 12]]) {
    assert.equal(covers(sidewalks, x, z), false, 'a raised slab crosses ' + [x,z]);
  }
  for (const x of junctions) {
    assert.equal(covers(kerbs, x, 16.67), false, 'T-junction mouth stays clear');
    assert.ok(covers(sidewalks, x, 6.3), 'opposite curb keeps its pedestrian route');
    assert.ok(covers(kerbs, x, 7.33), 'opposite side is not also cut');
  }
  assert.ok(covers(sidewalks, 0, 6.5),'the front walkway meets an uninterrupted sidewalk');
  assert.ok(covers(sidewalks, -20, 17.3), 'a block away from the junction is still paved');
  assert.ok(covers(kerbs, -20, 16.67));
  assert.equal(covers(instanceBounds('chester-centre-lines'), 0, 12), false, 'no paint straight through the intersecting road');
  assert.equal(covers(instanceBounds('chester-crosswalk'), 0, 12), false, 'the zebra stays out of the middle of the junction');
});

test('the parents-house driveway has a connected walk and a drivable approach to the signed SC-9 gate', () => {
  const drive = chester.root.getObjectByName('chester-family-driveway');
  const walk = chester.root.getObjectByName('chester-family-front-walk');
  const exit = chester.root.getObjectByName('sc9-exit-road');
  assert.ok(drive && walk && exit);
  const drivewayBounds = new Box3().setFromObject(drive);
  const walkBounds = new Box3().setFromObject(walk);
  assert.ok(walkBounds.intersectsBox(drivewayBounds), 'porch walkway and driveway touch');
  assert.ok(drivewayBounds.max.y > 0.065, 'driveway does not z-fight Main Street');
  const sc9 = new Box3().setFromObject(exit);
  const main = chester.map.roads.find((road) => road.label === 'Main Street');
  assert.ok(main);
  assert.ok(Math.abs(sc9.min.x - main.to.x) < 1e-6, 'the physical seam is flush, not two coplanar road surfaces');
  assert.equal(sc9.max.x, TOWN_EXIT.to.x);
  const extension=new Box3().setFromObject(chester.root.getObjectByName('chester-family-drive-extension'));
  assert.ok(extension.intersectsBox(drivewayBounds),'west drive is continuous from the car pad to Main');
  for(let z=chester.driveway.z;z<8;z+=.25){
    const start={x:chester.driveway.x,z,heading:0,speed:3};
    const moved=resolveVehicleFootprint(start,chester.colliders,{radius:.92,halfLength:1.3});
    assert.ok(Math.hypot(moved.x-start.x,moved.z-z)<1e-4,'west approach must stay clear at z='+z);
  }
  const z = 9.6;
  const start = chester.driveway.x;
  for (let x = start; x < TOWN_EXIT.triggerX + 2; x += 0.25) {
    const moved = resolveVehicleFootprint({ x, z, heading: chester.driveway.heading, speed: 8 },
      chester.colliders, { radius: 1.15, halfLength: 1.3 });
    assert.ok(Math.hypot(moved.x - x, moved.z - z) < 1e-4, 'scene obstacle blocks drive at x=' + x);
  }
  const handoff = crossedRoadLink('scene-neighborhood', { x: TOWN_EXIT.triggerX + 1, z }, { driving: true });
  assert.equal(handoff?.to, 'scene-corridor');
  assert.equal(crossedRoadLink('scene-neighborhood', { x: TOWN_EXIT.triggerX + 1, z: -3 }, { driving: true }), null);
});



test('Main Street and the outer side streets are truly longer, not scaled facades',()=>{
  const main=STREETS.find(s=>s.id==='main');
  assert.equal((main.to.x-main.from.x)/124,340/124);
  assert.ok(main.width>=8.8 && main.width<10);
  for(const side of ['pine','school']){
    const road=STREETS.find(s=>s.id===side);
    const target=Math.abs(road.from.x)/36;
    assert.ok(target>=2.5 && target<=3);
    assert.ok((road.to.z-road.from.z)/30>=2.5);
  }
  const road=chester.root.getObjectByName('chester-pavement-main');
  const {min,max}=new Box3().setFromObject(road);
  assert.ok(Math.abs(min.x-main.from.x)<.01 && Math.abs(max.x-main.to.x)<.01);
  const lanes=instanceBounds('chester-centre-lines');
  assert.ok(covers(lanes,52,11.855) && covers(lanes,52,12.145),'paint separates two through-lanes');
  assert.ok(!covers(lanes,CHESTER_BLOCK.eastJunction,12.145),'no center stripe crosses the junction');
  assert.ok(!crossedRoadLink('scene-neighborhood',{x:55,z:12},{driving:true}),'the legacy boundary is not an invisible exit');
  assert.ok(crossedRoadLink('scene-neighborhood',{x:TOWN_EXIT.triggerX+1,z:12},{driving:true}));
});

test('full depth home lots have grounded drives and remain out of traffic lanes',()=>{
  const kerbs=instanceBounds('chester-main-kerbs');
  const sidewalks=instanceBounds('chester-cut-sidewalks');
  for(const row of HOUSES.filter(r=>!r.player)){
    const {drive,lot,roadEdge,facesNorth}=chesterResidentialLot(row);
    const side=facesNorth?1:-1;
    assert.ok(drive.length>=16 && drive.length<=40);
    assert.ok(lot.maxZ-lot.minZ>=35);
    assert.ok(!covers(kerbs,drive.x,roadEdge+side*.17),'driveway curb cut for '+row.id);
    assert.ok(!covers(sidewalks,drive.x,roadEdge+side*1.9));
    assert.ok(!covers(sidewalks,drive.x+4,roadEdge+side*.60),'grass verge between curb and walk');
    assert.ok(covers(sidewalks,drive.x+4,roadEdge+side*1.9),'continuous walk beside the grass verge');
    assert.ok(covers(kerbs,drive.x+4,roadEdge+side*.17),'uninterrupted curb beyond apron for '+row.id);
    for(let t=.05;t<1;t+=.10){
      const z=roadEdge + side*drive.length*t;
      const drivePose={x:drive.x,z,heading:0,speed:0};
      const stepped=resolveVehicleFootprint(drivePose,chester.colliders,{radius:.95,halfLength:1.3});
      assert.ok(Math.hypot(stepped.x-drive.x,stepped.z-z)<1e-4,'lot remains reachable '+row.id);
    }
  }
});
