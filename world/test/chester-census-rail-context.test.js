import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildCensusRailBackdrop,planCensusRailBackdrop,railSegmentProtected,validateCensusRailBackdrop,loadCensusRailBackdrop} from '../src/world/geo/chester-census-rail-backdrop.js';
import {buildRealPlace} from '../src/world/geo/district.js';
import {projectChesterDowntown} from '../src/world/geo/chester-downtown.js';
import {WALNUT_CROSSING} from '../src/world/game/chester-walnut-railroad.js';
const json=name=>JSON.parse(readFileSync(new URL('../public/geo/'+name,import.meta.url)));
const rail=json('chester-rail-census-2026.json'), chester=json('chester.json');
const transform={x:0,z:-70};
const gap=(p,a,b)=>{
 const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));
 return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);
};
test('mapped backdrop and authored downtown/rail are explicitly separate frames',()=>{
 const all=planCensusRailBackdrop(rail,{transform,radius:1000});
 assert.equal(all.sourceFeatureCount,5);
 assert.equal(all.sourceLength,5225);
 const mappedAnchor={x:179.5,z:151.5},gameAnchor=projectChesterDowntown([179.5,221.5]);
 assert.ok(Math.abs(Math.hypot(mappedAnchor.x-gameAnchor.x,mappedAnchor.z-gameAnchor.z)-400)<.1);
 assert.ok(Math.min(...all.segments.map(s=>gap(WALNUT_CROSSING,s.from,s.to)))>520);
 assert.deepEqual({x:WALNUT_CROSSING.x,z:WALNUT_CROSSING.z},{x:-170,z:33});
});
test('rail geometry uses capped subsegments, omits protected crossing/footprint/road boxes and follows terrain',()=>{
 const initial=planCensusRailBackdrop(rail,{transform});
 assert.ok(initial.segments.length>40);
 const first=initial.segments[0],blocked={minX:first.from.x-6,maxX:first.from.x+6,minZ:first.from.z-6,maxZ:first.from.z+6};
 const zones=[blocked,{minX:WALNUT_CROSSING.west-4,maxX:WALNUT_CROSSING.east+4,minZ:WALNUT_CROSSING.z-8,maxZ:WALNUT_CROSSING.z+8}];
 const built=buildCensusRailBackdrop(rail,{transform,protectedZones:zones,heightAt:(x,z)=>x*.001+z*.002+5});
 assert.ok(built.plan.segments.length<initial.segments.length);
 assert.ok(built.plan.segments.every(s=>!railSegmentProtected(s.from,s.to,zones)&&Math.hypot(s.to.x-s.from.x,s.to.z-s.from.z)<=6.001));
 assert.equal(built.stats.draws,2);assert.ok(built.stats.triangles>0);
 assert.deepEqual([built.colliders,built.grounds,built.roads],[[],[],[]]);
 assert.match(built.group.userData.provenance.role,/visual-only/);
 for(const mesh of built.group.children){
  const p=mesh.geometry.attributes.position;
  for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getY(i)-(p.getX(i)*.001+p.getZ(i)*.002+5)-(mesh.name.includes('ballast')?.10:.18))<.00001);
 }
 built.dispose();assert.equal(built.group.children.length,0);
});
test('real place adds only visual rail draw/triangle stats without adding collision, grounds or road authority',async()=>{
 const baseline=await buildRealPlace('chester',{dataset:chester,transform,quality:'low',layers:{buildings:false,water:false,streets:false}});
 const changed=await buildRealPlace('chester',{dataset:chester,railDataset:rail,transform,quality:'low',layers:{buildings:false,water:false,streets:false,censusRail:true}});
 const stats=changed.parts.find(p=>p.name==='census-rail-context').stats;
 assert.equal(stats.visualOnly,true);assert.equal(stats.draws,2);assert.ok(stats.segments>40);
 assert.deepEqual(changed.colliders,baseline.colliders);assert.deepEqual(changed.grounds,baseline.grounds);
 assert.equal(changed.stats.draws-baseline.stats.draws,2);assert.equal(changed.stats.triangles-baseline.stats.triangles,stats.triangles);
 assert.equal(changed.root.getObjectByName('chester-census-rail-context').children.length,2);
 baseline.dispose();changed.dispose();
});
test('invalid source fails closed without blocking existing geographic terrain',async()=>{
 const bad=structuredClone(rail);bad.features[0].points[0][0]=-80;
 assert.throws(()=>validateCensusRailBackdrop(bad));
 const place=await buildRealPlace('chester',{dataset:chester,railDataset:bad,transform,quality:'low',layers:{buildings:false,water:false,streets:false,censusRail:true}});
 assert.ok(place.terrain);assert.equal(place.parts.find(p=>p.name==='census-rail-context').stats.unavailable,true);
 assert.equal(place.root.getObjectByName('chester-census-rail-context'),undefined);place.dispose();
 let requested=null;
 await loadCensusRailBackdrop({fetchImpl:async url=>{requested=url;return {ok:true,json:async()=>rail};}});
 assert.equal(requested,'geo/chester-rail-census-2026.json');
});
