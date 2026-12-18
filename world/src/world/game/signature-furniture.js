/**
 * TGG World — signature furniture for the three flagship rooms.
 *
 * `interior-dressing.js` gives every room the same finish (skirting, rug,
 * pendants, pooled light, planting, art). That layer is deliberately generic:
 * it must look right in a diner and a rehearsal room alike.
 *
 * This module is the opposite. Studio 808, The Vault and The Crown are the three
 * rooms the player is meant to remember, and each one gets equipment that only
 * belongs to it — a large-format console and outboard wall, a mastering desk and
 * safe door, a DJ booth and bottle service. Each builder returns one group that
 * the room's own builder adds; nothing here replaces or re-creates a room, and
 * nothing here adds colliders, lights or gameplay data.
 *
 * Costs are bounded on purpose: props are boxes, cylinders and tori with shared
 * materials, and every animated part is a plain object the room can drive from
 * its existing animate() without a new render loop.
 */

import * as THREE from 'three';
import { box, material } from './meshes.js';

const METAL = '#20242b';
const BRUSHED = '#3a4048';
const BLACK = '#0e1013';
const CREAM = '#d8cfbd';
const BRASS = '#b98a4a';
const LED_GREEN = '#7cf6c9';
const LED_AMBER = '#f0a35e';
const LED_RED = '#ff6a5a';
const PINK_LED = '#ff3f7f';

function glow(color) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false });
}

function strip(parent, count, { x, y, z, step = 0.16, color = LED_GREEN, size = [0.06, 0.03, 0.02] }) {
  for (let i = 0; i < count; i += 1) {
    const dot = box(size[0], size[1], size[2], glow(i % 4 === 3 ? LED_AMBER : color), [x + i * step, y, z]);
    parent.add(dot);
  }
}

function knobRow(parent, count, { x, y, z, step = 0.18, color = '#2c323a' }) {
  for (let i = 0; i < count; i += 1) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8), material(color, { metalness: 0.5, roughness: 0.4 }));
    knob.rotation.x = Math.PI / 2;
    knob.position.set(x + i * step, y, z);
    parent.add(knob);
  }
}

function vuMeter(parent, { x, y, z, scale = 1 }) {
  const face = box(0.26 * scale, 0.18 * scale, 0.02, material('#f2ecdd', { roughness: 0.6 }), [x, y, z]);
  parent.add(face);
  const needle = box(0.012 * scale, 0.12 * scale, 0.01, material('#20211f'), [x - 0.03 * scale, y, z + 0.012]);
  needle.rotation.z = 0.3;
  parent.add(needle);
  return { face, needle };
}

/* -------------------------------------------------------------------------- */
/* Studio 808 — the control room                                              */
/* -------------------------------------------------------------------------- */

/**
 * A large-format console with channel strips, a metre bridge and a producer
 * desk, plus the outboard wall and tape machines a room like this actually has.
 * Positions are in the room's own coordinates (16 x 13, console along +z).
 */
export function buildStudio808Signature({ withPracticals = false } = {}) {
  const group = new THREE.Group();
  group.name = 'signature-studio-808';
  const metres = [];
  const deckLights = [];

  // Console body: a wider, deeper desk than the room's base block.
  group.add(box(7.6, 1.02, 2.0, material('#191b21', { roughness: 0.55, metalness: 0.25 }), [0, 0.51, 2.9]));
  const top = box(7.4, 0.12, 1.9, material('#232830', { roughness: 0.42, metalness: 0.35 }), [0, 1.06, 2.9]);
  top.rotation.x = -0.06;
  group.add(top);

  // Three channel-strip banks, each with knobs, a fader and a meter pair.
  for (let bank = 0; bank < 3; bank += 1) {
    const bx = -2.5 + bank * 2.5;
    group.add(box(2.2, 0.05, 1.5, material('#1b1f26', { metalness: 0.3 }), [bx, 1.13, 2.85]));
    for (let ch = 0; ch < 6; ch += 1) {
      const cx = bx - 0.92 + ch * 0.33;
      knobRow(group, 1, { x: cx, y: 1.2, z: 2.28, color: '#3d4550' });
      knobRow(group, 1, { x: cx, y: 1.2, z: 2.44, color: '#3d4550' });
      // Fader track and cap.
      group.add(box(0.05, 0.02, 0.34, material('#12151a'), [cx, 1.18, 2.95]));
      group.add(box(0.1, 0.045, 0.08, material('#c3c8ce', { metalness: 0.6, roughness: 0.3 }), [cx, 1.2, 2.9 - (ch % 3) * 0.08]));
      metres.push(vuMeter(group, { x: cx, y: 1.34, z: 3.42, scale: 0.85 }));
    }
  }

  // Master section with a big LED readout and transport buttons.
  group.add(box(1.5, 0.1, 1.2, material('#15181d', { metalness: 0.35 }), [3.05, 1.14, 2.9]));
  group.add(box(0.9, 0.22, 0.02, material('#0a0d10'), [3.05, 1.34, 3.52]));
  strip(group, 12, { x: 2.68, y: 1.34, z: 3.54, step: 0.062, color: LED_GREEN });
  [-0.36, -0.12, 0.12, 0.36].forEach((dx, index) => {
    group.add(box(0.16, 0.06, 0.05, material(index === 3 ? LED_RED : '#2a2f36', { emissive: index === 3 ? LED_RED : '#000000', emissiveIntensity: index === 3 ? 0.9 : 0 }), [3.05 + dx, 1.2, 3.56]));
  });

  // Producer desk behind the console: keyboard, mouse, script and a gooseneck.
  group.add(box(2.4, 0.72, 1.0, material('#1a1d22', { metalness: 0.2 }), [0, 0.36, 4.6]));
  group.add(box(2.5, 0.07, 1.05, material('#2a2f37', { roughness: 0.5 }), [0, 0.74, 4.6]));
  group.add(box(0.86, 0.03, 0.26, material('#0f1216'), [0, 0.79, 4.45]));
  strip(group, 14, { x: -0.4, y: 0.79, z: 4.4, step: 0.058, color: '#8fb6c9', size: [0.04, 0.02, 0.02] });
  group.add(box(0.11, 0.04, 0.16, material('#15181c'), [0.62, 0.79, 4.45]));
  group.add(box(0.3, 0.02, 0.42, material('#f2ead7', { roughness: 0.9 }), [-1.0, 0.79, 4.62]));

  // Talkback mic on a gooseneck at the producer position.
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 6), material('#2a2f35', { metalness: 0.6 }));
  neck.position.set(0.95, 1.02, 4.5);
  neck.rotation.z = 0.28;
  group.add(neck);
  group.add(box(0.07, 0.07, 0.07, material('#111417'), [0.88, 1.26, 4.5]));

  // Outboard wall on the east side: four racks of valve units and meters.
  for (let rack = 0; rack < 4; rack += 1) {
    const rz = -4.4 + rack * 2.2;
    group.add(box(0.5, 2.0, 1.9, material('#15181d', { metalness: 0.3 }), [7.3, 1.5, rz]));
    for (let unit = 0; unit < 7; unit += 1) {
      const uy = 0.68 + unit * 0.26;
      group.add(box(0.06, 0.2, 1.7, material(unit % 2 ? BRUSHED : '#242a31', { metalness: 0.45 }), [7.04, uy, rz]));
      strip(group, 5, { x: 7.0, y: uy + 0.03, z: rz - 0.6, step: 0.12, color: unit % 3 === 2 ? LED_RED : LED_GREEN, size: [0.02, 0.02, 0.02] });
      if (unit % 2 === 0) metres.push(vuMeter(group, { x: 7.02, y: uy - 0.03, z: rz + 0.45, scale: 0.7 }));
    }
  }

  // Two tape machines with reels, parked either side of the console.
  [-6.2, 6.2].forEach((tx, index) => {
    group.add(box(1.5, 1.1, 1.1, material('#1c1f24', { metalness: 0.35 }), [tx, 0.55, 1.2]));
    const deck = box(1.6, 0.14, 1.2, material(BRUSHED, { metalness: 0.6, roughness: 0.35 }), [tx, 1.16, 1.2]);
    group.add(deck);
    [-0.38, 0.38].forEach((dx) => {
      const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 16), material('#2b3038', { metalness: 0.5 }));
      reel.rotation.x = Math.PI / 2;
      reel.position.set(tx + dx, 1.3, 1.2);
      group.add(reel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 10), material(CREAM, { roughness: 0.8 }));
      hub.rotation.x = Math.PI / 2;
      hub.position.set(tx + dx, 1.3, 1.21);
      group.add(hub);
      deckLights.push(reel);
    });
    group.add(box(0.5, 0.06, 0.4, material('#0d1013'), [tx, 1.26, 1.72]));
    strip(group, 4, { x: tx - 0.18, y: 1.26, z: 1.9, step: 0.12, color: index ? LED_AMBER : LED_GREEN, size: [0.03, 0.02, 0.02] });
  });

  // Writer's leather chair and a side table.
  const chair = new THREE.Group();
  chair.add(box(0.8, 0.12, 0.8, material('#241d1b', { roughness: 0.85 }), [0, 0.48, 0]));
  chair.add(box(0.12, 0.9, 0.72, material('#2b221f', { roughness: 0.85 }), [0, 0.9, -0.38]));
  chair.add(box(0.08, 0.42, 0.08, material('#181a1e', { metalness: 0.4 }), [0, 0.24, 0]));
  chair.position.set(0, 0, 5.6);
  chair.rotation.y = Math.PI;
  group.add(chair);

  // Floor lamp that reads as a practical without being one.
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 8), material('#2a2f35', { metalness: 0.5 }));
  lampPole.position.set(-6.6, 0.85, 4.4);
  group.add(lampPole);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.34, 14, 1, true), material('#2a2520', { side: THREE.DoubleSide, roughness: 0.8 }));
  shade.position.set(-6.6, 1.72, 4.4);
  shade.rotation.x = Math.PI;
  group.add(shade);
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.24, 14), glow('#ffd9a8'));
  bulb.rotation.x = Math.PI / 2;
  bulb.position.set(-6.6, 1.58, 4.4);
  group.add(bulb);

  return {
    group,
    metres,
    deckLights,
    /** Drives meters and reels from the session's existing animation. */
    animate(time, energy = 0.4) {
      metres.forEach(({ needle }, index) => {
        needle.rotation.z = 0.28 * Math.sin(time * (1.4 + index * 0.31) + index) * (0.35 + energy * 0.65);
      });
      deckLights.forEach((reel, index) => {
        reel.rotation.z += 0.006 + index * 0.0005;
      });
    },
  };
}

/* -------------------------------------------------------------------------- */
/* The Vault — mastering and the executive floor                              */
/* -------------------------------------------------------------------------- */

/** Mastering desk, big monitors, executive desk, safe door and lounge chairs. */
export function buildVaultSignature() {
  const group = new THREE.Group();
  group.name = 'signature-the-vault';
  const metres = [];

  // Mastering console: shallow, wide, angled, with a metre wall behind it.
  group.add(box(6.4, 1.0, 1.7, material('#15161d', { roughness: 0.5, metalness: 0.3 }), [0, 0.5, -5.2]));
  const top = box(6.2, 0.1, 1.6, material('#20222b', { roughness: 0.4, metalness: 0.4 }), [0, 1.04, -5.2]);
  top.rotation.x = -0.05;
  group.add(top);
  group.add(box(2.0, 0.08, 1.2, material('#2a2d38', { metalness: 0.45 }), [0, 1.1, -5.35]));
  strip(group, 16, { x: -0.9, y: 1.16, z: -5.0, step: 0.115, color: LED_GREEN, size: [0.05, 0.02, 0.02] });

  // Two large mastering monitors on heavy stands, angled in.
  [-2.5, 2.5].forEach((x, index) => {
    group.add(box(0.3, 0.16, 0.3, material('#111318', { metalness: 0.5 }), [x, 0.08, -3.8]));
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.25, 8), material('#1b1e24', { metalness: 0.5 }));
    post.position.set(x, 0.68, -3.8);
    group.add(post);
    group.add(box(0.7, 0.5, 0.6, material('#24272f', { roughness: 0.45 }), [x, 1.35, -3.8]));
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14), material('#0c0e11'));
    cone.rotation.x = Math.PI / 2;
    cone.position.set(x, 1.35, -3.48);
    group.add(cone);
    const tweeter = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10), material('#0c0e11'));
    tweeter.rotation.x = Math.PI / 2;
    tweeter.position.set(x + (index ? -0.14 : 0.14), 1.46, -3.48);
    group.add(tweeter);
  });

  // Metre bridge and outboard bank behind the desk.
  group.add(box(5.2, 1.5, 0.4, material('#14161c', { metalness: 0.3 }), [0, 2.0, -5.9]));
  for (let i = 0; i < 4; i += 1) {
    metres.push(vuMeter(group, { x: -1.5 + i * 1.0, y: 2.15, z: -5.69, scale: 1.05 }));
  }
  strip(group, 18, { x: -2.2, y: 1.72, z: -5.69, step: 0.26, color: LED_AMBER, size: [0.06, 0.02, 0.02] });

  // Executive desk on the upper floor: dark timber, brass edge, two lamps.
  group.add(box(4.4, 0.1, 2.0, material('#2b2119', { roughness: 0.4 }), [8.6, 1.02, -5.0]));
  group.add(box(4.2, 0.96, 1.8, material('#1d1712', { roughness: 0.55 }), [8.6, 0.5, -5.0]));
  group.add(box(4.5, 0.05, 2.05, material(BRASS, { metalness: 0.85, roughness: 0.3 }), [8.6, 1.09, -5.0]));
  [-0.9, 1.6].forEach((dx) => {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6), material(BRASS, { metalness: 0.8 }));
    stem.position.set(8.6 + dx, 1.3, -5.6);
    group.add(stem);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.16, 12, 1, true), material('#1a1510', { side: THREE.DoubleSide }));
    shade.position.set(8.6 + dx, 1.5, -5.6);
    group.add(shade);
  });
  // Leather executive chair, angled toward the river.
  const chair = new THREE.Group();
  chair.add(box(0.8, 0.14, 0.78, material('#241a14', { roughness: 0.82 }), [0, 0.5, 0]));
  chair.add(box(0.14, 1.05, 0.7, material('#2c201a', { roughness: 0.82 }), [0, 1.0, -0.36]));
  chair.add(box(0.1, 0.4, 0.1, material('#15171b', { metalness: 0.4 }), [0, 0.24, 0]));
  chair.position.set(8.6, 0, -3.5);
  chair.rotation.y = 0.4;
  group.add(chair);

  // Bank safe door set into the north wall — the room's namesake. It used to
  // stand at x -9.2 on the west wall, which is the bar (x -13.1..-8.1,
  // z -3..7), so it was buried inside the counter. The clear run of north wall
  // west of the host desk (x -4..4) is the one place it reads from the room,
  // straight ahead of the entrance.
  const SAFE = { x: -9.4, z: -8.55 };
  const safe = new THREE.Group();
  safe.name = 'vault-safe-door';
  group.add(safe);
  safe.add(box(3.2, 3.4, 0.24, material('#3a3d44', { metalness: 0.7, roughness: 0.45 }), [SAFE.x, 1.9, SAFE.z]));
  // Brass surround, so the door reads as a frame on a dark wall rather than a
  // dark rectangle on a dark wall.
  safe.add(box(3.7, 3.9, 0.12, material(BRASS, { metalness: 0.85, roughness: 0.35 }), [SAFE.x, 1.95, SAFE.z - 0.04]));
  safe.add(box(2.8, 3.0, 0.1, material('#33363d', { metalness: 0.75, roughness: 0.4 }), [SAFE.x, 1.9, SAFE.z + 0.12]));
  safe.add(box(2.4, 0.06, 0.03, glow(LED_AMBER), [SAFE.x, 3.72, SAFE.z + 0.12]));
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 20), material(BRASS, { metalness: 0.9, roughness: 0.25 }));
  wheel.position.set(SAFE.x, 2.2, SAFE.z + 0.22);
  safe.add(wheel);
  for (let spoke = 0; spoke < 3; spoke += 1) {
    const bar = box(0.07, 0.8, 0.07, material(BRASS, { metalness: 0.9 }), [SAFE.x, 2.2, SAFE.z + 0.23]);
    bar.rotation.z = (spoke * Math.PI) / 3;
    safe.add(bar);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 12), material(BRASS, { metalness: 0.9 }));
  hub.rotation.x = Math.PI / 2;
  hub.position.set(SAFE.x, 2.2, SAFE.z + 0.24);
  safe.add(hub);
  // Hinges on the east edge, a brass threshold and the security keypad.
  [-1.05, 0, 1.05].forEach((dy) => {
    safe.add(box(0.16, 0.24, 0.3, material(BRASS, { metalness: 0.85 }), [SAFE.x + 1.5, 1.9 + dy, SAFE.z + 0.06]));
  });
  safe.add(box(3.4, 0.08, 0.9, material('#2b2e35', { metalness: 0.6 }), [SAFE.x, 0.04, SAFE.z + 0.5]));
  safe.add(box(0.34, 0.5, 0.1, material('#12141a', { metalness: 0.4 }), [SAFE.x - 1.55, 1.2, SAFE.z + 0.12]));
  safe.add(box(0.2, 0.12, 0.02, glow(LED_GREEN), [SAFE.x - 1.55, 1.32, SAFE.z + 0.18]));

  // Two leather wing chairs around a low marble table.
  [[-6.4, -0.6], [-3.2, -0.6]].forEach(([x, z], index) => {
    const wing = new THREE.Group();
    wing.add(box(1.0, 0.45, 1.0, material('#241d18', { roughness: 0.85 }), [0, 0.22, 0]));
    wing.add(box(1.0, 0.16, 0.9, material('#2b2320', { roughness: 0.88 }), [0, 0.52, 0.05]));
    wing.add(box(0.18, 0.95, 0.95, material('#2b2320', { roughness: 0.88 }), [0, 0.95, -0.44]));
    wing.add(box(0.16, 0.6, 0.9, material('#241d18', { roughness: 0.88 }), [-0.5, 0.8, 0]));
    wing.position.set(x, 0, z);
    wing.rotation.y = index ? 0.5 : -0.5;
    group.add(wing);
  });
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 18), material('#cfc7bc', { roughness: 0.35, metalness: 0.1 }));
  table.position.set(-4.8, 0.52, -0.6);
  group.add(table);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.3, 0.5, 12), material('#3a3d44', { metalness: 0.6 }));
  pedestal.position.set(-4.8, 0.26, -0.6);
  group.add(pedestal);

  // Champagne bucket and a service tray, because this is still a members club.
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.34, 14), material(BRASS, { metalness: 0.88, roughness: 0.25 }));
  bucket.position.set(-4.8, 0.73, -0.6);
  group.add(bucket);
  [-0.08, 0.02].forEach((dx, index) => {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.34, 10), material(index ? '#20321f' : '#1b2a1d', { roughness: 0.5 }));
    bottle.position.set(-4.8 + dx, 0.86, -0.6 + index * 0.1);
    group.add(bottle);
  });

  return {
    group,
    metres,
    animate(time, energy = 0.4) {
      metres.forEach(({ needle }, index) => {
        needle.rotation.z = 0.3 * Math.sin(time * (0.9 + index * 0.2) + index * 1.7) * (0.3 + energy * 0.7);
      });
    },
  };
}

/* -------------------------------------------------------------------------- */
/* THE CROWN — DJ booth, bottle service, VIP                                  */
/* -------------------------------------------------------------------------- */

/** DJ booth with decks and a mixer, VIP banquettes, bottle service and stage kit. */
export function buildCrownSignature() {
  const group = new THREE.Group();
  group.name = 'signature-the-crown';
  const platters = [];
  const ledBars = [];

  // DJ booth on the house-left floor, between the west bar and the dance
  // floor. It used to sit at (-9.2, -4.0), which is inside the audience: the
  // crowd rows reach x -8.9 at z -4.2, so the booth had people standing in the
  // decks. The whole booth is one group now, placed at x -13.4 where the floor
  // is clear and the sightline to the stage holds.
  const booth = new THREE.Group();
  booth.name = 'crown-dj-booth';
  booth.position.set(-13.4, 0, -4.6);
  group.add(booth);

  booth.add(box(6.0, 0.9, 2.4, material('#141318', { roughness: 0.6 }), [0, 0.45, 0]));
  booth.add(box(6.2, 0.12, 2.6, material('#1d1b22', { roughness: 0.45, metalness: 0.3 }), [0, 0.96, 0]));
  // Front face LED.
  booth.add(box(5.6, 0.5, 0.06, material('#0b0b10'), [0, 0.5, 1.22]));
  for (let i = 0; i < 10; i += 1) {
    const bar = box(0.34, 0.4, 0.02, glow(i % 2 ? PINK_LED : '#ffd7a0'), [-2.6 + i * 0.58, 0.5, 1.26]);
    booth.add(bar);
    ledBars.push(bar);
  }
  // Two decks with platters and tonearms, mixer between them.
  [-2.0, 2.0].forEach((dx) => {
    booth.add(box(1.3, 0.08, 1.2, material('#20222a', { metalness: 0.5 }), [dx, 1.05, -0.1]));
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 24), material('#0f1013', { metalness: 0.6, roughness: 0.35 }));
    platter.position.set(dx, 1.12, -0.1);
    booth.add(platter);
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.055, 16), material(dx > 0 ? PINK_LED : BRASS, { roughness: 0.5 }));
    label.position.set(dx, 1.125, -0.1);
    booth.add(label);
    platters.push(platter);
    booth.add(box(0.06, 0.05, 0.66, material('#2b2f36', { metalness: 0.6 }), [dx + 0.5, 1.16, 0.05]));
    booth.add(box(0.05, 0.05, 0.05, material('#0a0c0f'), [dx + 0.5, 1.16, 0.38]));
  });
  booth.add(box(1.0, 0.1, 1.1, material('#181a20', { metalness: 0.4 }), [0, 1.07, -0.1]));
  for (let ch = 0; ch < 4; ch += 1) {
    booth.add(box(0.06, 0.02, 0.3, material('#12141a'), [-0.3 + ch * 0.2, 1.13, 0.25]));
    booth.add(box(0.08, 0.03, 0.06, material('#c9ccd2', { metalness: 0.6 }), [-0.3 + ch * 0.2, 1.14, 0.15]));
  }
  strip(booth, 8, { x: -0.36, y: 1.13, z: -0.45, step: 0.1, color: LED_GREEN, size: [0.03, 0.02, 0.02] });
  // Booth monitor wedge aimed back at the DJ.
  const wedge = box(0.9, 0.5, 0.6, material('#111318', { roughness: 0.7 }), [2.8, 0.45, -0.4]);
  wedge.rotation.x = -0.3;
  booth.add(wedge);
  // Headphone hook and a record crate.
  booth.add(box(0.08, 0.3, 0.08, material('#2a2f35', { metalness: 0.5 }), [-2.8, 1.15, -0.6]));
  booth.add(box(1.0, 0.5, 0.9, material('#241c14', { roughness: 0.9 }), [-3.0, 0.25, 1.0]));
  for (let i = 0; i < 5; i += 1) {
    booth.add(box(0.84, 0.04, 0.8, material(i % 2 ? '#2a2018' : '#1c1712'), [-3.0, 0.32 + i * 0.05, 1.0]));
  }

  // VIP banquettes along the west partition with bottle service on brass tables.
  // House right, clear of the west bar (x -19.6) and the high tables at x 9.5.
  [[13.6, 2.2], [13.6, 6.4]].forEach(([x, z], index) => {
    group.add(box(2.2, 0.42, 1.0, material('#3a0f1c', { roughness: 0.9 }), [x, 0.21, z]));
    group.add(box(2.2, 0.1, 0.9, material('#4a1424', { roughness: 0.92 }), [x, 0.47, z]));
    group.add(box(0.2, 0.85, 1.0, material('#4a1424', { roughness: 0.92 }), [x - 1.0, 0.62, z]));
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.07, 16), material(BRASS, { metalness: 0.85, roughness: 0.3 }));
    table.position.set(x + 1.5, 0.62, z);
    group.add(table);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.6, 10), material('#241d1a', { roughness: 0.6 }));
    stem.position.set(x + 1.5, 0.31, z);
    group.add(stem);
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.3, 12), material(BRASS, { metalness: 0.88, roughness: 0.25 }));
    bucket.position.set(x + 1.5, 0.8, z);
    group.add(bucket);
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.32, 10), material(index ? '#2a1f12' : '#1d2a1f', { roughness: 0.45 }));
    bottle.position.set(x + 1.5, 0.92, z);
    group.add(bottle);
    for (let glass = 0; glass < 3; glass += 1) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.12, 8), material('#cfe6f2', { transparent: true, opacity: 0.35, roughness: 0.1 }));
      cup.position.set(x + 1.25 + glass * 0.12, 0.7, z + 0.28);
      group.add(cup);
    }
  });

  // Stage kit the player stands between: monitor wedges, a DI box and a riser edge.
  [-6.2, 0, 6.2].forEach((x) => {
    const monitor = box(1.6, 0.6, 0.9, material('#121016', { roughness: 0.75 }), [x, 0.34, -8.4]);
    monitor.rotation.x = -0.32;
    group.add(monitor);
  });
  group.add(box(0.5, 0.24, 0.36, material('#1a1d22', { metalness: 0.3 }), [3.0, 0.12, -9.4]));
  strip(group, 3, { x: 2.86, y: 0.16, z: -9.22, step: 0.1, color: LED_GREEN, size: [0.03, 0.02, 0.02] });

  return {
    group,
    platters,
    ledBars,
    animate(time, energy = 0.4) {
      platters.forEach((platter, index) => {
        platter.rotation.y += 0.02 + index * 0.004;
      });
      ledBars.forEach((bar, index) => {
        const level = 0.45 + 0.55 * Math.abs(Math.sin(time * (2.4 + energy * 3) + index * 0.7));
        if (bar.material?.color) bar.material.color.setScalar(level);
      });
    },
  };
}
