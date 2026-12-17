import test from 'node:test';
import assert from 'node:assert/strict';
import {bakeStreetProp, STREET_PROP_FINISHES, STREET_PROP_FORMS} from '../src/world/builder/prop-variant.js';
import {makeStreetPropGeometry, streetFurnitureMaterials} from '../src/world/game/street-furniture.js';

test('each of ten baked variants retains the actual district prop geometry and owns its surface',()=>{
 for(const form of STREET_PROP_FORMS){
  const surface=streetFurnitureMaterials()[form.material];
  const before=surface.color.getHexString();
  const original=makeStreetPropGeometry(form.id);
  for(const finish of STREET_PROP_FINISHES){
   const out=bakeStreetProp(form.id,finish.id);
   assert.ok(out.ok);
   assert.deepEqual(out.recipe,{formId:form.id,finishId:finish.id});
   const geom=out.mesh.geometry;
   assert.notEqual(geom,original);
   assert.deepEqual(geom.attributes.position.array,original.attributes.position.array);
   assert.deepEqual(geom.index.array,original.index.array);
   assert.ok(geom.boundingBox.min.y >= -0.001,'geometry must start at street level');
   assert.ok(geom.boundingBox.max.y<=1.1,'street prop height');
   assert.ok(geom.index.count / 3<800,'mesh does not exceed mobile triangle budget');
   assert.notEqual(out.surface,surface);
   assert.equal(out.surface.color.getHexString(),finish.color?.slice(1)??before);
   assert.equal(surface.color.getHexString(),before);
   geom.dispose();out.surface.dispose();
  }
  original.dispose();
 }
});
test('unsupported forms or finishes cannot be baked',()=>{
 for(const [form,finish] of [['constructor','district'],['bike-rack','__proto__'],['<svg>','district'],['bollard',''],[null,null]]) {
  assert.equal(bakeStreetProp(form,finish).ok,false);
 }
});
