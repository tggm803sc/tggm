import test from 'node:test';
import assert from 'node:assert/strict';
import {FURNITURE_CATALOG,furnitureSwatches,furnitureSeatModel} from '../src/world/life/furniture-room.js';
import {catalogMetadata,catalogRecord,CATALOG_PRIMARY_GROUPS,CATALOG_TIERS,CURATED_CATALOG_SKUS,previewCondition,inventoryRows,exportCatalogSheet,importCatalogSheet} from '../src/world/life/tgg-build-buy-meta.js';
import {createCatalogSearch} from '../src/world/life/tgg-catalog-search.js';
const byId=new Map(FURNITURE_CATALOG.map(item=>[item.id,item]));
const makeRecord=id=>{const item=byId.get(id);return item?catalogRecord(item,{slots:furnitureSeatModel(item)||[],swatches:furnitureSwatches(item.id)}):null;};
test('existing catalog is the authority, all group and tier labels represented',()=>{
 assert.ok(FURNITURE_CATALOG.length>=5000);
 const groups=new Set(),tiers=new Set();
 for(const item of FURNITURE_CATALOG){
  const m=catalogMetadata(item);groups.add(m.primaryGroup.id);tiers.add(m.tier.id);
  assert.equal(m.price,item.price);assert.equal(m.resale,Math.floor(item.price*.5));
  assert.equal(m.footprint.width,item.w);assert.equal(m.footprint.depth,item.d);
  assert.ok(m.rooms.length&&m.functions.length&&Object.isFrozen(m));
 }
 assert.deepEqual([...groups].sort(),CATALOG_PRIMARY_GROUPS.map(x=>x.id).sort());
 assert.deepEqual([...tiers].sort(),CATALOG_TIERS.map(x=>x.id).sort());
});
test('curated packs refer to nine real items not duplicate placeholders',()=>{
 assert.equal(new Set(CURATED_CATALOG_SKUS.map(x=>x.id)).size,9);
 for(const row of CURATED_CATALOG_SKUS){
  assert.ok(byId.has(row.id),row.id);
  assert.ok(catalogMetadata(byId.get(row.id)).packs.some(p=>p.id===row.pack));
 }
 const idx=createCatalogSearch(FURNITURE_CATALOG);
 assert.equal(idx.search({pack:'curated-nine',pageSize:24}).total,9);
});
test('taxonomy and search intersect, bounded result pages',()=>{
 const idx=createCatalogSearch(FURNITURE_CATALOG);
 const result=idx.search({room:'bedroom',functionId:'sleep',pageSize:24});
 assert.ok(result.total>0&&result.items.length<=24);
 assert.ok(result.items.every(i=>catalogMetadata(i).rooms.some(r=>r.id==='bedroom')&&catalogMetadata(i).functions.some(r=>r.id==='sleep')));
 assert.equal(idx.search({room:'not-real'}).total,0);
 assert.equal(idx.search({pageSize:5000}).items.length,8);
 assert.ok(idx.search({query:'music production',functionId:'studio'}).total>0);
 const id=CURATED_CATALOG_SKUS[0].id; assert.equal(idx.search({query:id}).items[0].id,id);
});
test('JSON and CSV roundtrip canonical review metadata; no mutation or purchase',()=>{
 const records=CURATED_CATALOG_SKUS.map(row=>makeRecord(row.id));
 for(const format of ['json','csv']){
  const raw=exportCatalogSheet(records,format);const result=importCatalogSheet(raw,makeRecord);
  assert.equal(result.ok,true,result.reason);assert.deepEqual(result.records,records);
 }
 assert.equal(records[0].gameplayModifiers.previewOnly,true);
});
test('rejects changed price, duplicate IDs, unavailable model, invalid format and oversized payload',()=>{
 const record=makeRecord(CURATED_CATALOG_SKUS[0].id);
 let bad=structuredClone(record);bad.economy.purchasePrice=0;
 assert.equal(importCatalogSheet(exportCatalogSheet([bad]),makeRecord).ok,false);
 bad=structuredClone(record);bad.spatial.footprint.width+=.1;
 assert.equal(importCatalogSheet(exportCatalogSheet([bad]),makeRecord).ok,false);
 assert.equal(importCatalogSheet(exportCatalogSheet([record,record],'csv'),makeRecord).ok,false);
 assert.equal(importCatalogSheet(exportCatalogSheet([record]),()=>null).ok,false);
 assert.equal(importCatalogSheet('missing',makeRecord).ok,false);
 assert.equal(importCatalogSheet('x'.repeat(240001),makeRecord).ok,false);
});
test('condition appraisal is bounded and independent of actual resale; inventory is read-only',()=>{
 const item=byId.get(CURATED_CATALOG_SKUS[0].id);
 const a=previewCondition(item,25),b=previewCondition(item,100);
 assert.equal(a.actualResale,b.actualResale);assert.ok(a.notionalValue<b.notionalValue);
 assert.equal(a.previewOnly,true);assert.throws(()=>previewCondition(item,-1));
 const rooms=[{unit:'house',draft:true,items:[{id:'f1',catalogId:item.id,swatch:'original'}]}];
 const original=structuredClone(rooms),rows=inventoryRows(rooms,id=>byId.get(id));
 assert.deepEqual(rooms,original);assert.equal(rows[0].state,'Draft');assert.ok(Object.isFrozen(rows));
});
