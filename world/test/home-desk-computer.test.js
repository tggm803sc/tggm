import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {buildFamilyHome,HOME_ANCHORS} from '../src/world/game/family-home.js';
import {HOME_DESK_REACH,HOME_DESK_SCREENS,deskInteractionAt,applyDeskCommand,deskWithinRange} from '../src/world/game/home-desk-computer.js';
import {blockedByCapsule,buildSurfaceIndex,groundAt} from '../src/world/game/foot-physics.js';
import {installDom} from './fixtures/headless-dom.js';
const dom=installDom();after(()=>dom.restore());
test('actual original desk panels retained, named, both standing controls grounded and clear',()=>{
 const home=buildFamilyHome({settings:{dynamicLights:0,mobile:true,detail:'low'},includeThresholdView:false});
 for(const name of HOME_DESK_SCREENS){const m=home.root.getObjectByName(name);assert.ok(m?.isMesh&&m.material.map?.isCanvasTexture);assert.ok(m.userData.keep);}
 assert.ok(home.batching.after<=185);
 const surfaces=buildSurfaceIndex(home.grounds);
 for(const p of [HOME_DESK_REACH.power,HOME_DESK_REACH.notes]){
  assert.equal(blockedByCapsule(home.colliders,p.x,p.z,0),null);
  assert.ok(groundAt(surfaces,p.x,p.z,{feetY:0}));
 }
 assert.deepEqual(HOME_ANCHORS.find(x=>x.id==='gear'),{id:'gear',label:'Pack the music equipment',prompt:'Unplug and pack the studio gear',x:-3.9,z:-4.6,radius:1.5});
 assert.equal(home.furnitureSeats.some(x=>/desk/.test(x.id)),false);
 const c=home.homePhysicalControls,a=HOME_DESK_REACH.power,b=HOME_DESK_REACH.notes;
 assert.equal(c.snapshot().desk.powered,false);assert.equal(c.interaction(b),null);
 for(const [at,kind] of [[a,'desk-power'],[b,'desk-notes'],[b,'desk-check'],[b,'desk-check'],[a,'desk-power']]){
  const action=c.interaction(at);assert.equal(action.kind,kind);assert.ok(c.act(action));
 }
 assert.equal(c.snapshot().desk.powered,false);assert.equal(c.snapshot().desk.paintCount,6);
 c.act(c.interaction(a));c.update(.2,{x:0,z:0});assert.equal(c.snapshot().desk.powered,false);
 c.act(c.interaction(a));c.suspendDesk();assert.equal(c.snapshot().desk.powered,false);
});
test('bounded non-overlap desk state and invalid actions do not mutate',()=>{
 const off={powered:false,app:'off',checked:false};
 assert.equal(applyDeskCommand(off,'desk-check'),null);assert.equal(deskInteractionAt(HOME_DESK_REACH.notes,off),null);
 const on=applyDeskCommand(off,'desk-power'),notes=applyDeskCommand(on,'desk-notes');
 assert.deepEqual(applyDeskCommand(notes,'desk-check'),{powered:true,app:'notes',checked:true});
 assert.equal(deskWithinRange({x:-4,z:-4.6}),true);assert.equal(deskWithinRange({x:-4,z:-3.9}),false);
});
