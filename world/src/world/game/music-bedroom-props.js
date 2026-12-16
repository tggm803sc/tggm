import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material } from './meshes.js';

const y = 0.81;
const paperX = -4.57, paperZ = -5.73;

function notebookMap() {
  const canvas = globalThis.document?.createElement('canvas');
  if (!canvas) return null;
  canvas.width = 256; canvas.height = 192;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.fillStyle = '#eee1c1'; c.fillRect(0, 0, 256, 192);
  c.fillStyle = '#4c635f'; c.font = '16px sans-serif'; c.fillText('CROSS-STEP SKETCHES', 16, 29);
  c.strokeStyle = '#8b5141'; c.lineWidth = 2;
  for (const row of [54, 75, 96]) {
    c.fillStyle = '#a2927e'; c.fillRect(20, row, 100, 2);
    c.beginPath(); c.moveTo(16, row + 6); c.lineTo(128, row - 4); c.stroke();
  }
  c.fillStyle = '#282820'; c.font = 'bold 25px sans-serif'; c.fillText('Digital Mindset', 16, 133);
  c.fillStyle = '#6e4234'; c.font = 'italic 19px sans-serif'; c.fillText('Try this at 808', 26, 166);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function assembledMesh(name, anchor, groups) {
  // Keep the two original materials, but let each complete decoration own a
  // single mesh. The geometry groups are actual draws, not surrogate counters.
  const parts = groups.map(({ geometry }) => geometry);
  const geometry = mergeGeometries(parts, true);
  parts.forEach(part => part.dispose());
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, groups.map(({ surface }) => surface));
  mesh.position.set(...anchor);
  mesh.name = name;
  return mesh;
}

/** Original desktop props; no lights, colliders, audio, or mission side effects. */
export function buildMusicBedroomProps() {
  const root = new THREE.Group();
  root.name = 'digital-mindset-bedroom-desk-props';
  const x = -3.30, z = -5.97;
  const yCase = y + 0.022;
  const amber = material('#ad5c20', { emissive: '#ff9e39', emissiveIntensity: 0.36, metalness: 0 });
  const keys = [];
  for (const dx of [-0.065, 0.065]) for (const dz of [-0.045, 0.045]) {
    keys.push(new THREE.BoxGeometry(0.09, 0.014, 0.055).translate(dx, y + 0.051 - yCase, dz));
  }
  const fourPadGeometry = mergeGeometries(keys, false);
  keys.forEach(key => key.dispose());
  root.add(assembledMesh('bedroom-beat-pad-body', [x, yCase, z], [
    { geometry: new THREE.BoxGeometry(0.30, 0.044, 0.20), surface: material('#19191f', { metalness: 0.26 }) },
    { geometry: fourPadGeometry, surface: amber },
  ]));

  const yBook = y + 0.0085;
  const map = notebookMap();
  root.add(assembledMesh('bedroom-track-notebook', [paperX, yBook, paperZ], [
    { geometry: new THREE.BoxGeometry(0.24, 0.017, 0.17), surface: material('#7d573d') },
    { geometry: new THREE.PlaneGeometry(0.226, 0.155).rotateX(-Math.PI / 2).translate(0, y + 0.0175 - yBook, 0),
      surface: new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : '#eee1c1', map, roughness: 0.92 }) },
  ]));
  return root;
}
