/**
 * TGG Graphics Studio — LOD chains.
 *
 * Generation, distance switching and the per-level export are exercised on real
 * geometry: a dense static scene with UVs, plus skinned, morph and instanced
 * meshes that a chain must carry through untouched. Exports are written as
 * actual GLB bytes and re-imported, never asserted from the in-memory chain.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inspectObject } from '../src/graphics/inspect.js';
import { applyTextureBudget, planTextureBudget } from '../src/graphics/optimize.js';
import {
  LOD_PROFILES,
  buildLODChain,
  createLODSwitcher,
  isLODProtected,
  lodDistancesIncrease,
  lodProfile,
  lodReduction,
  lodTable,
  selectLODLevel,
} from '../src/graphics/lod.js';
import { exportLODChain } from '../src/graphics/pipeline.js';

// GLTFExporter's binary path uses FileReader; Node has Blob but not this API.
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
  };
}

function denseScene({ meshes = 2, segments = 64 } = {}) {
  const group = new THREE.Group();
  group.name = 'Dense Panel';
  const material = new THREE.MeshStandardMaterial({ name: 'concrete', color: '#8b8578', metalness: 0.05, roughness: 0.85 });
  for (let index = 0; index < meshes; index += 1) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, segments, segments), material);
    mesh.name = `panel-${index}`;
    mesh.position.x = index * 2.2;
    group.add(mesh);
  }
  return group;
}

function texturedMaterial() {
  const orm = new THREE.DataTexture(new Uint8Array([1, 2, 3, 4]), 2, 2);
  orm.image = { width: 1024, height: 1024 };
  const base = new THREE.DataTexture(new Uint8Array([5, 6, 7, 8]), 2, 2);
  base.image = { width: 2048, height: 1024 };
  const material = new THREE.MeshStandardMaterial({ name: 'weathered concrete' });
  material.map = base;
  material.roughnessMap = orm;
  material.metalnessMap = orm;
  material.aoMap = orm;
  return { material, orm, base };
}

test('a PC chain generates four ordered levels that lose triangles without touching the source', () => {
  const source = denseScene();
  const sourceStats = inspectObject(source);
  const chain = buildLODChain(source, { profile: 'pc', name: 'Panel' });

  assert.equal(chain.ok, true);
  assert.equal(chain.profile, 'pc');
  assert.equal(chain.levels.length, LOD_PROFILES.pc.levels.length);
  assert.equal(chain.levels[0].triangles, sourceStats.triangles, 'LOD0 is the asset');
  assert.ok(lodDistancesIncrease(chain.levels), 'thresholds increase');

  for (let index = 1; index < chain.levels.length; index += 1) {
    assert.ok(
      chain.levels[index].triangles < chain.levels[index - 1].triangles,
      `LOD${index} ${chain.levels[index].triangles} < LOD${index - 1} ${chain.levels[index - 1].triangles}`,
    );
  }
  assert.ok(lodReduction(chain.levels, 3) > 40, `coarsest saves ${lodReduction(chain.levels, 3)}%`);
  assert.equal(inspectObject(source).triangles, sourceStats.triangles, 'source geometry is untouched');
  assert.equal(chain.preserved.total, 0);
});

test('every level keeps UVs, normals and the material it was imported with', () => {
  const { material, orm, base } = texturedMaterial();
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 48, 48), material);
  group.add(mesh);

  const chain = buildLODChain(group, { profile: 'pc', name: 'Textured panel' });
  chain.levels.forEach((level) => {
    let checked = 0;
    level.root.traverse((object) => {
      if (!object.isMesh) return;
      checked += 1;
      assert.ok(object.geometry.getAttribute('uv'), `${level.label} keeps TEXCOORD_0`);
      assert.ok(object.geometry.getAttribute('normal'), `${level.label} keeps normals`);
      assert.equal(object.material.uuid, material.uuid, `${level.label} keeps the material`);
      assert.equal(object.material.aoMap.image, orm.image, `${level.label} keeps the ORM image`);
      assert.equal(object.material.map.image, base.image, `${level.label} keeps the base colour image`);
    });
    assert.equal(checked, 1);
  });
});

test('the Android chain is shorter and coarser than the PC chain at the same level', () => {
  const pc = buildLODChain(denseScene(), { profile: 'pc', name: 'Panel' });
  const android = buildLODChain(denseScene(), { profile: 'android', name: 'Panel' });

  assert.ok(android.levels.length < pc.levels.length);
  assert.equal(LOD_PROFILES.android.label, 'Android · Fast');
  assert.ok(android.levels[1].triangles <= pc.levels[1].triangles, `android ${android.levels[1].triangles} vs pc ${pc.levels[1].triangles}`);
  assert.ok(android.levels[2].distance < pc.levels[2].distance, 'Android switches sooner');
});

test("the studio's 'mobile' profile resolves to the Android chain, not PC", () => {
  assert.equal(lodProfile('mobile'), LOD_PROFILES.android);
  assert.equal(lodProfile('android'), LOD_PROFILES.android);
  assert.equal(lodProfile('pc'), LOD_PROFILES.pc);
  assert.equal(lodProfile('unknown'), LOD_PROFILES.pc);

  const chain = buildLODChain(denseScene({ segments: 24 }), { profile: 'mobile', name: 'Phone' });
  assert.equal(chain.levels.length, LOD_PROFILES.android.levels.length);
  assert.equal(chain.label, 'Android · Fast');
});

test('skinned, morph-target and instanced meshes are carried through unchanged', () => {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ name: 'shared' });

  const staticMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 64, 64), material);
  const skinned = new THREE.SkinnedMesh(new THREE.PlaneGeometry(2, 2, 64, 64), material);
  const morphGeometry = new THREE.PlaneGeometry(2, 2, 64, 64);
  morphGeometry.morphAttributes.position = [new THREE.BufferAttribute(new Float32Array(morphGeometry.getAttribute('position').array), 3)];
  const morph = new THREE.Mesh(morphGeometry, material);
  const instanced = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2, 64, 64), material, 3);
  group.add(staticMesh, skinned, morph, instanced);

  assert.equal(isLODProtected(skinned), true);
  assert.equal(isLODProtected(morph), true);
  assert.equal(isLODProtected(instanced), true);
  assert.equal(isLODProtected(staticMesh), false);

  const chain = buildLODChain(group, { profile: 'pc', name: 'Mixed' });
  assert.deepEqual(
    { skinned: chain.preserved.skinned, morph: chain.preserved.morph, instanced: chain.preserved.instanced },
    { skinned: 1, morph: 1, instanced: 1 },
  );

  const coarsest = chain.levels[chain.levels.length - 1];
  assert.equal(coarsest.protectedSkipped, 3, 'all three protected meshes were skipped');
  let staticTriangles = 0;
  let protectedTriangles = 0;
  coarsest.root.traverse((object) => {
    if (!object.isMesh) return;
    const count = object.geometry.index ? object.geometry.index.count / 3 : object.geometry.getAttribute('position').count / 3;
    if (isLODProtected(object)) protectedTriangles += count;
    else staticTriangles += count;
  });
  const planeTriangles = 64 * 64 * 2;
  assert.equal(protectedTriangles, 3 * planeTriangles, 'protected meshes keep their full geometry');
  assert.ok(staticTriangles < planeTriangles, `static mesh simplified to ${staticTriangles}`);
});

test('distance thresholds select the level a camera distance maps to', () => {
  const levels = LOD_PROFILES.pc.levels;
  assert.equal(selectLODLevel(levels, 0), 0);
  assert.equal(selectLODLevel(levels, 13.9), 0);
  assert.equal(selectLODLevel(levels, levels[1].distance), 1);
  assert.equal(selectLODLevel(levels, levels[2].distance), 2);
  assert.equal(selectLODLevel(levels, 500), levels.length - 1);
  assert.equal(selectLODLevel(levels, -4), 0);
  assert.equal(selectLODLevel(levels, Number.NaN), 0);
  assert.equal(selectLODLevel([], 10), 0);
});

test('the switcher makes exactly one level visible and follows a camera position', () => {
  const chain = buildLODChain(denseScene(), { profile: 'pc', name: 'Panel' });
  const switcher = createLODSwitcher(chain.levels, { center: new THREE.Vector3(0, 0, 0) });

  assert.equal(switcher.setDistance(0), 0);
  assert.deepEqual(chain.levels.map((level) => level.root.visible), [true, false, false, false]);

  assert.equal(switcher.setDistance(40), 2);
  assert.deepEqual(chain.levels.map((level) => level.root.visible), [false, false, true, false]);

  // 30 m away on the X axis is past the second threshold but before the third.
  assert.equal(switcher.setCamera(new THREE.Vector3(30, 0, 0)), 1);
  assert.equal(switcher.setCamera(new THREE.Vector3(3, 0, 0)), 0);
  assert.equal(switcher.levelCount(), 4);
});

test('a table summarises the chain for the panel and for records', () => {
  const chain = buildLODChain(denseScene({ meshes: 1, segments: 32 }), { profile: 'android', name: 'Panel' });
  const table = lodTable(chain);
  assert.equal(table.length, 3);
  assert.equal(table[0].level, 'LOD0');
  assert.equal(table[0].triangles, chain.levels[0].triangles);
  assert.ok(table[2].distance > table[1].distance);
});

test('every level exports as real GLB bytes that validate and re-import', async () => {
  const chain = buildLODChain(denseScene({ meshes: 2, segments: 40 }), { profile: 'pc', name: 'Export panel' });
  const exported = await exportLODChain(chain);

  assert.equal(exported.ok, true, JSON.stringify(exported.levels.map((level) => level.validation?.errors)));
  assert.equal(exported.levels.length, 4);

  for (const level of exported.levels) {
    assert.equal(level.validation.ok, true, `${level.label}: ${level.validation.errors.join('; ')}`);
    assert.equal(new DataView(level.buffer).getUint32(0, true), 0x46546c67, `${level.label} is a GLB`);
    assert.ok(level.bytes > 0);
    assert.equal(level.triangles, chain.levels[level.index].triangles, `${level.label} re-imports at the measured size`);

    // The exported file still carries UVs and a material reference.
    const view = new DataView(level.buffer);
    const jsonLength = view.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(level.buffer, 20, jsonLength)));
    const primitive = json.meshes[0].primitives[0];
    assert.ok(primitive.attributes.TEXCOORD_0 !== undefined, `${level.label} keeps TEXCOORD_0`);
    assert.equal(primitive.material, 0, `${level.label} keeps its material`);
    assert.ok(json.materials.length >= 1);
  }
});

test('exportLODChain reports a failure instead of throwing when a level cannot be written', async () => {
  const result = await exportLODChain({ levels: [] });
  assert.equal(result.ok, false);
  assert.equal(result.levels.length, 0);
});

test('texture budgeting plans one resize per shared ORM image and all three channels', () => {
  const { material, base } = texturedMaterial();
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material));

  const plan = planTextureBudget(group, 512);
  assert.equal(plan.length, 2, 'one entry for the base colour, one for the shared ORM image');

  const ormEntry = plan.find((entry) => entry.slots.includes('roughnessMap'));
  assert.deepEqual([...ormEntry.slots].sort(), ['aoMap', 'metalnessMap', 'roughnessMap']);
  assert.equal(ormEntry.from, '1024×1024');
  assert.equal(ormEntry.to, '512×512');

  const baseEntry = plan.find((entry) => entry.slots.includes('map'));
  assert.equal(baseEntry.from, '2048×1024');
  assert.equal(baseEntry.to, '512×256', 'the cap is the longest side');
  assert.equal(base.image.width, 2048, 'the plan does not mutate the source image');

  assert.deepEqual(planTextureBudget(group, 4096), [], 'nothing is planned when the cap is above every map');
});

test('the texture budget stays a browser step and claims nothing in Node', () => {
  const { material } = texturedMaterial();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  assert.deepEqual(applyTextureBudget(mesh, 512), [], 'no canvas in Node, so nothing is claimed');
});
