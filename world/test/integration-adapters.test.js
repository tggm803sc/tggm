/**
 * Adapter-level contract coverage (W4-06…W4-19, W4-49).
 *
 * Each service is exercised with a document produced by the real studio
 * module, transferred through JSON exactly as a file would be, and read back.
 * The library pack and character paths are then applied, so this is an
 * exchange test rather than an export-shape test.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { app } from '../src/core/state.js';
import { view } from '../src/core/scene.js';
import { applyWorld, serializeWorld } from '../src/core/project.js';
import { createCharacterDocument, characterFromDocument } from '../src/character/asset.js';
import { createMaterialAsset, applyMaterialAsset } from '../src/create/material-assets.js';
import { createShaderGraphAsset, applyShaderAsset, starterGraph } from '../src/vfx/shader-graph.js';
import { createLightRigAsset } from '../src/vfx/effect-assets.js';
import { applyAsset, importLibraryPack } from '../src/assets/library.js';
import { validateLibraryPack } from '../src/assets/pack.js';
import {
  adapterCoverage,
  documentToLibraryAsset,
  exportDocument,
  importDocument,
  listAdapters,
} from '../src/integrations/adapters.js';
import {
  ASSET_LIBRARY_FORMAT,
  ASSET_LIBRARY_VERSION,
  CHARACTER_FORMAT,
} from '../src/core/contracts.js';

let studio;
beforeEach(() => {
  studio = setupStudio();
});

function minimalGlb() {
  const encoder = new TextEncoder();
  const json = encoder.encode('{} ');
  const total = 12 + 8 + json.length;
  const bytes = new Uint8Array(total);
  const header = new DataView(bytes.buffer);
  header.setUint32(0, 0x46546c67, true);
  header.setUint32(4, 2, true);
  header.setUint32(8, total, true);
  header.setUint32(12, json.length, true);
  header.setUint32(16, 0x4e4f534a, true);
  bytes.set(json, 20);
  return bytes;
}

function studioDocuments() {
  const character = createCharacterDocument(studio.char).document;
  const material = createMaterialAsset({
    name: 'Adapter Steel',
    material: new THREE.MeshStandardMaterial({ color: '#123456', roughness: 0.4, metalness: 0.6 }),
  });
  assert.equal(material.ok, true, material.message);
  const shader = createShaderGraphAsset(starterGraph('Adapter Graph'));
  assert.equal(shader.ok, true, shader.message);
  const light = new THREE.DirectionalLight('#ffffff', 1);
  light.position.set(2, 3, 4);
  const rig = createLightRigAsset(light, { name: 'Adapter Key' });
  assert.equal(rig.ok, true, rig.message);
  const film = app.project.film;
  const clip = app.project.clips[0];
  const effect = { format: 'tgg-effect', version: 1, name: 'Adapter Sparks', preset: 'sparks', params: {} };
  const gameExport = {
    filename: 'adapter-game.html',
    size: 4096,
    pickups: 2,
    spawn: [0, 0, 7],
    fallbackY: -2,
    warnings: ['one warning'],
    validation: { ok: true },
  };
  return { character, material: material.payload, shader: shader.payload, rig: rig.payload, film, clip, effect, gameExport };
}

test('every manifest document service has an adapter and every adapter is declared', () => {
  const coverage = adapterCoverage();
  assert.equal(coverage.ok, true, coverage.problems.join(' '));
  assert.equal(listAdapters().length, 12);
  assert.deepEqual(
    listAdapters().map((adapter) => adapter.id).sort(),
    [
      'animation',
      'asset-library',
      'asset-library-item',
      'character',
      'effect',
      'film',
      'game-export',
      'glb',
      'lighting',
      'material',
      'project',
      'shader-graph',
    ],
  );
});

test('real studio documents survive a JSON adapter round trip', () => {
  const docs = studioDocuments();
  const cases = [
    ['project', serializeWorld()],
    ['material', docs.material],
    ['shader-graph', docs.shader],
    ['effect', docs.effect],
    ['lighting', docs.rig],
    ['character', docs.character],
    ['animation', docs.clip],
    ['film', docs.film],
    ['game-export', docs.gameExport],
  ];
  for (const [service, payload] of cases) {
    const exported = exportDocument(service, payload);
    assert.equal(exported.ok, true, `${service}: ${exported.message}`);
    const imported = importDocument(JSON.stringify(exported.document));
    assert.equal(imported.ok, true, `${service}: ${imported.message}`);
    assert.equal(imported.service, service);
    assert.equal(imported.format, exported.format);
  }

  const character = importDocument(JSON.stringify(exportDocument('character', docs.character).document));
  const rebuilt = characterFromDocument(character.document);
  assert.equal(rebuilt.ok, true, rebuilt.message);
  assert.equal(rebuilt.char.params.name, studio.char.params.name);
  const plainPose = (value) => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plainPose(rebuilt.char.capturePose().quat), plainPose(studio.char.capturePose().quat));

  const animation = importDocument(JSON.stringify(exportDocument('animation', docs.clip).document));
  assert.equal(animation.payload.id, 'clip_base');
  assert.equal(animation.payload.duration, 2);

  const film = importDocument(JSON.stringify(exportDocument('film', docs.film).document));
  assert.equal(film.payload.title, app.project.film.title);
  assert.equal(film.payload.shots.length, 1);
});

test('adapter documents can be applied to live scene objects', () => {
  const docs = studioDocuments();
  const material = importDocument(JSON.stringify(exportDocument('material', docs.material).document));
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  const appliedMaterial = applyMaterialAsset(box, material.document);
  assert.equal(appliedMaterial.ok, true, appliedMaterial.message);
  assert.equal(appliedMaterial.changed, 1);
  assert.equal(`#${box.material.color.getHexString()}`, '#123456');

  const shader = importDocument(JSON.stringify(exportDocument('shader-graph', docs.shader).document));
  const appliedShader = applyShaderAsset(box, shader.document);
  assert.equal(appliedShader.ok, true, appliedShader.message);
  assert.equal(box.material.isShaderMaterial, true);
});

test('a project document applies through the shared world loader', () => {
  const document = importDocument(JSON.stringify(exportDocument('project', serializeWorld()).document));
  assert.equal(document.service, 'project');
  app.project.name = 'Mutated Before Import';
  applyWorld(document.document, { preserveCamera: true });
  assert.equal(app.project.name, 'Regression Project');
  assert.ok(view.world.children.some((child) => child.userData?.type === 'character'));
});

test('GLB transport preserves bytes and rejects a non-GLB payload', () => {
  const bytes = minimalGlb();
  const exported = exportDocument('glb', { bytes, name: 'adapter.glb' });
  assert.equal(exported.ok, true, exported.message);
  assert.equal(exported.document.encoding, 'base64');
  assert.equal(exported.document.byteLength, bytes.length);
  const imported = importDocument(JSON.stringify(exported.document));
  assert.equal(imported.ok, true, imported.message);
  assert.equal(imported.payload.bytes.length, bytes.length);
  assert.deepEqual([...imported.payload.bytes.slice(0, 4)], [...bytes.slice(0, 4)]);

  const rejected = exportDocument('glb', { bytes: new Uint8Array(16), name: 'broken.glb' });
  assert.equal(rejected.ok, false);
  assert.match(rejected.message, /glTF magic/);
});

test('library packs import entry by entry and report invalid entries', async () => {
  const docs = studioDocuments();
  const pack = {
    format: ASSET_LIBRARY_FORMAT,
    version: ASSET_LIBRARY_VERSION,
    assets: [
      { kind: 'material', name: 'Pack Steel', payload: docs.material },
      { kind: 'clip', name: 'Pack Clip', payload: docs.clip },
      { kind: 'character', name: 'Pack Nova', payload: docs.character },
      { kind: 'film', name: 'Pack Film', payload: docs.film },
    ],
  };
  assert.equal(validateLibraryPack(pack).ok, true, validateLibraryPack(pack).errors.join(' '));
  const exported = exportDocument('asset-library', pack);
  assert.equal(exported.ok, true, exported.message);
  const imported = importDocument(JSON.stringify(exported.document));
  assert.equal(imported.ok, true, imported.message);

  const saved = [];
  const result = await importLibraryPack(imported.document, {
    save: async (entry) => {
      saved.push(entry);
      return { id: `imported_${saved.length}`, ...entry };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.imported, 4);
  assert.equal(result.skipped, 0);
  assert.deepEqual(saved.map((entry) => entry.kind), ['material', 'clip', 'character', 'film']);
  assert.ok(saved.every((entry) => entry.tags.includes('imported')));

  const mixed = {
    format: ASSET_LIBRARY_FORMAT,
    version: 1,
    assets: [
      { kind: 'material', name: 'Good', payload: docs.material },
      { kind: 'clip', name: 'Broken', payload: { duration: 0, tracks: [] } },
    ],
  };
  assert.equal(exportDocument('asset-library', mixed).ok, false, 'an invalid item fails a full export');
  const partial = await importLibraryPack(mixed, { save: async (entry) => ({ id: 'partial', ...entry }) });
  assert.equal(partial.ok, true);
  assert.equal(partial.imported, 1);
  assert.equal(partial.skipped, 1);
  assert.match(partial.errors[0], /Broken/);
});

test('single assets map into the shared library and characters can be reinserted', async () => {
  const docs = studioDocuments();
  const material = exportDocument('material', docs.material).document;
  const mappedMaterial = documentToLibraryAsset(material);
  assert.equal(mappedMaterial.ok, true, mappedMaterial.message);
  assert.equal(mappedMaterial.asset.kind, 'material');

  const characterDoc = exportDocument('character', docs.character).document;
  const mappedCharacter = documentToLibraryAsset(characterDoc);
  assert.equal(mappedCharacter.ok, true);
  assert.equal(mappedCharacter.asset.kind, 'character');
  assert.equal(mappedCharacter.asset.payload.format, CHARACTER_FORMAT);

  const mappedClip = documentToLibraryAsset(exportDocument('animation', docs.clip).document);
  assert.equal(mappedClip.asset.kind, 'clip');
  assert.equal(mappedClip.asset.payload.duration, 2);
  const mappedFilm = documentToLibraryAsset(exportDocument('film', docs.film).document);
  assert.equal(mappedFilm.asset.kind, 'film');

  const itemDocument = exportDocument('asset-library-item', {
    kind: 'material',
    name: 'Packed Item',
    payload: docs.material,
    tags: ['packed'],
  }).document;
  const mappedItem = documentToLibraryAsset(itemDocument);
  assert.equal(mappedItem.ok, true, mappedItem.message);
  assert.equal(mappedItem.asset.kind, 'material');
  assert.ok(mappedItem.asset.tags.includes('packed'));

  const mappedProject = documentToLibraryAsset(exportDocument('project', serializeWorld()).document);
  assert.equal(mappedProject.ok, false);
  assert.match(mappedProject.message, /not single library assets/);

  const before = app.characters.size;
  const inserted = await applyAsset({ kind: 'character', name: 'Nova Copy', payload: mappedCharacter.asset.payload });
  assert.equal(inserted.ok, true, inserted.message);
  assert.equal(app.characters.size, before + 1);
  assert.equal(app.characters.has(inserted.node.userData.id), true);
  assert.equal(view.world.children.includes(inserted.node), true);
});

test('malformed, unknown and future documents fail before touching the studio', () => {
  assert.equal(importDocument('{not json').ok, false);
  assert.match(importDocument('{not json').message, /not valid JSON/);
  assert.match(importDocument(JSON.stringify({ format: 'mystery' })).message, /Unrecognised/);
  assert.match(
    importDocument(JSON.stringify({ format: 'tgg-creative-universe', version: 99, objects: [] })).message,
    /supports version/,
  );
  assert.match(
    importDocument(
      JSON.stringify({ format: 'tgg-material', version: 1, name: 'Bad', material: { kind: 'standard', color: 'red' } }),
    ).message,
    /hex/,
  );
  assert.equal(
    importDocument(JSON.stringify({ format: 'tgg-animation', version: 1, name: 'Bad', clip: { duration: 0, tracks: [] } })).ok,
    false,
  );
  assert.match(
    importDocument(JSON.stringify({ format: 'tgg-game-export', version: 1, name: 'Bad' })).message,
    /filename/,
  );
});
