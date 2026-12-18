import assert from 'node:assert/strict';
import test from 'node:test';
import { CHESTER_BUS_STOPS, chesterBusBody, chesterBusPose, makeChesterBusService,settleChesterBus } from '../src/world/game/chester-bus-service.js';
import { BUS_STOP, STREETS, SIDEWALKS } from '../src/world/life/neighborhood.js';
import { FAMILY_DRIVEWAY } from '../src/world/game/family-driveway-link.js';

function runUntil(bus, predicate, inputs = {}) {
  for (let i = 0; i < 900; i++) {
    const view = bus.step(.1, inputs);
    if (predicate(view)) return view;
  }
  assert.fail('bus did not reach expected state');
}
test('Chester service travels on the main road with five sidewalks and supports shifted house frame',()=>{
  const offset=17, service=makeChesterBusService(offset);
  const [main]=STREETS;
  for (let i=0;i<5;i++) {
    const stop=CHESTER_BUS_STOPS[i];
    const at=chesterBusPose(i,0,offset);
    assert.equal(at.z,stop.z+offset);
    assert.equal(at.x,stop.x);
    assert.ok(SIDEWALKS.some(side=>side.along==='main'&&Math.abs(side.z-stop.curb.z)<side.width/2));
    const next=CHESTER_BUS_STOPS[(i+1)%5];
    runUntil(service,view=>{
      const box=chesterBusBody(view);
      // Wheel tracks sit on asphalt along the whole loop.
      assert.ok(Math.abs(view.z-offset-main.from.z) < main.width/2);
      assert.ok(box.maxX<=main.to.x && box.minX>=main.from.x);
      assert.ok(box.maxX<FAMILY_DRIVEWAY.x-FAMILY_DRIVEWAY.width/2,
        'even the moving turn must leave the family approach outside the local loop');
      return view.atStop && view.stop.id===next.id;
    });
  }
});
test('passenger requests a stop in motion but exits only at next curb',()=>{
  const bus=makeChesterBusService();
  assert.ok(bus.board());
  assert.equal(bus.board(),false);
  const moving=runUntil(bus,v=>v.speed>2);
  assert.ok(moving.started);
  assert.ok(bus.requestStop());
  assert.equal(bus.leave(),null);
  const next=runUntil(bus,v=>v.atStop);
  assert.equal(next.stop.id,'chester-counter');
  assert.equal(next.speed,0);
  bus.step(.1);
  assert.ok(bus.read().atStop);
  assert.deepEqual(bus.leave().curb,CHESTER_BUS_STOPS[1].curb);
  assert.equal(bus.leave(),null);
});
test('dwell prevents curb launch, analog controls drive guided service, and the stop is counted once',()=>{
  const bus=makeChesterBusService();
  assert.ok(bus.board('driver'));
  for (let i=0;i<120;i++) bus.step(.1);
  assert.equal(bus.read().atStop,true);
  const moving=runUntil(bus,v=>v.speed>1,{gas:.5});
  assert.ok(moving.speed<=4);
  for (let i=0;i<20;i++) bus.step(.1,{gas:1,brake:1});
  assert.equal(bus.read().speed,0);
  const arrival=runUntil(bus,v=>v.atStop,{gas:1});
  assert.equal(arrival.legs,1);
  bus.requestStop();
  const ride=bus.leave();
  const save={profile:{cash:13}};
  assert.equal(settleChesterBus(save,ride).save.profile.cash,25);
  assert.equal(save.profile.cash,13);
});
test('blocked lane never advances a bus into the obstruction',()=>{
  const bus=makeChesterBusService();
  for (let i=0;i<200;i++) bus.step(.1,{clear:()=>false});
  assert.equal(bus.read().x,CHESTER_BUS_STOPS[0].x);
  assert.equal(bus.read().speed,0);
});
test('board fare is deterministic and cannot overdraft; no free driver pay at the origin',()=>{
  const save={profile:{cash:2}};
  const paid=settleChesterBus(save,{role:'passenger'});
  assert.equal(paid.save.profile.cash,0);
  assert.equal(save.profile.cash,2);
  assert.equal(settleChesterBus(paid.save,{role:'passenger'}).ok,false);
  assert.equal(settleChesterBus(save,{role:'driver',legs:0}).amount,0);
});

test('all five exact boarding and exit points clear the built sidewalks and shop glass',async()=>{
  const { buildConnectedChester } = await import('../src/world/game/connected-chester.js');
  const { buildSurfaceIndex, groundAt, blockedByCapsule } = await import('../src/world/game/foot-physics.js');
  const scene=buildConnectedChester({streetFrame:true,settings:{mobile:true,quality:'low',dynamicLights:0}});
  const surfaces=buildSurfaceIndex(scene.grounds);
  for (const { id,curb:{x,z} } of CHESTER_BUS_STOPS) {
    const ground=groundAt(surfaces,x,z,{feetY:.5});
    assert.equal(ground?.surface?.tag,'street-sidewalk',id);
    assert.equal(blockedByCapsule(scene.colliders,x,z,ground.top),null,id);
  }
});


test('parked Local buses leave the full family driveway and the ambient 77X berth clear',()=>{
  const { x,width }=FAMILY_DRIVEWAY;
  for (let i=0;i<CHESTER_BUS_STOPS.length;i++) {
    const body=chesterBusBody(chesterBusPose(i));
    assert.ok(body.maxX < x-width/2 || body.minX > x+width/2,
      CHESTER_BUS_STOPS[i].name+' must not dwell across the garage approach');
  }
  const mainStop=chesterBusBody(chesterBusPose(0));
  assert.ok(mainStop.maxX<BUS_STOP.x-4.95,'do not queue the 77X coach across the driveway');
});
