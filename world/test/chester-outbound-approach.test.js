import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { CHESTER_OUTBOUND_ORIGIN, OUTBOUND_WALKS } from '../src/world/game/chester-outbound-approach.js';
import { SC9_DECK, SC9_NORTH_APRON } from '../src/world/game/corridor-markings.js';
import { TOWN_EXIT } from '../src/world/life/neighborhood.js';
import { ROAD_LINKS } from '../src/world/world-road-links.js';

const opt={settings:{quality:'low',mobile:true,dynamicLights:0}};
test('authored outbound asphalt continues to the I-77 ramp preview and matches the actual landing',()=>{
 const town=buildNeighbourhood(opt),corridor=buildCorridor(opt);
 town.root.updateMatrixWorld(true);corridor.root.updateMatrixWorld(true);
 const get=(s,name)=>{ const m=s.root.getObjectByName(name);assert.ok(m,name);return new Box3().setFromObject(m);};
 const street=get(town,'sc9-exit-road'),extension=get(town,'chester-sc9-visible-continuation'),ramp=get(town,'chester-sc9-visible-north-apron');
 assert.ok(street.max.x>extension.min.x&&extension.max.x>ramp.min.x,'no exposed seam between town and the visible ramp');
 assert.ok(Math.abs(ramp.max.x-(CHESTER_OUTBOUND_ORIGIN+SC9_NORTH_APRON.maxZ))<1e-5);
 const gate=ROAD_LINKS.find(link=>link.id==='chester-i77');
 assert.equal(gate.edge,CHESTER_OUTBOUND_ORIGIN+gate.spawn.z,'town and ramp use shared station');
 assert.equal(gate.edge,TOWN_EXIT.triggerX,'no moved handoff or traffic rules');
 assert.ok(corridor.grounds.some(s=>s.tag==='sc9'&&s.minX<=gate.spawn.x&&s.maxX>=gate.spawn.x&&s.minZ<=gate.spawn.z&&s.maxZ>=SC9_DECK.maxZ));
});
test('sidewalks, lamps and building faces join the two scenes without blocking the actual route',()=>{
 const town=buildNeighbourhood(opt),corridor=buildCorridor(opt);
 town.root.updateMatrixWorld(true);corridor.root.updateMatrixWorld(true);
 for(const walk of OUTBOUND_WALKS){
   const name='chester-ramp-sidewalk-'+walk.side;
   const t=new Box3().setFromObject(town.root.getObjectByName(name)),c=new Box3().setFromObject(corridor.root.getObjectByName(name));
   assert.ok(Math.abs(t.max.x-CHESTER_OUTBOUND_ORIGIN-c.max.z)<1e-5);
   assert.ok(t.min.x<TOWN_EXIT.from.x&&t.max.x>TOWN_EXIT.from.x,'sidewalk meets the end of Main Street');
   assert.ok(!((c.min.x<5)&&(c.max.x>-5)),'city sidewalk does not intrude into running lanes');
 }
 const actual=corridor.colliders.filter(c=>c.tag==='outbound-building');
 assert.ok(actual.length>=4&&actual.every(c=>c.maxX<-9||c.minX>9),'Carolina roadside buildings stay outside the SC‑9 deck');
 assert.ok(corridor.root.getObjectByName('sc9-frontage-cedar-cottage'));
 assert.ok(town.root.getObjectByName('sc9-frontage-cedar-cottage'));
});
