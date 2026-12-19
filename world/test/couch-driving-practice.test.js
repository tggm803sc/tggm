import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene,PerspectiveCamera } from 'three';
import { assignCouchSeats,couchInputFrame,sampleCouchDriveSeat } from '../src/world/game/couch-controls.js';
import { COUCH_DRIVE_LANES,couchLaneWalls,makeCouchCar,tickCouchCar } from '../src/world/game/couch-driving.js';
import { mountCouchDriving } from '../src/world/game/couch-driving-view.js';

const gamepad=(value=0,index=0)=>({connected:true,mapping:'standard',index,id:'Xbox synthetic',axes:[0,0,0,0],
  buttons:Array.from({length:17},(_,i)=>({pressed:i===7&&value>0,value:i===7?value:0}))});
const clean={x:0,forward:0,reverse:0,brake:0,connected:true};
function sample(car,input,n,armed=true,dt=1/60){
  for(let i=0;i<n;i++)car.state=tickCouchCar(car,input,armed,dt,couchLaneWalls(car.lane.bounds)).state;
  return car.state;
}
function contained(car){
  const {x,z,heading}=car.state, {radius,halfLength}=car.footprint, b=car.lane.bounds;
  const rx=radius+Math.abs(Math.sin(heading))*halfLength, rz=radius+Math.abs(Math.cos(heading))*halfLength;
  assert.ok(x-rx>=b.minX-.051&&x+rx<=b.maxX+.051&&z-rz>=b.minZ-.051&&z+rz<=b.maxZ+.051,
    `${car.lane.title} whole car remains in lane: ${JSON.stringify(car.state)}`);
}

test('the native Horizon and Summit dynamics start, brake, and reverse independently without ordering',()=>{
  for(const swapped of [false,true]){
    const [h,s]=COUCH_DRIVE_LANES.map(makeCouchCar), incoming=swapped?[s,h]:[h,s];
    const before=s.state;
    for(const car of incoming)sample(car,car===h?{...clean,forward:1}:clean,45);
    assert.ok(h.state.x>h.lane.start.x+1);
    assert.equal(s.state.x,before.x);
    assert.equal(s.state.speed,0);
    const moving=h.state.speed;
    sample(h,{...clean,brake:1},50);assert.equal(h.state.speed,0);assert.ok(moving>0);
    const stoppedAt=h.state.x;
    sample(h,{...clean,reverse:1},47);
    assert.ok(h.state.speed<-.2&&h.state.x<stoppedAt-.2);
    sample(s,{...clean,forward:1},45);assert.ok(s.state.x>s.lane.start.x+1);
    assert.notEqual(h.state,s.state);
    contained(h);contained(s);
  }
});

test('both full vehicle footprints stay inside disjoint visible rails under sustained throttle/steering and frame hitches',()=>{
  const [a,b]=COUCH_DRIVE_LANES.map(makeCouchCar);
  assert.ok(a.lane.bounds.maxZ<b.lane.bounds.minZ);
  for(const car of [a,b]){
    for(let i=0;i<250;i++){
      sample(car,{...clean,forward:1,x:i<40?0:i%60<30?1:-1},1,true,i%13===0?.3:.049);
      contained(car);
    }
    for(let i=0;i<180;i++){
      sample(car,{...clean,reverse:1,x:1},1,true,.075);
      contained(car);
    }
  }
});

test('RT and forward keys are distinct, and a controller held through disconnect must neutralize before driving',()=>{
  const devices=[gamepad(1)],keys=new Set(['KeyW']);
  const [keyboard,controller]=assignCouchSeats({count:2,keyboard:true,pads:devices}).seats;
  assert.equal(sampleCouchDriveSeat(keyboard,[],keys).forward,1);
  assert.equal(sampleCouchDriveSeat(controller,devices,new Set()).forward,1);
  assert.equal(sampleCouchDriveSeat(controller,[],keys).forward,0);
  let latch=couchInputFrame({},sampleCouchDriveSeat(controller,devices,keys),true);
  assert.equal(latch.armed,false);assert.equal(latch.input.forward,0);
  latch=couchInputFrame(latch,sampleCouchDriveSeat(controller,[gamepad()],keys),true);
  assert.equal(latch.armed,true);
  const car=makeCouchCar(COUCH_DRIVE_LANES[1]);
  latch=couchInputFrame(latch,sampleCouchDriveSeat(controller,devices,keys),true);
  sample(car,latch.input,35,latch.armed);
  assert.ok(car.state.speed>1);
  latch=couchInputFrame(latch,sampleCouchDriveSeat(controller,[],keys),true);
  sample(car,latch.input,50,latch.armed);
  assert.equal(car.state.speed,0);
  latch=couchInputFrame(latch,sampleCouchDriveSeat(controller,devices,keys),true);
  assert.equal(latch.armed,false);assert.equal(latch.input.forward,0);
  latch=couchInputFrame(latch,sampleCouchDriveSeat(controller,[gamepad()],keys),true);
  assert.equal(latch.armed,true);
  latch=couchInputFrame(latch,sampleCouchDriveSeat(controller,devices,keys),false);
  assert.equal(latch.armed,false);assert.equal(latch.input.forward,0);
});

test('actual Chester lot mounts and destroys both owned native chassis without a save or career session',async()=>{
  const {installDom}=await import('./fixtures/headless-dom.js');
  const {buildNeighbourhood}=await import('../src/world/game/chester.js');
  const docFixture=installDom();
  const engine={scene:new Scene(),camera:new PerspectiveCamera(),settings:{mobile:true,detail:'low',dynamicLights:0},disposeScene(){}};
  const world=buildNeighbourhood({settings:engine.settings,includeStackhouse:false});
  const seats=assignCouchSeats({count:2,keyboard:true,pads:[gamepad()]}).seats;
  let room;
  try{
    room=mountCouchDriving({engine,world,seats,playerLine(){}});
    assert.notEqual(room.view()[0],room.view()[1]);
    assert.equal(engine.scene.getObjectByName('couch-two-seat-practice').children.filter(child=>child.userData.vehicleId).length,2);
    room.tick(1/30,[gamepad()],new Set(),true);
    for(let i=0;i<30;i++)room.tick(1/60,[gamepad(1)],new Set(['KeyW']),true);
    const [a,b]=room.snapshot();
    assert.deepEqual([a.model,b.model],['family-sedan','suv']);
    assert.notEqual(a.mesh,b.mesh);
    assert.equal(a.brakeDiscs.filter(n=>n==='horizon-vented-brake-rotor').length,4);
    assert.equal(b.brakeDiscs.filter(n=>n.endsWith('-disc')).length,4);
    assert.ok(a.wheelSpin>0&&b.wheelSpin>0);
    assert.ok(a.x>COUCH_DRIVE_LANES[0].start.x&&b.x>COUCH_DRIVE_LANES[1].start.x);
    room.destroy();room=null;
    assert.equal(engine.scene.getObjectByName('couch-two-seat-practice'),undefined);
  }finally{
    room?.destroy();world.geo?.dispose?.();docFixture.restore();
  }
});
