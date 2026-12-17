import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyLot, editLot, validateLot, compileLot, LOT_LIMIT, FINISHES } from '../src/world/builder/lot-construction.js';
import { createLotPreview } from '../src/world/builder/lot-preview.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';

const wall=(id='wall-a')=>({id,a:{x:1,z:1},b:{x:2,z:1},finish:'paint-ivory'});
function apply(lot,action){const r=editLot(lot,action);assert.ok(r.ok,r.reason);return r.lot;}
const base=()=>apply(apply(emptyLot(),{type:'floor',x:1,z:1,finish:'wood-oak'}),{type:'wall',wall:wall()});

test('floor and paint edits preserve geometry and source draft',()=>{
 const lot=base();
 const painted=apply(lot,{type:'paint',wallId:'wall-a',finish:'paint-charcoal'});
 const tiled=apply(painted,{type:'floor',x:1,z:1,finish:'tile-stone'});
 assert.equal(lot.walls[0].finish,'paint-ivory');
 assert.equal(tiled.floors.length,1);
 assert.equal(tiled.floors[0].finish,'tile-stone');
 assert.deepEqual(compileLot(lot).solids.map(({finish,...b})=>b),compileLot(tiled).solids.map(({finish,...b})=>b));
 assert.ok(validateLot(JSON.stringify(tiled)).ok);
});
test('door opening is physically clear and window remains solid',()=>{
 const lot=base();
 assert.ok(blockedByCapsule(compileLot(lot).colliders,1.5,1,0));
 const door=apply(lot,{type:'opening',opening:{id:'door-a',wallId:'wall-a',kind:'door'}});
 assert.equal(blockedByCapsule(compileLot(door).colliders,1.5,1,0),null);
 assert.ok(blockedByCapsule(compileLot(door).colliders,1.04,1,0));
 const window=apply(lot,{type:'opening',opening:{id:'window-a',wallId:'wall-a',kind:'window'}});
 assert.ok(blockedByCapsule(compileLot(window).colliders,1.5,1,0));
 assert.ok(compileLot(window).solids.some(b=>b.glass));
 const removed=apply(door,{type:'remove-wall',id:'wall-a'});
 assert.equal(removed.openings.length,0);
 assert.equal(removed.walls.length,0);
});
test('lot validator refuses duplicate edges, orphan openings, invalid materials and unknown fields',()=>{
 const lot=base();
 const invalid=[
  {...lot,width:LOT_LIMIT+1},
  {...lot,script:'code'},
  {...lot,walls:[...lot.walls,{...wall('wall-b'),a:{x:2,z:1},b:{x:1,z:1}}]},
  {...lot,openings:[{id:'door',wallId:'missing',kind:'door'}]},
  {...lot,openings:[{id:'door',wallId:'wall-a',kind:'door'},{id:'window',wallId:'wall-a',kind:'window'}]},
  {...lot,floors:[{x:1,z:1,finish:'paint-ivory'}]},
  {...lot,walls:[{...wall(),b:{x:2,z:2}}]},
 ];
 for(const draft of invalid)assert.equal(validateLot(draft).ok,false);
 assert.equal(editLot(lot,{type:'paint',wallId:'wall-a',finish:'unknown'}).ok,false);
 assert.equal(lot.walls[0].finish,'paint-ivory');
});
test('preview batches real geometry by finish and exposes the exact collision plan',()=>{
 let lot=base();
 for(let x=0;x<8;x++)for(let z=0;z<8;z++)lot=apply(lot,{type:'floor',x,z,finish:'wood-walnut'});
 lot=apply(lot,{type:'opening',opening:{id:'window-a',wallId:'wall-a',kind:'window'}});
 const preview=createLotPreview(lot);
 assert.ok(preview.ok);
 assert.deepEqual(preview.colliders,compileLot(lot).colliders);
 assert.ok(preview.group.children.every(m=>m.isInstancedMesh));
 assert.ok(preview.group.children.length<=FINISHES.length+1);
 assert.equal(preview.group.children.reduce((sum,m)=>sum+m.count,0),preview.solids.length+64);
 preview.dispose();
 assert.equal(preview.group.children.length,0);
});
