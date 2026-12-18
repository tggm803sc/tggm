import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCareerSave} from '../src/world/save.js';
import {CHESTER_DRIVER_FARE as route, regionalFareReady,moveRegionalRider,blendRegionalRider,regionalRiderStepOffset} from '../src/world/regional-driver-fares.js';
import {setOnline, refreshBoard, driverFareScene,acceptRequest, arrivePickup, completeActiveRide} from '../src/world/tgg-ride.js';
import {readTransport,distanceBetween,quoteFare} from '../src/world/transportation.js';

const makeSave=()=>createCareerSave({stage:'city',profile:{id:'regional-driver-test',name:'Jordan',careerId:'music-producer',cash:100}}).save;

test('Chester dispatch is a directional local fare; does not change the Meridian or airport catalog',()=>{
  const save=makeSave();
  const day=3,hour=23,sceneId=route.sceneId;
  const local=setOnline(save,true,{sceneId,day,hour});
  assert.equal(local.board.length,1);
  const [offer]=local.board;
  assert.equal(offer.metres,76.5);
  assert.equal(offer.fromId,route.from.id);
  assert.equal(driverFareScene(offer),sceneId);
  assert.equal(quoteFare({fromId:'the-vault',toId:route.to.id}).ok,false);
  assert.equal(distanceBetween(route.to.id,route.from.id),0);
  assert.equal(acceptRequest(local.save,offer.id,{sceneId:'scene-district',day}).ok,false);
  assert.equal(acceptRequest(local.save,offer.id,{sceneId,day:4}).ok,false);
  assert.ok(setOnline(save,true,{sceneId:'scene-district'}).board.every(req=>!req.regionalRouteId));
  assert.deepEqual(setOnline(save,true,{sceneId:'scene-corridor'}).board,[]);
});

test('Chester pays once in the ordinary ledger, only after boarding, with a next-day reset',()=>{
  const day=3,hour=23,sceneId=route.sceneId;
  const initial=makeSave();
  const {save,board:[offer]}=setOnline(initial,true,{sceneId,day,hour});
  const accepted=acceptRequest(save,offer.id,{sceneId,day});
  assert.equal(accepted.ok,true);
  assert.equal(completeActiveRide(accepted.save,{day}).ok,false);
  const collected=arrivePickup(accepted.save);
  const paid=completeActiveRide(collected.save,{day,elapsedSeconds:20,collisions:0});
  assert.equal(paid.ok,true);
  assert.equal(paid.row.fare,offer.fare);
  assert.equal(paid.row.metres,offer.metres);
  assert.equal(paid.save.profile.cash-initial.profile.cash,paid.row.total);
  assert.equal(readTransport(paid.save).rides,1);
  assert.equal(completeActiveRide(paid.save,{day}).ok,false);
  assert.deepEqual(refreshBoard(paid.save,{day,sceneId}).board,[]);
  assert.equal(refreshBoard(paid.save,{day:day+1,sceneId}).board.length,1);
});

test('curb requires a stop within the exact marked lane and heading; walking and seat blend are continuous',()=>{
  const curb=route.from,pose={...curb,speed:0};
  assert.equal(regionalFareReady(pose,curb),true);
  for(const wrong of [{speed:.36},{z:curb.walk.z},{x:curb.x+1.2},{heading:0}])
    assert.equal(regionalFareReady({...pose,...wrong},curb),false);
  const state={...curb.walk,y:0,heading:0}, door={x:curb.x-.4,y:.12,z:16.6,heading:-Math.PI/2};
  const step=moveRegionalRider(state,door,.016);
  assert.ok(Math.hypot(step.x-state.x,step.z-state.z)<.024);
  assert.deepEqual(blendRegionalRider(state,door,0),state);
  const halfway=blendRegionalRider(state,door,.5);
  assert.ok(halfway.z>door.z&&halfway.z<state.z);
  const atDoor=blendRegionalRider(state,door,1);
  for(const key of ['x','y','z','heading'])assert.ok(Math.abs(atDoor[key]-door[key])<1e-6);
});

test('the actual connected Chester map clears all 307 vehicle poses and both separate pedestrian curbs',async()=>{
  const {buildConnectedChester}=await import('../src/world/game/connected-chester.js');
  const {vehicleConfig}=await import('../src/world/game/vehicle-config.js');
  const {buildSurfaceIndex,groundAt,blockedByCapsule}=await import('../src/world/game/foot-physics.js');
  const {resolveVehicleFootprint}=await import('../src/world/driving.js');
  const map=buildConnectedChester({streetFrame:true,settings:{mobile:true,quality:'low'}});
  const pavement=buildSurfaceIndex(map.grounds);
  const car=vehicleConfig('family-sedan');
  for(let i=0;i<=306;i++){
    const pose={x:route.from.x-i*.25,z:route.from.z,heading:route.from.heading,speed:8};
    const solved=resolveVehicleFootprint(pose,map.colliders,
      {radius:car.collision.halfWidth,halfLength:car.collision.halfLength});
    assert.ok(Math.hypot(solved.x-pose.x,solved.z-pose.z)<.03,'Blocked driving lane at '+pose.x);
  }
  for(const stop of [route.from,route.to]){
    const {x,z}=stop.walk;
    const g=groundAt(pavement,x,z,{feetY:0});
    assert.ok(g&&g.top>=0&&g.top<.5);
    assert.equal(blockedByCapsule(map.colliders,x,z,g.top),null);
    const seat=car.seats.find(row=>row.id==='passenger'),sx=car.meshScale?.x??1,sz=car.meshScale?.z??1;
    for(const dx of [-.7,0,.7]){
      const door={x:stop.x+dx-seat.z*sz,z:stop.z+regionalRiderStepOffset(car.collision,sx)*sx};
      const stepGround=groundAt(pavement,door.x,door.z,{feetY:0});
      assert.ok(stepGround);
      for(let i=0;i<=6;i++){
        const px=x+(door.x-x)*i/6,pz=z+(door.z-z)*i/6;
        assert.equal(blockedByCapsule(map.colliders,px,pz,stepGround.top),null,'Swept sidewalk from '+stop.id+' at '+dx);
      }
    }
  }
});
