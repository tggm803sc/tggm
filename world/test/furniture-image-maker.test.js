import assert from 'node:assert/strict';
import test from 'node:test';
import { IMAGE_SIZE, IMAGE_STYLES, IMAGE_VIEWS, imageMakerCatalog, makeFurnitureImagePlan } from '../src/builder/furniture-image-maker.js';

test('every current TGG catalog ID has a bounded PNG preview from real geometry', () => {
  assert.ok(imageMakerCatalog.length > 4);
  assert.equal(new Set(imageMakerCatalog.map((item) => item.id)).size, imageMakerCatalog.length);
  for (const item of imageMakerCatalog) {
    const result = makeFurnitureImagePlan({ catalogId: item.id });
    assert.ok(result.faces.length >= 2, item.id);
    assert.equal(result.reference.catalogId, item.id);
    assert.equal(result.reference.referenceId, 'tgg-2b-furniture:' + item.id);
    assert.equal(result.reference.gamePlacement, false);
    assert.equal(result.reference.modelExport, false);
    assert.deepEqual(result.reference.dimensionsM, { width: item.w, height: item.h, depth: item.d });
    assert.deepEqual([result.reference.render.width, result.reference.render.height], [IMAGE_SIZE.width, IMAGE_SIZE.height]);
    assert.ok(result.faces.every((face) => face.points.flat().every(Number.isFinite)), item.id);
  }
});

test('transparent and blueprint plans keep their catalog references, changing only the rendition', () => {
  const id = 'two-seat-sofa';
  const filenames = new Set();
  for (const view of IMAGE_VIEWS) for (const style of IMAGE_STYLES) {
    const recipe = { catalogId: id, view, style };
    const plan = makeFurnitureImagePlan(recipe);
    assert.deepEqual(makeFurnitureImagePlan(recipe), plan);
    assert.equal(plan.reference.catalogId, id);
    assert.deepEqual([plan.reference.render.view, plan.reference.render.style], [view, style]);
    filenames.add(plan.fileStem);
  }
  assert.equal(filenames.size, IMAGE_VIEWS.length * IMAGE_STYLES.length);
  assert.notDeepEqual(makeFurnitureImagePlan({ catalogId: 'kit-modern-desk-1' }).faces, makeFurnitureImagePlan({ catalogId: 'kit-modern-desk-2' }).faces);
});

test('unrecognized catalog IDs, export styles, and cameras are rejected', () => {
  assert.throws(() => makeFurnitureImagePlan({ catalogId: '../storyboard/new-prototype.glb' }), /Select a valid/);
  assert.throws(() => makeFurnitureImagePlan({ catalogId: 'side-table', style: 'glb' }), /Select a valid/);
  assert.throws(() => makeFurnitureImagePlan({ catalogId: 'side-table', view: '__proto__' }), /Select a valid/);
});

import { Box3, Vector3 } from 'three';
import { MODEL_KINDS, MODEL_FINISHES, generateFurnitureModel, disposeFurnitureModel } from '../src/builder/furniture-image-maker-model.js';

test('original models have grounded geometry, bounded dimensions and deterministic recipes', () => {
  for (const kind of MODEL_KINDS) for (const finish of MODEL_FINISHES) {
    const standard = generateFurnitureModel({kind,finish});
    const compact = generateFurnitureModel({kind,finish,compact:true});
    const box = new Box3().setFromObject(standard);
    const size = box.getSize(new Vector3());
    assert.ok(Math.abs(box.min.y)<1e-6);
    assert.ok(Math.abs(size.x-standard.userData.footprintM.width)<1e-6);
    assert.ok(Math.abs(size.y-standard.userData.heightM)<1e-6);
    assert.ok(Math.abs(size.z-standard.userData.footprintM.depth)<1e-6);
    assert.ok(compact.userData.footprintM.width < standard.userData.footprintM.width);
    assert.equal(standard.children.length, kind==='chair'?6:5);
    const repeat=generateFurnitureModel({kind,finish});
    assert.deepEqual(repeat.userData, standard.userData);
    for (const node of [standard,compact,repeat]) disposeFurnitureModel(node);
  }
  assert.throws(() => generateFurnitureModel({kind:'unknown'}), /supported/);
  assert.throws(() => generateFurnitureModel({finish:'__proto__'}), /supported/);
});
