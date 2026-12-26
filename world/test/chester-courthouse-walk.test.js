import test from 'node:test';
import assert from 'node:assert/strict';
import { planChesterCourthouseWalk,buildChesterCourthouseWalkGeometry,mountChesterCourthouseWalk,CHESTER_COURTHOUSE_WALK_WIDTH } from '../src/world/game/chester-courthouse-walk.js';
import { planChesterDowntown } from '../src/world/geo/chester-downtown.js';
import { CHESTER_STREET_LINKS } from '../src/world/game/chester-connected-streets.js';
import { planChesterHudsonSaluda,mountChesterHudsonSaluda } from '../src/world/game/chester-hudson-saluda.js';
import { buildChesterChurchEastWalk,churchEastContour } from '../src/world/game/chester-church-east-walk.js';
import { mountChesterChurchGadsdenCrossings } from '../src/world/game/chester-church-gadsden-crossings.js';
import { buildChesterDowntownFinish,planChesterDowntownFinish } from '../src/world/game/chester-downtown-finish.js';

const roads=planChesterDowntown(),hudson=planChesterHudsonSaluda(roads),plan=planChesterCourthouseWalk({roads,hudson});
const all=[...roads,...CHESTER_STREET_LINKS.flatMap(r=>r.points.slice(1).map((to,i)=>({from:r.points[i],to,width:r.width,label:r.label})))];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const edge=(p,r)=>{const dx=r.to.x-r.from.x,dz=r.to.z-r.from.z,t=Math.max(0,Math.min(1,((p.x-r.from.x)*dx+(p.z-r.from.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-r.from.x-t*dx,p.z-r.from.z-t*dz)-r.width/2;};
const minRoad=p=>Math.min(...all.map(r=>edge(p,r)));
const sample=(a,b,step=.025)=>{const n=Math.ceil(dist(a,b)/step);return Array.from({length:n+1},(_,i)=>({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n}));};
const near=(p,x,z)=>assert.ok(dist(p,{x,z})<.002,JSON.stringify(p));
const projection=p=>({along:(p.x-hudson.apron.road.from.x)*hudson.apron.d.x+(p.z-hudson.apron.road.from.z)*hudson.apron.d.z,side:(p.x-hudson.apron.road.from.x)*hudson.apron.n.x+(p.z-hudson.apron.road.from.z)*hudson.apron.n.z});
const measure=path=>path.slice(1).reduce((n,p,i)=>n+dist(p,path[i]),0);
const triangles=(g,yMin=-Infinity,yMax=Infinity)=>{const p=g.getAttribute('position'),ind=g.index,n=ind?ind.count:p.count,rows=[];
 for(let i=0;i<n;i+=3){const ix=[i,i+1,i+2].map(k=>ind?ind.getX(k):k),ys=ix.map(k=>p.getY(k));
  if(Math.min(...ys)<yMin||Math.max(...ys)>yMax||Math.max(...ys)-Math.min(...ys)>1e-6)continue;
  rows.push(ix.map(k=>({x:p.getX(k),z:p.getZ(k)})));
 }return rows;};
const cross=(a,b,p)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
function contains(p,tri,strict=false){const a=tri.map((v,i)=>cross(v,tri[(i+1)%3],p));
 const e=strict?1e-5:-1e-5;return a.every(v=>v>=e)||a.every(v=>v<=-e);}
function buildBase(){
 const churchEastRoot=buildChesterChurchEastWalk().root,downtownRoot=buildChesterDowntownFinish({roads}).root;
 mountChesterChurchGadsdenCrossings({churchEastRoot,downtownRoot,southExtension:hudson.southExtension});
 mountChesterHudsonSaluda({churchEastRoot,downtownRoot,plan:hudson});
 const target=churchEastRoot.getObjectByName('chester-church-east-pavement'),brick=downtownRoot.getObjectByName('chester-downtown-brick-sidewalks'),ramps=downtownRoot.getObjectByName('chester-downtown-crosswalk-landings');
 return {churchEastRoot,downtownRoot,target,brick,ramps};
}
test('pin original clip and courthouse interaction positions; use both Hudson zebras in reverse and the original Main/Saluda zebra',()=>{
 assert.equal(CHESTER_COURTHOUSE_WALK_WIDTH,1.5);
 near(plan.clip,-132.75,-212.13);near(plan.end,-199.5,-175.9);
 near(plan.clipApproach,-133.305898,-212.735637);assert.ok(dist(plan.clipApproach,plan.clip)<1.35);
 assert.deepEqual(plan.route.slice(1,9),hudson.route.slice(1).reverse());
 const original=planChesterDowntownFinish({roads}).find(s=>s.key==='main-saluda').crossings.find(c=>c.road.label==='Main Street');
 assert.deepEqual(plan.main,original);
 near(plan.east,-159.065971,-189.165089);near(plan.west,-166.364356,-196.658098);
 assert.ok(Math.abs(measure([hudson.hudson.outer,plan.east])-17.82868)<.002);
 assert.ok(Math.abs(measure([plan.west,plan.turn,plan.end])-40.76511)<.002);
 assert.ok(Math.abs(measure([hudson.apron.post,plan.clipApproach])-2.92453)<.002);
 assert.ok(Math.abs(dist(plan.east,plan.west)-10.46)<.002);
});
test('all new full-width contours stay outside every original/authored roadway; clip remains public side only',()=>{
 for(const path of plan.paths){const contour=churchEastContour(path);
  for(let i=0;i<contour.length;i++)for(const p of sample(contour[i],contour[(i+1)%contour.length]))assert.ok(minRoad(p)>=-.0001,'paving overlaps road: '+JSON.stringify(p));
 }
 for(const path of [plan.paths[0],plan.paths[1].slice(0,2),plan.paths[2].slice(1)]){
  for(let i=1;i<path.length;i++)for(const p of sample(path[i-1],path[i]))assert.ok(minRoad(p)>=1.0999,'full 1.5m ribbon and verge');
 }
 for(const p of churchEastContour(plan.paths[0])){const q=projection(p);assert.ok(q.along>=24.7999&&q.along<=27.7247&&q.side>=4.7499&&q.side<=6.2501&&q.along>24&&q.side<9.55);}
 // Original Wally Park pavers remain untouched, 8 x 7.5m from authored venue.
 for(const p of churchEastContour(plan.paths[2]))assert.ok(p.x<=-200||p.x>=-192||p.z<=-184.75||p.z>=-177.25,'new paving overlaps Wally park');
});
test('reuse exact concrete, original brick and crossing ramps; remove only covered portions of the new polygons',()=>{
 const {target,brick,ramps}=buildBase();
 const covers=[{geometry:target.geometry,sameLevel:true},{geometry:brick.geometry},{geometry:ramps.geometry}];
 const g=buildChesterCourthouseWalkGeometry(plan,covers),raw=triangles(g,.01199,.01201);
 const prior=[...triangles(target.geometry,.01199,.01201),...triangles(brick.geometry,.01201),...triangles(ramps.geometry,.01201)];
 assert.ok(raw.length>0&&raw.length<120,'bounded additional triangles');
 for(const tri of raw){
  const mid={x:tri.reduce((n,p)=>n+p.x,0)/3,z:tri.reduce((n,p)=>n+p.z,0)/3};
  assert.ok(!prior.some(t=>contains(mid,t,true)),'new pavement duplicates existing top');
  assert.ok(tri.every(p=>minRoad(p)>=-.00012),'new pavement enters original asphalt');
 }
 // Sample the entire width of each new segment. Existing paving and the
 // new non-overlapping concrete collectively cover every intended point.
 for(const path of plan.paths)for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],len=dist(a,b),nx=-(b.z-a.z)/len,nz=(b.x-a.x)/len;
  for(const p of sample(a,b,.18).slice(2,-2))for(const side of [-.70,-.35,0,.35,.70]){
   const v={x:p.x+nx*side,z:p.z+nz*side};
   assert.ok([...raw,...prior].some(t=>contains(v,t)), 'gap in original/new strip '+JSON.stringify(v));
  }
 }
});
test('single existing mesh grows, old geometry attributes and original zebra/ramps/brick objects unchanged',()=>{
 const b=buildBase(),mesh=b.target,old=mesh.geometry;
 const attrs=Object.fromEntries(['position','normal','uv'].map(k=>[k,Array.from(old.getAttribute(k).array)]));
 const zebra=b.downtownRoot.getObjectByName('chester-downtown-zebra-crosswalks'),zGeom=zebra.geometry,brickGeom=b.brick.geometry,rampGeom=b.ramps.geometry;
 const mat=mesh.material,counts=[b.churchEastRoot.children.length,b.downtownRoot.children.length];
 mountChesterCourthouseWalk({...b,plan});
 assert.equal(mesh.material,mat);assert.deepEqual([b.churchEastRoot.children.length,b.downtownRoot.children.length],counts);
 assert.equal(zebra.geometry,zGeom);assert.equal(b.brick.geometry,brickGeom);assert.equal(b.ramps.geometry,rampGeom);
 for(const k of Object.keys(attrs))assert.deepEqual(Array.from(mesh.geometry.getAttribute(k).array).slice(0,attrs[k].length),attrs[k]);
 assert.ok(mesh.geometry.getAttribute('position').count>attrs.position.length/3&&mesh.geometry.boundingBox&&mesh.geometry.boundingSphere);
});
