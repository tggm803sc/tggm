import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material } from './meshes.js';

const y = 0.81;
const paperX = -4.55, paperZ = -5.78;
const noteWidth = 0.425, noteHeight = 0.43, noteTilt = -0.60, noteYaw = -0.30;
const noteCenterY = y + noteHeight * Math.cos(noteTilt) / 2 + 0.009;
const noteRotation = new THREE.Euler(0, noteYaw, 0, 'YXZ');
noteRotation.x = noteTilt;

function notebookMap() {
  const canvas = globalThis.document?.createElement('canvas');
  if (!canvas) return null;
  canvas.width = 256; canvas.height = 256;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.fillStyle = '#f4e6c7'; c.fillRect(0, 0, 256, 256);
  c.fillStyle = '#3d544d'; c.font = 'bold 17px sans-serif'; c.fillText('CROSS-STEP SKETCHES', 15, 24);
  c.strokeStyle = '#8b5141'; c.lineWidth = 2;
  for (const row of [44, 60, 76]) {
    c.fillStyle = '#a2927e'; c.fillRect(19, row, 110, 2);
    c.beginPath(); c.moveTo(15, row + 5); c.lineTo(134, row - 4); c.stroke();
  }
  c.fillStyle = '#2c251f'; c.font = 'bold 27px sans-serif'; c.fillText('Digital Mindset', 15, 113, 226);
  // A big handwritten-note cue on the rendered page, rather than a HUD copy.
  c.font = 'bold 56px sans-serif';
  c.fillText('Try this', 15, 176, 226);
  c.fillText('at 808', 15, 234, 226);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Original desktop props; no lights, collider, audio, or mission progress side effects. */
export function buildMusicBedroomProps() {
  const root = new THREE.Group();
  root.name = 'digital-mindset-bedroom-desk-props';
  const x = -4.13, z = -5.72;
  const makeBox = (w, h, d, xx, yy, zz) =>
    new THREE.BoxGeometry(w, h, d).translate(xx, yy, zz);
  const chassis = makeBox(0.30, 0.044, 0.20, x, y + 0.022, z);
  const amberParts = [];
  for (const dx of [-0.065, 0.065]) for (const dz of [-0.045, 0.045]) {
    amberParts.push(makeBox(0.09, 0.014, 0.055, x + dx, y + 0.051, z + dz));
  }
  const amberGeometry = mergeGeometries(amberParts);
  const cover = new THREE.BoxGeometry(noteWidth, noteHeight, 0.014)
    .rotateX(noteTilt).rotateY(noteYaw).translate(paperX, noteCenterY, paperZ);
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
    new THREE.MeshStandardMaterial({
      color: map ? '#ffffff' : '#eee1c1', map, roughness: 0.92,
      // The paper stays matte; a small map contribution preserves ink contrast on Mobile Low.
      emissive: map ? '#ffffff' : '#000000', emissiveMap: map, emissiveIntensity: 0.14,
    }));
  // The front face looks toward the standing player while the cover stays on the desk.
  const lift = new THREE.Vector3(0, 0, 0.008).applyEuler(noteRotation);
  page.position.set(paperX, noteCenterY, paperZ).add(lift);
  page.rotation.copy(noteRotation);
  page.name = 'bedroom-digital-mindset-notebook-page';
  root.add(hardware, page);
  return root;
}
