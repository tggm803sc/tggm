#!/usr/bin/env node
/**
 * What does the rooftop layer cost?
 *
 * The layer is planned per profile and then folded into the district's static
 * batch, so its real cost is not the number of planned units: it is how many
 * draw calls survive the merge, and how many triangles they carry. This measures
 * both from the real district footprints, with no renderer — the same merge the
 * city runs at load (`mergeStaticProps`), counted.
 *
 * Usage:
 *   node scripts/rooftop-lod-measure.mjs
 *   node scripts/rooftop-lod-measure.mjs --json
 */
import * as THREE from 'three';
import { pathToFileURL } from 'node:url';
import { mergeStaticProps } from '../src/world/game/city.js';
import { createRooftops } from '../src/world/game/rooftop-kit.js';
import { DISTRICT_BUILDINGS } from '../src/world/data/district.js';

const PROFILES = ['ultra', 'pc', 'medium', 'low', 'mobile'];

function trianglesIn(mesh) {
  const geometry = mesh.geometry;
  if (!geometry) return 0;
  return (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
}

/**
 * Build one profile's rooftop layer, run the district's own static merge over
 * it, and count what is left to draw.
 */
export function measureRooftops(profile) {
  const layer = createRooftops({ buildings: DISTRICT_BUILDINGS, profile });
  const before = { meshes: 0, triangles: 0 };
  const sourceMaterials = new Set();
  layer.group.traverse((node) => {
    if (!node.isMesh) return;
    before.meshes += 1;
    before.triangles += trianglesIn(node);
    sourceMaterials.add(node.material);
  });

  const root = new THREE.Group();
  root.add(layer.group);
  mergeStaticProps(root);

  const after = { meshes: 0, triangles: 0 };
  const batchMaterials = new Set();
  root.traverse((node) => {
    if (!node.isMesh) return;
    after.meshes += 1;
    after.triangles += trianglesIn(node);
    batchMaterials.add(node.material);
  });

  return {
    profile: layer.profile,
    plan: layer.stats,
    sourceMeshes: before.meshes,
    sourceTriangles: before.triangles,
    sourceMaterials: sourceMaterials.size,
    drawCalls: after.meshes,
    triangles: after.triangles,
    batchMaterials: batchMaterials.size,
    // Triangles per surviving draw call: how much geometry each unit of the
    // layer's cost buys, which is what a proxy tier would have to improve.
    trianglesPerDrawCall: Math.round(after.triangles / Math.max(1, after.meshes)),
  };
}

export function measureAll() {
  return PROFILES.map((profile) => measureRooftops(profile));
}

function main() {
  const rows = measureAll();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  const widths = [8, 8, 7, 9, 9, 9, 9, 10, 10, 10];
  const line = (cells) => cells.map((cell, index) => String(cell).padEnd(widths[index])).join(' ');
  console.log('\nRooftop layer after the district static merge (no renderer)');
  console.log(line(['profile', 'roofs', 'units', 'srcMeshes', 'srcTris', 'drawCalls', 'triangles', 'materials', 'tris/draw', 'tris/unit']));
  rows.forEach((row) => {
    console.log(line([
      row.profile,
      row.plan.buildings,
      row.plan.total,
      row.sourceMeshes,
      row.sourceTriangles,
      row.drawCalls,
      row.triangles,
      row.batchMaterials,
      row.trianglesPerDrawCall,
      (row.sourceTriangles / Math.max(1, row.plan.total)).toFixed(0),
    ]));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
