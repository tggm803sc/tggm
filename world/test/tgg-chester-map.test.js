import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChesterPackage,TGG_LOTS } from '../src/world/game/tgg-chester-map.js';
import { importGeoWorld } from '../src/world/game/geo-world.js';
const read = p => {const copy=JSON.parse(JSON.stringify(p));return importGeoWorld(copy.collection,copy);};
test('original map exports real roads and round-trips three building choices through the game importer',()=>{
 const p=buildChesterPackage(new Map([['northwest','shop'],['northeast','home'],['southeast','studio']]));
 const d=read(p);
 assert.equal(d.roads.length,2);
 assert.deepEqual(d.buildings.map(b=>b.height),[7,8,10]);
 assert.equal(d.rejected.length,0);
 assert.ok(d.provenance.source.includes('fictional'));
 for(const b of d.buildings)for(const [x,z] of b.rings[0])assert.ok(x>0&&x<256&&z>0&&z<256);
});
test('a place / replace / clear affects only its lot; unknown asset ids are ignored',()=>{
 const lots=new Map([['northwest','home'],['southwest','studio']]);
 assert.equal(TGG_LOTS.length,4);
 assert.deepEqual(read(buildChesterPackage(lots)).buildings.map(b=>b.id),['northwest','southwest']);
 lots.set('northwest','shop'); lots.set('southeast','constructor');
 assert.deepEqual(read(buildChesterPackage(lots)).buildings.map(b=>b.height),[7,10]);
 lots.delete('northwest');
 assert.deepEqual(read(buildChesterPackage(lots)).buildings.map(b=>b.id),['southwest']);
});
