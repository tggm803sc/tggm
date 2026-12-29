import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFamilyHome,HOME_ANCHORS} from '../src/world/game/family-home.js';
import {FOOT,blockedByCapsule,moveCapsule} from '../src/world/game/foot-physics.js';
import {HOME_FURNITURE_SEATS,availableFurnitureSeat} from '../src/world/game/furniture-seating.js';
import {FAMILY_TV} from '../src/world/life/family-visits.js';
import {FAMILY_RADIO_SHELF} from '../src/world/game/world-radio-props.js';
const options={settings:{mobile:true,dynamicLights:0,detail:'low'},includeThresholdView:false};
const oldTable={minX:-6.6,maxX:-5.4,minZ:5.3,maxZ:5.9,tag:'coffee-table'};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const feet=(x,z)=>({x,y:.03,z});
function crossing(colliders,from,to){const moved=moveCapsule(from,to.x-from.x,to.z-from.z,colliders);assert.equal(moved.blocked,false,JSON.stringify({from,to,moved}));near(moved.x,to.x);near(moved.z,to.z);return feet(moved.x,moved.z);}

test('reproduce the old table trap; unchanged full-radius walking capsule now crosses three neighboring lanes both ways',()=>{
 const h=buildFamilyHome(options);const old=h.colliders.map(c=>c.tag==='coffee-table'?oldTable:c);
 const sofa=old.find(c=>c.tag==='sofa'),tv=old.find(c=>c.tag==='tv-unit');
 assert.ok(oldTable.minZ-sofa.maxZ<2*FOOT.radius&&tv.minZ-oldTable.maxZ<2*FOOT.radius);
 for(const z of [5.52,5.60,5.68])for(const [a,b] of [[-4.86,-7.14],[-7.14,-4.86]]){
  assert.equal(blockedByCapsule(old,a,z,.03),null,'original end is individually clear');
  const prior=moveCapsule(feet(a,z),b-a,0,old);assert.equal(prior.blocked,true,'old coffee table obstructs normal crossing');
  assert.ok(Math.abs(prior.x-b)>1.8);
  crossing(h.colliders,feet(a,z),feet(b,z));
 }
});

test('table asset keeps exact dimensions/collision, Atlas follows its top, sofa and surrounding fixtures remain independently usable',()=>{
 const h=buildFamilyHome(options),table=h.colliders.find(c=>c.tag==='coffee-table'),top=h.root.getObjectByName('coffee-table-top').userData.mergedBounds;
 near(table.maxX-table.minX,1.2);near(table.maxZ-table.minZ,.6);
 for(const key of ['minX','maxX','minZ','maxZ'])near(top[key],table[key]);
 const x=(table.minX+table.maxX)/2,z=(table.minZ+table.maxZ)/2;
 near(x,-8.15);near(z,6.40);assert.equal(blockedByCapsule(h.colliders,x,z,.03)?.tag,'coffee-table','table remains physically solid');
 assert.ok(h.colliders.filter(c=>c!==table).every(c=>table.maxX<=c.minX||table.minX>=c.maxX||table.maxZ<=c.minZ||table.minZ>=c.maxZ),'table does not overlap other fixtures');
 for(const npc of h.npcs)assert.ok(Math.hypot(npc.position.x-x,npc.position.z-z)>2*FOOT.radius);
 const anchor=HOME_ANCHORS.find(a=>a.id==='atlas'),fixture=h.seatedFixtures.find(f=>f.id==='family-coffee-table');
 assert.deepEqual([anchor.x,anchor.z,fixture.x,fixture.z],[x,z,x,z]);assert.equal(anchor.radius,1.7);
 const reading=feet(-6.78,5.95);assert.ok(Math.hypot(reading.x-x,reading.z-z)<anchor.radius);assert.equal(blockedByCapsule(h.colliders,reading.x,reading.z,reading.y),null);
 for(const seat of HOME_FURNITURE_SEATS){const player=feet(seat.approachX,seat.approachZ);assert.equal(availableFurnitureSeat(h.furnitureSeats,player,h.colliders)?.id,seat.id);}
 assert.equal(blockedByCapsule(h.colliders,FAMILY_TV.x,FAMILY_TV.z,.03),null);
 const radio=feet(-4.56,5.55);assert.ok(Math.hypot(radio.x-FAMILY_RADIO_SHELF.x,radio.z-FAMILY_RADIO_SHELF.z)<1.35);assert.equal(blockedByCapsule(h.colliders,radio.x,radio.z,.03),null);
 assert.deepEqual([h.batching.before,h.batching.after,h.batching.batches,h.batching.geometryBytes],[1094,185,66,1111680]);
 let meshes=0,triangles=0;h.root.traverse(n=>{if(n.isMesh){meshes++;triangles+=(n.geometry.index?.count??n.geometry.attributes.position.count)/3;}});
 assert.equal(meshes,186);assert.ok(triangles<=66500,`No additional mobile geometry budget: ${triangles}`);
});

test('normal capsule route from the living opening reaches the west sofa, Atlas, both seating spots, TV, radio and returns without crossing furniture',()=>{
 const h=buildFamilyHome(options);let p=feet(-1.6,4.2);
 for(const [x,z] of [[-3.9,4.4],[-3.9,5.6],[-4.86,5.6],[-7.14,5.6],[-6.78,5.95],[-7.14,5.6],[-4.86,5.6],[-4.58,6.1],[-4.56,5.55],[-3.9,5.6],[-3.9,4.4],[-1.6,4.2]])p=crossing(h.colliders,p,feet(x,z));
});
