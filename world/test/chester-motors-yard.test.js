import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { mountChesterMotorsYard } from '../src/world/game/chester-motors-yard.js';
import { planChesterDowntown } from '../src/world/geo/chester-downtown.js';
import { valetSitesForScene } from '../src/world/garage-valet.js';
import { crewMeetLocation } from '../src/world/crew-night-meets.js';
import { CHESTER_MOTORS_YARD } from '../src/world/life/chester-motors-yard-layout.js';

test('Motors Yard is one connected Chester parcel with an independent counter, valet and meetup in both save frames',()=>{
  const settings={mobile:true};
  for(const streetFrame of [true,false]) {
    const scene=buildConnectedChester({streetFrame,settings});
    const off=scene.street.root.position.z;
    const yard=mountChesterMotorsYard(scene), lot=scene.root.getObjectByName('chester-us321-motors-yard-apron');
    const link=scene.root.getObjectByName('chester-us321-motors-yard-driveway');
    assert.ok(lot&&link);
    assert.equal(yard.z,CHESTER_MOTORS_YARD.z+off);
    const site=valetSitesForScene(streetFrame?'scene-neighborhood':'scene-family-home',scene).find(row=>row.id==='motors-yard');
    const meet=crewMeetLocation(streetFrame?'scene-neighborhood':'scene-family-home',scene);
    const good=p=>p.x>scene.bounds.minX && p.x<scene.bounds.maxX && p.z>scene.bounds.minZ && p.z<scene.bounds.maxZ &&
      !scene.colliders.some(c=>p.x>c.minX-.4&&p.x<c.maxX+.4&&p.z>c.minZ-.4&&p.z<c.maxZ+.4);
    assert.ok(good(yard)&&good(site.bay)&&good(meet));
    assert.ok(Math.hypot(site.bay.x-meet.x,site.bay.z-meet.z)>8);
    // Confirm the public road end of the driveway lies on an existing US-321 Business segment.
    const len=link.geometry.parameters.depth/2-1;
    const road={x:link.position.x-Math.sin(link.rotation.y)*len,z:link.position.z-Math.cos(link.rotation.y)*len-off};
    const near=planChesterDowntown().find(({from,to,ref})=>{
      const dx=to.x-from.x,dz=to.z-from.z,d=dx*dx+dz*dz;
      const t=Math.max(0,Math.min(1,((road.x-from.x)*dx+(road.z-from.z)*dz)/d));
      return ref.includes('US 321 Business')&&Math.hypot(road.x-from.x-t*dx,road.z-from.z-t*dz)<1;
    });
    assert.equal(near?.label,'Columbia Street');
  }
  assert.equal(crewMeetLocation('scene-district'),null);
  assert.equal(valetSitesForScene('scene-district').some(site=>site.id==='motors-yard'),false);
});
