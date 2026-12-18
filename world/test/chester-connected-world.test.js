import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3,Vector3 } from 'three';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { CHESTER_HOUSE_SETBACK as OFFSET } from '../src/world/life/chester-property-layout.js';
import { blockedByCapsule,buildSurfaceIndex,groundAt,stepFoot } from '../src/world/game/foot-physics.js';
import { doorPanels } from '../src/world/game/door-collision.js';

const settings={mobile:true,detail:'low',dynamicLights:0,quality:'low'};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} versus ${b}`);

test('one real house and one actual street share one scene; standalone worlds remain unchanged',()=>{
  const scene=buildConnectedChester({settings});
  assert.equal(scene.root.children.length,2);
  assert.equal(scene.root.getObjectByName('chester-threshold-preview'),undefined);
  assert.equal(scene.root.getObjectByName('chester-stackhouse-exterior'),undefined);
  assert.ok(scene.root.getObjectByName('floor-bedroom')?.isMesh);
  assert.ok(scene.root.getObjectByName('chester-pavement-main')?.isMesh);
  assert.equal(scene.doors.filter(row=>row.id==='chester-front').length,1);
  assert.equal(scene.doors.filter(row=>row.kind==='overhead').length,1);
  assert.equal(new Set(scene.npcs.map(npc=>npc.id)).size,scene.npcs.length);
  assert.equal(scene.doorExit,null);
  assert.ok(buildFamilyHome({settings}).root.getObjectByName('chester-threshold-preview'));
  assert.ok(buildNeighbourhood({settings}).root.getObjectByName('chester-stackhouse-exterior'));
});

for(const streetFrame of [false,true]){
  test('door leaf, step, private footpath, sidewalk and road line up in '+(streetFrame?'street':'house')+' frame',()=>{
    const scene=buildConnectedChester({settings,streetFrame});
    const H=streetFrame?-OFFSET:0,S=streetFrame?0:OFFSET;
    assert.equal(scene.familyPlotOffsetZ,H);
    const door=scene.frontDoor;
    scene.root.updateMatrixWorld(true);
    assert.ok(blockedByCapsule(doorPanels([{...door,open:0}]),0,7.15+H,0));
    assert.equal(scene.colliders.some(box=>box.tag==='house'&&box.minX<0&&box.maxX>0&&box.minZ<7.15+H&&box.maxZ>6+H),false);
    door.setOpen(1);
    const open={...door,open:1};
    const obstacles=[...scene.colliders,...doorPanels([open])];
    near(door.group.getWorldPosition(new Vector3()).z,7.15+H);
    near(open.hingeZ,7.15+H);
    const surfaces=buildSurfaceIndex(scene.grounds);
    for(const [x,z,target] of [[0,8+H,.12],[0,12+H,.087],[0,5.55+S,.12],[0,12+S,.06]]){
      const hit=groundAt(surfaces,x,z);
      assert.ok(hit,`ground beneath ${x},${z}`);
      assert.ok(Math.abs(hit.top-target)<.031,`${hit.surface.tag}: ${x},${z} at ${hit.top}`);
    }
    assert.equal(blockedByCapsule(obstacles,0,7.15+H,0),null);
    let actor={x:0,y:0,z:6.12+H,grounded:true,vy:0};
    for(let tick=0;tick<400;tick++)actor=stepFoot(actor,{dirX:0,dirZ:1,speed:2.4},{colliders:obstacles,surfaces,bounds:scene.bounds},1/60);
    assert.ok(actor.z>18+H,`no artificial seam, reached ${actor.z}`);
    // Exterior shell's ground view is not accidentally shifted by 2x.
    const main=new Box3().setFromObject(scene.root.getObjectByName('chester-pavement-main'));
    near((main.min.z+main.max.z)/2,12+S);
  });
}

test('traffic physics, city props and house metadata are shifted exactly once',()=>{
  const house=buildConnectedChester({settings});
  const street=buildConnectedChester({settings,streetFrame:true});
  const same=(a,b)=>near(a,b+OFFSET);
  same(house.home.garage.starterPark.z,street.home.garage.starterPark.z);
  same(house.home.homeAnchors[0].z,street.home.homeAnchors[0].z);
  same(house.home.furnitureSeats[0].approachZ,street.home.furnitureSeats[0].approachZ);
  same(house.home.npcs[0].position.z,street.home.npcs[0].position.z);
  same(house.street.weatherExclusions[0].minZ,street.street.weatherExclusions[0].minZ);
  same(house.sidewalkLife.snapshot().walkers[0].z,street.sidewalkLife.snapshot().walkers[0].z);
  assert.equal(house.chesterSocial.snapshot().length,7);
  same(house.parkGate.z,street.parkGate.z);
  same(house.carWash.bay.z,street.carWash.bay.z);
  const patron=street.chesterSocial.snapshot()[0];
  same(house.chesterSocial.snapshot()[0].z,patron.z);
  for(let i=0;i<105;i++){
    street.chesterSocial.update(.05,{focus:{x:-8,z:18},hour:12});
    house.chesterSocial.update(.05,{focus:{x:-8,z:18+OFFSET},hour:12});
  }
  assert.equal(street.chesterSocial.snapshot()[0].phase,'seated');
  assert.equal(house.chesterSocial.snapshot()[0].phase,'seated');
  same(house.chesterSocial.snapshot()[0].z,street.chesterSocial.snapshot()[0].z);
  same(house.localTraffic.obstacleBoxes()[0].minZ,street.localTraffic.obstacleBoxes()[0].minZ);
  const blocker={x:24,z:14.35,heading:Math.PI/2,halfLength:2.3,halfWidth:1.0};
  for(let tick=0;tick<100;tick++){
    street.localTraffic.update(.06,{vehicle:blocker});
    house.localTraffic.update(.06,{vehicle:{...blocker,z:blocker.z+OFFSET}});
  }
  const s=street.localTraffic.snapshot().find(car=>car.id==='chester-77x');
  const h=house.localTraffic.snapshot().find(car=>car.id==='chester-77x');
  assert.equal(s.reason,'player-car');
  assert.equal(h.reason,s.reason);
  near(h.x,s.x);
  same(h.z,s.z);
});
