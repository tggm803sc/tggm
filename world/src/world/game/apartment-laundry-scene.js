import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { material, signTexture } from './meshes.js';
import { laundryStatus } from '../life/apartment-laundry.js';

const FRONT = 13.943;
const DRUM_Y = 0.467;

// One vertex-coloured mesh per active drum. The model is hidden when the
// corresponding machine has no load and doesn't participate in static batching.
function buildDrum(name, x) {
  const pieces = [
    [-0.061, 0.075, 0.083, '#d0ad89'],
    [0.070, 0.021, 0.091, '#829992'],
    [-0.041, -0.061, 0.080, '#a8766d'],
    [0.045, -0.087, 0.047, '#c7b7a0'],
  ].map(([ax, ay, radius, color]) => {
    const geo = new THREE.IcosahedronGeometry(radius, 0);
    geo.scale(1, 0.72, 0.18);
    geo.translate(ax, ay, -0.002);
    const rgba = new THREE.Color(color);
    const colors = new Float32Array(geo.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) rgba.toArray(colors, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  });
  const drum = new THREE.Mesh(mergeGeometries(pieces), material('#ffffff', { vertexColors: true, roughness: 0.92 }));
  for (const piece of pieces) piece.dispose();
  drum.name = 'apartment-laundry-' + name + '-clothes';
  drum.userData.dynamic = true;
  drum.visible = false;
  drum.position.set(x, DRUM_Y, FRONT - 0.032);
  return drum;
}

export function fitLaundryRoom({ root, solid, prop, metal, enamel, graphite, linen, oak }) {
  const moss = material('#52786c', { roughness: 0.84 });
  const concrete = material('#ada99a', { roughness: 0.92 });
  const diffuser = new THREE.MeshBasicMaterial({ color: '#fff1d5', toneMapped: false });
  const drums = [];
  const indicators = [];
  const countercolors = ['#474e48', '#80d0ab'];

  // Floor finish inset above the existing physical floor; visual grout is
  // millimetres high and does not introduce thresholds or new colliders.
  prop('terrazzo', 11.70, 0.017, 7.67, concrete, 4.00, 0.05, 12);
  for (let i = 0; i < 13; i++) prop('grout-x-' + i, 0.014, 0.010, 7.66, graphite, -1.4 + i * 0.9, 0.061, 12);
  for (let i = 0; i < 8; i++) prop('grout-z-' + i, 11.68, 0.010, 0.014, graphite, 4, 0.061, 8.6 + i * 0.93);

  // A bench-height service backer and protective gloss stripe unify the
  // laundry row. Leave walking space and the doorway as authored.
  prop('machine-wall', 7.68, 1.55, 0.046, moss, 2.5, 0.85, 15.829);
  prop('wall-cap', 7.73, 0.075, 0.060, enamel, 2.5, 1.67, 15.795);
  for (let i = 0; i < 14; i++) prop('wall-tile-joint-' + i, 0.012, 1.48, 0.012, concrete, -1.10 + i * 0.54, 0.86, 15.8);
  for (const x of [0.85, 6.95]) {
    prop('linear-light-case', 2.4, 0.058, 0.32, graphite, x, 2.657, 11.8);
    prop('linear-light-diffuser', 2.31, 0.022, 0.27, diffuser, x, 2.617, 11.8);
  }

  const machineLabel = (name, title, subtitle, x, y, z, w, h) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      color: typeof document === 'undefined' ? '#253b3f' : '#ffffff',
      map: typeof document === 'undefined' ? null : signTexture(title, { sub: subtitle, width: 512, height: 160, color: '#fff0cd', background: '#253b3f' }),
      toneMapped: false,
    }));
    mesh.rotation.y = Math.PI;
    mesh.position.set(x, y, z);
    mesh.name = 'apartment-laundry-' + name;
    root.add(mesh);
  };
  machineLabel('wash-label', '01 / WASH', 'Start cycle · $5 includes drying', 0.95, 1.94, 15.867, 2.36, 0.43);
  machineLabel('dry-label', '02 / DRY', 'Transfer · collect · fold', 3.95, 1.94, 15.867, 2.36, 0.43);

  for (let i = 0; i < 4; i += 1) {
    const x = 0.2 + i * 1.5;
    const wash = i < 2;
    const model = (wash ? 'washer-' : 'dryer-') + i;
    solid({ x, z: 14.4, w: 0.8, d: 0.8, h: 0.95, color: '#dfe3e6', tag: wash ? 'washer' : 'dryer' });
    prop(model + '-toe-kick', 0.71, 0.075, 0.050, graphite, x, 0.065, 13.991);
    prop(model + '-control', 0.74, 0.147, 0.033, enamel, x, 0.848, 13.991);
    prop(model + '-display', 0.160, 0.049, 0.032, graphite, x + 0.19, 0.849, 13.964);
    prop(model + '-drawer', 0.154, 0.067, 0.030, graphite, x - 0.236, 0.848, 13.97);
    prop(model + '-drawer-pull', 0.094, 0.012, 0.010, metal, x - 0.236, 0.855, 13.951);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.056, 0.031, 12), metal);
    dial.position.set(x - 0.041, 0.844, 13.959);
    dial.rotation.x = Math.PI / 2;
    dial.name = 'apartment-laundry-' + model + '-dial';
    root.add(dial);

    // Torus and dark inset suggest an actual recess while the low-poly body
    // retains the original rectangular solver box.
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.229, 0.027, 6, 18), metal);
    rim.position.set(x, DRUM_Y, FRONT);
    rim.name = 'apartment-laundry-' + model + '-rim';
    root.add(rim);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.209, 20), graphite);
    lens.rotation.y = Math.PI;
    lens.position.set(x, DRUM_Y, FRONT - 0.025);
    lens.name = 'apartment-laundry-' + model + '-glass';
    root.add(lens);
    const sweep = new THREE.Mesh(new THREE.RingGeometry(0.171, 0.180, 12, 1, 0.49, 1.55), enamel);
    sweep.rotation.y = Math.PI;
    sweep.position.set(x, DRUM_Y, FRONT - 0.037);
    sweep.name = 'apartment-laundry-' + model + '-reflection';
    root.add(sweep);
    prop(model + '-handle', 0.032, 0.121, 0.028, graphite, x + 0.231, DRUM_Y, FRONT - 0.025);

    if (i === 0 || i === 2) {
      const drum = buildDrum(model, x);
      root.add(drum);
      drums.push(drum);
      const led = prop(model + '-status-lamp', 0.092, 0.014, 0.008,
        new THREE.MeshBasicMaterial({ color: countercolors[0], toneMapped: false }),
        x + 0.19, 0.849, 13.943);
      led.userData.dynamic = true;
      indicators.push(led);
    }
  }

  solid({ x: 6.2, z: 9.0, w: 2.4, d: 0.7, h: 0.85, color: '#7a7166', tag: 'folding-table' });
  prop('folding-surface', 2.46, 0.06, 0.76, oak, 6.2, 0.88, 9.0);
  prop('folding-cabinet-panel', 2.24, 0.53, 0.028, moss, 6.2, 0.47, 9.36);
  for (const x of [5.83, 6.57]) prop('folding-cabinet-pull', 0.29, 0.022, 0.026, metal, x, 0.59, 9.379);
  for (let i = 0; i < 3; i++) prop('folded-towel-' + i, 0.44, 0.045, 0.30, i === 1 ? enamel : linen, 6.7, 0.93 + i * 0.045, 9.0);
  // Basket anchored on the existing folding cabinet, within its footprint.
  prop('basket-base', 0.47, 0.022, 0.35, linen, 5.62, 0.922, 9.02);
  for (const side of [-1, 1]) {
    prop('basket-long-flange', 0.49, 0.038, 0.027, linen, 5.62, 1.107, 9.02 + side * 0.18);
    prop('basket-short-flange', 0.027, 0.038, 0.37, linen, 5.62 + side * 0.235, 1.107, 9.02);
    for (let i = 0; i < 8; i++) prop('basket-slats', 0.018, 0.17, 0.023, linen, 5.42 + i * 0.057, 1.01, 9.02 + side * 0.18);
    for (let i = 0; i < 5; i++) prop('basket-end-slats', 0.023, 0.17, 0.018, linen, 5.62 + side * 0.235, 1.01, 8.88 + i * 0.071);
  }

  let lastMinute = -1;
  let lastApartment;
  let phase = 'idle';
  return {
    update(save, clock, delta) {
      const minute = (clock?.day || 1) * 1440 + Math.floor((clock?.hour || 0) * 60);
      const apartment = save?.world?.life?.apartment;
      if (minute !== lastMinute || apartment !== lastApartment) {
        lastMinute = minute;
        lastApartment = apartment;
        phase = laundryStatus(save, clock).phase;
        drums[0].visible = phase === 'washing' || phase === 'washed';
        drums[1].visible = phase === 'drying' || phase === 'dry';
        for (let i = 0; i < indicators.length; i++) indicators[i].material.color.set(countercolors[Number(drums[i].visible)]);
      }
      const step = Math.min(0.10, Math.max(0, delta || 0));
      if (phase === 'washing') drums[0].rotation.z = (drums[0].rotation.z + 4.9 * step) % (Math.PI * 2);
      if (phase === 'drying') drums[1].rotation.z = (drums[1].rotation.z - 3.1 * step) % (Math.PI * 2);
      return phase;
    },
  };
}
