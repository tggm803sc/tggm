/**
 * Phase 4 scan pipeline coverage.
 *
 * These tests cover the deterministic parts of the pipeline: capability
 * reporting, capture coverage rejection, scale/orientation, geometry cleanup,
 * polygon reduction, body measurement and scan metadata persistence. The
 * browser check covers real image segmentation, texture baking and GLB bytes.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { app } from '../src/core/state.js';
import { view } from '../src/core/scene.js';
import { depthCapabilities, inspectDepthTrack } from '../src/scan/depth.js';
import {
  applyScanScaleAndOrientation,
  captureCoverage,
  cleanScanGeometry,
  evaluateCaptureSet,
  scanResolutionForBudget,
} from '../src/scan/reconstruction.js';
import { bodyParamsFromScan, createRiggedCharacterFromBodyScan } from '../src/scan/bodyfit.js';
import { hasUsableIntersection } from '../src/scan/silhouette.js';
import { frameFingerprint, frameIsUnusable, framesAreDuplicates } from '../src/scan/capture.js';
import { insertSerialized, serializeObjectForLibrary } from '../src/core/project.js';

beforeEach(() => {
  setupStudio();
});

function fakePrepared({ width = 100, height = 100, ratio = 0.25, color = [120, 90, 70] } = {}) {
  const mask = new Uint8Array(width * height);
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    pixels[i * 4] = 242;
    pixels[i * 4 + 1] = 242;
    pixels[i * 4 + 2] = 242;
    pixels[i * 4 + 3] = 255;
  }
  const x0 = Math.floor(width * 0.32);
  const x1 = Math.ceil(width * 0.68);
  const y0 = Math.floor(height * 0.18);
  const y1 = Math.ceil(height * 0.82);
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      mask[y * width + x] = 1;
      const p = (y * width + x) * 4;
      pixels[p] = color[0];
      pixels[p + 1] = color[1];
      pixels[p + 2] = color[2];
    }
  }
  return {
    mask,
    pixels,
    width,
    height,
    foregroundRatio: ratio,
    background: [242, 242, 242],
  };
}

function evenShots(count = 12) {
  return Array.from({ length: count }, (_, i) => ({ angle: (i / count) * Math.PI * 2, source: 'camera' }));
}

test('depth reporting never invents a native depth path', () => {
  const noCamera = depthCapabilities({}, { isSecureContext: true, location: { protocol: 'https:', hostname: 'x' } });
  assert.equal(noCamera.supported, false);
  assert.equal(noCamera.mode, 'rgb-fallback');

  const depthConstraintOnly = depthCapabilities(
    { mediaDevices: { getUserMedia() {}, getSupportedConstraints: () => ({ depth: true }) }, xr: {} },
    { isSecureContext: true, location: { protocol: 'https:', hostname: 'x' } },
  );
  assert.equal(depthConstraintOnly.supported, false);
  assert.equal(depthConstraintOnly.depthConstraint, true);
  assert.match(depthConstraintOnly.reason, /depth-frame adapter|No browser-exposed/);

  const realTrack = inspectDepthTrack({
    getCapabilities: () => ({ depth: true }),
    getSettings: () => ({ depth: 1 }),
  });
  assert.equal(realTrack.supported, true);
  assert.match(realTrack.reason, /depth-capable/);
});

test('capture coverage rejects too few views and orbit gaps', () => {
  const full = captureCoverage(evenShots(12));
  assert.equal(full.views, 12);
  assert.equal(full.complete, true);
  assert.ok(full.coveragePct > 90);

  const prepared = evenShots(4).map(() => fakePrepared());
  const ok = evaluateCaptureSet(prepared, { shots: evenShots(4) });
  assert.equal(ok.ok, true);

  const sparse = evaluateCaptureSet(prepared.slice(0, 3), { shots: evenShots(3) });
  assert.equal(sparse.ok, false);
  assert.match(sparse.errors.join(' '), /at least 4 views/);

  const clustered = evenShots(4).map((shot, i) => ({ ...shot, angle: i * 0.1 }));
  const gap = evaluateCaptureSet(prepared, { shots: clustered });
  assert.equal(gap.ok, false);
  assert.match(gap.errors.join(' '), /Coverage gap/);

  const emptyMask = [fakePrepared({ ratio: 0.001 }), ...prepared.slice(1)];
  assert.equal(evaluateCaptureSet(emptyMask, { shots: evenShots(4) }).ok, false);
});

test('scan scale is metric only with a reference and orientation is baked', () => {
  const geometry = new THREE.BoxGeometry(2, 4, 2);
  const scaled = applyScanScaleAndOrientation(geometry, { referenceSize: 2, axis: 'y', rotation: { y: 90 } });
  assert.equal(scaled.metric, true);
  assert.equal(scaled.unit, 'm');
  assert.ok(Math.abs(scaled.size.y - 2) < 1e-5);
  geometry.computeBoundingBox();
  assert.ok(Math.abs(geometry.boundingBox.min.y) < 1e-6, 'grounded scan starts at y=0');

  const relative = applyScanScaleAndOrientation(new THREE.BoxGeometry(2, 4, 2), {});
  assert.equal(relative.metric, false);
  assert.equal(relative.unit, 'relative');
  assert.ok(Math.abs(Math.max(relative.size.x, relative.size.y, relative.size.z) - 2.05) < 1e-5);
});

test('scan cleanup removes degenerate triangles and the polygon budget lowers carve resolution', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, 1, 0, 0, 0, 1, 0,
    1, 1, 0, 2, 0, 0, 2, 1, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 0, 2, 3, 4, 5]);
  const cleaned = cleanScanGeometry(geometry);
  assert.equal(cleaned.removedTriangles, 1);
  assert.equal(cleaned.triangles, 2);

  // A lower budget carves a coarser grid, so texture UVs are baked on the
  // final mesh and never decimated after the fact.
  assert.equal(scanResolutionForBudget(46, 1), 46);
  assert.equal(scanResolutionForBudget(46, 0.7), 38);
  assert.ok(scanResolutionForBudget(46, 0.25) < scanResolutionForBudget(46, 0.7));
  assert.equal(scanResolutionForBudget(46, 0), 21);
  assert.equal(scanResolutionForBudget(10, 1), 18);
});

test('body proportions come from the segmented silhouette and preserve scale honesty', () => {
  const prepared = fakePrepared({ color: [190, 140, 100] });
  const measured = bodyParamsFromScan([prepared], { referenceHeight: 1.82 });
  assert.equal(measured.height, 1.82);
  assert.equal(measured.measurements.heightKnown, true);
  assert.equal(measured.measurements.referenceHeightM, 1.82);
  assert.ok(measured.shoulders > 0.2 && measured.shoulders < 0.9);
  assert.ok(measured.hips > 0.2 && measured.hips < 0.9);
  assert.match(measured.skin, /^#[0-9a-f]{6}$/);

  const estimated = bodyParamsFromScan([prepared], {});
  assert.equal(estimated.measurements.heightKnown, false);
  assert.equal(estimated.measurements.referenceHeightM, null);
  assert.equal(estimated.height, 1.75);
});

test('scan metadata and raw geometry survive library serialization', () => {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1, 0.5),
    new THREE.MeshStandardMaterial({ color: '#617b7e' }),
  );
  mesh.name = 'Measured Scan';
  mesh.userData.scan = {
    kind: 'object',
    views: 12,
    texture: { method: 'cylindrical-source-atlas' },
    transform: { metric: true, referenceSize: 0.8 },
  };
  const payload = serializeObjectForLibrary(mesh);
  const restored = insertSerialized(payload);
  assert.equal(restored.name, 'Measured Scan');
  assert.equal(restored.userData.scan.kind, 'object');
  assert.equal(restored.userData.scan.views, 12);
  assert.equal(restored.userData.scan.texture.method, 'cylindrical-source-atlas');
  view.world.remove(restored);
  app.registry.delete(restored.userData.id);
});

test('video frame validation rejects blank and duplicate frames', () => {
  const flat = new Uint8ClampedArray(32 * 32 * 4).fill(180);
  const blank = frameFingerprint(flat, 32, 32);
  assert.equal(frameIsUnusable(blank), true);

  const striped = (offset) => {
    const pixels = new Uint8ClampedArray(32 * 32 * 4);
    for (let i = 0; i < 32 * 32; i += 1) {
      const value = (i + offset) % 2 === 0 ? 20 : 240;
      pixels[i * 4] = value;
      pixels[i * 4 + 1] = value;
      pixels[i * 4 + 2] = value;
      pixels[i * 4 + 3] = 255;
    }
    return pixels;
  };
  const a = frameFingerprint(striped(0), 32, 32);
  const b = frameFingerprint(striped(1), 32, 32);
  assert.equal(frameIsUnusable(a), false);
  assert.equal(framesAreDuplicates(a, a), true);
  assert.equal(framesAreDuplicates(a, b), false);
  assert.equal(framesAreDuplicates(a, blank), false);
});

test('thin subjects with a real intersection are not rejected as empty carves', () => {
  // A 54³ carve of the T-pose body fixture occupies 1,660 voxels. The old
  // N*N*0.6 guard required 1,750 and rejected a valid multi-view capture.
  assert.equal(hasUsableIntersection(1660, 54), true);
  assert.equal(hasUsableIntersection(878, 46), true);
  assert.equal(hasUsableIntersection(0, 54), false);
  assert.equal(hasUsableIntersection(12, 54), false);
  assert.equal(hasUsableIntersection(54, 54), true);
});

test('body character creation surfaces a failed raw-scan catalog save', async () => {
  const result = { prepared: [fakePrepared()], stats: { triangles: 42 }, scan: { sessionId: 'session-1' } };
  const before = app.characters.size;
  let saveAttempts = 0;
  await assert.rejects(
    createRiggedCharacterFromBodyScan(result, {
      name: 'Scan Subject',
      saveRaw: async () => {
        saveAttempts += 1;
        throw new Error('quota exceeded');
      },
    }),
    /Raw body scan could not be saved.*quota exceeded.*Character creation stopped/,
  );
  assert.equal(saveAttempts, 1, 'the raw scan save was attempted');
  assert.equal(app.characters.size, before, 'no character is created when the raw scan cannot be saved');

  await assert.rejects(
    createRiggedCharacterFromBodyScan(result, { name: 'No saver' }),
    /must be saved to the shared catalog/,
  );
});
