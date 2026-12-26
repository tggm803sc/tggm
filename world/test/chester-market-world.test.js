import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { doorPanels } from '../src/world/game/door-collision.js';
import { blockedByCapsule, moveCapsule,buildSurfaceIndex,groundAt,FOOT,stepFoot } from '../src/world/game/foot-physics.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { TOWN_EXIT,STREETS,SIDEWALKS } from '../src/world/life/neighborhood.js';

const block = buildNeighbourhood({ settings: { quality: 'low' } });
block.root.updateMatrixWorld(true);
const market = block.homeAnchors.find(({ id }) => id === 'market');
const marketDoor = block.doors.find(({ id }) => id === 'chester-market-entry');

test('the signed main-street market can be walked into and left through its real door', () => {
  assert.ok(marketDoor?.group.isGroup);
  assert.ok(block.root.getObjectByName('chester-sign-chester-market'));
  assert.ok(block.root.getObjectByName('chester-market-front-glass-left'));
  const start = { x:market.x,z:17.97,y:.12 };
  const dz = market.z - start.z;
  const closed = moveCapsule(start, 0, dz, [...block.colliders, ...doorPanels([{ ...marketDoor, open: 0 }])]);
  assert.ok(closed.blockedZ && closed.z < 18.72);
  const open = moveCapsule(start, 0, dz, [...block.colliders, ...doorPanels([{ ...marketDoor, open: 1 }])]);
  assert.ok(!open.blocked && Math.abs(open.z - market.z) < 0.001);
  assert.ok(!moveCapsule({ ...open, y:.065 }, 0, -dz, block.colliders).blocked);
  assert.ok(moveCapsule({ ...start, x: 15 }, 0, dz, block.colliders).blockedZ, 'glazing is solid');
});

test('stocked checkout and clerk stay inside the dry footprint without overlap with the neighbor', () => {
  const roof = block.weatherExclusions.find(({ id }) => id === 'chester-market');
  const box = new Box3().setFromObject(block.root.getObjectByName('chester-market-roof'));
  assert.ok(roof?.maxY + 1e-6 >= box.max.y);
  assert.ok(roof.minX < market.x && roof.maxX > market.x && roof.minZ < market.z && roof.maxZ > market.z);
  const checked = block.npcs.find(({ id }) => id === 'chester-market-clerk');
  assert.ok(checked && checked.position.z > market.z);
  assert.equal(blockedByCapsule(block.colliders, checked.position.x, checked.position.z, 0), null);
  assert.equal(blockedByCapsule(block.colliders, market.x, market.z, 0), null);
  assert.ok(block.root.getObjectByName('chester-market-stock-0')?.isInstancedMesh);
  const houses = block.colliders.filter(({ tag }) => tag === 'house');
  assert.ok(houses.every((house) => !(roof.minX < house.maxX && roof.maxX > house.minX && roof.minZ < house.maxZ && roof.maxZ > house.minZ)));
});

test('rear parking has rendered pavement, and East 7th can reach it without moving the interstate gate', () => {
  assert.equal(block.exitRoute, TOWN_EXIT);
  const road = block.map.roads.find(({ label }) => label === 'Market parking access');
  const pave = new Box3().setFromObject(block.root.getObjectByName('chester-market-parking-access'));
  assert.ok(pave.min.x <= road.from.x && pave.max.x >= road.to.x);
  for (let x = road.from.x; x <= road.to.x; x += 0.5) {
    const z = road.from.z;
    const found = resolveVehicleFootprint({ x, z, heading: Math.PI / 2, speed: 4 }, block.colliders);
    assert.ok(Math.hypot(found.x - x, found.z - z) < 1e-6, 'blocked at ' + x);
  }
});


test('approved 1.50m clear Market sidewalk preserves Main, parking, rear wall and inward door sweep',()=>{
 // Actual street scene mounts its physical street surfaces; the threshold
 // plus full-family scene has a different original ground arrangement.
 const block=buildNeighbourhood({settings:{quality:'low'},includeStackhouse:false});
 block.root.updateMatrixWorld(true);
 const market=block.homeAnchors.find(({id})=>id==='market');
 const marketDoor=block.doors.find(({id})=>id==='chester-market-entry');
 const shell=block.colliders.filter(b=>b.tag?.startsWith('chester-market-'));
 const frontage=shell.filter(b=>b.tag==='chester-market-front-glazing');
 assert.ok(frontage.length===2&&frontage.every(b=>b.minZ===18.72));
 assert.equal(Math.max(...shell.filter(b=>b.tag==='chester-market-wall-back').map(b=>b.maxZ)),26.5);
 const street=STREETS.find(r=>r.id==='main'),edge=street.from.z+street.width/2;
 assert.equal(edge,16.5);
 const walkStart=SIDEWALKS.find(w=>w.id==='main-south').z-1.2;
 assert.ok(Math.abs(walkStart-17.22)<1e-9);
 assert.ok(Math.abs(18.72-walkStart-1.5)<1e-9);
 const surfaces=buildSurfaceIndex(block.grounds);
 const sidewalk=block.grounds.filter(s=>s.tag==='street-sidewalk'&&s.minX<=11&&s.maxX>=20.25&&s.minZ>16.5);
 assert.ok(sidewalk.some(s=>Math.abs(s.minZ-walkStart)<1e-8&&Math.abs(s.maxZ-18.72)<1e-8));
 // Test the actual continuous legal band, with .084m lateral tolerance on
 // each sampled capsule and no forced pose or collider removal.
 for(let x=10.55;x<=20.7;x+=.15)for(const z of [17.75,17.97,18.19]){
   assert.equal(groundAt(surfaces,x,z,{feetY:Infinity}).top,.12,'walk pavement '+x+'/'+z);
   assert.ok(z-FOOT.radius>edge&&z-FOOT.radius>=walkStart);
   assert.ok(z+FOOT.radius<=18.72);
   assert.ok(!blockedByCapsule(block.colliders,x,z,.12),'clear capsule '+x+'/'+z);
 }
 assert.equal(marketDoor.hingeSide,1);
 for(let n=0;n<=20;n++){
   marketDoor.setOpen(n/20);
   block.root.updateMatrixWorld(true);
   const leaf=new Box3().setFromObject(marketDoor.group);
   assert.ok(leaf.min.z>=18.72,'door never swings into sidewalk: '+leaf.min.z);
 }
 marketDoor.setOpen(1);block.root.updateMatrixWorld(true);
 assert.equal(market.x,18);assert.equal(market.z,21.15);
 const world={colliders:[...block.colliders,...doorPanels([{...marketDoor,open:1}])],surfaces};
 let p={x:10,z:17.97,y:.12,grounded:true,vy:0};
 for(const target of [{x:20.7,z:17.97},{x:18,z:17.97},{x:18,z:21.15},{x:18,z:17.97},{x:10,z:17.97}]){
   let count=0;
   while(Math.hypot(target.x-p.x,target.z-p.z)>.055&&count++<2400){
     const d=Math.hypot(target.x-p.x,target.z-p.z);
     p=stepFoot(p,{dirX:(target.x-p.x)/d,dirZ:(target.z-p.z)/d,speed:2.1},world);
     assert.ok(p.grounded,'actual floor remains grounded');
   }
   assert.ok(count<2400,'route '+JSON.stringify({target,p}));
 }
});
