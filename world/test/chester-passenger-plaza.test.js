import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {buildChesterPassengerPlaza,CHESTER_PASSENGER_WALK as W,passengerWalkPoints} from '../src/world/game/chester-passenger-plaza.js';
import {GADSDEN_DEPOT as D} from '../src/world/game/chester-gadsden-depot.js';
import {RAIL_STOPS,mountRailPlatforms,nearRailDoors} from '../src/world/game/passenger-rail.js';
import {blockedByCapsule,buildSurfaceIndex,stepFoot} from '../src/world/game/foot-physics.js';
const options={settings:{mobile:true,detail:'low'},streetFrame:true};
const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
function walk(world,start,targets){
 let s={...start,vy:0,grounded:true};
 for(const target of targets){
  let steps=0;
  while(Math.hypot(s.x-target.x,s.z-target.z)>.075&&steps++<1800){
   const d=Math.hypot(target.x-s.x,target.z-s.z);
   s=stepFoot(s,{dirX:(target.x-s.x)/d,dirZ:(target.z-s.z)/d,speed:2.4},world);
   assert.equal(s.grounded,true,'continuous step-free Chester footpath');
  }
  assert.ok(steps<1800,JSON.stringify({target,s}));
 }
 return s;
}
test('Chester passenger plaza connects actual Springsteen sidewalk to original boarding approach in both coordinate frames',()=>{
 const p=buildChesterPassengerPlaza({offsetZ:-32,low:true}),way=passengerWalkPoints(-32);
 assert.equal(way[0].z,W.start.z-32);assert.equal(way[2].x,W.board.x);
 assert.equal(p.root.position.z,-32);assert.ok(p.root.getObjectByName('chester-passenger-paved-link'));
 assert.ok(p.root.getObjectByName('chester-passenger-wayfinding-0'));
 assert.ok(p.root.children.length<=9,'bounded additional draw objects');
 assert.ok(p.grounds.filter(g=>g.tag==='chester-passenger-walk').every(g=>g.minX===W.minX&&g.maxX===W.maxX));
 assert.ok(p.colliders.every(c=>!p.grounds.some(g=>g.tag==='chester-passenger-walk'&&overlap(c,g))),'wayfinding posts clear of walking area');
 assert.equal(RAIL_STOPS[0].x,-224);assert.equal(RAIL_STOPS[0].z,55,'existing Chester boarding and saved approach unchanged');
});
test('mounted Chester platform no longer overlaps Gadsden freight shed; old west approach remains and one track spur is retained',()=>{
 const info=buildConnectedChester(options),[stop]=mountRailPlatforms(info,'scene-neighborhood',{low:true});
 assert.equal(stop.pad.x,W.board.x);assert.equal(stop.pad.z,W.board.z);
 info.root.updateMatrixWorld(true);
 const platform=info.root.getObjectByName('passenger-platform-chester'),bounds=new Box3().setFromObject(platform);
 assert.ok(bounds.min.z>D.footprint.maxZ+.20,JSON.stringify({minZ:bounds.min.z,depot:D.footprint.maxZ}));
 const approaches=info.grounds.filter(g=>g.tag==='passenger-approach:chester');
 assert.equal(approaches.length,1,'removed erroneous north apron');
 assert.ok(approaches.every(g=>!overlap(g,D.footprint)));
 let freight=0,plaza=0,station=0;
 info.root.traverse(n=>{if(n.name==='walnut-street-railroad')freight++;if(n.name===W.id)plaza++;if(n.name==='passenger-platform-chester')station++;});
 assert.deepEqual({freight,plaza,station},{freight:1,plaza:1,station:1});
 const path=info.grounds.find(g=>g.tag==='chester-passenger-walk');
 assert.ok(info.grounds.some(g=>g.tag==='chester-springsteen-saluda-link'&&overlap(g,path)));
 assert.ok(overlap(path,approaches[0]));
 assert.ok(!info.colliders.some(c=>c.tag==='passenger-train:chester'&&overlap(c,path)));
});
test('real full Chester floor/capsule walks between existing Springsteen sidewalk and boarding pad and back',()=>{
 const info=buildConnectedChester(options),[stop]=mountRailPlatforms(info,'scene-neighborhood',{low:true});
 const [start,...marks]=passengerWalkPoints();
 assert.ok(!blockedByCapsule(info.colliders,start.x,start.z,start.y),'public start is reachable');
 const world={colliders:info.colliders,surfaces:buildSurfaceIndex(info.grounds)};
 const reached=walk(world,start,marks);
 assert.equal(nearRailDoors([stop],reached)?.id,'chester');
 assert.ok(Math.hypot(reached.x-stop.pad.x,reached.z-stop.pad.z)<.1);
 assert.equal(reached.grounded,true);
 const returned=walk(world,reached,[marks[0],start]);
 assert.ok(Math.hypot(returned.x-start.x,returned.z-start.z)<.1);
 assert.equal(returned.grounded,true);
});
test('same footpath and boarding position translate in the connected Family House frame',()=>{
 const info=buildConnectedChester({settings:{mobile:true,detail:'low'}});
 const dz=info.street.root.position.z;
 assert.ok(Number.isFinite(dz)&&dz!==0);
 const [stop]=mountRailPlatforms(info,'scene-family-home',{offsetZ:dz,low:true});
 const actualOffset=stop.z-RAIL_STOPS[0].z,points=passengerWalkPoints(actualOffset);
 const grounds=info.grounds.find(g=>g.tag==='chester-passenger-walk');
 assert.equal(grounds.minZ,W.minZ+actualOffset);assert.equal(stop.pad.z,points[2].z);
 const world={colliders:info.colliders,surfaces:buildSurfaceIndex(info.grounds)};
 const there=walk(world,points[0],points.slice(1));
 assert.equal(nearRailDoors([stop],there)?.id,'chester');
 assert.equal(nearRailDoors([stop],points[2])?.id,'chester');
});

test('original frontage detail is instanced and solid additions are separated from all original walk/rail bounds',()=>{
 for(const low of [true,false]){
   const p=buildChesterPassengerPlaza({low});
   assert.ok(p.frontage.batchCount<=10&&p.frontage.signCount===2);
   assert.ok(p.frontage.root.children.length<=12);
   assert.ok(p.frontage.root.getObjectByName('chester-platform-entry-fascia'));
   assert.ok(p.frontage.root.getObjectByName('chester-saluda-walk-wayfinding'));
   assert.ok(p.root.getObjectByName('chester-passenger-paved-link').material.map);
   assert.ok(p.colliders.filter(c=>c.tag.startsWith('chester-passenger-frontage-')).length>=10);
   assert.deepEqual(p.grounds.filter(g=>g.tag==='chester-passenger-walk'),[{minX:W.minX,maxX:W.maxX,minZ:W.minZ,maxZ:W.maxZ,top:W.top,y:W.top,tag:'chester-passenger-walk'}]);
   const waiting=p.grounds.find(g=>g.tag==='chester-passenger-frontage-waiting-apron');
   assert.equal(waiting.top,W.top);assert.ok(overlap(waiting,p.grounds.find(g=>g.tag==='chester-passenger-walk')),'new waiting apron connects to original walk without a step');
   assert.ok(p.grounds.some(g=>g.tag==='chester-passenger-frontage-graded-verge'));
   assert.ok(p.colliders.every(c=>!p.grounds.some(g=>g.tag==='chester-passenger-walk'&&overlap(c,g))));
   const info=buildConnectedChester({settings:{mobile:low,detail:low?'low':'high'},streetFrame:true});
   const original=info.colliders.slice();
   assert.ok(!original.some(c=>overlap(c,waiting)),'waiting apron clear of original solids');
   const [stop]=mountRailPlatforms(info,'scene-neighborhood',{low});
   const additions=info.colliders.filter(c=>c.tag?.startsWith('chester-passenger-frontage-'));
   assert.ok(additions.every(a=>!original.some(b=>overlap(a,b))),'new station solids outside existing scene collision footprints');
   const world={colliders:info.colliders,surfaces:buildSurfaceIndex(info.grounds)};
   const curb={x:-175.65,z:74.4,y:.07},[start,approach,pad]=passengerWalkPoints();
   const reached=walk(world,curb,[start,approach,pad]);
   assert.ok(Math.hypot(reached.x-stop.pad.x,reached.z-stop.pad.z)<.1);
   const returned=walk(world,reached,[approach,start,curb]);
   assert.ok(Math.hypot(returned.x-curb.x,returned.z-curb.z)<.1);
 }
});
