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
