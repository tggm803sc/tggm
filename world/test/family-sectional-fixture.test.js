import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {blockedByCapsule,moveCapsule} from '../src/world/game/foot-physics.js';
import {HOME_FURNITURE_SEATS,availableFurnitureSeat} from '../src/world/game/furniture-seating.js';
import {resolveIndoorSeatRoute} from '../src/world/game/indoor-npc-seating.js';
import {FAMILY_TV} from '../src/world/life/family-visits.js';
import {FAMILY_RADIO_SHELF} from '../src/world/game/world-radio-props.js';
import {FAMILY_SECTIONAL_OWNER,FAMILY_COFFEE_OWNER,SECTIONAL_LAYOUTS,validateFamilyFixtures,readFamilyFixtures,changeFamilyFixtures,applyFamilyFixtures,previewFamilyFixtureColliders,readFamilySectionalLayout,readFamilyCoffeeLayout,legacySectionalLayout,findFamilyMirror,closeFamilyFixturePreview} from '../src/world/life/family-fixtures.js';
import {createCareerSave,writeSave,loadSave} from '../src/world/save.js';
const options={settings:{mobile:true,dynamicLights:0,detail:'low'},includeThresholdView:false};
const plan=(sectional,coffeeTable='west',mirror='original')=>({version:3,mirror,coffeeTable,sectional});
const couch=row=>['sofa','sofa-chaise-back','sofa-chaise'].includes(row.tag);
const seats=h=>h.furnitureSeats.filter(s=>['home-sofa-left','home-sofa-right'].includes(s.id));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);
const feet=(x,z)=>({x,y:.03,z});
function cross(h,points){for(let i=1;i<points.length;i++){
 const a=points[i-1],b=points[i];for(const [from,to] of [[a,b],[b,a]]){
 const m=moveCapsule(feet(...from),to[0]-from[0],to[1]-from[1],h.colliders);
 assert.equal(m.blocked,false,JSON.stringify({from,to,m}));near(m.x,to[0]);near(m.z,to[1]);}
}}

test('v1/v2 keep exact persisted shapes; strict v3 round trip changes only career-owned design',()=>{
 const {save}=createCareerSave({profile:{id:'sectional-fixture-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});const before=structuredClone(save);
 const v1={version:1,mirror:'higher'},v2={version:2,mirror:'lower',coffeeTable:'south'},v3=plan('wall','south','higher');
 for(const valid of [v1,v2,v3]){
  const changed=changeFamilyFixtures(save,valid);assert.ok(changed.ok);assert.deepEqual(readFamilyFixtures(changed.save),valid);assert.deepEqual(changed.save.profile,before.profile);assert.deepEqual(changed.save.world.entry,before.world.entry);
  const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};assert.ok(writeSave(changed.save,storage).ok);assert.deepEqual(readFamilyFixtures(loadSave(changed.save.slot,storage).save),valid);
 }
 assert.deepEqual(save,before);
 for(const bad of [{version:3,mirror:'original',coffeeTable:'west'},plan('arbitrary'),plan('constructor'),{...plan('wall'),z:-9},{version:2,mirror:'higher',coffeeTable:'west',sectional:'wall'}]){
  assert.equal(validateFamilyFixtures(bad).ok,false);assert.equal(changeFamilyFixtures(save,bad).ok,false);
 }
});

test('21 actual sectional parts all move 0.43m, original materials, UVs, geometry and other vertex spans remain unchanged',()=>{
 const h=buildFamilyHome(options),baseColliders=structuredClone(h.colliders),baseSeats=structuredClone(seats(h)),baseAnchors=structuredClone(h.homeAnchors);
 const surfaces=[];let meshCount=0,triangles=0,parts=0;
 h.root.traverse(n=>{if(!n.isMesh)return;meshCount++;const p=n.geometry.getAttribute('position');triangles+=(n.geometry.index?.count??p.count)/3;
  const ranges=(n.userData.fixtureRanges||[]).filter(r=>r.owner===FAMILY_SECTIONAL_OWNER),direct=n.userData.fixtureOwner===FAMILY_SECTIONAL_OWNER;
  parts+=ranges.length+(direct?1:0);
  if(ranges.length||direct||(n.userData.fixtureRanges||[]).some(r=>r.owner===FAMILY_COFFEE_OWNER)||n.userData.fixtureOwner===FAMILY_COFFEE_OWNER)surfaces.push({n,p,original:p.array.slice(),ranges,direct,uv:n.geometry.getAttribute('uv')?.array.slice(),material:n.material,pos:n.position.clone()});
 });
 assert.equal(parts,21);assert.equal(meshCount,186);assert.equal(triangles,66482);assert.deepEqual([h.batching.before,h.batching.after,h.batching.batches,h.batching.geometryBytes],[1111,185,66,1117584]);
 assert.equal(h.furnishingDetails.rows.length,15);assert.deepEqual(h.furnishingDetails.skipped,[]);
 for(const choice of ['wall']){
  const applied=applyFamilyFixtures(h.root,plan(choice),h);assert.ok(applied.ok,applied.reason);const dz=SECTIONAL_LAYOUTS[choice].dz;
  assert.equal(readFamilySectionalLayout(h.root),choice);assert.equal(readFamilyCoffeeLayout(h.root),'west');
  for(const row of h.colliders.filter(couch)){const old=baseColliders.find(c=>c.tag===row.tag);near(row.minZ,old.minZ+dz);near(row.maxZ,old.maxZ+dz);near(row.minX,old.minX);near(row.maxX,old.maxX);}
  for(const seat of seats(h)){const old=baseSeats.find(s=>s.id===seat.id);near(seat.z,old.z+dz);near(seat.approachZ,old.approachZ+dz);near(seat.x,old.x);near(seat.approachX,old.approachX);assert.equal(availableFurnitureSeat(h.furnitureSeats,feet(seat.approachX,seat.approachZ),h.colliders)?.id,seat.id);}
  for(const {n,p,original,ranges,direct,uv,material,pos} of surfaces){
   assert.equal(n.material,material);if(uv)assert.deepEqual(n.geometry.getAttribute('uv').array,uv);
   near(n.position.z,pos.z+(direct?dz:0));near(n.position.x,pos.x);near(n.position.y,pos.y);
   for(let i=0;i<p.count;i++){
    const owned=ranges.some(r=>i>=r.start&&i<r.start+r.count);
    assert.equal(p.getX(i),original[i*3]);assert.equal(p.getY(i),original[i*3+1]);
    if(owned)near(p.getZ(i),original[i*3+2]+dz);else assert.equal(p.getZ(i),original[i*3+2]);
   }
  }
  assert.deepEqual(h.colliders.filter(c=>!couch(c)),baseColliders.filter(c=>!couch(c)));assert.deepEqual(h.homeAnchors,baseAnchors);assert.deepEqual(HOME_FURNITURE_SEATS,baseSeats);
 }
 const current=structuredClone(h.colliders);
 for(const table of ['west','south']){
  const rejected=applyFamilyFixtures(h.root,plan('original',table),h);
  assert.equal(rejected.ok,false,'old sectional placement must not block the expanded wing');
  assert.deepEqual(h.colliders,current);
 }
 assert.equal(findFamilyMirror(h.root).glass.position.y,1.6);
});

test('wall couch works with both allowed tables, both original seat prompts/NPC routes and lobby return remain clear',()=>{
 const h=buildFamilyHome(options);
 for(const coffee of ['west','south']){
  const result=applyFamilyFixtures(h.root,plan('wall',coffee),h);assert.ok(result.ok,result.reason);
  const sofa=h.colliders.find(c=>c.tag==='sofa');near(sofa.minZ,3.72);near(sofa.maxZ,4.62);
  const northWall=h.colliders.find(c=>c.tag==='wall'&&c.minX<=-7.4&&c.maxX>=-4.6&&c.maxZ===3.65);assert.ok(northWall);near(sofa.minZ-northWall.maxZ,.07);
  for(const s of seats(h)){near(s.z,4.29);near(s.approachZ,5.17);assert.equal(availableFurnitureSeat(h.furnitureSeats,feet(s.approachX,s.approachZ),h.colliders)?.id,s.id);
   assert.ok(resolveIndoorSeatRoute(h.npcs.find(n=>n.id==='ray-stackhouse').position,{x:s.approachX,z:s.approachZ},h.rooms.filter(r=>r.id==='living'),h.colliders));}
  for(const z of [5.12,5.17,5.22,5.6])cross(h,[[-4.86,z],[-7.14,z]]);
  cross(h,[[-1.6,2.35],[-1.6,4.2],[-3.9,4.4],[-3.9,5.17],[-4.86,5.17],[-7.14,5.17],[-4.86,5.17],[-4.58,6.1],[-4.4,5.55],[-3.9,5.6],[-3.9,4.4],[-1.6,4.2],[-1.6,2.35]]);
  assert.equal(blockedByCapsule(h.colliders,FAMILY_TV.x,FAMILY_TV.z,.03),null);
  assert.ok(Math.hypot(-4.4-FAMILY_RADIO_SHELF.x,5.55-FAMILY_RADIO_SHELF.z)<1.35);assert.equal(availableFurnitureSeat(h.furnitureSeats,feet(-4.4,5.55),h.colliders),null,'radio is outside sofa prompt radius');
  assert.equal(blockedByCapsule(h.colliders,-4.4,5.55,.03),null);
 }
});

test('unsafe proposed couch refuses atomically; discard restores saved wall/coffee/mirror and expanded route guard rejects old placement',()=>{
 const h=buildFamilyHome(options),legacy={version:2,mirror:'higher',coffeeTable:'west'};
 const baseline=structuredClone({boxes:h.colliders,seats:seats(h),mug:h.furnishingDetails.rows.find(x=>x.id==='family-living-mug').bounds});
 const proposed=previewFamilyFixtureColliders(h.root,plan('wall','south','lower'),h);assert.ok(proposed.ok,proposed.reason);
 near(proposed.colliders.find(c=>c.tag==='sofa').minZ,3.72);near(proposed.colliders.find(c=>c.tag==='coffee-table').maxZ,6.98);
 assert.deepEqual(h.colliders,baseline.boxes);assert.deepEqual(seats(h),baseline.seats);
 assert.equal(readFamilySectionalLayout(h.root),'original');assert.equal(readFamilyCoffeeLayout(h.root),'west');assert.equal(findFamilyMirror(h.root).glass.position.y,1.6);
 const bad=[{player:feet(-6,3.85)},{npcPositions:[feet(-6.8,4.03)]},{occupiedSeatIds:['home-sofa-left']},{additionalColliders:[{minX:-6.2,maxX:-5.8,minZ:3.74,maxZ:3.9,tag:'placed-qa'}]},{additionalColliders:[{minX:-6.3,maxX:-5.7,minZ:5.02,maxZ:5.3,tag:'route-blocker-qa'}]}];
 for(const opts of bad){const result=applyFamilyFixtures(h.root,plan('wall','south','lower'),h,opts);assert.equal(result.ok,false,result.reason);assert.equal(readFamilySectionalLayout(h.root),'original');assert.equal(readFamilyCoffeeLayout(h.root),'west');assert.equal(findFamilyMirror(h.root).glass.position.y,1.6);assert.deepEqual({boxes:h.colliders,seats:seats(h),mug:h.furnishingDetails.rows.find(x=>x.id==='family-living-mug').bounds},baseline);}
 const saved=applyFamilyFixtures(h.root,legacy,h);assert.ok(saved.ok,saved.reason);assert.deepEqual(saved.plan,legacy,'legacy version shape stays persisted unchanged');
 assert.equal(legacySectionalLayout(h),'wall');assert.equal(readFamilySectionalLayout(h.root),'wall');
 const committed=structuredClone({boxes:h.colliders,seats:seats(h),mug:h.furnishingDetails.rows.find(x=>x.id==='family-living-mug').bounds});
 assert.ok(applyFamilyFixtures(h.root,plan('wall','south','lower'),h).ok);
 closeFamilyFixturePreview({restore:()=>applyFamilyFixtures(h.root,legacy,h)},()=>{assert.equal(readFamilySectionalLayout(h.root),'wall');assert.equal(readFamilyCoffeeLayout(h.root),'west');assert.equal(findFamilyMirror(h.root).glass.position.y,1.75);});
 assert.deepEqual({boxes:h.colliders,seats:seats(h),mug:h.furnishingDetails.rows.find(x=>x.id==='family-living-mug').bounds},committed);
 assert.equal(applyFamilyFixtures(h.root,plan('original','west'),h).ok,false,'cannot block required expanded-room route');assert.equal(readFamilySectionalLayout(h.root),'wall');
});

test('same sofa move shifts connected home and street-frame seats/colliders exactly once',()=>{
 for(const streetFrame of [false,true]){
  const scene=buildConnectedChester({streetFrame,settings:options.settings}),offset=scene.familyPlotOffsetZ,root=scene.home.root;
  assert.ok(applyFamilyFixtures(root,plan('wall','south'),scene).ok);
  const c=scene.colliders.find(c=>c.tag==='sofa');near(c.minZ,3.72+offset);near(root.getObjectByName('sofa-base').position.z,4.17);
  for(const s of seats(scene)){near(s.z,4.29+offset);near(s.approachZ,5.17+offset);assert.ok(seats(scene.home).includes(s));}
  assert.ok(applyFamilyFixtures(root,{version:2,mirror:'higher',coffeeTable:'south'},scene).ok);
  near(c.minZ,3.72+offset);assert.equal(readFamilySectionalLayout(root),'wall');assert.equal(readFamilyCoffeeLayout(root),'south');
 }
});
