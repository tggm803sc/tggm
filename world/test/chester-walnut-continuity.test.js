import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Matrix4,Vector3} from 'three';
import {WALNUT_CROSSING as C,buildWalnutRailroad,walnutRailroadState} from '../src/world/game/chester-walnut-railroad.js';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';

const close=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,`${a} versus ${b}`);
const overlaps=(a,b)=>a.minX<b.maxX&&b.minX<a.maxX&&a.minZ<b.maxZ&&b.minZ<a.maxZ;
const instanceBounds=(mesh,index)=>{
  const matrix=new Matrix4();
  mesh.getMatrixAt(index,matrix);
  return new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5)).applyMatrix4(matrix);
};
for(const mobile of [false,true]){
 test(`all ${mobile?3:4} Walnut freight units remain continuously on track through two full directions`,()=>{
  const r=buildWalnutRailroad({mobile}), units=r.root.children.filter(c=>c.name==='walnut-freight-locomotive'||c.name.startsWith('walnut-freight-car-'));
  assert.equal(units.length,mobile?3:4);
  let last=r.snapshot(), crossings=[new Set(),new Set()];
  for(let i=0;i<=3200;i++){
   const q=i===0?r.snapshot():r.update(.05);
   assert.equal(q.carXs.length,units.length);
   for(const [j,unit] of units.entries()){
    assert.equal(unit.visible,true,'every actual mesh remains visible');
    close(unit.position.x,q.carXs[j]);close(unit.position.z,C.z);
    assert.ok(Math.abs(q.carXs[j]-last.carXs[j])<=.35,'no single-frame teleport at endpoints/phase wrap');
    assert.ok(q.carXs[j]-(j?4.6:5.1)>C.west);
    assert.ok(q.carXs[j]+(j?4.6:5.1)<C.east);
    if(j)close(q.carXs[j-1]-q.carXs[j],10.6);
    const inRoad=Math.abs(q.carXs[j]-C.x)<(j?4.6:5.1)+C.roadWidth/2;
    if(inRoad){
     assert.equal(q.stage,'freight');assert.equal(q.blocked,true);
     assert.ok(r.obstacleBoxes().some(b=>b.tag==='walnut-moving-freight'&&b.minX<q.carXs[j]&&b.maxX>q.carXs[j]));
     crossings[q.direction>0?0:1].add(j);
    }
   }
   if(q.stage!=='freight')assert.equal(r.obstacleBoxes().some(b=>b.tag==='walnut-moving-freight'),false);
   last=q;
  }
  assert.deepEqual(crossings.map(c=>c.size),[units.length,units.length]);
  r.root.updateMatrixWorld(true);
  for(const u of units){
   const bounds=new Box3().setFromObject(u);
   assert.ok(bounds.min.x>=C.west&&bounds.max.x<=C.east,'whole visible car fits the authored line');
  }
  const before=walnutRailroadState(2*C.period-1e-6,{mobile}),after=walnutRailroadState(2*C.period,{mobile});
  before.carXs.forEach((x,i)=>close(x,after.carXs[i]));
 });
}
test('the actual road surface carries both uninterrupted tracks through its authored crossing, with no new hard blocker',()=>{
 const info=buildConnectedChester({streetFrame:true,settings:{mobile:true,detail:'low'}});
 const actualRoad=info.grounds.find(g=>g.tag==='chester-continuous-street'&&g.minX<C.x&&g.maxX>C.x&&g.minZ<C.z&&g.maxZ>C.z);
 assert.ok(actualRoad,'the existing Saluda collector crosses the rail');
 const rails=info.root.getObjectByName('walnut-double-steel-rails'), grooves=info.root.getObjectByName('walnut-crossing-flangeways');
 assert.equal(rails.count,4);assert.equal(grooves.count,2);
 const heads=[instanceBounds(rails,1),instanceBounds(rails,3)];
 for(const h of heads){
  close(h.min.x,C.west);close(h.max.x,C.east);
  assert.ok(h.min.x<actualRoad.minX&&h.max.x>actualRoad.maxX&&h.max.y>actualRoad.top+.025);
 }
 close(heads[1].getCenter(new Vector3()).z-heads[0].getCenter(new Vector3()).z,C.gauge);
 const slab=instanceBounds(info.root.getObjectByName('walnut-recessed-crossing-panels'),0);
 assert.ok(slab.min.x<actualRoad.minX&&slab.max.x>actualRoad.maxX);
 assert.ok(slab.max.y>actualRoad.top);
 for(let i=0;i<grooves.count;i++){
  const g=instanceBounds(grooves,i);assert.ok(g.min.x<actualRoad.minX&&g.max.x>actualRoad.maxX);
 }
 const corridor={minX:C.west,maxX:C.east,minZ:C.z-1.2,maxZ:C.z+1.2};
 assert.deepEqual(info.colliders.filter(b=>overlaps(b,corridor)),[],'no building, crossing mast, or road blocker in exact track corridor');
});
test('a scene rebuild can resume the exact fractional runtime clock without replaying the train',()=>{
 const first=buildWalnutRailroad({mobile:true});first.update(117.325);
 const before=first.snapshot(), next=buildWalnutRailroad({mobile:true});
 next.update(before.elapsedSeconds);
 assert.deepEqual(next.snapshot(),before);
 next.update(.05);
 assert.ok(next.snapshot().carXs.every((x,i)=>x<=before.carXs[i]));
});
