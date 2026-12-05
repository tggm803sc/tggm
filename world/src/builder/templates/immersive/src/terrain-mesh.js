/**
 * __PROJECT_NAME__ — Three.js terrain adapter.
 *
 * Keeps rendering concerns out of the pure terrain core so tests and future
 * editors can use the same heightfield without a WebGL context.
 */
import * as THREE from '../vendor/three.module.js';
import { buildTerrainGrid, clampToTerrain, terrainColor } from './terrain.js';

export function createTerrainMesh(input = {}) {
  const grid = buildTerrainGrid(input);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(grid.positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(grid.indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(terrainColor(grid.settings)),
    roughness: 0.94,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'World terrain';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.userData.terrain = grid;
  mesh.userData.worldSurface = true;
  return { mesh, grid };
}

export function disposeTerrainMesh(mesh) {
  if (!mesh) return;
  mesh.geometry?.dispose?.();
  if (Array.isArray(mesh.material)) mesh.material.forEach((material) => material.dispose?.());
  else mesh.material?.dispose?.();
  mesh.removeFromParent();
}

export function terrainPoint(input, x, z) {
  return clampToTerrain(input, x, z);
}
