import {Raycaster,Vector3} from 'three';
import assert from 'node:assert/strict';
import test from 'node:test';
import {installDom} from './fixtures/headless-dom.js';
import {buildDistrict,carriagewayRects,footwayRects} from '../src/world/game/city.js';
import {CHARLOTTE_TOWN_PLAZA as site,TOWN_PLAZA_WALK} from '../src/world/game/charlotte-town-plaza.js';
import {buildSurfaceIndex,groundAt,stepFoot} from '../src/world/game/foot-physics.js';
import {resolveVehicleFootprint} from '../src/world/driving.js';
import {createCareerSave} from '../src/world/save.js';
import {skipMovingDay} from '../src/world/entry.js';
import {activeVehicleId,garageVehicles} from '../src/world/garage.js';
import {chesterFuelQuote,completeChesterRefuel,commitChesterRefuel} from '../src/world/life/chester-fuel-bay.js';
import {nearbyRoadsideFood,PALMETTO_GROCERIES} from '../src/world/life/roadside-food.js';

const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
const rect=o=>({minX:o.x-o.w/2,maxX:o.x+o.w/2,minZ:o.z-o.d/2,maxZ:o.z+o.d/2});
function fixture(t) {
  const dom=installDom();t.after(()=>dom.restore());
  const scene=buildDistrict({quality:'android',settings:{mobile:true,detail:'low',propDensity:.6,dynamicLights:0}});
  t.after(()=>scene.geo.dispose());return scene;
}
test('Charlotte market is registered without placing solids on neighboring venues, active lanes or sidewalks',t=>{
  const scene=fixture(t);
  const ours=scene.colliders.filter(b=>b.tag?.startsWith(site.id+'-'));
  assert.ok(ours.length>15);
  for(const b of ours){
    assert.ok(!scene.colliders.some(c=>!ours.includes(c)&&overlap(c,b)),b.tag);
    assert.ok(![...carriagewayRects(),...footwayRects()].map(rect).some(c=>overlap(c,b)),b.tag);
  }
  for(const b of scene.grounds.filter(x=>x.kind===site.id))
    assert.ok(!carriagewayRects().map(rect).some(c=>overlap(c,b)),b.tag);
  assert.ok(scene.map.buildings.some(b=>b.label===site.label));
  assert.ok(scene.map.zones.some(z=>z.label===site.label));
  assert.equal(scene.chesterFuelBay,site.bay);
  assert.ok(scene.civicPlaces.some(b=>b.id==='charlotte-myers-fire'));
  assert.ok(scene.root.getObjectByName(site.id+'-store-sign'));
  assert.ok(scene.root.getObjectByName(site.id+'-fuel-sign'));
  scene.root.updateMatrixWorld(true);
  const skyline=scene.root.getObjectByName('district-skyline');
  for(const x of [114,120,127,135,142]){
    const probe=new Raycaster(new Vector3(x,2,156),new Vector3(0,0,1),0,29);
    assert.deepEqual(probe.intersectObject(skyline,true),[], 'horizon art must not bisect the forecourt or market');
  }
});
test('ordinary sedan-sized footprint drives from East End to parking and the complete pump bay',t=>{
  const scene=fixture(t),surfaces=buildSurfaceIndex(scene.grounds);
  for(let x=96.6;x<=site.bay.x;x+=.2){
    const p={x,z:site.bay.z,speed:1,heading:Math.PI/2};
    const r=resolveVehicleFootprint(p,scene.colliders,{radius:1.08,halfLength:2.49});
    assert.ok(Math.hypot(r.x-x,r.z-p.z)<.02,JSON.stringify({p,r}));
    assert.ok(groundAt(surfaces,x,p.z)?.top>=.04,x);
  }
});
test('step-free sidewalk to grocery counter supports the existing walk-in grocery purchase',t=>{
  const scene=fixture(t),env={bounds:scene.bounds,colliders:scene.colliders,surfaces:buildSurfaceIndex(scene.grounds)};
  let foot={...site.approach,y:.223,vy:0,grounded:true};
  for(const p of [...TOWN_PLAZA_WALK.points.slice(1),...TOWN_PLAZA_WALK.points.slice(0,-1).reverse()]){
    for(let i=0;i<700;i++){
      const dx=p.x-foot.x,dz=p.z-foot.z,d=Math.hypot(dx,dz);
      if(d<.08)break;
      foot=stepFoot(foot,{dirX:dx/d,dirZ:dz/d,speed:2.4},env,1/60);
      assert.ok(!foot.blocked&&foot.grounded,JSON.stringify({p,foot}));
      assert.ok(groundAt(env.surfaces,foot.x,foot.z)?.top>=.102,JSON.stringify({p,foot}));
    }
    assert.ok(Math.hypot(p.x-foot.x,p.z-foot.z)<.1,JSON.stringify({p,foot}));
    if(p===site.counter){
      const offer=nearbyRoadsideFood(scene.roadsideFood,{mode:'foot',position:foot,hour:10});
      assert.equal(offer?.menu.id,PALMETTO_GROCERIES.id);
      assert.equal(offer.ready,true);
    }
  }
});
test('fuel is district-scoped, validates the live vehicle, and settles at most once',()=>{
  const initial=createCareerSave({profile:{name:'Jordan QA',id:'town-plaza',careerId:'artist',cash:350},now:10}).save;
  const save=skipMovingDay(initial,11).save;
  const ctx={bay:site.bay,sceneId:'scene-district',hour:10,freeRoam:true,onDriverSeat:true,unsafe:false,
    vehicleId:activeVehicleId(save),x:site.bay.x,z:site.bay.z,heading:Math.PI/2,speed:0,halfWidth:1.02,halfLength:2.39};
  const quote=chesterFuelQuote(save,ctx);
  assert.ok(quote.ok,quote.reason);
  for(const diff of [{sceneId:'scene-corridor'},{sceneId:'scene-family-home'},{onDriverSeat:false},{unsafe:true},
    {hour:23},{speed:.44},{heading:0},{z:164.48},{x:141}]){
    const refused=completeChesterRefuel(save,quote,{...ctx,...diff});
    assert.equal(refused.ok,false,JSON.stringify(diff));
    assert.strictEqual(refused.save,save);
  }
  const denial=commitChesterRefuel(save,quote,ctx,()=>({ok:false}));
  assert.strictEqual(denial.save,save);
  const paid=commitChesterRefuel(save,quote,ctx,next=>({ok:true,save:next}),25);
  assert.ok(paid.ok);
  assert.equal(paid.save.profile.cash,save.profile.cash-quote.cost);
  assert.equal(garageVehicles(paid.save)[0].fuel,100);
  assert.strictEqual(completeChesterRefuel(paid.save,quote,ctx).save,paid.save);
});
