import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { auditScene, sceneIsClean } from '../src/world/game/spatial-audit.js';
import { validateRealisticDoors } from '../src/world/game/door-system.js';

test('apartment scene builds with realistic doors and passes spatial audit', (t) => {
  const scene = buildApartments({ settings: { dynamicLights: 0 } });

  // Collect meshes with tags/positions for the audit. Named props that the
  // static batch merged are audited through the world box their anchor records,
  // so merging never removes a prop from the audit.
  const meshes = [];
  scene.root.traverse((node) => {
    if (node.isMesh && node.name) meshes.push(node);
    const bounds = node.userData?.mergedBounds;
    if (!bounds) return;
    meshes.push({
      name: node.name,
      position: {
        x: (bounds.minX + bounds.maxX) / 2,
        y: (bounds.minY + bounds.maxY) / 2,
        z: (bounds.minZ + bounds.maxZ) / 2,
      },
      geometry: {
        parameters: {
          width: bounds.maxX - bounds.minX,
          height: bounds.maxY - bounds.minY,
          depth: bounds.maxZ - bounds.minZ,
        },
      },
      userData: { tag: node.name },
    });
  });

  const bounds = scene.bounds || { minX: -32, maxX: 32, minZ: -24, maxZ: 30 };
  const result = auditScene({ meshes, colliders: scene.colliders, bounds, groundY: 0 });

  // The apartment scene should be free of placement defects.
  assert.ok(sceneIsClean(result), `spatial defects found: ${JSON.stringify(result.defects.slice(0, 5))}`);
  assert.equal(result.summary.total, 0);

  // Realistic doors validate cleanly (cardinal headings, open in range).
  const doorNames = ['front-entrance', 'unit-2b-entrance', 'unit-2b-bedroom'];
  const doors = [];
  scene.root.traverse((node) => {
    if (node.name && doorNames.includes(node.name.replace('door-', ''))) {
      doors.push({ group: node });
    }
  });
  assert.equal(doors.length, 3, 'all three realistic doors are present');
  const problems = validateRealisticDoors(doors);
  assert.equal(problems.length, 0, `door validation problems: ${problems.join(', ')}`);
});

test('apartment door colliders do not overlap wall colliders at spawn', (t) => {
  const scene = buildApartments({ settings: { dynamicLights: 0 } });
  const meshes = [];
  scene.root.traverse((node) => { if (node.isMesh && node.name) meshes.push(node); });
  const bounds = scene.bounds || { minX: -32, maxX: 32, minZ: -24, maxZ: 30 };
  const result = auditScene({ meshes, colliders: scene.colliders, bounds, groundY: 0 });
  const overlapping = result.defects.filter((d) => d.type === 'overlapping');
  assert.equal(overlapping.length, 0, `overlaps: ${overlapping.map((d) => d.message).join('; ')}`);
});
