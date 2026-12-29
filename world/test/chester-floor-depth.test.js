import assert from 'node:assert/strict';
import test from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { FAMILY_FINISHED_FLOOR_Y } from '../src/world/life/chester-property-layout.js';
import { buildSurfaceIndex, groundAt } from '../src/world/game/foot-physics.js';

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-6,`${a} !== ${b}`);
const below = (x,z) => new Raycaster(new Vector3(x,.16,z),new Vector3(0,-1,0),0,.5);
for (const streetFrame of [false,true]) {
  test(`Chester living slab separates floor, rug and outside ground (${streetFrame?'street':'house'} coordinates)`, () => {
    const {root,grounds,familyPlotOffsetZ:z} = buildConnectedChester({
      settings:{mobile:true,dynamicLights:0},streetFrame,
    });
    root.updateMatrixWorld(true);
    const grass = root.getObjectByName('chester-continuous-ground');
    const surface = buildSurfaceIndex(grounds);
    for (const [name,x,localZ,rugX,rugZ] of [
      ['living',-1.5,5.8,-6.38,5.24],
      ['kitchen',8.75,6.2,6.3,3],
      ['bedroom',-4,-2,-6.2,-3.2],
    ]) {
      const floor = root.getObjectByName('floor-'+name);
      const mat = root.getObjectByName('floor-continuous-home');
      for (const [a,b] of [[x,localZ],[rugX,rugZ]]) {
        const ray = below(a,b+z);
        const [finish] = ray.intersectObject(floor);
        near(finish.point.y,FAMILY_FINISHED_FLOOR_Y);
        assert.ok(finish.point.y - ray.intersectObject(mat)[0].point.y >= .039);
        assert.equal(ray.intersectObject(grass).length,0,'no grass underneath the finished room');
        near(groundAt(surface,a,b+z).top,finish.point.y);
      }
      const rug = below(rugX,rugZ+z).intersectObject(root,true)
        .find(hit=>hit.object.material?.name==='residential-atlas-textile');
      near(rug.point.y,FAMILY_FINISHED_FLOOR_Y+.03);
    }
    for(const [x,localZ] of [[-11,4.8],[-10.25,6.4]]){
      const ray=below(x,localZ+z);
      near(ray.intersectObject(root.getObjectByName('floor-living'))[0].point.y,FAMILY_FINISHED_FLOOR_Y);
      near(ray.intersectObject(root.getObjectByName('floor-continuous-home'))[0].point.y,-.01);
      assert.equal(ray.intersectObject(grass).length,0,'no grass under new wing');
      near(groundAt(surface,x,localZ+z).top,FAMILY_FINISHED_FLOOR_Y);
    }
    for(const [x,localZ] of [[-12.5,4.8],[-9.5,2],[11,12],[3.6,7.5],[1,-8]]) {
      near(below(x,localZ+z).intersectObject(grass)[0].point.y,-.025);
    }
  });
}
