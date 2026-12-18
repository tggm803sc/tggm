import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { planChesterDowntown } from '../src/world/geo/chester-downtown.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildChesterArchitectureDowntown } from '../src/world/game/chester-architecture-downtown.js';
import { infillOverlapsRoad } from '../src/world/geo/chester-downtown-infill.js';

const roads=planChesterDowntown();
const old=buildNeighbourhood({settings:{mobile:true}});
const legacy=old.colliders.filter(row=>!/^chester-historic-(?:shop-shell|parked-car|vintage-lamp)$/.test(row.tag));
const inside=(p,b,pad=0)=>p.x>=b.minX-pad&&p.x<=b.maxX+pad&&p.z>=b.minZ-pad&&p.z<=b.maxZ+pad;
const create=(mobile=true)=>buildChesterArchitectureDowntown({roads,colliders:legacy,mobile});

test('Historic two-story brick and limestone shops fill Main and Gadsden without overlapping the road',()=>{
  const {plan,root}=create();
  assert.ok(plan.rows.length>=7);
  assert.ok(plan.rows.some(r=>r.kind==='limestone'));
  assert.ok(plan.rows.some(r=>r.kind==='brick'));
  assert.ok(plan.rows.some(r=>r.street==='Main Street'));
  assert.ok(plan.rows.some(r=>r.street==='Gadsden Street'));
  for(const row of plan.rows){
    assert.ok(row.height>=6);
    assert.ok(!roads.some(road=>infillOverlapsRoad(row.envelope,road)),row.street);
  }
  const groups=root.children.filter(n=>n.isInstancedMesh);
  assert.ok(groups.length<=5);
  assert.ok(groups.some(n=>n.name.includes('glass')));
  assert.ok(groups.some(n=>n.name.includes('paving')));
  assert.ok(plan.parked.length>0&&plan.parked.length<=5);
  assert.ok(plan.lamps.length>0&&plan.lamps.length<=12);
});

test('The signed Studio Annex walk-up sits outside the shell, facing a real storefront',()=>{
  const {root,plan,studioDoor,colliders}=create();
  assert.equal(root.getObjectByName('chester-studio-808-annex-sign').userData.tggSignText,'STUDIO 808 • CHESTER ANNEX');
  assert.ok(studioDoor.radius>1);
  assert.ok(![...legacy,...colliders].some(b=>inside(studioDoor,b,.3)));
  assert.ok(plan.walks.some(b=>inside(studioDoor,b.bounds)));
  const direction=new Vector3(Math.sin(studioDoor.heading),0,Math.cos(studioDoor.heading));
  const towards=new Vector3(plan.studio.x-studioDoor.x,0,plan.studio.z-studioDoor.z).normalize();
  assert.ok(direction.dot(towards)>.999);
});

test('A protected business lot prevents replacement or overlap',()=>{
  const {plan}=create();
  const reserve=plan.rows[0].envelope;
  const repeated=buildChesterArchitectureDowntown({roads,colliders:legacy,keepClear:[reserve],mobile:true});
  assert.ok(!repeated.plan.rows.some(r=>r.envelope.minX<reserve.maxX&&r.envelope.maxX>reserve.minX&&
    r.envelope.minZ<reserve.maxZ&&r.envelope.maxZ>reserve.minZ));
});
