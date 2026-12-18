import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3,Raycaster,Vector3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { CHESTER_OUTBOUND_ORIGIN, OUTBOUND_WALKS } from '../src/world/game/chester-outbound-approach.js';
import { SC9_DECK } from '../src/world/game/corridor-markings.js';
import { TOWN_EXIT } from '../src/world/life/neighborhood.js';
import { CHESTER_SC9_POINTS, SC9_REAL_METRES, SC9_PLAY_SCALE, sc9LanePoints } from '../src/world/life/chester-sc9-route.js';
import { ROAD_LINKS } from '../src/world/world-road-links.js';

const opt={settings:{quality:'low',mobile:true,dynamicLights:0}};
test('authored outbound asphalt continues to the I-77 ramp preview and matches the actual landing',()=>{
 const town=buildNeighbourhood(opt),corridor=buildCorridor(opt);
 town.root.updateMatrixWorld(true);corridor.root.updateMatrixWorld(true);
 const get=(s,name)=>{ const m=s.root.getObjectByName(name);assert.ok(m,name);return new Box3().setFromObject(m);};
 const street=get(town,'sc9-exit-road'),extension=get(town,'sc9-rural-asphalt');
 assert.ok(Math.abs(street.max.x-extension.min.x)<1e-5,'same-height geometry touches at the town edge');
 const gate=ROAD_LINKS.find(link=>link.id==='chester-i77');
 assert.equal(gate.edge,TOWN_EXIT.triggerX);
 assert.ok(gate.edge-extension.min.x>1100,'town must not touch the interstate');
 assert.ok(extension.max.x>gate.edge,'no grass before the playable transfer');
 const road=town.root.getObjectByName('sc9-rural-asphalt');
 for(const offset of [-2.5,2.5]){
   const points=sc9LanePoints(offset);
   for(let i=1;i<points.length;i++){
     const a=points[i-1],b=points[i];
     for(const t of [.01,.25,.5,.75,.99]){
       const x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
       const hit=new Raycaster(new Vector3(x,1,z),new Vector3(0,-1,0),0,2).intersectObject(road)[0];
       assert.ok(hit&&Math.abs(hit.point.y-.06)<1e-5,'paved lane through bend '+i);
     }
   }
 }
 assert.ok(CHESTER_SC9_POINTS.some(p=>p.z>100),'real bearing changes survived the gameplay scale');
 assert.ok(SC9_REAL_METRES>16000&&SC9_PLAY_SCALE===14);
 assert.equal(town.root.getObjectByName('chester-highway-exit-sign'),undefined);
 const preview=get(town,'i77-exit-65-north-gantry');
 assert.ok(preview.min.x>gate.edge+35,'the one visible gantry is at the interchange, not in the residential grid');
 get(corridor,'i77-exit-65-north-gantry');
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
