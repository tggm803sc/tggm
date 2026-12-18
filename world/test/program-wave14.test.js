/**
 * Wave 14 — reflection probes, PMREM refresh and HDRI import/export.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROBE_FORMAT,
  PROBE_LIMITS,
  probeDocument,
  probePlan,
  findProbeForPoint,
  probeResolution,
  validateProbeDocument,
} from '../src/vfx/probe-document.js';
import {
  addReflectionProbe,
  captureReflectionProbe,
  listReflectionProbes,
  reflectionProbeReport,
  removeReflectionProbe,
} from '../src/vfx/reflection-probes.js';
import {
  applyEquirectEnvironment,
  environmentDocument,
  environmentPMREMReport,
  refreshEnvironmentPMREM,
  validateEnvironmentAsset,
} from '../src/vfx/environment.js';
import {
  HDRI_FORMAT,
  HDRI_LIMITS,
  buildRadianceFile,
  bytesToBase64,
  cubeFaceCoords,
  equirectDirection,
  hdriDocument,
  parseRadianceHeader,
  rgbeFromRgb,
  sampleCubePixel,
  srgbToLinear,
  validateHdriAsset,
} from '../src/vfx/hdri.js';
import { validateLibraryItem } from '../src/assets/pack.js';

function solidRadiance(width = 8, height = 4, colour = [128, 96, 64]) {
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    rgba.set([...colour, 255], i * 4);
  }
  return buildRadianceFile(width, height, rgba);
}

test('probe documents clamp to the supported range and validate', () => {
  const probe = probeDocument({
    id: 'probe_a',
    name: 'Stage',
    position: { x: 1, y: 2, z: 3 },
    radius: 99,
    resolution: 100,
    intensity: 9,
  });
  assert.deepEqual(probe.position, [1, 2, 3]);
  assert.equal(probe.radius, PROBE_LIMITS.maxRadius);
  assert.equal(probe.intensity, PROBE_LIMITS.maxIntensity);
  assert.equal(probe.resolution, 128, 'resolution rounds to a power of two inside the limit');
  assert.equal(probeResolution(1), PROBE_LIMITS.minResolution);
  assert.equal(probeResolution(9999), PROBE_LIMITS.maxResolution);
  assert.equal(probe.format, PROBE_FORMAT);

  assert.equal(validateProbeDocument(probe).ok, true, validateProbeDocument(probe).errors.join(' '));
  assert.equal(validateProbeDocument(null).ok, false);
  assert.equal(validateProbeDocument({ ...probe, format: 'nope' }).ok, false);
  assert.equal(validateProbeDocument({ ...probe, version: 99 }).ok, false);
  assert.equal(validateProbeDocument({ ...probe, position: [0, 1] }).ok, false);
  assert.equal(validateProbeDocument({ ...probe, radius: 0.1 }).ok, false);
  assert.equal(validateProbeDocument({ ...probe, resolution: 24 }).ok, false);
  assert.equal(validateProbeDocument({ ...probe, intensity: -1 }).ok, false);
});

test('nearest covering probe wins and disabled probes are ignored', () => {
  const near = probeDocument({ id: 'near', name: 'Near', position: [1, 0, 0], radius: 4 });
  const far = probeDocument({ id: 'far', name: 'Far', position: [0, 0, 0], radius: 20 });
  const edge = probeDocument({ id: 'edge', name: 'Edge', position: [10, 0, 0], radius: 2 });

  assert.equal(findProbeForPoint([far, near], [1, 0, 0]).id, 'near');
  assert.equal(findProbeForPoint([far], [1, 0, 0]).id, 'far');
  assert.equal(findProbeForPoint([near], [9, 0, 0]), null, 'a point outside every radius has no probe');
  assert.equal(findProbeForPoint([{ ...near, enabled: false }], [0, 0, 0]), null);

  const targets = [
    { name: 'Inside', position: { x: 0.5, y: 0, z: 0 } },
    { name: 'Outer', position: { x: 10, y: 0, z: 0 } },
    { name: 'Nowhere', position: { x: -40, y: 0, z: 0 } },
    { name: 'No position' },
  ];
  const plan = probePlan([near, far, edge], targets);
  assert.deepEqual(plan.map((entry) => [entry.target.name, entry.probe.id]), [
    ['Inside', 'near'],
    ['Outer', 'edge'],
  ]);
});

test('reflection probes capture needs a renderer and persist through the environment', () => {
  const added = addReflectionProbe({ name: 'Rig probe', position: [2, 1, 0], radius: 5 });
  assert.equal(added.ok, true, added.message);
  assert.equal(reflectionProbeReport().count >= 1, true);
  assert.equal(listReflectionProbes().some((probe) => probe.id === added.probe.id), true);

  const capture = captureReflectionProbe(added.probe.id);
  assert.equal(capture.ok, false);
  assert.equal(capture.reason, 'no-renderer');

  const env = environmentDocument();
  assert.equal(validateEnvironmentAsset(env).ok, true, validateEnvironmentAsset(env).errors.join(' '));
  assert.equal(Array.isArray(env.probes), true);

  const removed = removeReflectionProbe(added.probe.id);
  assert.equal(removed.ok, true);
  assert.equal(listReflectionProbes().some((probe) => probe.id === added.probe.id), false);
});

test('environment documents reject broken or excessive probe lists', () => {
  const base = environmentDocument();
  const good = probeDocument({ id: 'p1', name: 'One', position: [0, 1, 0], radius: 6 });
  assert.equal(validateEnvironmentAsset({ ...base, probes: [good] }).ok, true);
  assert.equal(validateEnvironmentAsset({ ...base, probes: 'nope' }).ok, false);
  assert.equal(validateEnvironmentAsset({ ...base, probes: [{ ...good, format: 'x' }] }).ok, false);
  assert.match(
    validateEnvironmentAsset({ ...base, probes: [{ ...good, format: 'x' }] }).errors.join(' '),
    /Reflection probe 1/,
  );
  const many = Array.from({ length: PROBE_LIMITS.maxProbes + 1 }, (_, index) => ({ ...good, id: `p${index}` }));
  assert.match(validateEnvironmentAsset({ ...base, probes: many }).errors.join(' '), /At most/);
});

test('PMREM refresh reports its guard state without a renderer', () => {
  const report = environmentPMREMReport();
  assert.equal(report.rendererReady, false);
  assert.equal(report.hasMap, false);
  const refresh = refreshEnvironmentPMREM({ reason: 'test' });
  assert.equal(refresh.ok, false);
  assert.equal(refresh.reason, 'no-renderer');
  assert.equal(applyEquirectEnvironment(null).ok, false);
});

test('Radiance headers, RGBE bytes and file layout are correct', () => {
  const file = solidRadiance(4, 2, [255, 255, 255]);
  const header = parseRadianceHeader(file);
  assert.equal(header.ok, true, header.errors?.join(' '));
  assert.equal(header.width, 4);
  assert.equal(header.height, 2);
  assert.equal(header.format, '32-bit_rle_rgbe');
  assert.equal(header.signature, '#?RADIANCE');

  const headerLength = new TextEncoder().encode('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 2 +X 4\n').length;
  assert.equal(file.length, headerLength + 4 * 2 * 4, 'one RGBE quad per pixel');

  assert.deepEqual(rgbeFromRgb(1, 1, 1), [128, 128, 128, 129]);
  assert.deepEqual(rgbeFromRgb(0, 0, 0), [0, 0, 0, 0]);
  assert.deepEqual(rgbeFromRgb(0.5, 0.25, 0), [128, 64, 0, 128]);
  assert.equal(srgbToLinear(0), 0);
  assert.equal(srgbToLinear(255 / 255), 1);

  assert.equal(parseRadianceHeader(new Uint8Array([1, 2, 3])).ok, false);
  assert.equal(parseRadianceHeader(new TextEncoder().encode('#?RADIANCE\nFORMAT=x\n')).ok, false);
});

test('equirectangular directions sample the matching cube faces', () => {
  const faces = Array.from({ length: 6 }, (_, face) => ({
    size: 2,
    pixels: new Uint8Array(2 * 2 * 4).fill(face * 10),
  }));
  const colours = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  colours.forEach((direction, face) => {
    assert.equal(cubeFaceCoords(direction).face, face);
    assert.equal(sampleCubePixel(faces, direction)[0], face * 10);
  });

  const centre = equirectDirection(0.5, 0.5);
  assert.ok(Math.abs(centre[0] - 1) < 1e-6 && Math.abs(centre[1]) < 1e-6 && Math.abs(centre[2]) < 1e-6);
  const left = equirectDirection(0, 0.5);
  assert.ok(Math.abs(left[0] + 1) < 1e-6, 'u = 0 looks along -X');
  const top = equirectDirection(0.5, 0);
  assert.ok(Math.abs(top[1] - 1) < 1e-6, 'v = 0 is the top of the panorama');
});

test('HDRI assets validate before they reach the environment', () => {
  const file = solidRadiance(16, 8);
  const asset = hdriDocument({
    name: 'Rooftop',
    dataUrl: `data:image/vnd.radiance;base64,${bytesToBase64(file)}`,
    width: 16,
    height: 8,
  });
  assert.equal(asset.format, HDRI_FORMAT);
  assert.equal(asset.bytes, file.length);
  assert.equal(validateHdriAsset(asset).ok, true, validateHdriAsset(asset).errors.join(' '));
  assert.equal(validateHdriAsset({ ...asset, format: 'x' }).ok, false);
  assert.equal(validateHdriAsset({ ...asset, version: 99 }).ok, false);
  assert.equal(validateHdriAsset({ ...asset, dataUrl: 'not-a-data-url' }).ok, false);
  assert.equal(validateHdriAsset({ ...asset, width: 0 }).ok, false);
  assert.equal(validateHdriAsset({ ...asset, width: HDRI_LIMITS.maxWidth + 2 }).ok, false);
  assert.equal(validateHdriAsset({ ...asset, name: '' }).ok, false);

  assert.equal(validateLibraryItem({ kind: 'hdri', name: 'Rooftop', payload: asset }).ok, true);
  assert.equal(
    validateLibraryItem({ kind: 'hdri', name: 'Rooftop', payload: { ...asset, format: 'x' } }).ok,
    false,
  );
});
