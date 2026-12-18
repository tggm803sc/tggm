/**
 * Studio-only spawn marker. The marker is a helper: project serialization and
 * the game GLB both skip `userData.helper`, so it cannot leak into an export.
 */
import * as THREE from 'three';
import { normaliseSpawn } from './spawn-config.js';

let marker = null;

function buildMarker() {
  const group = new THREE.Group();
  group.name = 'TGG Spawn Marker';
  group.userData.helper = true;
  group.userData.gameTag = 'spawn';
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.48, 40),
    new THREE.MeshBasicMaterial({ color: '#f5b544', transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  group.add(ring);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 1.6, 8),
    new THREE.MeshBasicMaterial({ color: '#f5b544', transparent: true, opacity: 0.45 }),
  );
  beam.position.y = 0.8;
  group.add(beam);
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.26, 12),
    new THREE.MeshBasicMaterial({ color: '#f5b544' }),
  );
  cap.position.y = 1.7;
  cap.rotation.x = Math.PI;
  group.add(cap);
  return group;
}

export function syncSpawnMarker(parent, spawn) {
  if (!parent) return null;
  const point = normaliseSpawn(spawn);
  if (!point) {
    detachSpawnMarker();
    return null;
  }
  if (!marker) marker = buildMarker();
  marker.position.set(point[0], point[1], point[2]);
  if (marker.parent !== parent) parent.add(marker);
  return marker;
}

export function detachSpawnMarker() {
  if (!marker) return;
  marker.parent?.remove(marker);
  marker.traverse((object) => {
    object.geometry?.dispose?.();
    object.material?.dispose?.();
  });
  marker = null;
}
