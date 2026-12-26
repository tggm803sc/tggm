import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { planChesterHudsonSaluda,buildChesterHudsonSaludaGeometry,mountChesterHudsonSaluda,HUDSON_MARK_WIDTH,HUDSON_SALUDA_WIDTH } from '../src/world/game/chester-hudson-saluda.js';
import { planChesterDowntown } from '../src/world/geo/chester-downtown.js';
import { CHESTER_STREET_LINKS,buildChesterConnectedStreets } from '../src/world/game/chester-connected-streets.js';
import { churchEastContour,buildChesterChurchEastWalk } from '../src/world/game/chester-church-east-walk.js';
import { mountChesterChurchGadsdenCrossings,planChesterChurchGadsdenCrossings } from '../src/world/game/chester-church-gadsden-crossings.js';
import { buildChesterDowntownFinish } from '../src/world/game/chester-downtown-finish.js';
import { CHESTER_CAREER_STAGES } from '../src/world/chester-career-route.js';
const plan=planChesterHudsonSaluda(),roads=planChesterDowntown();
const all=[...roads,...CHESTER_STREET_LINKS.flatMap(r=>r.points.slice(1).map((to,i)=>({from:r.points[i],to,width:r.width,label:r.label})))];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const edge=(p,r)=>{const dx=r.to.x-r.from.x,dz=r.to.z-r.from.z,t=Math.max(0,Math.min(1,((p.x-r.from.x)*dx+(p.z-r.from.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-r.from.x-t*dx,p.z-r.from.z-t*dz)-r.width/2;};
const minRoad=p=>Math.min(...all.map(r=>edge(p,r)));
const sample=(a,b,step=.025)=>{const n=Math.ceil(dist(a,b)/step);return Array.from({length:n+1},(_,i)=>({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n}));};
const projection=p=>({along:(p.x-plan.apron.road.from.x)*plan.apron.d.x+(p.z-plan.apron.road.from.z)*plan.apron.d.z,side:(p.x-plan.apron.road.from.x)*plan.apron.n.x+(p.z-plan.apron.road.from.z)*plan.apron.n.z});
const driveway=p=>{const q=projection(p);return q.along>21.30001&&q.along<23.99999&&q.side>4&&q.side<12.35;};
const yard=p=>{const q=projection(p);return q.along>=21.9&&q.along<=33.3&&q.side>=9.55&&q.side<=25.05;};
test('pin both original 6.3m Hudson arms, 8.5m traversals and unchanged notice',()=>{
 assert.equal(HUDSON_SALUDA_WIDTH,1.5);assert.equal(HUDSON_MARK_WIDTH,2.22);
 for(const c of [plan.hudson,plan.ret]){
  assert.equal(c.road.width,6.3);assert.ok(Math.abs(dist(c.outer,c.inner)-8.5)<1e-8);
  assert.ok(Math.abs(dist(c.outerEdge,c.innerEdge)-6.3)<1e-8);
  assert.ok(Math.abs(dist(c.center,{x:-157.45,z:-198.04})-22)<1e-8);
 }
 assert.deepEqual(plan.route[0],planChesterChurchGadsdenCrossings().route[3]);
 assert.ok(dist(plan.hudson.center,{x:-140.70948,z:-183.76572})<.001);
 assert.ok(dist(plan.ret.center,{x:-135.92922,z:-193.47318})<.001);
 assert.ok(dist(plan.route.at(-1),plan.notice)<1.20);
 assert.ok(dist(plan.notice,{x:-135.66,z:-209.62})<.001);
 const row=CHESTER_CAREER_STAGES.find(x=>x.id==='saluda-board');assert.ok(row);
 assert.ok(Math.abs(plan.route.slice(1).reduce((n,p,i)=>n+dist(p,plan.route[i]),0)-75.428034)<.003);
});
test('complete continuous paved contours only touch road at approved crossing edges',()=>{
 const paths=[[plan.gadsdenEdge,plan.gadsdenSouth,...plan.southExtension],...plan.paths];
 for(const path of paths){const contour=churchEastContour(path);
  for(let i=0;i<contour.length;i++)for(const p of sample(contour[i],contour[(i+1)%contour.length]))assert.ok(minRoad(p)>=-.0001,'pavement overlaps asphalt: '+JSON.stringify(p));
 }
 for(const [a,b] of [[plan.gadsdenSouth,plan.hudson.outer],[plan.hudson.inner,plan.ret.inner],[plan.ret.outer,plan.apron.pre],[plan.apron.pre,plan.apron.post]]){
  assert.ok(sample(a,b).every(p=>minRoad(p)>=1.0999),'full width plus verge, no occupied lane');
 }
 const h=plan.hold;
 for(let a=-1;a<=1.001;a+=.05)for(let b=-.75;b<=.751;b+=.05){
  const p={x:h.center.x+h.d.x*a+h.n.x*b,z:h.center.z+h.d.z*a+h.n.z*b};
  assert.ok(minRoad(p)>1.17,'separate 2x1.5m island hold outside both arms');
 }
});
test('revised roadside link clips both apron edges and stays outside residential yard',()=>{
 const [before,after]=plan.paths.slice(1);
 for(const path of [before,after]){
  const c=churchEastContour(path);for(let i=0;i<c.length;i++)for(const p of sample(c[i],c[(i+1)%c.length]))assert.ok(!driveway(p)&&!yard(p),'private pavement or yard overlap');
 }
 assert.ok(Math.abs(projection(plan.apron.start).along-21.3)<1e-8);
 assert.ok(Math.abs(projection(plan.apron.end).along-24)<1e-8);
 assert.ok(Math.abs(dist(plan.apron.start,plan.apron.end)-2.7)<1e-8);
 for(const p of sample(plan.apron.start,plan.apron.end)){
  const q=projection(p);assert.ok(q.side-0.75>=4.7499&&q.side+.75<=6.2501);
 }
 assert.ok(projection(plan.apron.post).along>=24.75);
});
test('each zebra sits above its selected asphalt, ramps only original curb lip',()=>{
 const {paint,pavement}=buildChesterHudsonSaludaGeometry(),pos=paint.getAttribute('position');
 let n=0;for(const c of [plan.hudson,plan.ret])for(let i=0;i<c.stripes.length*6;i++,n++){
  const p={x:pos.getX(n),z:pos.getZ(n)};
  assert.ok(Math.abs(pos.getY(n)-c.paintY)<1e-5);
  assert.ok(edge(p,c.road)<-.075);
  assert.ok(all.filter(r=>r.label!==c.road.label||dist(r.from,c.road.from)>.01||dist(r.to,c.road.to)>.01).every(r=>edge(p,r)>2.9),'paint enters unrelated road');
 }
 assert.equal(n,pos.count);
 const pp=pavement.getAttribute('position');let ramp=0;
 for(let i=0;i<pp.count;i++){const p={x:pp.getX(i),z:pp.getZ(i)},y=pp.getY(i);
  assert.ok(minRoad(p)>-.0001);if(y>.07){ramp++;assert.ok(Math.abs(y-.078)<1e-5||Math.abs(y-.103)<1e-5);}
  assert.ok(!driveway(p)&&!yard(p));
 }
 assert.equal(ramp,12);assert.ok((pos.count+pp.count)/3<100);
});
test('only two short return curb spans removed, asphalt/walk/traffic ground unchanged',()=>{
 const mat=new THREE.MeshStandardMaterial();
 const a=buildChesterConnectedStreets({roadMat:mat,roads}),b=buildChesterConnectedStreets({roadMat:mat,roads,hudsonReturnCut:plan.returnCut});
 assert.deepEqual(a.roads,b.roads);assert.deepEqual(a.grounds,b.grounds);assert.deepEqual(a.clearings,b.clearings);
 for(const id of ['chester-closed-loop-asphalt','chester-connected-sidewalks','chester-intersection-crossings-stop-bars']){
  const x=a.root.getObjectByName(id).geometry,y=b.root.getObjectByName(id).geometry;
  assert.deepEqual(Array.from(x.getAttribute('position').array),Array.from(y.getAttribute('position').array));assert.deepEqual(Array.from(x.index.array),Array.from(y.index.array));
 }
 const ray=new THREE.Raycaster(),surface=(root,p)=>{root.updateMatrixWorld(true);ray.set(new THREE.Vector3(p.x,1,p.z),new THREE.Vector3(0,-1,0));return ray.intersectObject(root.getObjectByName('chester-round-curb-ends'),false).length>0;};
 for(const side of [-1,1])for(const along of [-2,-1.2,-1,0,1,1.2,2]){
  const p={x:plan.ret.center.x+plan.ret.d.x*along+plan.ret.n.x*side*(plan.ret.half+.37),z:plan.ret.center.z+plan.ret.d.z*along+plan.ret.n.z*side*(plan.ret.half+.37)};
  assert.equal(surface(a.root,p),true,'original curb span present');assert.equal(surface(b.root,p),Math.abs(along)>1.11,'only bounded curb cut');
 }
});
test('existing concrete and zebra material batches retain zero extra draw meshes',()=>{
 const c=buildChesterChurchEastWalk(),d=buildChesterDowntownFinish();
 const count=root=>{let n=0;root.traverse(m=>{if(m.isMesh)n++;});return n;};
 const before=[count(c.root),count(d.root)];
 mountChesterChurchGadsdenCrossings({churchEastRoot:c.root,downtownRoot:d.root,southExtension:plan.southExtension});
 const targets=[c.root.getObjectByName('chester-church-east-pavement'),d.root.getObjectByName('chester-downtown-zebra-crosswalks')];
 const initial=targets.map(m=>Array.from(m.geometry.getAttribute('position').array));
 mountChesterHudsonSaluda({churchEastRoot:c.root,downtownRoot:d.root,plan});
 assert.deepEqual([count(c.root),count(d.root)],before);
 for(let i=0;i<targets.length;i++)assert.deepEqual(Array.from(targets[i].geometry.getAttribute('position').array).slice(0,initial[i].length),initial[i]);
});
