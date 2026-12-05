/**
 * Creator-to-game export completion: authored skeletal animation and particle
 * VFX must survive the standalone export instead of being dropped.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupStudio } from '../test-support/studio-harness.js';
import { app } from '../src/core/state.js';
import { buildClip } from '../src/anim/clips.js';
import { addVfx } from '../src/vfx/particles.js';
import { buildGameGLB, exportGameHTML } from '../src/game/exporter.js';
import { activeCharacterClip, gameAnimationExport } from '../src/game/animation-export.js';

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

beforeEach(() => {
  setupStudio();
});

function glbJson(buffer) {
  const view = new DataView(buffer);
  const jsonLength = view.getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
}

function playWave(studio) {
  const wave = buildClip(studio.char, 'wave');
  wave.name = 'Wave';
  app.project.clips.push(wave);
  app.clips = app.project.clips;
  app.project.activeClipId = wave.id;
  app.activeClipId = wave.id;
  return wave;
}

async function captureExport(options) {
  const originalDocument = globalThis.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalSetTimeout = globalThis.setTimeout;
  let capturedBlob = null;
  globalThis.document = {
    createElement: () => ({ click() {}, remove() {} }),
    body: { appendChild() {} },
  };
  URL.createObjectURL = (blob) => {
    capturedBlob = blob;
    return 'blob:tgg-game-export-test';
  };
  URL.revokeObjectURL = () => {};
  globalThis.setTimeout = () => 0;
  try {
    const result = await exportGameHTML(options);
    return { result, html: capturedBlob ? await capturedBlob.text() : '' };
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL;
    else delete URL.createObjectURL;
    if (originalRevokeObjectURL) URL.revokeObjectURL = originalRevokeObjectURL;
    else delete URL.revokeObjectURL;
    globalThis.setTimeout = originalSetTimeout;
  }
}

test('GE-01 the active Wave clip becomes a GLB animation targeting rig bones', async () => {
  const studio = setupStudio();
  const wave = playWave(studio);

  const chosen = activeCharacterClip(app.clips, app.project.activeClipId, studio.char);
  assert.equal(chosen, wave);
  const exported = gameAnimationExport(studio.char, chosen);
  assert.ok(exported.info, 'the Wave clip exports an animation');
  assert.equal(exported.info.name, 'Wave');
  assert.equal(exported.info.duration, 2.4, 'clip duration is preserved');
  assert.equal(exported.info.loop, true);
  assert.ok(exported.info.tracks >= 4, `expected bone + expression tracks, got ${exported.info.tracks}`);
  assert.ok(
    exported.warnings.some((warning) => /browRaise/.test(warning)),
    'an expression channel with no blendshape is reported, not dropped silently',
  );

  const built = await buildGameGLB();
  assert.equal(built.ok, true, built.message);
  assert.equal(built.animation.name, 'Wave');
  assert.equal(built.validation.stats.animations, 1);

  const json = glbJson(built.data);
  assert.equal((json.animations || []).length, 1, 'the game GLB carries one animation');
  const nodeNames = (json.nodes || []).map((node) => node.name || '');
  const targets = json.animations[0].channels.map((channel) => nodeNames[channel.target.node]);
  ['UpperArmR', 'ForearmR', 'Head'].forEach((bone) => {
    assert.ok(targets.includes(bone), `the ${bone} bone track survives export (targets: ${[...new Set(targets)].join(', ')})`);
  });
  assert.ok(
    json.animations[0].channels.some((channel) => channel.target.path === 'weights'),
    'the smile blendshape track survives export',
  );
  assert.ok(built.warnings.some((warning) => /browRaise/.test(warning)));
});

test('GE-02 the exported game starts an AnimationMixer and plays the clip in the game loop', async () => {
  const studio = setupStudio();
  playWave(studio);
  const { result, html } = await captureExport({ filename: 'wave-animation.html' });

  assert.equal(result.ok, true);
  assert.equal(result.animation.name, 'Wave');
  assert.equal(result.manifest.animation.name, 'Wave');
  assert.equal(result.manifest.animation.tracks, result.animation.tracks);
  assert.equal(result.avatarBound, true);
  assert.equal(result.manifest.vfx.warnings, 0, 'animation warnings are not counted as VFX warnings');
  assert.match(html, /const ANIMATION_LOOP = true;/);
  assert.match(html, /mixer=new THREE\.AnimationMixer\(boundAvatar \|\| gltf\.scene\)/);
  assert.match(html, /action\.play\(\);/);
  assert.match(html, /if\(mixer\) mixer\.update\(dt\);/);
  assert.match(html, /'animation '\+animationLabel/);
});

test('GE-03 authored Embers VFX exports as a runtime particle system, not a dropped point cloud', async () => {
  const embers = addVfx('embers', { position: [1.5, 0, -2] });
  assert.equal(embers.name, 'Embers FX');

  const built = await buildGameGLB();
  assert.equal(built.ok, true, built.message);
  assert.equal(built.materialReport.skipped.points.length, 0, 'runtime particles are not reported as dropped');
  assert.equal(built.materialReport.runtimePoints.length, 1);
  assert.ok(
    !built.warnings.some((warning) => /point geometry is not exported/.test(warning)),
    'no silent-drop warning for a system the runtime recreates',
  );
  assert.equal(built.particles.length, 1);
  const doc = built.particles[0];
  assert.equal(doc.preset, 'embers');
  assert.equal(doc.count, 420);
  assert.equal(doc.attributes.position.length, doc.count * 3, 'exact particle layout is carried');
  assert.equal(doc.attributes.seed.length, doc.count);
  assert.equal(doc.attributes.scale.length, doc.count);
  assert.deepEqual(doc.transform.position, [1.5, 0, -2]);
  assert.equal(doc.params.blending, 'additive');
  assert.ok(doc.params.size > 0 && doc.params.rise > 0);

  const json = glbJson(built.data);
  const pointPrimitives = (json.meshes || []).flatMap((mesh) =>
    (mesh.primitives || []).filter((primitive) => (primitive.mode ?? 4) === 0),
  );
  assert.equal(pointPrimitives.length, 0, 'Points stay out of the GLB');

  const { result, html } = await captureExport({ filename: 'embers-vfx.html' });
  assert.equal(result.ok, true);
  assert.equal(result.particles, 1);
  assert.equal(result.manifest.vfx.systems, 1);
  assert.equal(result.manifest.vfx.points, 420);
  assert.deepEqual(result.manifest.vfx.presets, ['embers']);
  assert.match(html, /const PARTICLES = \[\{"format":"tgg-game-particles"/);
  assert.match(html, /function createGameParticleSystem\(THREE, def\)/);
  assert.match(html, /scene\.add\(system\); vfxSystems\.push\(system\);/);
  assert.match(html, /vfxTime\+=dt\*\(reduceMotion\?0\.25:1\);/);
  assert.match(html, /vfxSystems\.forEach\(\(system\)=>\{ system\.material\.uniforms\.uTime\.value=vfxTime; \}\);/);
});

test('GE-04 sprite-sheet VFX reports a named fallback instead of vanishing', async () => {
  addVfx('embers', { position: [0, 0, 0], params: { spriteSheet: true, sheetFrames: 4 } });
  const built = await buildGameGLB();
  assert.equal(built.ok, true, built.message);
  assert.ok(
    built.warnings.some((warning) => /Embers FX/.test(warning) && /sprite-sheet/.test(warning)),
    `expected a named sprite-sheet fallback, got: ${built.warnings.join(' | ')}`,
  );
  assert.equal(built.particles[0].extras.spriteSheet, true);
});
