/**
 * Wave 19 — texture compression hints, extension report and GLB fallbacks.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { textureMemoryReport } from '../src/create/materials.js';
import {
  COMPRESSION_TARGETS,
  compressionTarget,
  formatCompressionReport,
  textureCompressionHint,
  textureCompressionReport,
} from '../src/create/texture-compression.js';
import { assetExtensionReport, GLTF_EXTENSIONS, validateObject3D } from '../src/assets/validate.js';
import { buildFallbackReport, formatFallbackReport } from '../src/assets/glb-report.js';

const PNG_2X2 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGM4UaHxH4QZYAwAVeQJnSX+ek8AAAAASUVORK5CYII=';

beforeEach(() => {
  setupStudio();
});

test('compression targets follow the render profile', () => {
  assert.equal(compressionTarget('desktop').format, 's3tc');
  assert.equal(compressionTarget('cinematic').format, 's3tc');
  assert.equal(compressionTarget('mobile').format, 'astc');
  assert.equal(compressionTarget('battery').format, 'astc');
  assert.equal(compressionTarget('unknown').format, 's3tc');
  assert.equal(COMPRESSION_TARGETS.mobile.opaqueBpp, 1);
});

test('a compression hint estimates VRAM savings and portability warnings', () => {
  const opaque = textureCompressionHint({ width: 1024, height: 1024, profile: 'desktop' });
  assert.equal(opaque.format, 's3tc');
  assert.equal(opaque.variant, 'opaque');
  assert.equal(opaque.uncompressedBytes, 4 * 1024 * 1024);
  assert.equal(opaque.compressedBytes, 512 * 1024);
  assert.equal(opaque.savings, 0.875);

  const alpha = textureCompressionHint({ width: 1024, height: 1024, alpha: true, profile: 'desktop' });
  assert.equal(alpha.compressedBytes, 1024 * 1024, 'alpha uses DXT5');
  assert.equal(alpha.variant, 'alpha');

  const astc = textureCompressionHint({ width: 1024, height: 1024, profile: 'mobile' });
  assert.equal(astc.format, 'astc');
  assert.equal(astc.compressedBytes, 1024 * 1024);

  const npot = textureCompressionHint({ width: 300, height: 200, profile: 'mobile' });
  assert.ok(npot.warnings.some((warning) => /Non-power-of-two/.test(warning)));
  const large = textureCompressionHint({ width: 4096, height: 1024, profile: 'mobile' });
  assert.ok(large.warnings.some((warning) => /Over 2048 px/.test(warning)));
  const unknown = textureCompressionHint({});
  assert.equal(unknown.width, null);
  assert.equal(unknown.savings, 0);
  assert.ok(unknown.warnings.some((warning) => /dimensions are unknown/.test(warning)));
});

test('compression report aggregates real texture memory slots', () => {
  const memory = textureMemoryReport({ map: PNG_2X2, alphaMap: PNG_2X2 });
  assert.equal(memory.count, 2);
  const report = textureCompressionReport(memory.slots, { profile: 'desktop' });
  assert.equal(report.count, 2);
  assert.equal(report.format, 's3tc');
  assert.equal(report.totalUncompressedBytes, 2 * 2 * 2 * 4);
  assert.equal(report.totalCompressedBytes, 2 + 4, 'opaque 0.5 bpp plus alpha 1 bpp');
  assert.ok(Math.abs(report.savings - 0.8125) < 0.001);
  assert.match(formatCompressionReport(report), /2 textures · S3TC \/ DXT saves 81% VRAM/);
  assert.equal(formatCompressionReport(textureCompressionReport([])), 'No textures to compress.');
});

test('extension report names the glTF extensions a selection needs', () => {
  const plain = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  assert.equal(assetExtensionReport(plain).count, 0);

  const physical = new THREE.MeshPhysicalMaterial({
    clearcoat: 1,
    transmission: 0.4,
    anisotropy: 0.6,
    emissiveIntensity: 2,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), physical);
  const report = assetExtensionReport(mesh);
  assert.equal(report.count, 4);
  assert.deepEqual(report.required.sort(), [
    GLTF_EXTENSIONS.anisotropy,
    GLTF_EXTENSIONS.clearcoat,
    GLTF_EXTENSIONS.emissiveStrength,
    GLTF_EXTENSIONS.transmission,
  ].sort());
  assert.equal(report.supported, true);

  const light = new THREE.PointLight();
  assert.deepEqual(assetExtensionReport(light).required, [GLTF_EXTENSIONS.lights]);

  const shader = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial());
  const shaderReport = assetExtensionReport(shader);
  assert.equal(shaderReport.supported, false);
  assert.equal(shaderReport.unsupported[0].feature, 'Custom shader material');

  const points = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
  assert.equal(assetExtensionReport(points).unsupported[0].feature, 'Points geometry');
});

test('validateObject3D carries the extension report', () => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshPhysicalMaterial({ clearcoat: 0.5 }));
  const result = validateObject3D(mesh);
  assert.equal(result.ok, true);
  assert.equal(result.extensions.count, 1);
  assert.equal(result.extensions.required[0], GLTF_EXTENSIONS.clearcoat);
});

test('GLB fallback report makes conversions and skipped objects explicit', () => {
  const empty = buildFallbackReport({});
  assert.equal(empty.total, 0);
  assert.equal(empty.summary, 'No GLB fallbacks.');
  assert.equal(formatFallbackReport(empty), 'No GLB fallbacks.');

  const report = buildFallbackReport({
    conversions: [{ object: 'Stage Ball', graph: 'Neon', color: '#22ccff', roughness: 0.5, metalness: 0.1, opacity: 1 }],
    skipped: {
      shaderMeshes: [{ object: 'Custom Mesh', material: 'Raw shader' }],
      points: [{ object: 'Embers' }],
    },
  });
  assert.equal(report.total, 3);
  assert.equal(report.converted, 1);
  assert.equal(report.skipped, 2);
  assert.match(report.fallbacks[0].detail, /PBR fallback #22ccff/);
  assert.match(report.warnings[1], /Raw shader/);
  assert.match(report.summary, /3 export fallbacks/);
  assert.equal(formatFallbackReport(report), '3 GLB fallbacks (1 converted, 2 skipped).');
});

test('a shader graph conversion is reported as a converted fallback', () => {
  const report = buildFallbackReport({
    conversions: [{ object: 'Ball', graph: 'Glass', color: '#ffffff', roughness: 0.5, metalness: 0.1, opacity: 0.4 }],
  });
  assert.equal(report.total, 1);
  assert.equal(report.converted, 1);
  assert.equal(report.skipped, 0);
  assert.match(report.warnings[0], /opacity 0.4/);
  assert.equal(formatFallbackReport(report), '1 GLB fallback (1 converted).');
});
