import * as THREE from 'three';
import { box } from './meshes.js';
import { normalizeLayoutState } from '../../../game-studio/src/beta-layout-versions.js';

export function applyCorridorLayout(root, input) {
  const state = normalizeLayoutState(input);
  if (!state) return null;
  const existing = root.getObjectByName('beta-corridor-layout');
  if (existing) {
    existing.removeFromParent();
    existing.traverse(obj => {
      obj.geometry?.dispose();
      obj.material?.dispose();
    });
  }
  if (!state.building && !state.road) return state;
  const group = new THREE.Group();
  group.name = 'beta-corridor-layout';
  const { building, road } = state;
  if (building) {
    const wall = new THREE.MeshStandardMaterial({ color: building.finish === 'brick' ? '#985b48' : '#bdc2bf', roughness: 0.87 });
    const model = box(9, 4.6, 7, wall, [building.x, 2.4, building.z]);
    model.name = 'beta-layout-building';
    group.add(model);
    group.add(box(9.35, .25, 7.35, new THREE.MeshStandardMaterial({ color: '#42474a' }), [building.x, 4.82, building.z]));
    group.add(box(7, 1.25, .16, new THREE.MeshStandardMaterial({ color: '#5f8194', roughness: .46 }), [building.x, 2.45, building.z - 3.5]));
  }
  if (road) {
    const dx = road.x2 - road.x1, dz = road.z2 - road.z1;
    const length = Math.hypot(dx, dz);
    if (length >= 1) {
      const mat = new THREE.MeshBasicMaterial({ color: '#ffd582', opacity: .7, transparent: true, depthWrite: false });
      const path = box(7, .025, length, mat, [(road.x1 + road.x2) / 2, .18, (road.z1 + road.z2) / 2]);
      path.name = 'beta-layout-road-sketch';
      path.rotation.y = Math.atan2(dx, dz);
      group.add(path);
    }
  }
  root.add(group);
  return state;
}
