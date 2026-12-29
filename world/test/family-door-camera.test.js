import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {familyDoorView,familyVisualDoorBoxes,familyDoorEasedGuard} from '../src/world/game/family-door-camera.js';
import {doorPanels} from '../src/world/game/door-collision.js';
import {resolveCameraCollision} from '../src/world/game/vehicle-camera.js';
import {resolveFootCamera} from '../src/world/game/foot-camera.js';
import {moveCapsule} from '../src/world/game/foot-physics.js';
const opts={settings:{mobile:true,detail:'low',dynamicLights:0},includeThresholdView:false};
function setOpen(door,amount){door.open=amount;door.setOpen(amount);return door;}
const point=(x,y,z)=>({x,y,z});
test('actual open bathroom leaf occludes measured old camera but does not become a foot obstacle',()=>{
 const home=buildFamilyHome(opts);
 const door=setOpen(home.doors.find(d=>d.id==='chester-family-bathroom'),1);
 const player=point(-4.34,.03,1.91),target=point(-4.34,1.28,1.91),oldCamera=point(-4.34,1.98,.52);
 const view=familyDoorView({player,roomId:'bathroom',doors:home.doors});
 assert.ok(view.boxes.length>=7);assert.equal(view.ceiling,2.35);
 assert.equal(doorPanels([door]).length,0,'original soft-open door remains walkable');
 assert.ok(resolveCameraCollision(target,oldCamera,view.boxes).collided,'reproduces captured clipping ray');
 // Resolve the same heading with the new below-header camera pre-cap.
 const rig=resolveFootCamera({target,desired:point(-4.34,2,-.79),heading:0,colliders:[...home.colliders,...view.boxes]});
 assert.ok(!resolveCameraCollision(target,rig.position,view.boxes).collided,'corrected desired lens must be on clear side of visible leaf');
 const guard=familyDoorEasedGuard({view,target,interpolated:oldCamera,solved:rig.position,aim:rig.aim,hideBody:rig.hideBody});
 assert.ok(guard);
 assert.ok(!resolveCameraCollision(target,guard.position,view.boxes).collided);
 assert.equal(familyDoorEasedGuard({view,target,interpolated:rig.position,solved:rig.position,aim:rig.aim}),null,'do not snap a clear eased frame');
 const walk=moveCapsule({x:-1.6,y:.03,z:1.91},-2.74,0,home.colliders);
 assert.ok(Math.hypot(walk.x-player.x,walk.z-player.z)<.05,'visual-only addition cannot alter the physical door route');
});
test('real moving sister door is tracked at each angle and connected offset, without touching yard or garage framing',()=>{
 const h=buildFamilyHome(opts),door=h.doors.find(d=>d.id==='chester-sister-bedroom');
 const shut=familyVisualDoorBoxes(setOpen(door,0)),mid=familyVisualDoorBoxes(setOpen(door,.5)),open=familyVisualDoorBoxes(setOpen(door,1));
 assert.equal(shut.length,open.length);assert.notDeepEqual(shut,mid);assert.notDeepEqual(mid,open);
 const player=point(-2,.03,-8.48);
 const local=familyDoorView({player,roomId:'sister-bedroom',doors:h.doors});
 assert.ok(local);assert.equal(local.id,'sister');
 const world=familyDoorView({player:{...player,z:player.z-17},homeOffset:-17,roomId:'sister-bedroom',doors:h.doors.map(d=>({...d,hingeZ:d.hingeZ-17}))});
 assert.ok(world);
 for(let i=0;i<local.boxes.length;i++)for(const z of ['minZ','maxZ'])assert.ok(Math.abs(world.boxes[i][z]-local.boxes[i][z]+17)<1e-9);
 for(const row of [{player:point(0,.02,-12.13),roomId:null},{player:point(10,.03,3),roomId:'garage'},{player:point(-5.6,.03,-3),roomId:'bedroom'}])
  assert.equal(familyDoorView({...row,doors:h.doors}),null);
 const inside=moveCapsule({x:-2,y:.03,z:-5.7},0,-2.55,h.colliders);
 assert.ok(Math.hypot(inside.x+2,inside.z+8.25)<.05);
});
