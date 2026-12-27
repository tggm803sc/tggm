import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { blockedByCapsule, groundAt, buildSurfaceIndex } from '../src/world/game/foot-physics.js';
import { CHESTER_SHOP_FRONTAGE, buildChesterShopFrontage } from '../src/world/game/chester-shop-frontage.js';

const connector={minX:-11.8,maxX:-10.6,minZ:16.84,maxZ:17.22,top:.12,y:.12,tag:'chester-shop-frontage'};
const path=[[-16.5,16.93],[-11.1,16.93],[-11.1,18.42],[-7.2,18.42]];

test('east-mouth connector is exactly one existing-material support slab, not a widened frontage',()=>{
  const root=new THREE.Group(),grounds=buildChesterShopFrontage(root);
  assert.deepEqual(CHESTER_SHOP_FRONTAGE,{minX:-48.1,maxX:-11.8,minZ:16.64,maxZ:17.24,top:.12,walkZ:16.93,shops:['eastside-hardware','chester-counter']});
  assert.deepEqual(grounds[1],connector);
  assert.equal(grounds.length,4,'frontage, one connector, the two existing door landings');
  const mesh=root.getObjectByName('chester-counter-east-frontage-connector');
  const frontage=root.getObjectByName('chester-main-shop-frontage');
  assert.ok(mesh?.isMesh);
  assert.equal(mesh.material,frontage.material);
  const bb=new THREE.Box3().setFromObject(mesh);
  for(const [actual,want] of [[bb.min.x,connector.minX],[bb.max.x,connector.maxX],[bb.min.z,connector.minZ],[bb.max.z,connector.maxZ],[bb.max.y,connector.top]])assert.ok(Math.abs(actual-want)<1e-6);
  assert.equal(root.children.filter(o=>o.name==='chester-counter-east-frontage-connector').length,1);
  assert.equal(connector.minX,CHESTER_SHOP_FRONTAGE.maxX);
  assert.equal(connector.maxZ,17.22,'butt-joint with authored existing Main sidewalk');
  assert.ok(connector.minZ>=16.84,'no overlap with authored curb beyond shared edge');
  assert.ok(connector.minX>-12,'outside existing east wall');
  assert.ok(connector.minZ>16.5,'not road space');
});

for(const streetFrame of [true,false]){
  test('flat, clear centerline from Counter to Main south sidewalk, frame '+streetFrame,()=>{
    const b=buildConnectedChester({streetFrame,settings:{mobile:true,dynamicLights:0}}),offset=streetFrame?0:17;
    const index=buildSurfaceIndex(b.grounds);
    const patch=b.grounds.filter(g=>g.tag===connector.tag&&Math.abs(g.minX-connector.minX)<1e-6&&Math.abs(g.minZ-connector.minZ-offset)<1e-6);
    assert.equal(patch.length,1);
    assert.ok(Math.abs(patch[0].maxZ-(connector.maxZ+offset))<1e-6);
    assert.ok(Math.abs(patch[0].top-.12)<1e-6);
    for(let i=1;i<path.length;i++){
      const [ax,az]=path[i-1],[bx,bz]=path[i],n=Math.ceil(Math.hypot(bx-ax,bz-az)/.05);
      for(let j=0;j<=n;j++){
        const t=j/n,x=ax+(bx-ax)*t,z=az+(bz-az)*t+offset,g=groundAt(index,x,z,{feetY:.3});
        assert.ok(Math.abs(g.top-.12)<1e-6,'level centerline '+x+'/'+z);
        assert.equal(blockedByCapsule(b.colliders,x,z,.12),null,'clear capsule '+x+'/'+z);
      }
    }
  });
}
