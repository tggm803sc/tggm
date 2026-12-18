/**
 * Wild Kingdom, as a third-person 3D environment.
 *
 * A real place rather than a board: savanna ground, a trail worn through the
 * grass, a watering hole, acacias, three rune pedestals, a chest, a shrine on a
 * low stone platform, and a stone portal back to the house. The wildlife stands
 * in it and the session raises threat when you walk too close, using the same
 * `mystic/wild3d.js` state the tests exercise.
 *
 * Movement, collision and the camera are the existing foot systems — this file
 * only supplies geometry, surfaces and anchors.
 */
import * as THREE from 'three';
import { box, material } from './meshes.js';
import { WILD_KINGDOM, wildLandmarks, wildScatter } from '../mystic/wild3d.js';

const mark = wildLandmarks();

function ground(root) {
  root.add(box(72, 0.16, 60, material('#4f6435', { roughness: 1 }), [0, -0.08, 0]));
  // One continuous worn trail. Separate slabs read as a staircase under the
  // sun; a single strip reads as ground.
  root.add(box(3.6, 0.02, 42, material('#8f7a4a', { roughness: 1 }), [0, 0.015, 0]));
  for (let i = 0; i < 8; i += 1) {
    root.add(box(1.2, 0.02, 1.2, material('#9a8554', { roughness: 1 }), [(i % 2 ? 1 : -1) * 1.4, 0.016, 16 - i * 4.4]));
  }
  // Watering hole, west of the trail.
  root.add(box(12, 0.05, 9, material('#2c4f52', { metalness: 0.2, roughness: 0.25 }), [-19, 0.02, -2]));
  for (let i = 0; i < 7; i += 1) {
    root.add(box(1.2, 0.22, 1.2, material('#6b5b3f', { roughness: 1 }), [-25 + i * 2, 0.11, 2.4 + (i % 2) * 0.6]));
  }
}

function acacia(root, x, z, scale) {
  root.add(box(0.34 * scale, 2.6 * scale, 0.34 * scale, material('#4a3826'), [x, 1.3 * scale, z]));
  const canopy = box(3.6 * scale, 0.7 * scale, 3.0 * scale, material('#4f5f2f', { roughness: 1 }), [x, 2.9 * scale, z]);
  canopy.rotation.y = 0.3;
  root.add(canopy);
}

function animal(root, row) {
  const group = new THREE.Group();
  const color = row.kind === 'lion' ? '#a98b5a'
    : row.kind === 'elephant' ? '#77736e'
      : row.kind === 'giraffe' ? '#b58a4a'
        : row.kind === 'parrot' ? '#3f8a6a'
          : '#9a7f5a';
  if (row.kind === 'parrot') {
    group.add(box(0.35, 0.4, 0.35, material(color), [0, 1.5, 0]));
    group.add(box(0.12, 0.5, 0.12, material('#e9c46a'), [0, 1.2, 0]));
  } else {
    const length = row.kind === 'elephant' ? 3.2 : row.kind === 'giraffe' ? 2.4 : 2.0;
    const height = row.kind === 'elephant' ? 1.7 : row.kind === 'giraffe' ? 2.2 : 1.0;
    group.add(box(1.1, height, length, material(color, { roughness: 0.95 }), [0, height / 2 + 0.6, 0]));
    for (const dz of [-length / 3, length / 3]) {
      for (const dx of [-0.4, 0.4]) {
        group.add(box(0.22, 0.65, 0.22, material(color), [dx, 0.32, dz]));
      }
    }
    // Head, and for the giraffe a neck.
    if (row.kind === 'giraffe') {
      group.add(box(0.35, 1.9, 0.35, material(color), [0, 2.6, length / 2 + 0.2]));
      group.add(box(0.5, 0.4, 0.7, material(color), [0, 3.6, length / 2 + 0.35]));
    } else if (row.kind === 'elephant') {
      group.add(box(0.9, 0.9, 0.7, material('#8a8580'), [0, 2.1, length / 2 + 0.1]));
      group.add(box(0.2, 1.2, 0.2, material('#8a8580'), [0, 1.4, length / 2 + 0.5]));
    } else {
      // A cat reads as a cat because of the mane and the tail, not the head box.
      group.add(box(1.25, 0.85, 0.6, material('#8a6a3e'), [0, 1.45, length / 2 + 0.05]));
      group.add(box(0.55, 0.45, 0.55, material(color), [0, 1.4, length / 2 + 0.35]));
      group.add(box(0.12, 0.12, 1.1, material(color), [0, 1.3, -length / 2 - 0.45]));
    }
  }
  group.position.set(row.x, 0, row.z);
  group.rotation.y = Math.atan2(-row.x, 18 - row.z);
  root.add(group);
  return group;
}

function shrine(root) {
  const { x, z } = mark.shrine;
  root.add(box(9, 0.34, 7, material('#7d7668', { roughness: 0.9 }), [x, 0.17, z]));
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2;
    root.add(box(0.5, 2.1, 0.5, material('#8a8272'), [x + Math.cos(angle) * 3.2, 1.05, z + Math.sin(angle) * 2.4]));
  }
  // Altar stone with a glowing seam.
  root.add(box(1.8, 1.1, 1.4, material('#5f5a50'), [x, 0.9, z]));
  root.add(box(1.5, 0.06, 1.1, new THREE.MeshBasicMaterial({ color: '#e9c46a' }), [x, 1.48, z]));
  const light = new THREE.PointLight('#e9c46a', 8, 10, 2);
  light.position.set(x, 2.2, z);
  root.add(light);
}

function pedestals(root) {
  return mark.pedestals.map((row) => {
    root.add(box(1.1, 0.9, 1.1, material('#6f6a5e'), [row.x, 0.45, row.z]));
    const rune = box(0.6, 0.06, 0.6, new THREE.MeshBasicMaterial({ color: row.active ? '#e9c46a' : '#3a4a3a' }), [row.x, 0.93, row.z]);
    rune.name = `rune-${row.id}`;
    root.add(rune);
    const light = new THREE.PointLight('#e9c46a', 3, 5, 2);
    light.position.set(row.x, 1.3, row.z);
    light.visible = false;
    light.name = `rune-light-${row.id}`;
    root.add(light);
    return { id: row.id, rune, light };
  });
}

function chest(root) {
  const { x, z } = mark.chest;
  root.add(box(1.3, 0.8, 0.9, material('#5a3f2c'), [x, 0.4, z]));
  root.add(box(1.35, 0.18, 0.95, material('#8a6a3a', { metalness: 0.3 }), [x, 0.9, z]));
  root.add(box(0.18, 0.22, 0.06, material('#d8b073', { metalness: 0.6 }), [x, 0.62, z + 0.48]));
}

function portal(root) {
  const { x, z } = mark.portal;
  root.add(box(6.2, 0.3, 2.4, material('#6a6358'), [x, 0.15, z]));
  for (const side of [-1, 1]) {
    root.add(box(0.7, 4.2, 0.7, material('#7a7264'), [x + side * 2.1, 2.1, z]));
  }
  root.add(box(5.0, 0.7, 0.8, material('#7a7264'), [x, 4.3, z]));
  const veil = box(3.6, 3.4, 0.08, new THREE.MeshBasicMaterial({ color: '#9be7c4', transparent: true, opacity: 0.35 }), [x, 1.9, z]);
  veil.name = 'portal-veil';
  root.add(veil);
  const light = new THREE.PointLight('#9be7c4', 10, 12, 2);
  light.position.set(x, 2.0, z - 0.8);
  root.add(light);
}

export function buildWildKingdom({ settings = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'scene-wild-kingdom';
  const colliders = [];

  ground(root);
  shrine(root);
  pedestals(root);
  chest(root);
  portal(root);

  for (const item of wildScatter({ count: 110 })) {
    if (item.kind === 'rock') {
      root.add(box(1.1 * item.scale, 0.8 * item.scale, 1.1 * item.scale, material('#77705f', { roughness: 1 }), [item.x, 0.4 * item.scale, item.z]));
    } else {
      acacia(root, item.x, item.z, item.scale);
    }
  }
  // Acacias along both shoulders of the trail, so the walk is through the
  // kingdom rather than across an empty field.
  for (let i = 0; i < 7; i += 1) {
    const z = 17 - i * 5.4;
    acacia(root, -6.5 - (i % 2) * 1.8, z, 0.95 + (i % 3) * 0.08);
    acacia(root, 6.4 + (i % 2) * 2.1, z - 2.2, 1.0 + (i % 2) * 0.1);
  }
  // Tall grass clumps either side of the worn line.
  for (let i = 0; i < 40; i += 1) {
    const x = (i % 2 ? 1 : -1) * (2.6 + (i % 7) * 0.75);
    const z = 17 - i * 1.1;
    const h = 0.3 + (i % 4) * 0.07;
    root.add(box(0.22, h, 0.16, material(i % 3 ? '#5f7433' : '#77883d', { roughness: 1 }), [x, h / 2, z]));
  }
  // A few large trees near the trail edge get colliders; the far scatter does
  // not, so the grass stays walkable and the draw list stays small.
  for (const [x, z] of [[-9, 12], [9, 14], [-12, -8], [16, 6], [-22, -14], [22, -16]]) {
    acacia(root, x, z, 1.25);
    colliders.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5, tag: 'tree' });
  }
  colliders.push(
    { minX: mark.shrine.x - 4.5, maxX: mark.shrine.x + 4.5, minZ: mark.shrine.z - 3.5, maxZ: mark.shrine.z + 3.5, tag: 'shrine', maxY: 0.34 },
  );

  const animals = mark.wildlife.map((row) => ({ row, mesh: animal(root, row) }));

  const anchors = [
    ...mark.pedestals.map((row) => ({
      id: `wild-${row.id}`,
      label: row.label,
      prompt: `Light the ${row.label.toLowerCase()}`,
      x: row.x,
      z: row.z + 1.4,
      radius: 2.2,
    })),
    { id: 'wild-chest', label: 'Old chest', prompt: 'Open the chest', x: mark.chest.x, z: mark.chest.z + 1.4, radius: 2.0 },
    { id: 'wild-shrine', label: 'Shrine', prompt: 'Take the seal from the altar', x: mark.shrine.x, z: mark.shrine.z + 2.6, radius: 2.6 },
    { id: 'wild-portal', label: 'Portal home', prompt: 'Step through the portal', x: mark.portal.x, z: mark.portal.z, radius: 2.6 },
  ];

  return {
    root,
    colliders,
    npcs: [],
    spawn: { x: 0, z: 16.5, heading: Math.PI },
    freeRoamSpawn: { x: 0, z: 16.5, heading: Math.PI },
    bounds: { minX: -30, maxX: 30, minZ: -26, maxZ: 26 },
    homeAnchors: anchors,
    grounds: [{ minX: -34, maxX: 34, minZ: -28, maxZ: 28, top: 0, y: 0, tag: 'ground' }],
    wild: mark,
    animals,
    update(delta, { player } = {}) {
      const veil = root.getObjectByName('portal-veil');
      if (veil) veil.material.opacity = 0.26 + Math.sin(performance.now?.() * 0.001 || 0) * 0.1;
      for (const item of animals) {
        const gap = player ? Math.hypot(player.x - item.row.x, player.z - item.row.z) : 20;
        item.mesh.rotation.y += delta * (gap < 8 ? 0.16 : 0.04);
      }
    },
    map: {
      roads: [],
      buildings: [],
      zones: anchors.map((row) => ({ x: row.x, z: row.z, r: row.radius, label: row.label })),
    },
  };
}
