#!/usr/bin/env node
/**
 * Phase 6 drive gate fixture: a verified `.tggworld` package placed beside the
 * driven car.
 *
 * The drive gate needs a real world object the car can be driven up to and read
 * back from the renderer — proof that the driving scene is live, not just that a
 * state object changed. This builds the package with the same `buildPackage`
 * the Builder uses and serialises it the way an import expects; the gate hands
 * that text to the game's own `debugDeliverWorldPackage`, so the mount still
 * goes through `deliverPackage` → `stageAsset`, exactly as a delivered asset.
 *
 * Nothing is written to a career, a district asset or the production ledger: the
 * delivery lives in the gate's throwaway browser profile.
 *
 *   node scripts/make-drive-probe-package.mjs [out.json]
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import './lib/dom-shims.mjs';
import { buildPackage, importPackage, serialisePackage } from '../src/graphics/handoff.js';
import { writeGLB } from '../src/graphics/pipeline.js';

const ROOT = process.cwd();
const OUT = process.argv[2] || join(ROOT, 'artifacts/phase6/drive-probe.tggworld.json');

/** A traffic bollard: a short tapered post, geometry only. */
function probeScene() {
  const group = new THREE.Group();
  group.name = 'Phase 6 drive probe';
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 1.1, 12),
    new THREE.MeshStandardMaterial({ name: 'probe-post', color: '#e8552b', roughness: 0.55 }),
  );
  post.name = 'probe-post';
  post.position.y = 0.55;
  group.add(post);
  return group;
}

const source = await writeGLB(probeScene());
const pkg = await buildPackage({
  assetId: 'tgg.qa.drive-probe',
  version: '1.0.0',
  name: 'Phase 6 drive probe',
  createdAt: '2026-12-08T00:00:00.000Z',
  targetProfile: 'pc',
  source: { buffer: source },
  optimized: { buffer: source },
  chains: {
    pc: { levels: [{ index: 0, distance: 0, buffer: source }] },
    android: { levels: [{ index: 0, distance: 0, buffer: source }] },
  },
});
if (!pkg.ok) {
  console.error('BUILD FAIL', JSON.stringify(pkg.errors));
  process.exit(1);
}
pkg.manifest.provenance = {
  source: 'local Builder',
  creator: 'TGG QA',
  license: 'TGG-owned',
  restrictions: '',
};
const text = serialisePackage(pkg);
// The gate sends this text across the browser boundary; it has to verify first.
const reimported = await importPackage(text);
if (!reimported.ok) {
  console.error('IMPORT FAIL', JSON.stringify(reimported.errors));
  process.exit(1);
}
await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, text);
console.log(`PACKAGE ${OUT} bytes=${text.length} asset=${reimported.assetId} version=${reimported.version}`);
