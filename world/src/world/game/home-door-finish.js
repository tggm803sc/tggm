/** Stained-oak panels and inset brass hardware, in the original passage
 * leaf's render/physics envelope. No additional moving meshes or door state. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;

function grainMap() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const bow = 0.8 * Math.sin(y / size * TAU) + 0.4 * Math.sin(y / size * 3 * TAU + x * 0.017);
    const grain = Math.sin(x / size * 15 * TAU + bow) + 0.5 * Math.sin(x / size * 37 * TAU - bow);
    const i = (y * size + x) * 4;
    data[i] = data[i+1] = data[i+2] = Math.round(219 + grain * 19);
    data[i+3] = 255;
  }
  const map = new THREE.DataTexture(data, size, size);
  map.name = 'chester-vertical-oak-grain';
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function homeDoorMaterial() {
  return new THREE.MeshStandardMaterial({ name: 'chester-stained-oak-and-brass', map: grainMap(),
    roughness: 0.43, metalness: 0.10, vertexColors: true });
}

/** Replace only the generated leaf geometry and paint, not its world transform,
 * animation, scene tag, collider or sensor. Rails are full depth; inset panel
 * and recessed knobs are shallower so even open-door camera bounds stay exact. */
export function finishHomePassage(door, finish) {
  const { group } = door;
  const { width: w, height: h, thickness: d } = group.userData;
  const leaf = group.children[0];
  const parts = [];
  const add = (g, tint, x, y, z = 0, face = 0) => {
    if (face) g.rotateX(face * Math.PI / 2);
    g.translate(x, y, z);
    const p = g.attributes.position, uv = g.attributes.uv;
    const c = new THREE.Color(tint);
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      if (face) uv.setXY(i, (p.getX(i)-x) * 0.09 + 0.58, (p.getY(i)-y) * 0.09 + 0.4);
      else uv.setXY(i, p.getX(i) * 1.14 + 0.5, p.getY(i) * 0.42 + 0.5);
      c.toArray(colors, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  };
  const panel = (pw, ph, pd, tint, x, y, z = 0) =>
    add(new THREE.BoxGeometry(pw, ph, pd), tint, x, y, z);
  const rail = Math.min(0.159, w * 0.14);
  const inner = w - 2 * rail;
  // Stiles keep the original width; beveled steps and darker recessed panels
  // produce visible relief at normal standing distance on both sides.
  for (const side of [-1, 1]) {
    panel(rail, h, d, '#9a6b46', side * (w/2 - rail/2), 0);
    panel(0.025, h - 0.26, d * 0.84, '#70482e', side * (inner/2 - 0.0125), 0);
  }
  panel(inner, 0.13, d, '#a77a51', 0, h/2 - 0.065);
  panel(inner, 0.14, d, '#9c6942', 0, -h/2 + 0.07);
  panel(inner, 0.105, d * 0.93, '#a67851', 0, -0.03);
  for (const [y, ph] of [[0.43, h/2 - 0.085], [-0.46, h/2 - 0.145]]) {
    panel(inner - 0.042, ph, d * 0.38, '#6c492e', 0, y);
    panel(inner - 0.127, ph - 0.085, d * 0.64, '#9c6945', 0, y);
    const insetWidth = Math.max(0.18, (inner - 0.18) / 2);
    for (const side of [-1, 1]) {
      panel(insetWidth, ph - 0.15, d * 0.78, '#ac7955', side * (insetWidth/2 + 0.019), y);
    }
  }
  // Recessed round knobs on both faces, set just inside the latch stile.
  const knobX = w/2 - rail - 0.068;
  for (const face of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.058, 0.058, d * 0.14, 20),
      '#4b402e', knobX, -0.115, face * d * 0.365, face);
    add(new THREE.CylinderGeometry(0.037, 0.045, d * 0.10, 20),
      '#b08b54', knobX, -0.115, face * d * 0.423, face);
    add(new THREE.CylinderGeometry(0.023, 0.031, d * 0.055, 16),
      '#e6c889', knobX, -0.115, face * d * 0.469, face);
  }
  // Primitive groups are purely authoring detail; the leaf remains one draw.
  const geometry = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  leaf.geometry.dispose();
  leaf.material.dispose();
  leaf.geometry = geometry;
  leaf.material = finish;
  leaf.userData.woodPaneled = true;
  return door;
}
