import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChesterDowntownShoppers, CHESTER_DOWNTOWN_SHOPPER_ROUTES, sampleChesterDowntownShopper } from '../src/world/game/chester-downtown-shoppers.js';
import { buildChesterHistoricSet } from '../src/world/game/chester-historic-set.js';
import { planChesterDowntown } from '../src/world/geo/chester-downtown.js';

function nearRoad(road,p){
  const a=road.from,b=road.to;
  const dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));
  return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz)<road.width/2+.6;
}
const historic=buildChesterHistoricSet({
  courthouse:{x:-208,z:-171,heading:1.78},row:{x:-86,z:-161,heading:0},
});
const roads=planChesterDowntown();
test('downtown shoppers stay within brick bands and clear of road and historic solids',()=>{
  for(const route of CHESTER_DOWNTOWN_SHOPPER_ROUTES){
    for(let t=0;t<25;t+=.19){
      const p=sampleChesterDowntownShopper(route,t);
      assert.ok(Number.isFinite(p.heading));
      assert.ok(!roads.some(r=>nearRoad(r,p)));
      assert.ok(!historic.colliders.some(b=>p.x>b.minX-.25&&p.x<b.maxX+.25&&p.z>b.minZ-.25&&p.z<b.maxZ+.25));
      if(route.id.startsWith('historic')) {
        assert.ok(p.z>-160&&p.z<-158.65);assert.ok(p.x>-100&&p.x<-71);
      } else {
        const dx=p.x-(-199),dz=p.z-(-172),c=Math.cos(1.78),s=Math.sin(1.78);
        assert.ok(Math.abs(c*dx-s*dz)<2-.28);
        assert.ok(Math.abs(s*dx+c*dz)<6.5-.28);
      }
    }
  }
});
test('desktop renders two shoppers near storefronts; Mobile Low renders at most one and advances offscreen',()=>{
  const desktop=buildChesterDowntownShoppers();
  const mobile=buildChesterDowntownShoppers({settings:{mobile:true}});
  const nearby={player:{position:{x:-86,z:-159.72}}},far={player:{x:0,z:12}};
  for(const c of [desktop,mobile])c.update(.2,nearby);
  assert.equal(desktop.snapshot().people.length,2);
  assert.equal(mobile.snapshot().people.length,1);
  const original=mobile.snapshot().people[0];
  mobile.update(1,far);
  assert.equal(mobile.snapshot().people.length,0);
  mobile.update(.1,nearby);
  assert.ok(mobile.snapshot().people[0]?.x!==original.x);
  assert.equal(mobile.snapshot().budget,1);
});
