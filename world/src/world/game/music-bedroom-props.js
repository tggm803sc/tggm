import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material } from './meshes.js';

const y = 0.81;
export const BEDROOM_NOTEBOOK = Object.freeze({
  heading: 'CROSS-STEP SKETCHES',
  title: 'Digital Mindset',
  cue: 'Try this at 808',
});
export const BEDROOM_BEAT_PAD = Object.freeze({ x: -4.25, z: -5.72 });
const paperX = -4.57, paperZ = -5.73;

function notebookMap() {
  const canvas = globalThis.document?.createElement('canvas');
  if (!canvas) return null;
  canvas.width = 256; canvas.height = 192;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.fillStyle = '#eee1c1'; c.fillRect(0, 0, 256, 192);
  c.fillStyle = '#4c635f'; c.font = '16px sans-serif'; c.fillText(BEDROOM_NOTEBOOK.heading, 16, 29);
  c.strokeStyle = '#8b5141'; c.lineWidth = 2;
  for (const row of [54, 75, 96]) {
    c.fillStyle = '#a2927e'; c.fillRect(20, row, 100, 2);
    c.beginPath(); c.moveTo(16, row + 6); c.lineTo(128, row - 4); c.stroke();
  }
  c.fillStyle = '#282820'; c.font = 'bold 25px sans-serif'; c.fillText(BEDROOM_NOTEBOOK.title, 16, 133);
  c.fillStyle = '#6e4234'; c.font = 'italic 19px sans-serif'; c.fillText(BEDROOM_NOTEBOOK.cue, 26, 166);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Original desktop props; no lights, collider, audio, or mission progress side effects. */
export function buildMusicBedroomProps() {
  const root = new THREE.Group();
  root.name = 'digital-mindset-bedroom-desk-props';
  const { x, z } = BEDROOM_BEAT_PAD;
  const makeBox = (w, h, d, xx, yy, zz) =>
    new THREE.BoxGeometry(w, h, d).translate(xx, yy, zz);
  const chassis = makeBox(0.30, 0.044, 0.20, x, y + 0.022, z);
  const amberParts = [];
  for (const dx of [-0.065, 0.065]) for (const dz of [-0.045, 0.045]) {
    amberParts.push(makeBox(0.09, 0.014, 0.055, x + dx, y + 0.051, z + dz));
  }
  const amberGeometry = mergeGeometries(amberParts);
  const cover = makeBox(0.24, 0.017, 0.17, paperX, y + 0.0085, paperZ);
  // Preserve the three finishes, but draw the four pads together and count the
  // whole desk prop cluster as one mesh. The notebook page keeps its own map.
  const geometry = mergeGeometries([chassis, amberGeometry, cover], true);
  for (const part of [chassis, ...amberParts, amberGeometry, cover]) part.dispose();
  const hardware = new THREE.Mesh(geometry, [
    material('#19191f', { metalness: 0.26 }),
    material('#ad5c20', { emissive: '#ff9e39', emissiveIntensity: 0.36, metalness: 0 }),
    material('#7d573d'),
  ]);
  hardware.name = 'bedroom-beat-pad-and-notebook';
  const map = notebookMap();
  const page = new THREE.Mesh(new THREE.PlaneGeometry(0.226, 0.155),
    new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : '#eee1c1', map, roughness: 0.92 }));
  page.position.set(paperX, y + 0.0175, paperZ);
  page.rotation.x = -Math.PI / 2;
  page.name = 'bedroom-digital-mindset-notebook-page';
  root.add(hardware, page);
  return root;
}
