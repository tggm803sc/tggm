import test from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import assert from 'node:assert/strict';
import { planLancasterRoadDressing, buildLancasterRoadDressing, SC9_DRESSING_GAPS,
 planI77RoadDressing,buildI77OverpassReflectors } from '../src/world/game/corridor-road-dressing.js';
import { SC9_ENTRY_X,SC9_EXIT_X,SC9_WIDTH,sc9LanePoints,sc9PointAt } from '../src/world/life/chester-sc9-route.js';
test('Lancaster rail flanges hug both shoulders, leaving authored storefront and end seams open',()=>{
 const {steel,lens}=planLancasterRoadDressing();
 assert.ok(steel.length>=30&&lens.length>30);
 for(const rail of steel){
   const spanX=Math.abs(Math.sin(rail.yaw)*rail.d/2),a=rail.x-spanX,b=rail.x+spanX;
   assert.ok(a>=SC9_ENTRY_X+16-.002&&b<=SC9_EXIT_X-35+.002);
   assert.ok(SC9_DRESSING_GAPS.every(([x,y])=>b<=x+.002||a>=y-.002));
   assert.ok(Math.abs(rail.z-sc9PointAt(rail.x).z)>SC9_WIDTH/2);
 }
});
test('Mobile Low is bounded, split into culled instanced batches and adds no lights/colliders',()=>{
 const m=buildLancasterRoadDressing({mobile:true}),full=buildLancasterRoadDressing();
 assert.ok(m.children.length<=18);
 assert.ok(m.userData.roadDressing.instances<full.userData.roadDressing.instances);
 assert.ok(m.children.every(x=>x.isInstancedMesh&&x.frustumCulled&&x.boundingSphere));
});
test('I-77 shoulder and median details never span turnout openings; bridge lenses stay on parapets',()=>{
 const markings=[[120,217],[266,408]].map(([a,b])=>({kind:'i77-north-edge-white',from:{x:-.2,z:a},to:{x:-.2,z:b}}));
 const plan=planI77RoadDressing({markings,length:900,medianSegments:[[140,842],[878,900]]});
 assert.ok(plan.steel.length&&plan.silver.length);
 assert.ok(plan.steel.every(p=>p.z<217||p.z>266));
 assert.ok(plan.silver.every(p=>p.x===16&&(p.z<842||p.z>878)));
 const g=buildI77OverpassReflectors({bridges:[360,640],west:-48,east:89,surface:6.675,mobile:true});
 assert.ok(g.userData.roadDressing.instances>10);
 assert.ok(g.children.every(m=>m.isInstancedMesh&&m.boundingSphere.center.y>7));
});

test('Chester bypass and Palmetto car-wash seams stay clear of visual rails',()=>{
 const shoulderOpenings=[[740.2,759.8],[816,842],[864.2,883.8]];
 const plan=planLancasterRoadDressing({mobile:true,shoulderOpenings});
 for(const row of [...plan.steel,...plan.dark,...plan.lens]){
  const spanX=Math.abs(Math.sin(row.yaw)*row.d/2);
  assert.ok(shoulderOpenings.every(([a,b])=>row.x+spanX<=a+.10||row.x-spanX>=b-.10));
 }
 assert.ok(plan.steel.some(row=>row.x>760&&row.x<816));
 assert.ok(plan.steel.some(row=>row.x>842&&row.x<864));
});


test('actual Chester approach sidewalk is rendered and clear of north guardrail geometry',()=>{
 const scene=buildNeighbourhood({settings:{mobile:true,detail:'low'},includeStackhouse:false});
 scene.root.updateMatrixWorld(true);
 const walk=scene.root.getObjectByName('chester-connected-sidewalks');
 const rail=scene.root.getObjectByName('sc9-shoulder-and-stud-dressing');
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,5);
 const lane=sc9LanePoints(-SC9_WIDTH/2-1.45);
 // The sidewalk finishes on a local branch before the apron; use that
 // author's terminal span, not the full SC-9 lane's next bend.
 const endX=750-7.6;
 const endZ=lane[6].z+(lane[7].z-lane[6].z)*(endX-lane[6].x)/(lane[7].x-lane[6].x);
 const walkline=[...lane.filter(p=>p.x<endX),{x:endX,z:endZ}];
 for(let x=215;x<739;x+=.75){
   const i=walkline.findIndex(p=>p.x>=x);
   const a=walkline[i-1],b=walkline[i],dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz);
   const z=a.z+dz*(x-a.x)/dx;
   for(const edge of [-.8,0,.8]){
     ray.ray.origin.set(x-dz/n*edge,3,z+dx/n*edge);
     assert.ok(ray.intersectObject(walk).length>0,'visible sidewalk '+x);
     assert.equal(ray.intersectObject(rail,true).length,0,'guardrail clips sidewalk '+x);
   }
 }
 for(let z=45;z<endZ-.8;z+=.75){
   for(const edge of [-.8,0,.8]){
     ray.ray.origin.set(endX+edge,3,z);
     assert.ok(ray.intersectObject(walk).length>0,'visible west apron footway '+z);
     assert.equal(ray.intersectObject(rail,true).length,0,'guardrail clips apron turn '+z);
   }
 }
});
