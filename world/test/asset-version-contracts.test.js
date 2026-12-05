/**
 * W3-01/W3-02/W3-20/W3-30 — clip, particle and environment version contracts
 * plus the clip migration hook.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupStudio } from '../test-support/studio-harness.js';
import { app } from '../src/core/state.js';
import {
  CLIP_FORMAT,
  CLIP_VERSION,
  addClip,
  migrateClip,
  validateClip,
} from '../src/anim/timeline.js';
import {
  PARTICLE_FORMAT,
  PARTICLE_VERSION,
  createVfx,
  particleDocument,
  validateParticleDocument,
} from '../src/vfx/particles.js';
import {
  SHADER_GRAPH_FORMAT,
  SHADER_GRAPH_VERSION,
  createShaderGraphAsset,
  migrateShaderGraph,
  shaderFromAsset,
  starterGraph,
  validateShaderGraph,
  validateShaderGraphAsset,
} from '../src/vfx/shader-graph.js';
import {
  ENVIRONMENT_FORMAT,
  ENVIRONMENT_VERSION,
  applyEnvironmentAsset,
  environmentDocument,
  serializeEnvironment,
  validateEnvironmentAsset,
} from '../src/vfx/environment.js';

beforeEach(() => {
  setupStudio();
});

const legacyClip = () => ({
  id: 'clip_legacy',
  name: 'Legacy Clip',
  duration: 1.5,
  tracks: [{ targetId: 'char_nova', path: 'position', keys: [{ t: 0, v: [0, 0, 0] }] }],
});

test('clips carry a version contract and new clips are stamped', () => {
  assert.equal(validateClip(legacyClip()).ok, true, 'a legacy clip without a version is version 1');

  const stamped = addClip({ ...legacyClip(), id: undefined });
  assert.equal(stamped.format, CLIP_FORMAT);
  assert.equal(stamped.version, CLIP_VERSION);
  assert.equal(app.clips.includes(stamped), true);

  const future = validateClip({ ...legacyClip(), format: CLIP_FORMAT, version: 99 });
  assert.equal(future.ok, false);
  assert.match(future.errors[0], /supports version 1/);

  const wrongFormat = validateClip({ ...legacyClip(), format: 'tgg-other', version: 1 });
  assert.equal(wrongFormat.ok, false);
  assert.match(wrongFormat.errors[0], /Unsupported clip format/);
});

test('the clip migration hook upgrades legacy clips and refuses unknown versions', () => {
  const migrated = migrateClip(legacyClip());
  assert.equal(migrated.ok, true, migrated.message);
  assert.equal(migrated.from, 0);
  assert.equal(migrated.to, CLIP_VERSION);
  assert.deepEqual(migrated.applied, [0]);
  assert.equal(migrated.clip.format, CLIP_FORMAT);
  assert.equal(migrated.clip.version, CLIP_VERSION);
  assert.equal(migrated.clip.fps, 30);
  assert.equal(legacyClip().format, undefined, 'the source clip is not mutated');

  const current = migrateClip({ ...legacyClip(), format: CLIP_FORMAT, version: 1, fps: 24 });
  assert.equal(current.ok, true);
  assert.deepEqual(current.applied, []);
  assert.equal(current.clip.fps, 24);

  const missing = migrateClip({ duration: 0, version: 1, tracks: [] });
  assert.equal(missing.ok, false);
  assert.match(missing.message, /positive duration/);
});

test('particle systems expose a versioned document', () => {
  const points = createVfx('sparks', { colorA: '#ff3300', size: 9 });
  points.position.set(2, 0, -1);
  const document = particleDocument(points);
  assert.equal(document.format, PARTICLE_FORMAT);
  assert.equal(document.version, PARTICLE_VERSION);
  assert.equal(document.preset, 'sparks');
  assert.equal(document.params.colorA, '#ff3300');
  assert.deepEqual(document.transform.position, [2, 0, -1]);
  assert.equal(validateParticleDocument(document).ok, true, validateParticleDocument(document).errors.join(' '));

  const future = validateParticleDocument({ ...document, version: 4 });
  assert.equal(future.ok, false);
  assert.match(future.errors[0], /supports version 1/);

  const unknown = validateParticleDocument({ ...document, preset: 'plasma' });
  assert.equal(unknown.ok, false);
  assert.match(unknown.errors[0], /Unknown particle preset/);

  const badColour = validateParticleDocument({ ...document, params: { ...document.params, colorA: 'red' } });
  assert.equal(badColour.ok, false);
  assert.match(badColour.errors[0], /#rrggbb/);

  assert.equal(particleDocument(null), null);
});

test('shader graph assets carry a version and reject newer documents', () => {
  const built = createShaderGraphAsset(starterGraph('Versioned Graph'));
  assert.equal(built.ok, true, built.message);
  assert.equal(built.payload.version, SHADER_GRAPH_VERSION);
  assert.equal(built.payload.graph.format, SHADER_GRAPH_FORMAT);
  assert.equal(built.payload.graph.version, SHADER_GRAPH_VERSION);
  assert.equal(validateShaderGraphAsset(built.payload).ok, true);

  const future = validateShaderGraphAsset({ ...built.payload, version: 2 });
  assert.equal(future.ok, false);
  assert.match(future.errors[0], /supports version 1/);

  const futureGraph = validateShaderGraph({ ...built.payload.graph, version: 99 });
  assert.equal(futureGraph.ok, false);
  assert.match(futureGraph.errors[0], /supports version 1/);

  const wrongFormat = validateShaderGraph({ ...built.payload.graph, format: 'tgg-material' });
  assert.equal(wrongFormat.ok, false);
  assert.match(wrongFormat.errors[0], /Unsupported shader graph format/);
});

test('the shader graph migration hook upgrades legacy graphs', () => {
  const legacy = starterGraph('Legacy Graph');
  delete legacy.opacity;
  const migrated = migrateShaderGraph(legacy);
  assert.equal(migrated.ok, true, migrated.message);
  assert.equal(migrated.from, 0);
  assert.deepEqual(migrated.applied, [0]);
  assert.equal(migrated.graph.format, SHADER_GRAPH_FORMAT);
  assert.equal(migrated.graph.version, SHADER_GRAPH_VERSION);
  assert.equal(migrated.graph.opacity, 1);
  assert.equal(legacy.format, undefined, 'the source graph is untouched');

  const current = migrateShaderGraph({ ...migrated.graph, opacity: 0.4 });
  assert.equal(current.ok, true);
  assert.deepEqual(current.applied, []);
  assert.equal(current.graph.opacity, 0.4);

  const broken = migrateShaderGraph({ nodes: [], edges: [] });
  assert.equal(broken.ok, false);
  assert.match(broken.message, /no nodes/);

  const material = shaderFromAsset({ format: SHADER_GRAPH_FORMAT, version: 1, name: 'Legacy Apply', graph: legacy });
  assert.ok(material, 'a legacy graph applies through the migration hook');
  assert.equal(material.userData.shaderGraph.version, SHADER_GRAPH_VERSION);
});

test('environment documents round-trip and future versions are rejected', () => {
  const live = serializeEnvironment();
  assert.equal(live.format, ENVIRONMENT_FORMAT);
  assert.equal(live.version, ENVIRONMENT_VERSION);
  assert.equal(validateEnvironmentAsset(live).ok, true, validateEnvironmentAsset(live).errors.join(' '));

  const authored = environmentDocument({ preset: 'cityNight', top: '#03040a', sunIntensity: 0.85 });
  assert.equal(authored.format, ENVIRONMENT_FORMAT);
  assert.equal(validateEnvironmentAsset(authored).ok, true);

  const applied = applyEnvironmentAsset(authored);
  assert.equal(applied.ok, true, applied.message);
  assert.equal(applied.state.preset, 'cityNight');

  const future = applyEnvironmentAsset({ ...authored, preset: 'space', version: 99 });
  assert.equal(future.ok, false);
  assert.match(future.message, /supports version 1/);

  const unknown = validateEnvironmentAsset({ ...authored, preset: 'volcano' });
  assert.equal(unknown.ok, false);
  assert.match(unknown.errors[0], /Unknown environment preset/);

  const badColour = validateEnvironmentAsset({ ...authored, top: 'midnight' });
  assert.equal(badColour.ok, false);
  assert.match(badColour.errors[0], /#rrggbb/);

  assert.equal(validateEnvironmentAsset({ preset: 'studio' }).ok, false, 'unversioned data is not a document');
});
