import * as THREE from 'three';
import { box, material } from './meshes.js';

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

/** Original desktop props; no lights, collider, audio, or mission progress side effects. */
export function buildMusicBedroomProps() {
  const root = new THREE.Group();
  root.name = 'digital-mindset-bedroom-desk-props';
  const x = -3.30, z = -5.97;
  const pad = box(0.30, 0.044, 0.20, material('#19191f', { metalness: 0.26 }), [x, y + 0.022, z]);
  pad.name = 'bedroom-beat-pad-body';
  root.add(pad);
  const amber = material('#ad5c20', { emissive: '#ff9e39', emissiveIntensity: 0.36, metalness: 0 });
  for (const dx of [-0.065, 0.065]) for (const dz of [-0.045, 0.045]) {
    const key = box(0.09, 0.014, 0.055, amber, [x + dx, y + 0.051, z + dz]);
    key.name = 'bedroom-beat-pad-amber';
    root.add(key);
  }
  const book = box(0.24, 0.017, 0.17, material('#7d573d'), [paperX, y + 0.0085, paperZ]);
  book.name = 'bedroom-track-notebook';
  const map = notebookMap();
  const page = new THREE.Mesh(new THREE.PlaneGeometry(0.226, 0.155),
    new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : '#eee1c1', map, roughness: 0.92 }));
  page.position.set(paperX, y + 0.0175, paperZ);
  page.rotation.x = -Math.PI / 2;
  page.name = 'bedroom-digital-mindset-notebook-page';
  root.add(book, page);
  return root;
}
