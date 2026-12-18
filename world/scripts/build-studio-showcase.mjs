/**
 * Build the TGG Graphics Studio showcase asset.
 *
 * Authors a real GLB (a neon monolith for The Neon Room forecourt), runs it
 * through the same pipeline the studio uses, and writes both the source and the
 * optimized files plus a measured report. Nothing here is hand-tuned numbers:
 * the report is produced by re-importing the exported GLB.
 *
 *   node scripts/build-studio-showcase.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { inspectObject } from '../src/graphics/inspect.js';
import { MATERIAL_PRESETS } from '../src/graphics/presets.js';
import { processGLB, writeGLB } from '../src/graphics/pipeline.js';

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

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public/assets/studio');

/**
 * The source is authored deliberately flat: neutral grey, no emission. The TGG
 * look is added by the studio pipeline, so the optimized file genuinely looks
 * different from the file it came from rather than merely costing less.
 */
function plainMaterial(name, color, { metalness = 0.1, roughness = 0.85 } = {}) {
  return new THREE.MeshStandardMaterial({ name, color, metalness, roughness });
}

/** A straight neon tube, authored with far more segments than it needs. */
function neonTube(from, to, radius, material, { segments = 200, radial = 6 } = {}) {
  const points = [];
  for (let index = 0; index <= 6; index += 1) {
    points.push(new THREE.Vector3().lerpVectors(from, to, index / 6));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, segments, radius, radial, false);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'neon tube';
  return mesh;
}

function buildMonolith() {
  const group = new THREE.Group();
  group.name = 'TGG Studio Monolith';

  const steel = plainMaterial('painted steel', '#6e737a', { metalness: 0.08, roughness: 0.9 });
  const neon = plainMaterial('neon tube', '#9aa3ab', { metalness: 0.05, roughness: 0.75 });
  const trim = plainMaterial('brushed trim', '#aeb4bb', { metalness: 0.2, roughness: 0.65 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.34, 0.86), steel);
  plinth.name = 'plinth';
  plinth.position.y = 0.17;
  group.add(plinth);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.5, 0.5), trim);
  spine.name = 'spine';
  spine.position.y = 1.4;
  group.add(spine);

  // Eight over-tessellated tubes: the wordmark and its underline.
  const bar = 1.9;
  const top = 2.55;
  const lines = [
    [[-bar, top, 0.1], [-0.55, top, 0.1]],
    [[-0.55, top, 0.1], [-0.55, 1.62, 0.1]],
    [[-0.55, 1.62, 0.1], [0.1, 1.62, 0.1]],
    [[0.1, 1.62, 0.1], [0.1, top, 0.1]],
    [[0.55, top, 0.1], [0.55, 1.62, 0.1]],
    [[0.55, 1.62, 0.1], [bar, 1.62, 0.1]],
    [[0.55, top, 0.1], [bar, top, 0.1]],
    [[-bar, 1.22, 0.1], [bar, 1.22, 0.1]],
  ];
  lines.forEach(([from, to]) => {
    const tube = neonTube(new THREE.Vector3(...from), new THREE.Vector3(...to), 0.045, neon);
    group.add(tube);
  });

  // Fasteners: small, but each was its own draw call in the source.
  const boltGeometry = new THREE.CylinderGeometry(0.035, 0.035, 0.06, 12);
  for (let index = 0; index < 24; index += 1) {
    const bolt = new THREE.Mesh(boltGeometry, trim);
    bolt.name = `bolt-${index}`;
    const column = index % 12;
    const row = Math.floor(index / 12);
    bolt.position.set(-1.62 + column * 0.29, 0.42 + row * 2.05, 0.32);
    bolt.rotation.x = Math.PI / 2;
    group.add(bolt);
  }

  // A lit backing plate, kept because it is visible from the street.
  const backing = new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.1, 0.08, 18, 12, 1), steel);
  backing.name = 'backing';
  backing.position.set(0, 1.86, -0.02);
  group.add(backing);

  return group;
}

const source = buildMonolith();
source.position.y = 0;
const sourceStats = inspectObject(source);
const sourceBuffer = await writeGLB(source);

await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, 'studio-monolith-source.glb'), Buffer.from(sourceBuffer));

const profiles = ['pc', 'mobile'];
const report = {
  format: 'tgg.graphics.showcase.v1',
  date: '2026-11-28',
  asset: 'TGG Studio Monolith',
  authored: sourceStats,
  profiles: {},
};

const SHOWCASE_PRESETS = {
  'painted steel': 'tgg-painted-steel',
  'neon tube': 'tgg-neon-sign',
  'brushed trim': 'tgg-brushed-aluminium',
};

for (const profile of profiles) {
  const result = await processGLB(sourceBuffer, {
    name: 'TGG Studio Monolith',
    profile,
    materialPresets: SHOWCASE_PRESETS,
  });
  if (!result.ok) {
    console.error(`${profile}: ${result.error || result.validation?.errors?.join(' ')}`);
    process.exitCode = 1;
    continue;
  }
  const file = profile === 'pc' ? 'studio-monolith-pc.glb' : 'studio-monolith-mobile.glb';
  await writeFile(path.join(outDir, file), Buffer.from(result.buffer));
  report.profiles[profile] = {
    file,
    label: result.label,
    before: result.before,
    after: result.after,
    diff: result.diff,
    actions: result.actions,
    budgets: result.budgets,
    validation: { ok: result.validation.ok, errors: result.validation.errors },
  };
  console.log(
    `${profile}: draws ${result.diff.drawCalls.before}→${result.diff.drawCalls.after}, ` +
      `tris ${result.diff.triangles.before}→${result.diff.triangles.after}, ` +
      `bytes ${result.diff.bytes.before}→${result.diff.bytes.after}, budgets ${result.budgets.ok ? 'pass' : 'over'}`,
  );
}

report.source = { file: 'studio-monolith-source.glb', bytes: sourceBuffer.byteLength, stats: sourceStats };
report.presets = Object.fromEntries(Object.entries(SHOWCASE_PRESETS).map(([material, id]) => [material, MATERIAL_PRESETS.find((preset) => preset.id === id)?.label || id]));
await writeFile(path.join(outDir, 'studio-monolith-report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`source: draws ${sourceStats.drawCalls}, tris ${sourceStats.triangles}, bytes ${sourceBuffer.byteLength}`);
