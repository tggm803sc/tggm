/**
 * __PROJECT_NAME__ — reusable 3D scene components.
 * Real Three.js geometry used by the generated world. Keep these independent
 * of the renderer so scenes, asset labs and future templates can reuse them.
 */
import * as THREE from '../vendor/three.module.js';

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08, ...options });
}

function box(parent, width, height, depth, color, x, y, z, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material(color, options));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function createRoad({ x = 0, z = 0, width = 12, depth = 60, rotation = 0 } = {}) {
  const group = new THREE.Group();
  group.name = 'Reusable road';
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material(0x191f27, { roughness: 0.86 }));
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = 0.014;
  surface.receiveShadow = true;
  group.add(surface);
  const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xd7b66b });
  for (let offset = -depth / 2 + 4; offset < depth / 2; offset += 8) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 3), lineMaterial);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.02, offset);
    group.add(line);
  }
  return { group, colliders: [] };
}

export function createBuilding({ x = 0, z = 0, width = 12, depth = 12, height = 22, color = 0x25303b, accent = '#7cf6c9' } = {}) {
  const group = new THREE.Group();
  group.name = 'Reusable building';
  group.position.set(x, 0, z);
  const shell = box(group, width, height, depth, color, 0, height / 2, 0, { roughness: 0.78 });
  const windowMaterial = new THREE.MeshStandardMaterial({ color: 0x11151b, emissive: new THREE.Color(accent), emissiveIntensity: 0.02, roughness: 0.3 });
  const rows = Math.max(2, Math.floor(height / 4));
  for (let row = 0; row < rows; row += 1) {
    for (const column of [-1, 0, 1]) {
      const window = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.4), windowMaterial);
      window.position.set(column * 2.2, 3 + row * 3, depth / 2 + 0.015);
      group.add(window);
    }
  }
  return {
    group,
    colliders: [{ x, z, w: width, d: depth, mesh: shell }],
    windowMaterial,
  };
}

export function createInterior({ x = 0, z = 0, width = 10, depth = 8, height = 3.2, accent = '#7cf6c9' } = {}) {
  const group = new THREE.Group();
  group.name = 'Reusable interior';
  group.position.set(x, 0, z);
  const floor = box(group, width, 0.18, depth, 0x28333a, 0, 0.09, 0, { roughness: 0.62 });
  floor.receiveShadow = true;
  box(group, width, height, 0.18, 0x3a4750, 0, height / 2, -depth / 2, { roughness: 0.9 });
  box(group, 0.18, height, depth, 0x3a4750, -width / 2, height / 2, 0, { roughness: 0.9 });
  box(group, 0.18, height, depth, 0x3a4750, width / 2, height / 2, 0, { roughness: 0.9 });
  // Leave a real doorway in the front wall.
  box(group, (width - 2.2) / 2, height, 0.18, 0x3a4750, -(width / 2 + 1.1) / 1, height / 2, depth / 2, { roughness: 0.9 });
  box(group, (width - 2.2) / 2, height, 0.18, 0x3a4750, (width / 2 + 1.1) / 1, height / 2, depth / 2, { roughness: 0.9 });
  box(group, width + 0.5, 0.16, depth + 0.5, 0x202a30, 0, height, 0, { roughness: 0.9 });
  const light = new THREE.PointLight(new THREE.Color(accent), 8, Math.max(width, depth) * 1.8);
  light.position.set(0, height - 0.45, 0);
  group.add(light);
  const counter = box(group, width * 0.48, 0.9, 0.8, 0x6b4a32, -width * 0.18, 0.63, -depth * 0.28, { roughness: 0.52 });
  const screen = box(group, 1.9, 0.08, 0.8, 0x111a20, width * 0.2, 1.12, -depth * 0.25, { roughness: 0.2, emissive: new THREE.Color(accent), emissiveIntensity: 0.25 });
  return { group, colliders: [], counter, screen, light };
}

export function createLandscape({ x = 0, z = 0, width = 22, depth = 18, seed = 1 } = {}) {
  const group = new THREE.Group();
  group.name = 'Reusable landscape';
  group.position.set(x, 0, z);
  const grass = box(group, width, 0.12, depth, 0x1d3a2d, 0, 0.06, 0, { roughness: 0.98 });
  grass.receiveShadow = true;
  const path = box(group, width * 0.22, 0.04, depth, 0x8b806a, 0, 0.13, 0, { roughness: 0.9 });
  path.receiveShadow = true;
  const trunkMaterial = material(0x6b4a32, { roughness: 0.9 });
  const leafMaterial = material(0x2f6b4d, { roughness: 0.82 });
  const random = (index) => {
    const value = Math.sin((Number(seed) + index * 17.17) * 12.9898) * 43758.5453;
    return value - Math.floor(value);
  };
  for (let index = 0; index < 7; index += 1) {
    const tree = new THREE.Group();
    const side = index % 2 ? 1 : -1;
    tree.position.set(side * (width * 0.28 + random(index) * 1.8), 0, -depth * 0.36 + random(index + 2) * depth * 0.72);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.23, 1.8, 7), trunkMaterial);
    trunk.position.y = 0.95;
    trunk.castShadow = true;
    tree.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.4, 8), leafMaterial);
    crown.position.y = 2.7;
    crown.castShadow = true;
    tree.add(crown);
    group.add(tree);
  }
  for (let index = 0; index < 3; index += 1) {
    box(group, 1.3, 0.12, 0.38, 0x744d32, width * 0.28, 0.35, -depth * 0.22 + index * depth * 0.2, { roughness: 0.8 });
    box(group, 0.1, 0.35, 0.34, 0x222b30, width * 0.28 - 0.52, 0.24, -depth * 0.22 + index * depth * 0.2, { metalness: 0.3 });
    box(group, 0.1, 0.35, 0.34, 0x222b30, width * 0.28 + 0.52, 0.24, -depth * 0.22 + index * depth * 0.2, { metalness: 0.3 });
  }
  return { group, colliders: [], grass };
}

export function createNpc({ x = 0, z = 0, color = 0x9aabbb, phase = 0 } = {}) {
  const group = new THREE.Group();
  group.name = 'NPC';
  group.position.set(x, 0, z);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.42, 4, 8), material(color, { roughness: 0.82 }));
  torso.position.y = 0.55;
  torso.castShadow = true;
  group.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), material(0xc59a72, { roughness: 0.85 }));
  head.position.y = 1.12;
  head.castShadow = true;
  group.add(head);
  return { group, phase, speed: 0.8 + (phase % 4) * 0.22 };
}

export function createVehicle({ x = 0, z = 0, color = 0xf0a35e } = {}) {
  const group = new THREE.Group();
  group.name = 'Vehicle';
  group.position.set(x, 0, z);
  const body = box(group, 1.1, 0.48, 2.1, color, 0, 0.35, 0, { roughness: 0.3, metalness: 0.5 });
  box(group, 0.88, 0.32, 0.95, 0x202b33, 0, 0.72, -0.2, { roughness: 0.25 });
  const wheelMaterial = material(0x111519, { roughness: 0.9 });
  for (const side of [-1, 1]) {
    for (const axle of [-0.65, 0.65]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 10), wheelMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 0.6, 0.24, axle);
      group.add(wheel);
    }
  }
  return { group, body };
}
