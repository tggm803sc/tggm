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
test('six-stop Chester loop stays on existing road pavement through Saluda and Pine Avenue',()=>{
  const offset=17,service=makeChesterBusService(offset);
  const roads=[...STREETS,{from:{x:-170,z:12},to:{x:-170,z:94},width:7.2},
    {from:{x:-170,z:94},to:{x:-99,z:94},width:7.2}];
  const paved=(x,z)=>roads.some(({from:a,to:b,width})=>{
    const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
    return Math.hypot(x-a.x-t*dx,z-a.z-t*dz)<=width/2+.015;
  });
  for(let i=0;i<CHESTER_BUS_STOPS.length;i++){
    const stop=CHESTER_BUS_STOPS[i],at=chesterBusPose(i,0,offset);
    assert.equal(at.x,stop.x);assert.equal(at.z,stop.z+offset);
    const next=CHESTER_BUS_STOPS[(i+1)%CHESTER_BUS_STOPS.length];
    runUntil(service,view=>{
      const {x,z,heading}=view;
      for(const u of (i===2||i===3?[-3.1,0,3.1]:[0]))for(const v of (i===2||i===3?[-1.1,0,1.1]:[0]))
        assert.ok(paved(x+u*Math.sin(heading)+v*Math.cos(heading),z-offset+u*Math.cos(heading)-v*Math.sin(heading)),JSON.stringify(view));
      assert.ok(chesterBusBody(view).maxX<FAMILY_DRIVEWAY.x-FAMILY_DRIVEWAY.width/2);
      return view.atStop&&view.stop.id===next.id;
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

test('all six exact boarding and exit points clear the built sidewalks and shop glass',async()=>{
  const { buildConnectedChester } = await import('../src/world/game/connected-chester.js');
  const { buildSurfaceIndex, groundAt, blockedByCapsule } = await import('../src/world/game/foot-physics.js');
  const scene=buildConnectedChester({streetFrame:true,settings:{mobile:true,quality:'low',dynamicLights:0}});
  const surfaces=buildSurfaceIndex(scene.grounds);
  for (const { id,curb:{x,z} } of CHESTER_BUS_STOPS) {
    const ground=groundAt(surfaces,x,z,{feetY:.5});
    assert.ok(ground, id);
    assert.ok(id==='springsteen-transfer' ? /sidewalk|footway|chester-continuous-walk|chester-springsteen-saluda-link/.test(ground.surface.tag) : ground.surface.tag==='street-sidewalk', id+': '+ground.surface.tag);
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
