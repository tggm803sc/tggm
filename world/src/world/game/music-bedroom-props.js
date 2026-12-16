import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material } from './meshes.js';

const y = 0.81;
const paperX = -4.62, paperZ = -5.79;
const noteWidth = 0.34, noteHeight = 0.24, noteTilt = -0.60;
const noteCenterY = y + noteHeight * Math.cos(noteTilt) / 2 + 0.009;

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
  c.fillStyle = '#502f24'; c.font = 'bold 30px sans-serif'; c.fillText('Try this at 808', 16, 171, 224);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Original desktop props; no lights, collider, audio, or mission progress side effects. */
export function buildMusicBedroomProps() {
  const root = new THREE.Group();
  root.name = 'digital-mindset-bedroom-desk-props';
  const x = -3.30, z = -5.97;
  const makeBox = (w, h, d, xx, yy, zz) =>
    new THREE.BoxGeometry(w, h, d).translate(xx, yy, zz);
  const chassis = makeBox(0.30, 0.044, 0.20, x, y + 0.022, z);
  const amberParts = [];
  for (const dx of [-0.065, 0.065]) for (const dz of [-0.045, 0.045]) {
    amberParts.push(makeBox(0.09, 0.014, 0.055, x + dx, y + 0.051, z + dz));
  }
  const amberGeometry = mergeGeometries(amberParts);
  const cover = new THREE.BoxGeometry(noteWidth, noteHeight, 0.014)
    .rotateX(noteTilt).translate(paperX, noteCenterY, paperZ);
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
  const page = new THREE.Mesh(new THREE.PlaneGeometry(noteWidth - 0.012, noteHeight - 0.012),
    new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : '#eee1c1', map, roughness: 0.92 }));
  // The front face looks toward the standing player while the cover stays on the desk.
  const lift = 0.008;
  page.position.set(paperX, noteCenterY - Math.sin(noteTilt) * lift, paperZ + Math.cos(noteTilt) * lift);
  page.rotation.x = noteTilt;
  page.name = 'bedroom-digital-mindset-notebook-page';
  root.add(hardware, page);
  return root;
}
