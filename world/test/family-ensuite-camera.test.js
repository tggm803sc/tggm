import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {familyDoorView,familyVisualDoorBoxes,familyEnsuitePrivateFrame,familyEnsuitePrivateEasedGuard} from '../src/world/game/family-door-camera.js';
import {resolveFootCamera} from '../src/world/game/foot-camera.js';
import {resolveCameraCollision} from '../src/world/game/vehicle-camera.js';
import {FAMILY_TOILETS} from '../src/world/game/family-bathroom-routines.js';
import {doorPanels} from '../src/world/game/door-collision.js';
const home=buildFamilyHome({settings:{mobile:true,dynamicLights:0,detail:'low'},includeThresholdView:false});
const door=home.doors.find(d=>d.id==='chester-parents-ensuite');
const point=(x,y,z)=>({x,y,z});
const shift=(p,dz)=>({...p,z:p.z+dz});
const shiftBox=(box,dz)=>({...box,minZ:box.minZ+dz,maxZ:box.maxZ+dz});
const roundedPlayer=point(6.70,0,-7.96),oldLens=point(4.84,1.72,-7.79),toiletSeat=FAMILY_TOILETS[1];
test('exact observed ensuite camera-to-player ray crosses real open wood leaf at measured angle range; camera-only owner leaves doors and collisions intact',()=>{
 for(const open of [.70,.85,1]){
  const original={...door,open};const boxes=familyVisualDoorBoxes(original);
  assert.ok(resolveCameraCollision(point(6.70,1.25,-7.96),oldLens,boxes).collided);
  const view=familyDoorView({player:roundedPlayer,roomId:'parents-ensuite',doors:[original]});
  assert.equal(view.id,'ensuite');assert.deepEqual(view.boxes,boxes);assert.equal(view.ceiling,2.35);
  if(open===1)assert.equal(doorPanels([original]).length,0);
 }
 assert.equal(familyDoorView({player:point(-2,.03,-8.5),roomId:'sister-bedroom',doors:[door]}),null);
});
test('actual seated and flush fallback selects a clear modest in-room lens and guard fixes the measured eased brown-door ray in both coordinate frames',()=>{
 for(const dz of [0,-17]){
  const player=shift(roundedPlayer,dz),seat={...toiletSeat,z:toiletSeat.z+dz,approachZ:toiletSeat.approachZ+dz};
  for(const open of [.70,.85,1]){
   const shiftedDoor={...door,hingeZ:door.hingeZ+dz,open};
   const view=familyDoorView({player,homeOffset:dz,roomId:'parents-ensuite',doors:[shiftedDoor]});
   const solids=[...home.colliders.map(c=>shiftBox(c,dz)),...view.boxes];
   const target=point(player.x,1.25,player.z);
   const desired=point(player.x,2,player.z+2.7);
   const base=resolveFootCamera({target,desired,heading:Math.PI,colliders:solids,shoulder:true,side:0});
   assert.equal(base.hideBody,true,'authored leaf by itself correctly exposes eye fallback');
   const frame=familyEnsuitePrivateFrame({roomId:'parents-ensuite',player,homeOffset:dz,seated:{seat,phase:'seated',amount:1,origin:player},baseRig:base,solids});
   assert.ok(frame);assert.equal(frame.reason,'private-seat-open-leaf');assert.equal(frame.rig.hideBody,false);
   assert.equal(frame.aim.x,seat.x);assert.equal(frame.aim.z,seat.z);
   assert.ok(!resolveCameraCollision(frame.aim,frame.position,frame.solids).collided);
   assert.equal(familyEnsuitePrivateEasedGuard({frame,player,lens:frame.position}),null);
   const guard=familyEnsuitePrivateEasedGuard({frame,player,lens:shift(oldLens,dz)});
   assert.ok(guard);assert.deepEqual(guard.position,frame.position);
   assert.ok(!resolveCameraCollision(guard.aim,guard.position,frame.solids).collided);
   assert.ok(solids.some(c=>c.tag==='ensuite-toilet'),'source physical collider never removed');
   const flush=familyEnsuitePrivateFrame({roomId:'parents-ensuite',player,homeOffset:dz,flush:{id:'home-ensuite-toilet'},baseRig:base,solids});
   assert.ok(flush&&flush.reason==='private-flush-open-leaf');
   assert.ok(!resolveCameraCollision(flush.aim,flush.position,flush.solids).collided);
  }
 }
});
test('actual raised tray hidden-body eye resolves to clear modest side view, remains safe after water stops, and leaves other ordinary views alone',()=>{
 for(const dz of [0,-17]){
  const player=shift(point(7.52,.085,-9.41),dz),heading=.21,target=point(player.x,player.y+1.25,player.z);
  const shiftedDoor={...door,hingeZ:door.hingeZ+dz,open:1};
  const view=familyDoorView({player,homeOffset:dz,roomId:'parents-ensuite',doors:[shiftedDoor]});
  const solids=[...home.colliders.map(c=>shiftBox(c,dz)),...view.boxes];
  const desired=point(player.x-Math.sin(heading)*2.7,2,player.z-Math.cos(heading)*2.7);
  const base=resolveFootCamera({target,desired,heading,colliders:solids,shoulder:true,side:0});
  assert.equal(base.hideBody,true);
  for(const shower of [{id:'chester-ensuite-shower',entered:true},null]){
   const frame=familyEnsuitePrivateFrame({roomId:'parents-ensuite',player,homeOffset:dz,shower,baseRig:base,solids});
   assert.ok(frame);assert.equal(frame.rig.hideBody,false);assert.ok(!resolveCameraCollision(frame.aim,frame.position,solids).collided);
   assert.equal(frame.reason,shower?'private-wash-eye-fallback':'private-tray-eye-fallback');
   const eye=shift(point(7.52,1.78,-9.33),dz);
   assert.ok(familyEnsuitePrivateEasedGuard({frame,player,lens:eye}));
  }
  assert.equal(familyEnsuitePrivateFrame({roomId:'bathroom',player,homeOffset:dz,baseRig:base,solids}),null);
  const clearBase={...base,hideBody:false,position:shift(point(6.5,1.85,-8.72),dz)};
  assert.equal(familyEnsuitePrivateFrame({roomId:'parents-ensuite',player,homeOffset:dz,baseRig:clearBase,solids}),null);
  assert.equal(familyEnsuitePrivateFrame({roomId:'parents-ensuite',player:shift(point(6.59,0,-8.64),dz),homeOffset:dz,baseRig:base,solids}),null);
  const sealed=familyEnsuitePrivateFrame({roomId:'parents-ensuite',player,homeOffset:dz,baseRig:base,
    solids:[...solids,{minX:6,maxX:7.2,minZ:-9.2+dz,maxZ:-8.3+dz,minY:0,maxY:3,tag:'blocked aisle'}]});
  assert.equal(sealed,null,'do not force an unvalidated camera into a new obstacle');
 }
});
