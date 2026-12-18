import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { installDom } from './fixtures/headless-dom.js';
import { HEAT_DISTRICTS, heatDistrict, heatStars, heatBlocked, heatSafehouseIngress, readDistrictHeat, stepDistrictHeat, heatWitnessVisible } from '../src/world/life/district-heat.js';
import { UNDERTOW_EXITS, UNDERTOW_SCENE, buildUndertow, addUndertowEntrances, undertowClosed } from '../src/world/game/undertow.js';
import { buildDistrict } from '../src/world/game/city.js';
import { blockedByCapsule, buildSurfaceIndex, groundAt } from '../src/world/game/foot-physics.js';
import { simulateRoute } from '../src/world/game/walkability.js';
import { ambienceFor, ambienceRain } from '../src/world/ambience.js';

const dom=installDom();
after(()=>dom.restore());

test('district Heat rises on all fictional incidents, honors doors at 3 and safehouses at 5, and never accesses cash',()=>{
  const district='808-avenue';
  const original={chester:1.2,cash:850};
  let heat=stepDistrictHeat(original,{district,incident:'reckless'});
  assert.equal(heat[district],.55);
  heat=stepDistrictHeat(heat,{district,incident:'collision'});
  assert.equal(heat[district],1.75);
  assert.equal(heatBlocked('studio',heat[district]),false);
  heat=stepDistrictHeat(heat,{district,incident:'public-fight'});
  assert.equal(heatStars(heat[district]),4);
  assert.equal(heatBlocked('studio',heat[district]),true);
  assert.equal(heatBlocked('cypher',heat[district]),true);
  assert.equal(heatBlocked('safehouse',heat[district]),false);
  heat=stepDistrictHeat(heat,{district,incident:'public-fight'});
  assert.equal(heat[district],5);
  assert.equal(heatBlocked('safehouse',heat[district]),true);
  assert.equal(heatBlocked('exit',heat[district]),false);
  assert.equal(heatSafehouseIngress('unit-2b-entrance',{x:5,z:-1.2}),true);
  assert.equal(heatSafehouseIngress('unit-2b-entrance',{x:7,z:-1.2}),false);
  assert.equal(heatSafehouseIngress('chester-front',{x:0,z:42},34),true);
  assert.equal(heatSafehouseIngress('chester-front',{x:0,z:39},34),false);
  assert.equal(heatSafehouseIngress('unrelated-door',{x:5,z:0}),false);
  assert.equal(heat.chester,1.2);
  assert.equal(original.cash,850);
  assert.deepEqual(readDistrictHeat(JSON.parse(JSON.stringify(heat))),heat);
});

test('Heat decay distinguishes lost line of sight, current observed district, and other districts',()=>{
  const raw={chester:4,uptown:2};
  const here=stepDistrictHeat(raw,{district:'chester',visible:true,seconds:2});
  assert.equal(here.chester,4);
  assert.ok(here.uptown<raw.uptown);
  const moved=stepDistrictHeat(here,{district:'uptown',visible:true,seconds:5});
  assert.equal(moved.chester,1.95);
  assert.equal(heatBlocked('studio',moved.chester),false);
  const lost=stepDistrictHeat(moved,{district:'uptown',visible:false,seconds:5});
  assert.equal(lost.uptown,undefined);
  assert.equal(heatWitnessVisible({x:0,z:0},[{x:0,z:9}],[]),true);
  const wall={minX:-2,maxX:2,minZ:3,maxZ:4,minY:0,maxY:2.7};
  assert.equal(heatWitnessVisible({x:0,z:0},[{x:0,z:9}],[wall]),false);
  assert.equal(heatWitnessVisible({x:0,z:0},[{x:0,z:9}],[{...wall,maxY:.15}]),true);
});

test('all four authored ladders use reachable pavement and the physical tunnel connects them both ways',()=>{
  const city=buildDistrict({settings:{detail:'low',mobile:true}});
  addUndertowEntrances(city);
  const townSurfaces=buildSurfaceIndex(city.grounds);
  const tunnel=buildUndertow({mobile:true});
  const surfaces=buildSurfaceIndex(tunnel.grounds);
  const center={x:0,y:0,z:0};
  for(const exit of UNDERTOW_EXITS){
    assert.equal(heatDistrict('scene-district',exit.surface),exit.id);
    assert.ok(Object.hasOwn(HEAT_DISTRICTS,exit.id));
    assert.ok(city.root.getObjectByName('undertow-hatch-'+exit.id));
    const street=groundAt(townSurfaces,exit.surface.x,exit.surface.z);
    assert.ok(street);
    assert.equal(blockedByCapsule(city.colliders,exit.surface.x,exit.surface.z,street.top),null);
    const below={...exit.below,y:0};
    for(const points of [[center,below],[below,center]]) {
      const r=simulateRoute({points,start:points[0],colliders:tunnel.colliders,surfaces});
      assert.equal(r.ok,true,JSON.stringify(r));
    }
  }
  assert.equal(tunnel.root.children.some(child=>child.isPointLight),false);
  assert.equal(heatDistrict(UNDERTOW_SCENE,{},'808-avenue'),'808-avenue');
  assert.equal(undertowClosed({world:{story:{flags:{undertowBlackout:true}}}}),true);
  assert.equal(undertowClosed({world:{story:{flags:{undertowBlackout:true,undertowRestored:true}}}}),false);
  const wet=ambienceFor({sceneId:UNDERTOW_SCENE});
  assert.equal(wet.key,'undertow-wet-concrete');
  assert.ok(ambienceRain(wet,{rain:1})<ambienceRain(ambienceFor({sceneId:'scene-district'}),{rain:1}));
});
