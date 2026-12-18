import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {forestClear,hillBump,layeredForestSpots,pineWhorlVertices} from '../src/world/game/corridor-forest.js';
import {createCorridorForestStream} from '../src/world/geo/corridor-forest-stream.js';

test('SC-9 and I-77 trees preserve footprint clearance and seeded variation',()=>{
  const rectangle={minX:-78,maxX:-39,minZ:9,maxZ:70};
  const options={clearances:[rectangle]};
  const layout=layeredForestSpots(0,options);
  assert.deepEqual(layout,layeredForestSpots(0,options));
  assert.ok(layout.trees.some(s=>Math.abs(s.x)<75));
  assert.ok(layout.trees.some(s=>s.hardwood));
  assert.ok(layout.trees.some(s=>!s.hardwood));
  assert.ok(layout.trees.every(s=>forestClear(s.x,s.z,s.height*.33,s.height*.33,[rectangle])));
  assert.ok(layout.hills.every(s=>forestClear(s.x,s.z,s.xScale,s.zScale,[rectangle])));
  const rural=layeredForestSpots(-3,{axis:'x',start:-420,end:-220,center:x=>Math.cos(x/120)*21});
  assert.ok(rural.trees.length>0);
  assert.ok(rural.trees.every(s=>s.x<0 && Math.abs(s.z-Math.cos(s.x/120)*21)>=39));
  assert.equal(hillBump(1,0),0);
  assert.equal(hillBump(0,0),1);
  assert.ok(pineWhorlVertices().indices.length>200);
});

test('horizontal SC-9 forest keeps Mobile Low resident and instance budgets',()=>{
  const root=new Group();
  const scenery=createCorridorForestStream(root,{mobile:true,axis:'x',start:-420,end:740});
  for(const x of [-400,-20,700,-400]) {
    scenery.update({x,z:0});
    assert.ok(root.children.length<=4);
    assert.ok(root.children.every(group=>group.children.length<=5 && group.children.every(mesh=>mesh.isInstancedMesh)));
    const count=root.children.flatMap(group=>group.children).reduce((n,mesh)=>n+mesh.count,0);
    assert.ok(count>0 && count<785);
  }
  scenery.dispose();
  assert.equal(root.children.length,0);
});
