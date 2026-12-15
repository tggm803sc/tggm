/**
 * Studio 808 — interior control room and the session scene.
 */
import * as THREE from 'three';
import { roofVolume } from './weather-exclusion.js';
import { box, material, signBoard } from './meshes.js';
import { defineDoorExit } from './door-exits.js';
import { dressInterior } from './interior-dressing.js';
import { buildStudio808Signature } from './signature-furniture.js';

export function buildStudio({ settings = {} } = {}) {
  const withPracticals = (settings.dynamicLights ?? 4) > 0;
  const root = new THREE.Group();
  root.name = 'scene-studio';
  const colliders = [];

  const width = 16;
  const depth = 13;
  const height = 4.6;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ color: '#2a2320', roughness: 0.85 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const wallMat = material('#3a2a2c', { roughness: 0.95 });
  // Keep the same collision wall, but leave a real opening in the rendered
  // wall. The old glass was laid over a solid box, so it couldn't show a booth.
  const boothWindow = { left: -6.7, right: -1.3, sill: 1.75, head: 3.65 };
  const northZ = -depth / 2;
  const facade = (left, right, bottom, top) =>
    box(right - left, top - bottom, 0.3, wallMat, [(left + right) / 2, (bottom + top) / 2, northZ]);
  root.add(facade(-width / 2, boothWindow.left, 0, height),
    facade(boothWindow.right, width / 2, 0, height),
    facade(boothWindow.left, boothWindow.right, 0, boothWindow.sill),
    facade(boothWindow.left, boothWindow.right, boothWindow.head, height));
  root.add(box(width, height, 0.3, wallMat, [0, height / 2, depth / 2]));
  root.add(box(0.3, height, depth, wallMat, [-width / 2, height / 2, 0]));
  root.add(box(0.3, height, depth, wallMat, [width / 2, height / 2, 0]));
  const ceiling = box(width, 0.2, depth, material('#211b1c'), [0, height, 0]);
  root.add(ceiling);
  colliders.push(
    { minX: -width / 2 - 0.4, maxX: -width / 2 + 0.4, minZ: -depth / 2, maxZ: depth / 2, tag: 'wall' },
    { minX: width / 2 - 0.4, maxX: width / 2 + 0.4, minZ: -depth / 2, maxZ: depth / 2, tag: 'wall' },
    { minX: -width / 2, maxX: width / 2, minZ: -depth / 2 - 0.4, maxZ: -depth / 2 + 0.4, tag: 'wall' },
    { minX: -width / 2, maxX: width / 2, minZ: depth / 2 - 0.4, maxZ: depth / 2 + 0.4, tag: 'wall' },
  );

  // Control-room wall treatment: seven raised walnut slats per fabric panel.
  // Batch the repeating geometry; nothing below head height changes the walk path.
  const treatment = [];
  for (let i = 0; i < 6; i += 1) {
    const x = -5.5 + i * 2.2;
    if (x - 0.6 > boothWindow.right || x + 0.6 < boothWindow.left)
      treatment.push([x, northZ + 0.23, 0]);
    treatment.push([x, depth / 2 - 0.23, Math.PI]);
  }
  for (const side of [-1, 1]) {
    for (const z of [-3.8, -1.6, 0.6])
      treatment.push([side * (width / 2 - 0.23), z, -side * Math.PI / 2]);
  }
  const fabrics = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 1.2, 0.13),
    material('#26242b', { roughness: 0.98 }), treatment.length);
  const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.085, 1.08, 0.06),
    material('#70503d', { roughness: 0.8 }), treatment.length * 7);
  const mount = new THREE.Matrix4();
  treatment.forEach(([x, z, yaw], index) => {
    mount.makeRotationY(yaw).setPosition(x, 2.6, z);
    fabrics.setMatrixAt(index, mount);
    for (let rib = 0; rib < 7; rib += 1) {
      const offset = (rib - 3) * 0.16;
      mount.setPosition(x + Math.cos(yaw) * offset + Math.sin(yaw) * 0.08,
        2.6, z - Math.sin(yaw) * offset + Math.cos(yaw) * 0.08);
      ribs.setMatrixAt(index * 7 + rib, mount);
    }
  });
  fabrics.name = 'studio-808-control-room-fabric';
  ribs.name = 'studio-808-control-room-walnut';
  root.add(fabrics, ribs);

  // Live room window.
  const trim = material('#201a1c', { roughness: 0.62 });
  // Mobile Low disables the practical light. Give existing surfaces a small
  // warm fill through their materials, without adding lights, textures or meshes.
  const lowFill = (color, roughness, intensity, metalness = 0) => new THREE.MeshStandardMaterial({
    color, roughness, metalness, emissive: withPracticals ? '#000000' : color,
    emissiveIntensity: withPracticals ? 0 : intensity,
  });
  const oak = lowFill('#745137', 0.81, 0.32);
  const boothDark = lowFill('#41322d', 0.92, 0.16);
  const panes = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.9),
    new THREE.MeshStandardMaterial({ color: '#627687', roughness: 0.17,
      transparent: true, opacity: withPracticals ? 0.15 : 0.10, depthWrite: false, side: THREE.DoubleSide }));
  panes.name = 'studio-808-live-room-glass';
  panes.position.set(-4, 2.7, northZ + 0.07);
  root.add(panes);
  for (const x of [boothWindow.left, -4, boothWindow.right])
    root.add(box(0.12, 2.03, 0.27, trim, [x, 2.7, northZ + 0.12]));
  for (const y of [boothWindow.sill, boothWindow.head])
    root.add(box(5.53, 0.12, 0.34, trim, [-4, y, northZ + 0.12]));
  root.add(box(5.85, 4.35, 0.16, boothDark, [-4, 2.18, northZ - 2.7]),
    box(5.85, 0.1, 2.7, boothDark, [-4, 0.04, northZ - 1.35]));
  for (const x of [-6.92, -1.08]) root.add(box(0.16, 4.35, 2.7, boothDark, [x, 2.18, northZ - 1.35]));
  const diffuser = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 2.6, 0.11), oak, 20);
  const transform = new THREE.Matrix4();
  for (let i = 0; i < 20; i += 1) {
    transform.makeTranslation(-6.2 + i * 0.23, 2.35, northZ - 2.55 + (i % 3) * 0.05);
    diffuser.setMatrixAt(i, transform);
  }
  diffuser.name = 'studio-808-booth-diffuser';
  root.add(diffuser);
  const stand = withPracticals ? material('#303034', { roughness: 0.48, metalness: 0.45 }) : lowFill('#56545a', 0.48, 0.24, 0.45);
  root.add(box(0.05, 1.8, 0.05, stand, [-3.05, 0.9, northZ - 1.4]),
    box(0.68, 0.05, 0.48, stand, [-3.05, 0.05, northZ - 1.4]),
    box(0.13, 0.27, 0.13, stand, [-3.05, 1.88, northZ - 1.4]));
  if (withPracticals) {
    const liveRoom = new THREE.PointLight('#ffcf9a', 160, 14, 2);
    liveRoom.position.set(-4, 2.6, -depth / 2 - 2);
    root.add(liveRoom);
  }

  // Console desk.
  const desk = box(4.4, 0.9, 1.5, material('#1b1c22', { metalness: 0.35 }), [0, 0.55, 3.2]);
  root.add(desk);
  const consoleTop = box(4.2, 0.16, 1.2, material('#262a33', { metalness: 0.5 }), [0, 1.06, 3.2]);
  root.add(consoleTop);
  const ledMat = new THREE.MeshBasicMaterial({ color: '#7cf6c9' });
  for (let i = 0; i < 16; i += 1) {
    const led = box(0.06, 0.05, 0.05, ledMat, [-1.7 + i * 0.22, 1.16, 2.8]);
    root.add(led);
  }
  // Faders.
  for (let i = 0; i < 8; i += 1) {
    const fader = box(0.05, 0.02, 0.3, material('#8a9099', { metalness: 0.7 }), [-1.5 + i * 0.42, 1.17, 3.4]);
    root.add(fader);
  }
  // Monitors.
  [-1.6, 1.6].forEach((x) => {
    const monitor = box(0.6, 0.9, 0.6, material('#14161a', { roughness: 0.6 }), [x, 1.75, 1.8]);
    root.add(monitor);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 16), material('#2a2d33'));
    cone.rotation.x = Math.PI / 2;
    cone.position.set(x, 1.7, 2.12);
    root.add(cone);
  });
  // Screen with a waveform.
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 512;
  screenCanvas.height = 256;
  const ctx = screenCanvas.getContext('2d');
  ctx.fillStyle = '#0b1214';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#7cf6c9';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x < 512; x += 4) {
    const y = 128 + Math.sin(x * 0.06) * 34 * Math.sin(x * 0.013) + Math.sin(x * 0.21) * 10;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = '#f0a35e';
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.stroke();
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.6),
    new THREE.MeshBasicMaterial({ map: screenTexture }),
  );
  screen.position.set(0, 2.5, 4.0);
  screen.rotation.y = Math.PI;
  root.add(screen);
  if (withPracticals) {
    const screenGlow = new THREE.PointLight('#7cf6c9', 110, 12, 2);
    screenGlow.position.set(0, 2.2, 2.6);
    root.add(screenGlow);
  }

  // Gold records.
  for (let i = 0; i < 6; i += 1) {
    const frame = box(0.8, 1.0, 0.08, material('#1b1a1c'), [-4.5 + i * 1.7, 2.9, 3.0]);
    frame.rotation.y = Math.PI;
    root.add(frame);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 20), material('#e8c76a', { metalness: 0.9, roughness: 0.25 }));
    disc.rotation.x = Math.PI / 2;
    disc.position.set(-4.5 + i * 1.7, 2.9, 2.94);
    root.add(disc);
  }
  const empty = box(0.9, 1.1, 0.06, material('#2a2528'), [11 - 11 + 6.4, 2.9, 3.0]);
  empty.rotation.y = Math.PI;
  root.add(empty);

  // Couch and coffee table.
  root.add(box(3, 0.7, 1.2, material('#3d2b33', { roughness: 0.95 }), [-5, 0.35, 1.5]));
  root.add(box(3, 0.6, 0.3, material('#4a333d', { roughness: 0.95 }), [-5, 0.7, 0.95]));
  const table = box(1.6, 0.1, 0.9, material('#2c2a28'), [-5, 0.5, 3]);
  root.add(table);
  root.add(box(0.12, 0.5, 0.12, material('#2c2a28'), [-5.6, 0.25, 3]));
  root.add(box(0.12, 0.5, 0.12, material('#2c2a28'), [-4.4, 0.25, 3]));

  // Door and signage.
  root.add(box(2.2, 3.2, 0.16, material('#191b20', { metalness: 0.4 }), [0, 1.6, depth / 2 - 0.18]));
  const doorSign = signBoard('STUDIO 808', 'CONTROL ROOM · SESSION LIVE', { width: 4, height: 1.2, color: '#f0a35e', background: '#120e12' });
  doorSign.position.set(0, 3.6, depth / 2 - 0.3);
  doorSign.rotation.y = Math.PI;
  root.add(doorSign);

  // The control room always keeps one practical: without it the interior is
  // unreadable on the mobile profile, which has no other dynamic lights.
  const practical = new THREE.PointLight('#ffd2a0', withPracticals ? 460 : 175, 18, 2);
  practical.position.set(0, 4.0, 0);
  root.add(practical);
  if (withPracticals) {
    const rim = new THREE.PointLight('#7cf6c9', 90, 14, 2);
    rim.position.set(-5, 2.8, 2.5);
    root.add(rim);
  }

  // Console interaction marker.
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.15, 30),
    new THREE.MeshBasicMaterial({ color: '#7cf6c9', transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.position.set(0, 0.04, 1.9);
  root.add(marker);

  const npcs = [
    {
      id: 'maya-osei',
      position: { x: 4.6, z: 1.4 },
      heading: -1.1,
      label: 'Maya Osei',
      name: 'Maya',
      role: 'Producer · Studio 808',
      lines: {
        idle: 'The console is warm. That is the only free thing in this room.',
        near: 'Eight bars. Four tracks. Make me not delete it.',
      },
    },
  ];

  // The room's finish: skirting, a rug under the console, ceiling pendants,
  // pooled practical light, a plant in each corner and framed records.
  dressInterior(root, {
    kind: 'studio',
    palette: { trim: '#f0a35e', accent: '#7cf6c9', light: '#ffd2a0' },
    bounds: { minX: -7.4, maxX: 7.4, minZ: -6, maxZ: 6 },
    ceiling: height,
    profile: settings?.id || settings?.profile || 'pc',
  });

  // Signature equipment: the large-format console, the outboard wall, two tape
  // decks, the producer position and the floor lamp. Decoration only — no
  // colliders, so the console ring the player walks to is unchanged.
  const signature = buildStudio808Signature({ withPracticals });
  root.add(signature.group);
  root.userData.signature = signature;

  return {
    root,
    colliders,
    npcs,
    spawn: { x: 0, z: -4.5, heading: 0 },
    // The room had geometry but no walkable surface, so the foot solver had no
    // floor beneath the spawn. Publish the studio floor for the gate and solver.
    grounds: [{ minX: -7.4, maxX: 7.4, minZ: -6, maxZ: 6, top: 0, y: 0, tag: 'studio-floor' }],
    indoor: true,
    ceiling: height,
    weatherExclusions: [roofVolume('studio', 0, 0, width, depth, height + 0.1)],
    console: { x: 0, z: 1.9, radius: 2.4 },
    bounds: { minX: -7.4, maxX: 7.4, minZ: -6, maxZ: 6 },
    // The south wall opens onto Studio Row. The front step is the district, so a
    // player who walks out of a free-roam session ends up outside 808 rather
    // than in the last mission scene they entered from.
    doorExit: defineDoorExit({
      from: 'scene-studio',
      to: 'scene-district',
      axis: 'z',
      z: 5.6,
      minX: -1.0,
      maxX: 1.0,
      spawn: { x: -124, z: -112.8, heading: Math.PI },
      label: 'Studio 808 · Studio Row · back on the street',
    }),
    map: {
      roads: [],
      buildings: [{ x: 0, z: 0, w: width, d: depth, label: 'Studio 808' }],
      zones: [{ x: 0, z: 1.9, r: 2.4, label: 'Console' }],
    },
  };
}
