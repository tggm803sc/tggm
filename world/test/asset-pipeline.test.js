/**
 * Regression coverage for the shared asset catalog used by the Creative
 * Universe hub. No IndexedDB is required: the library loader is injectable.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { view } from '../src/core/scene.js';
import {
  collectProjectAssets,
  loadSharedAssets,
  summarizeAssets,
} from '../src/assets/pipeline.js';
import { setupStudio } from '../test-support/studio-harness.js';

let studio;

beforeEach(() => {
  studio = setupStudio();
});

test('project catalog includes characters, scene objects, clips and the film', () => {
  const prop = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: '#8a8f98' }),
  );
  prop.name = 'Pipeline Prop';
  prop.userData.id = 'prop_pipeline';
  view.world.add(prop);

  const assets = collectProjectAssets();
  const characters = assets.filter((asset) => asset.kind === 'character');
  const objects = assets.filter((asset) => asset.kind === 'object');
  const clips = assets.filter((asset) => asset.kind === 'clip');
  const films = assets.filter((asset) => asset.kind === 'film');

  assert.equal(characters.length, 1);
  assert.equal(characters[0].name, 'Nova');
  assert.equal(characters[0].refId, studio.char.id);
  assert.equal(characters[0].object, studio.char.group);

  assert.equal(objects.length, 1);
  assert.equal(objects[0].name, 'Pipeline Prop');
  assert.equal(objects[0].object, prop);

  assert.equal(clips.length, 1);
  assert.equal(clips[0].id, `clip:${studio.baseClip.id}`);
  assert.equal(films.length, 1);
  assert.equal(films[0].detail, '1 shot · 2.5s');

  const stats = summarizeAssets(assets);
  assert.deepEqual(
    {
      objects: stats.objects,
      characters: stats.characters,
      clips: stats.clips,
      filmShots: stats.filmShots,
      project: stats.project,
    },
    { objects: 1, characters: 1, clips: 1, filmShots: 1, project: 4 },
  );
});

test('a character instance outside the casting map stays visible as a scene object', () => {
  const clone = new THREE.Group();
  clone.name = 'Nova Copy';
  clone.userData = { id: 'orbit_clone', characterInstance: true };
  view.world.add(clone);

  const objects = collectProjectAssets().filter((asset) => asset.kind === 'object');
  assert.equal(objects.length, 1);
  assert.equal(objects[0].name, 'Nova Copy');
  assert.equal(objects[0].detail, 'Character instance');
  assert.equal(objects[0].object, clone);
});

test('shared catalog merges library assets and filters by kind or query', async () => {
  const libraryLoader = async () => [
    {
      id: 'asset_clip_1',
      kind: 'clip',
      name: 'Library Dance',
      tags: ['dance', 'library'],
      createdAt: 10,
    },
    {
      id: 'asset_film_1',
      kind: 'film',
      name: 'Library Short',
      tags: ['film'],
      createdAt: 9,
    },
  ];

  const all = await loadSharedAssets({ libraryLoader });
  assert.equal(all.items.length, 5);
  assert.equal(all.library.length, 2);
  assert.equal(all.stats.library, 2);
  assert.equal(all.stats.total, 5);
  assert.equal(all.libraryError, null);
  assert.equal(all.library.find((asset) => asset.id === 'library:asset_clip_1').source, 'library');

  const clips = await loadSharedAssets({ kind: 'clip', libraryLoader });
  assert.deepEqual(
    clips.items.map((asset) => asset.name).sort(),
    ['Base Clip', 'Library Dance'],
  );

  const query = await loadSharedAssets({ query: 'dance', libraryLoader });
  assert.deepEqual(query.items.map((asset) => asset.name), ['Library Dance']);
});

test('a storage failure does not hide the live project catalog', async () => {
  const result = await loadSharedAssets({
    libraryLoader: async () => {
      throw new Error('IndexedDB unavailable');
    },
  });

  assert.equal(result.library.length, 0);
  assert.equal(result.project.length, 3);
  assert.match(result.libraryError, /IndexedDB unavailable/);
  assert.equal(result.items.some((asset) => asset.kind === 'character'), true);
});
