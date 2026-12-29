/**
 * The Meridian GT's four-door performance-sedan interior.
 *
 * This is a separate cockpit, not a recoloured van: a low, driver-oriented
 * dashboard with a digital cluster, a portrait centre screen, a flat-bottom
 * wheel, four sport seats and aluminium pedals. It exposes the same contract
 * every TGG vehicle uses (`controls`, `instruments`, `wheelGrips`,
 * `pedalContacts`, `cockpitHands`), so the shared seating, driving and contact
 * systems need no sedan-specific branches.
 *
 * All geometry is procedural primitives and canvas textures. The mirrors use
 * the same static environment cube approach as the van; they are not live
 * reflections.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { drawHorizonCluster, drawHorizonConsole } from './horizon-instruments.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.82,
    metalness: 0.08,
    envMapIntensity: 0,
    ...options,
  });
}

function speckle(ctx, width, height, count, alpha) {
  let seed = 0x51d3a7;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let index = 0; index < count; index += 1) {
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * (0.3 + random() * 0.7)})`;
    ctx.fillRect(Math.floor(random() * width), Math.floor(random() * height), 1, 1);
  }
}

function upholsteryTexture(horizon) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = horizon ? '#8a847a' : '#201d1b';
  ctx.fillRect(0, 0, 128, 128);
  speckle(ctx,128,128,horizon?900:1200,horizon?.105:.05);
  ctx.strokeStyle = horizon ? 'rgba(242, 226, 205, 0.24)' : 'rgba(196, 158, 106, 0.28)';
  ctx.lineWidth = 1;
  ctx.setLineDash(horizon ? [1, 2] : [5, 7]);
  for (let y = 12; y < 128; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function mirrorEnvironment() {
  const faces = [];
  for (let index = 0; index < 6; index += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 32);
    gradient.addColorStop(0, '#07111e');
    gradient.addColorStop(0.48, '#1b3a55');
    gradient.addColorStop(0.6, '#e8a56a');
    gradient.addColorStop(0.68, '#0a1018');
    gradient.addColorStop(1, '#03050a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
    faces.push(canvas);
  }
  const cube = new THREE.CubeTexture(faces);
  cube.colorSpace = THREE.SRGBColorSpace;
  cube.needsUpdate = true;
  return cube;
}

function makeScreen(width, height, planeWidth, planeHeight, name) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(planeWidth, planeHeight),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  mesh.name = name;
  return { canvas, ctx, texture, mesh };
}

function drawCluster(screen, { speed, fuel, direction, engine, brake }) {
  const { ctx, canvas, texture } = screen;
  const width = canvas.width;
  const height = canvas.height;
  ctx.fillStyle = '#05090d';
  ctx.fillRect(0, 0, width, height);
  // A thin aluminium bezel line and two arcs: a digital tach sweep on the left
  // and the speed readout in the centre.
  ctx.strokeStyle = '#2a333d';
  ctx.lineWidth = 2;
  ctx.strokeRect(3, 3, width - 6, height - 6);
  ctx.strokeStyle = '#6f7c88';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(74, 86, 52, Math.PI * 0.86, Math.PI * 0.86 + Math.PI * 1.28);
  ctx.stroke();
  ctx.strokeStyle = '#c8a96a';
  ctx.lineWidth = 5;
  const rev = Math.min(1, speed / 160);
  ctx.beginPath();
  ctx.arc(74, 86, 52, Math.PI * 0.86, Math.PI * 0.86 + Math.PI * 1.28 * rev);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d8e4ea';
  ctx.font = '700 18px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('RPM', 74, 80);
  ctx.font = '700 26px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(String(600 + Math.round(rev * 52)).padStart(4, ' '), 74, 104);
  ctx.fillStyle = '#e8f2f6';
  ctx.font = '700 64px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(String(speed).padStart(3, '0'), 196, 82);
  ctx.fillStyle = '#7e98a4';
  ctx.font = '600 13px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('KM/H', 196, 120);
  ctx.fillStyle = direction === 'R' ? '#ff9b6a' : direction === 'D' ? '#f0c47a' : '#9fb7b3';
  ctx.font = '700 44px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(direction, 284, 82);
  ctx.fillStyle = '#7e98a4';
  ctx.font = '600 10px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('DRIVE', 284, 108);
  ctx.fillStyle = '#101b21';
  ctx.fillRect(14, height - 24, width - 88, 7);
  ctx.fillStyle = fuel <= 15 ? '#ff7b6d' : '#6fd2b0';
  ctx.fillRect(14, height - 24, (width - 88) * Math.max(0, Math.min(100, fuel)) / 100, 7);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7e98a4';
  ctx.font = '600 10px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(`FUEL ${Math.round(fuel)}%`, 14, height - 31);
  ctx.textAlign = 'right';
  ctx.fillStyle = brake ? '#ff7b6d' : engine === 'running' ? '#6fd2b0' : '#ffb36b';
  ctx.fillText(brake ? 'BRAKE' : engine === 'running' ? 'ENGINE RUN' : engine === 'stalled' ? 'STALL' : 'ENGINE OFF', width - 14, height - 31);
  texture.needsUpdate = true;
}

/**
 * Reversing replaces the big speed readout with the camera view: a road wedge,
 * two guide lines and distance ticks. The centre display is the one screen the
 * driver's eye already rests on, so the reversing aid belongs here rather than
 * on a new panel that would sit in the windscreen sightline.
 */
function drawReverseView(ctx, width, height, speed) {
  ctx.fillStyle = '#05080a';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#131a1f';
  ctx.beginPath();
  ctx.moveTo(width * 0.16, height);
  ctx.lineTo(width * 0.84, height);
  ctx.lineTo(width * 0.63, 28);
  ctx.lineTo(width * 0.37, 28);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e8b46a';
  ctx.lineWidth = 2;
  [0.16, 0.3].forEach((inset) => {
    ctx.beginPath();
    ctx.moveTo(width * (0.5 - (0.5 - inset) * 0.42), height);
    ctx.lineTo(width * (0.5 - (0.5 - inset) * 0.15), 28);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(width * (0.5 + (0.5 - inset) * 0.42), height);
    ctx.lineTo(width * (0.5 + (0.5 - inset) * 0.15), 28);
    ctx.stroke();
  });
  ctx.strokeStyle = 'rgba(232, 180, 106, 0.5)';
  ctx.lineWidth = 1;
  [0.62, 0.8].forEach((row) => {
    ctx.beginPath();
    ctx.moveTo(width * (0.5 - 0.26 * (1 - row)), height * row);
    ctx.lineTo(width * (0.5 + 0.26 * (1 - row)), height * row);
    ctx.stroke();
  });
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffb36b';
  ctx.font = '700 13px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('REV CAM', 22, 28);
  ctx.fillStyle = '#9fb7b3';
  ctx.font = '600 11px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('GUIDE', 22, 44);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#e8f2f6';
  ctx.font = '700 20px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(`${speed} KM/H`, width - 22, height - 12);
}

function drawCentre(screen, { speed, fuel, direction, engine, brake }) {
  const { ctx, canvas, texture } = screen;
  const width = canvas.width;
  const height = canvas.height;
  ctx.fillStyle = '#070b10';
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createLinearGradient(0, 0, 0, height);
  glow.addColorStop(0, 'rgba(42, 92, 126, 0.32)');
  glow.addColorStop(1, 'rgba(6, 10, 15, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  if (direction === 'R') {
    drawReverseView(ctx, width, 132, speed);
  } else {
    ctx.fillStyle = '#c8a96a';
    ctx.textAlign = 'left';
    ctx.font = '700 12px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('MERIDIAN GT', 22, 32);
    ctx.fillStyle = '#e8f2f6';
    ctx.font = '700 54px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(String(speed), 22, 92);
    ctx.fillStyle = '#7e98a4';
    ctx.font = '600 12px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('KM/H', 24, 112);
  }
  ctx.strokeStyle = '#24323c';
  ctx.beginPath();
  ctx.moveTo(22, 132);
  ctx.lineTo(width - 22, 132);
  ctx.stroke();
  const rows = [
    ['DRIVE', direction === 'D' ? 'D' : direction === 'R' ? 'R' : 'N'],
    ['ENGINE', engine === 'running' ? 'RUN' : engine === 'stalled' ? 'STALL' : 'OFF'],
    ['BRAKE', brake ? 'ON' : 'OFF'],
    ['FUEL', `${Math.round(fuel)}%`],
  ];
  rows.forEach(([label, value], index) => {
    const y = 166 + index * 34;
    ctx.fillStyle = '#6d828e';
    ctx.font = '600 11px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, 22, y);
    ctx.fillStyle = label === 'BRAKE' && brake ? '#ff7b6d' : '#dfe9ec';
    ctx.font = '700 16px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(value, width - 22, y);
  });
  ctx.strokeStyle = '#2a3742';
  ctx.lineWidth = 2;
  ctx.strokeRect(3, 3, width - 6, height - 6);
  texture.needsUpdate = true;
}

/** Write the live simulation state into the sedan's two screens. */
export function updateSedanInstruments(sedan, { speed = 0, fuel = 0, brake = 0, direction = 'N', engine = 'off' } = {}) {
  const instruments = sedan?.userData?.instruments;
  if (!instruments) return false;
  const kmh = Math.min(160, Math.max(0, Math.round(Math.abs(Number(speed) || 0) * 3.6)));
  const fuelAmount = Math.min(100, Math.max(0, Number(fuel) || 0));
  const drive = direction === 'D' || direction === 'R' ? direction : 'N';
  const engineState = engine === 'running' ? 'running' : engine === 'stalled' ? 'stalled' : 'off';
  const brakeOn = Number(brake) > 0.05;
  const mph = instruments.horizon ? Math.min(999, Math.round(Math.abs(Number(speed) || 0) * 2.236936)) : null;
  const key = `${kmh}|${mph}|${Math.round(fuelAmount)}|${drive}|${engineState}|${brakeOn ? 1 : 0}`;
  if (key !== instruments.key) {
    instruments.key = key;
    const state = { speed: kmh, fuel: fuelAmount, direction: drive, engine: engineState, brake: brakeOn };
    if (instruments.horizon) {
      const horizonState = { ...state, mph, fuel: Math.round(fuelAmount) };
      drawHorizonCluster(instruments.screen, horizonState);
      drawHorizonConsole(instruments.centre, horizonState);
    } else {
      drawCluster(instruments.screen, state);
      drawCentre(instruments.centre, state);
    }
  }
  instruments.brakeLampMaterial.color.set(brakeOn ? '#ff5a4f' : '#3a1312');
  instruments.engineLampMaterial.color.set(
    engineState === 'running' ? '#5fe0a0' : engineState === 'stalled' ? '#ffb36b' : '#3a2a18',
  );
  instruments.speedKmh = kmh;
  if (instruments.horizon) instruments.speedMph = mph;
  instruments.fuel = Math.round(fuelAmount);
  instruments.direction = drive;
  instruments.engine = engineState;
  instruments.brake = brakeOn;
  instruments.reversing = drive === 'R';
  return true;
}

/** Build the sedan cab and return the same contract the van cockpit uses. */
export function buildSedanCockpit({ horizon = false, batchFixedCabin = null } = {}) {
  const group = new THREE.Group();
  group.name = 'sedan-cockpit';

  const upholstery = upholsteryTexture(horizon);
  const dash = material(horizon ? '#26292b' : '#15181d', { roughness: 0.92, metalness: 0.04 });
  const soft = horizon ? material('#4a4844',{roughness:.83,metalness:.03}) : new THREE.MeshBasicMaterial({color:'#1a1e24'});
  const aluminium = material(horizon ? '#b9a68b' : '#9aa4ad', horizon
    ? { roughness: 0.56, metalness: 0.28 }
    : { roughness: 0.24, metalness: 0.95, envMapIntensity: 1.2 });
  const piano = material(horizon?'#25282b':'#06080b',{roughness:horizon?.34:.18,metalness:horizon?.15:.4});
  const rubber = material('#0d0f12', { roughness: 0.98 });
  const seatCover = material(horizon ? '#c4b9a7' : '#26211e', { roughness: 0.9, map: upholstery });
  const seatTrim = material(horizon ? '#766857' : '#3a322c', { roughness: 0.86 });
  const headliner = material(horizon ? '#8f8471' : '#443f39', { roughness: 0.98 });
  const doorMat = material(horizon ? '#3c3833' : '#1c2026', { roughness: 0.9 });
  const accent = material(horizon ? '#af916a' : '#b23a3a', { roughness: 0.55, metalness: 0.2 });
  const mirrorMaterial = new THREE.MeshStandardMaterial({
    color: '#dbeaf5',
    metalness: 1,
    roughness: 0.05,
    envMap: mirrorEnvironment(),
    envMapIntensity: 1.4,
  });

  const shell = [];
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const addShell = (width, height, depth, radius, mat, [x, y, z], [rx, ry, rz] = [0, 0, 0]) => {
    euler.set(rx, ry, rz);
    quaternion.setFromEuler(euler);
    position.set(x, y, z);
    shell.push({
      geometry: new RoundedBoxGeometry(width, height, depth, 3, radius),
      material: mat,
      matrix: new THREE.Matrix4().compose(position, quaternion, one),
    });
  };
  const mergeShell = (parent) => {
    const byMaterial = new Map();
    shell.forEach((part) => {
      const list = byMaterial.get(part.material) || [];
      list.push(part.geometry.clone().applyMatrix4(part.matrix));
      byMaterial.set(part.material, list);
      part.geometry.dispose();
    });
    byMaterial.forEach((geometries, mat) => {
      const merged = mergeGeometries(geometries, false);
      geometries.forEach((geometry) => geometry.dispose());
      parent.add(new THREE.Mesh(merged, mat));
    });
    shell.length = 0;
  };

  // ------------------------------------------------------------- dashboard
  const dashboard = new THREE.Group();
  dashboard.name = 'sedan-dashboard';
  group.add(dashboard);
  // A low, wide dash with a raised driver binnacle and a centre screen stack.
  addShell(1.82, 0.16, 0.34, 0.04, dash, [0, 0.86, 0.92], [-0.12, 0, 0]);
  addShell(1.7, 0.12, 0.18, 0.03, dash, [0, 0.98, 0.86], [-0.18, 0, 0]);
  // The family sedan cluster stays below its windshield sight line while
  // retaining the same wheel/hand pivots. Other sedan bodies are unchanged.
  const podDrop = horizon ? .08 : 0;
  addShell(0.42, 0.24, 0.2, 0.035, dash, [-0.38, 1.18-podDrop, 0.86], [-0.06, 0, 0]);
  addShell(0.46, 0.03, 0.24, 0.012, dash, [-0.38, 1.3-podDrop, 0.82], [-0.16, 0, 0]);
  addShell(1.62, horizon ? 0.044 : 0.02, 0.02, 0.005, aluminium, [0, 0.9, horizon ? 0.737 : 0.79]);
  addShell(horizon ? 0.41 : 0.34, horizon ? 0.17 : 0.26, 0.16, 0.02, piano,
    horizon ? [0.035, 0.965, 0.81] : [0.06, 0.9, 0.84]);
  // Centre console between the front seats.
  addShell(0.28, 0.26, 0.9, 0.05, dash, [0, 0.5, 0.35]);
  addShell(0.24, 0.04, 0.92, 0.02, piano, [0, 0.64, 0.35]);
  addShell(0.16, 0.03, 0.04, 0.01, aluminium, [0, 0.62, 0.66]);
  addShell(0.1, 0.03, 0.1, 0.01, aluminium, [0, 0.62, 0.5]);

  // Vents: slim horizontal blades either side of the centre stack.
  [-0.68, 0.52].forEach((x, index) => {
    const vent = new THREE.Group();
    vent.name = `sedan-vent-${index === 0 ? 'left' : 'right'}`;
    vent.position.set(x, 0.96, 0.755);
    vent.add(new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.07, 0.02), rubber));
    for (let blade = -1; blade <= 1; blade += 1) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.007, 0.012), aluminium);
      bar.position.set(0, blade * 0.018, 0.014);
      vent.add(bar);
    }
    batchFixedCabin?.(vent, new Set([aluminium]));
    dashboard.add(vent);
  });

  // Digital cluster: one wide screen on top of the dash, in front of its pod.
  // The screen is 3 cm nearer the eye than the bezel so the bezel cannot eat
  // into the lit pixels from the seated view.
  const cluster = makeScreen(320, 160, 0.3, 0.14, 'sedan-cluster-screen');
  cluster.mesh.position.set(-0.38, 1.18-podDrop, 0.7);
  cluster.mesh.rotation.y = Math.PI;
  dashboard.add(cluster.mesh);
  const clusterBezel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.02), piano);
  clusterBezel.position.set(-0.38, 1.18-podDrop, 0.715);
  dashboard.add(clusterBezel);

  // Portrait centre screen and its bezel.
  const centre = horizon
    ? makeScreen(320, 128, 0.34, 0.136, 'horizon-status-screen')
    : makeScreen(256, 320, 0.24, 0.3, 'sedan-centre-screen');
  if (horizon) centre.mesh.position.set(0.035, 0.991, 0.698);
  else centre.mesh.position.set(0.06, 0.94, 0.728);
  centre.mesh.rotation.y = Math.PI;
  dashboard.add(centre.mesh);
  const centreBezel = new THREE.Mesh(horizon ? new THREE.BoxGeometry(0.38, 0.167, 0.02)
    : new THREE.BoxGeometry(0.28, 0.34, 0.02), piano);
  if (horizon) centreBezel.position.set(0.035, 0.991, 0.713);
  else centreBezel.position.set(0.06, 0.94, 0.743);
  dashboard.add(centreBezel);

  const brakeLampMaterial = new THREE.MeshBasicMaterial({ color: '#3a1312', toneMapped: false });
  const engineLampMaterial = new THREE.MeshBasicMaterial({ color: '#3a2a18', toneMapped: false });
  const brakeLamp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.005), brakeLampMaterial);
  brakeLamp.position.set(-0.51, 1.12-podDrop, 0.728);
  const engineLamp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.005), engineLampMaterial);
  engineLamp.position.set(-0.25, 1.12-podDrop, 0.728);
  dashboard.add(brakeLamp, engineLamp);

  // Start button and drive selector.
  const start = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 16), accent);
  start.rotation.x = Math.PI / 2;
  start.position.set(0.22, 0.86, 0.742);
  dashboard.add(start);
  const selector = new THREE.Group();
  selector.name = 'sedan-gear-selector';
  selector.position.set(0.02, 0.68, 0.58);
  const selectorBase = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.16), piano);
  selector.add(selectorBase);
  const selectorKnob = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.05, 0.09, 2, 0.015), aluminium);
  selectorKnob.position.y = 0.04;
  selector.add(selectorKnob);
  dashboard.add(selector);

  // ------------------------------------------------------------- steering
  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'sedan-steering-wheel';
  steeringWheel.position.set(-0.38, 0.92, 0.65);
  steeringWheel.rotation.x = -0.3;
  const rimLeather = material('#34383f', { roughness: 0.48, metalness: 0.16 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.026, 12, 36), rimLeather);
  steeringWheel.add(rim);
  [-Math.PI / 2, Math.PI / 2, 0].forEach((angle, index) => {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.028, 0.032), aluminium);
    spoke.position.set(Math.sin(angle) * 0.088, -Math.cos(angle) * 0.088, 0);
    spoke.rotation.z = -angle;
    if (index === 2) spoke.scale.set(0.65, 1, 1);
    steeringWheel.add(spoke);
  });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 18), piano);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(hub);
  const badge = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 6, 20), accent);
  badge.position.z = 0.028;
  steeringWheel.add(badge);
  const gripLeft = new THREE.Object3D();
  gripLeft.name = 'sedan-wheel-grip-left';
  gripLeft.position.set(-0.128, 0.112, 0);
  steeringWheel.add(gripLeft);
  const gripRight = new THREE.Object3D();
  gripRight.name = 'sedan-wheel-grip-right';
  gripRight.position.set(0.128, 0.112, 0);
  steeringWheel.add(gripRight);

  const cockpitHands = new THREE.Group();
  cockpitHands.name = 'sedan-cockpit-hands';
  cockpitHands.visible = false;
  const handSkin = material('#b98263', { roughness: 0.8 });
  const sleeve = material('#1a1f2a', { roughness: 0.92 });
  [-1, 1].forEach((side) => {
    const palm = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.08, 0.055, 3, 0.02), handSkin);
    palm.position.set(side * 0.128, 0.112, -0.05);
    palm.rotation.z = side * 0.12;
    cockpitHands.add(palm);
    for (let finger = 0; finger < 4; finger += 1) {
      const digit = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.032, 4, 6), handSkin);
      digit.rotation.x = Math.PI / 2;
      digit.position.set(side * 0.128 + (finger - 1.5) * 0.016, 0.1, -0.012);
      cockpitHands.add(digit);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.028, 4, 6), handSkin);
    thumb.rotation.z = side * Math.PI * 0.42;
    thumb.position.set(side * 0.085, 0.125, -0.033);
    cockpitHands.add(thumb);
    const cuff = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.28, 6, 8), sleeve);
    cuff.position.set(side * 0.18, -0.02, -0.23);
    cuff.rotation.z = side * 0.55;
    cuff.rotation.x = -0.4;
    cockpitHands.add(cuff);
  });
  steeringWheel.add(cockpitHands);

  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.36, 14), dash);
  column.rotation.x = Math.PI / 2 - 0.3;
  column.position.set(-0.38, 0.87, 0.81);
  group.add(column);
  group.add(steeringWheel);

  // ---------------------------------------------------------------- seats
  const seats = new THREE.Group();
  seats.name = 'sedan-seats';
  group.add(seats);
  const seatCushions = [];
  const buildSeat = (x, z, name) => {
    const seat = new THREE.Group();
    seat.name = name;
    const seated = z > -0.2;
    const width = seated ? 0.44 : 0.4;
    const cushion = addShellTo(seat, width, 0.14, 0.5, 0.035, seatCover, [0, 0.52, 0]);
    seat.userData.cushion = cushion;
    seatCushions.push(cushion);
    if(horizon){
      // +Z is the car's forward direction. The old positive tilt leaned the
      // backrest toward the dash, and bright rails sat on top of the cushion.
      // A real seat reclines to -Z with support bolsters on its forward face.
      // Retain the original cushion mesh and all entry/driver fit anchors.
      const recline = -.20;
      addShellTo(seat,width,.64,.145,.055,seatCover,[0,.86,-.20],[recline,0,0]);
      for(const side of [-1,1]){
        addShellTo(seat,.086,.49,.17,.038,seatTrim,[side*(width/2-.038),.84,-.14],[recline,0,0]);
        addShellTo(seat,.075,.065,.39,.027,seatTrim,[side*(width/2-.04),.593,.025]);
      }
      addShellTo(seat,.24,.145,.12,.045,seatCover,[0,1.22,-.286],[recline,0,0]);
      // The seam now follows the seat front instead of a floating metal rail.
      addShellTo(seat,.012,.34,.01,.004,accent,[0,.86,-.121],[recline,0,0]);
    }else{
    addShellTo(seat, width, 0.66, 0.13, 0.04, seatCover, [0, 0.86, -0.2], [0.12, 0, 0]);
    addShellTo(seat, 0.08, 0.5, 0.16, 0.025, seatTrim, [-(width / 2 - 0.04), 0.84, -0.18], [0.12, 0, 0]);
    addShellTo(seat, 0.08, 0.5, 0.16, 0.025, seatTrim, [width / 2 - 0.04, 0.84, -0.18], [0.12, 0, 0]);
    addShellTo(seat, 0.24, 0.14, 0.1, 0.03, seatCover, [0, 1.22, -0.26], [0.12, 0, 0]);
    // Aluminium rail and red stitch line make the four seats read as a set.
    addShellTo(seat, 0.03, 0.02, 0.4, 0.008, aluminium, [-0.14, 0.62, 0.02]);
    addShellTo(seat, 0.03, 0.02, 0.4, 0.008, aluminium, [0.14, 0.62, 0.02]);
    addShellTo(seat, 0.012, 0.36, 0.01, 0.004, accent, [0, 0.86, -0.135]);
    }
    // Keep the named seat group and the live cushion used by seat/fit checks.
    // All other inputs here are freshly built, fixed surfaces of this seat.
    batchFixedCabin?.(seat, new Set([seatCover, seatTrim, aluminium]), cushion);
    seat.position.set(x, 0, z);
    seats.add(seat);
    return seat;
  };
  buildSeat(-0.38, 0.26, 'sedan-seat-front-left');
  buildSeat(0.38, 0.26, 'sedan-seat-front-right');
  buildSeat(-0.4, -0.72, 'sedan-seat-rear-left');
  buildSeat(0.4, -0.72, 'sedan-seat-rear-right');
  group.userData.seatCushions = seatCushions;

  const beltMaterial = material('#1a1d22', { roughness: 0.92 });
  const belts = [
    { name: 'sedan-seatbelt-driver', x: -0.38, z: 0.26, anchor: -0.62 },
    { name: 'sedan-seatbelt-passenger', x: 0.38, z: 0.26, anchor: 0.62 },
    { name: 'sedan-seatbelt-rear-left', x: -0.4, z: -0.72, anchor: -0.64 },
    { name: 'sedan-seatbelt-rear-right', x: 0.4, z: -0.72, anchor: 0.64 },
  ];
  belts.forEach(({ name, x, z, anchor }) => {
    const belt = new THREE.Group();
    belt.name = name;
    const top = new THREE.Vector3(anchor, 1.34, z - 0.06);
    const bottom = new THREE.Vector3(x - 0.06, 0.6, z - 0.02);
    const direction = new THREE.Vector3().subVectors(top, bottom);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, direction.length(), 0.01), beltMaterial);
    strap.position.copy(top).add(bottom).multiplyScalar(0.5);
    strap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    belt.add(strap);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.025), aluminium);
    buckle.position.copy(bottom);
    belt.add(buckle);
    group.add(belt);
  });

  // --------------------------------------------------------------- footwell
  const footwell = new THREE.Group();
  footwell.name = 'sedan-footwell';
  group.add(footwell);
  const footwellMat = material('#191c21', { roughness: 0.96, metalness: 0.02 });
  const firewall = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.62, 0.05), footwellMat);
  firewall.position.set(0, 0.56, 1.12);
  footwell.add(firewall);
  // Same ground/seat fit, now a continuous dark carpet visual under both
  // rows rather than ending before the rear cushion.
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.84,.03,horizon?2.36:1.7),footwellMat);
  floorPan.position.set(0,.29,horizon?-.05:.45);
  footwell.add(floorPan);
  [-0.9, 0.9].forEach((x) => {
    const kick = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.5), footwellMat);
    kick.position.set(x, 0.54, 0.96);
    footwell.add(kick);
  });

  batchFixedCabin?.(footwell, new Set([footwellMat]));

  // ---------------------------------------------------------------- pedals
  const pedals = new THREE.Group();
  pedals.name = 'sedan-pedals';
  group.add(pedals);
  const brake = makePedal(0.16, 0.13, 0.04, -0.46, 0.45, 0.94, 4, { pad: rubber, rib: aluminium });
  const accelerator = makePedal(0.14, 0.22, 0.04, -0.2, 0.44, 0.92, 5, { pad: rubber, rib: aluminium });
  brake.pad.name = 'sedan-brake-pedal';
  accelerator.pad.name = 'sedan-accelerator-pedal';
  pedals.add(brake.group, accelerator.group);
  [-0.46, -0.2].forEach((x) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.18, 0.022), aluminium);
    arm.position.set(x, 0.57, 0.985);
    arm.rotation.x = -0.16;
    pedals.add(arm);
  });
  const deadPedal = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.26, 0.04, 3, 0.02), aluminium);
  deadPedal.position.set(-0.74, 0.4, 0.94);
  deadPedal.rotation.x = -0.28;
  pedals.add(deadPedal);
  const contactBrake = new THREE.Object3D();
  contactBrake.name = 'sedan-toe-contact-brake';
  contactBrake.position.set(0, 0.012, -0.024);
  brake.pad.add(contactBrake);
  const contactAccelerator = new THREE.Object3D();
  contactAccelerator.name = 'sedan-toe-contact-accelerator';
  contactAccelerator.position.set(0, 0.022, -0.029);
  accelerator.pad.add(contactAccelerator);

  // ----------------------------------------------------------------- doors
  // Cards are modelled around their real hinge, so the sedan can re-parent
  // each one to the exterior door assembly and swing card, glass and skin as
  // a single body. A card built at a world position would shear away from the
  // door the first time it opened.
  const doorCards = {};
  const doorSpecs = [
    { id: 'front-left', side: -1, hinge: 0.975, center: 0.49, depth: 0.8 },
    { id: 'front-right', side: 1, hinge: 0.975, center: 0.49, depth: 0.8 },
    { id: 'rear-left', side: -1, hinge: -0.95, center: -0.52, depth: 0.72 },
    { id: 'rear-right', side: 1, hinge: -0.95, center: -0.52, depth: 0.72 },
  ];
  doorSpecs.forEach(({ id, side, hinge, center, depth }) => {
    const card = new THREE.Group();
    const [frontRear, sideName] = id.split('-');
    card.name = `sedan-door-card-${sideName}-${frontRear}`;
    const inward = -side;
    const z = (horizon?(frontRear==='front'?.50:-.47):center)-hinge; // hinge-local centre
    addShellTo(card,.06,horizon?.57:.62,horizon?(frontRear==='front'?.90:.86):depth,.024,doorMat,[0,.72,z]);
    addShellTo(card,.12,horizon?.075:.06,horizon?.52:.46,.025,soft,[inward*.05,.78,z]);
    addShellTo(card, 0.02, 0.16, 0.24, 0.01, piano, [inward * 0.06, 0.6, z - 0.02]);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(.03,horizon?.024:.03,horizon?.16:.18),aluminium);
    pull.position.set(inward*.06,.92,z+.18);
    card.add(pull);
    const speaker = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 22), aluminium);
    speaker.rotation.y = Math.PI / 2;
    speaker.position.set(inward * 0.04, 0.54, z - 0.12);
    card.add(speaker);
    const cone = new THREE.Mesh(new THREE.CircleGeometry(0.062, 22), rubber);
    cone.rotation.y = -side * Math.PI / 2;
    cone.position.set(inward * 0.045, 0.54, z - 0.12);
    card.add(cone);
    // The card starts at the hinge in vehicle space; the sedan moves it onto
    // its exterior door and converts the offset to hinge-local x.
    card.position.set(side * 0.855, 0, hinge);
    doorCards[id] = card;
  });

  // ------------------------------------------------------- headliner/mirror
  const head = new THREE.Group();
  head.name = 'sedan-headliner';
  group.add(head);
  addShellTo(head, 1.66, 0.03, 1.7, 0.01, headliner, [0, 1.38, -0.05]);
  const dome = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.08), new THREE.MeshBasicMaterial({ color: '#ffe6bd' }));
  dome.name = 'sedan-dome-light';
  dome.position.set(0.02, 1.36, 0.12);
  head.add(dome);
  const rearview = new THREE.Group();
  rearview.name = 'sedan-rearview-mirror';
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8), dash);
  arm.position.set(0, 1.39, 0.5);
  rearview.add(arm);
  const housing = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.1, 0.04, 2, 0.015), dash);
  housing.position.set(0, 1.31, 0.48);
  rearview.add(housing);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.075, 0.006), mirrorMaterial);
  face.position.set(0, 1.31, 0.457);
  rearview.add(face);
  head.add(rearview);
  [-1, 1].forEach((side) => {
    const visor = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.02, 0.18, 2, 0.008), headliner);
    visor.position.set(side * 0.36, horizon ? 1.363 : 1.34, horizon ? 0.44 : 0.5);
    visor.rotation.x = horizon ? 0 : -0.3;
    head.add(visor);
  });

  // Exterior wing mirrors belong to the cab presentation.
  [-1, 1].forEach((side) => {
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.03), aluminium);
    armMesh.position.set(side * 0.94, 0.98, 0.78);
    group.add(armMesh);
    const housing = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.1, 0.05, 2, 0.02), dash);
    housing.position.set(side * 1.01, 0.99, 0.8);
    group.add(housing);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.008), mirrorMaterial);
    glass.position.set(side * 1.01, 0.99, 0.772);
    group.add(glass);
  });

  // ------------------------------------------------------------- floor mats
  [-0.38, 0.38].forEach((x) => {
    const matMesh = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.018, 0.52, 2, 0.02), rubber);
    matMesh.position.set(x, 0.31, 0.48);
    group.add(matMesh);
  });
  [-0.4, 0.4].forEach((x) => {
    const matMesh = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.018, 0.4, 2, 0.02), rubber);
    matMesh.position.set(x, 0.31, -0.72);
    group.add(matMesh);
  });

  // Wipers parked on the cowl: the blade line is what tells the eye where the
  // glass ends from inside, especially at night.
  const wipers = new THREE.Group();
  wipers.name = 'sedan-wipers';
  [-0.6, -0.24].forEach((x, index) => {
    const pivot = new THREE.Group();
    pivot.name = `sedan-wiper-${index === 0 ? 'left' : 'right'}`;
    pivot.position.set(x, 1.01, 1.0);
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.012, 0.012), rubber);
    armMesh.position.x = 0.2;
    pivot.add(armMesh);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.01), rubber);
    blade.position.set(0.38, 0.01, 0.004);
    pivot.add(blade);
    wipers.add(pivot);
  });
  group.add(wipers);

  // Passenger grab handle, hung where a hand can reach it from the seat.
  const grab = new THREE.Group();
  grab.name = 'sedan-grab-handle';
  grab.position.set(0.62, 1.24, 0.52);
  const grabBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), dash);
  grab.add(grabBar);
  [-0.08, 0.08].forEach((dy) => {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.03), dash);
    mount.position.set(0, dy, 0.02);
    grab.add(mount);
  });
  group.add(grab);

  const cabinLight = new THREE.PointLight('#ffd9b0', 1.0, 2.8, 2);
  cabinLight.name = 'sedan-cabin-light';
  cabinLight.position.set(0.05, 1.28, 0.2);
  group.add(cabinLight);

  mergeShell(dashboard);

  return {
    group,
    dashboard,
    doorCards,
    controls: {
      steeringWheel,
      accelerator: accelerator.pad,
      brakePedal: brake.pad,
      gearLever: selector,
    },
    instruments: {
      horizon,
      screen: cluster,
      centre,
      brakeLamp,
      engineLamp,
      brakeLampMaterial,
      engineLampMaterial,
      speedKmh: 0,
      fuel: 0,
      direction: 'N',
      engine: 'off',
      brake: false,
      reversing: false,
      key: '',
    },
    cockpitHands,
    wheelGrips: { left: gripLeft, right: gripRight },
    pedalContacts: { brake: contactBrake, accelerator: contactAccelerator },
  };
}

/** A pedal pad with aluminium ribs on the face nearest the driver. */
function makePedal(width, height, depth, x, y, z, ribs, materials) {
  const group = new THREE.Group();
  group.name = `sedan-pedal-${x < -0.3 ? 'brake' : 'accelerator'}`;
  const pad = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 2, 0.012), materials.pad);
  pad.position.set(x, y, z);
  pad.rotation.x = -0.18;
  for (let index = 0; index < ribs; index += 1) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(width * 0.8, 0.008, 0.01), materials.rib);
    rib.position.set(0, (index - (ribs - 1) / 2) * (height / (ribs + 1)), -depth / 2 - 0.004);
    pad.add(rib);
  }
  group.add(pad);
  return { group, pad };
}

/** Local rounded shell helper for named sub-groups. */
function addShellTo(parent, width, height, depth, radius, mat, [x, y, z], [rx, ry, rz] = [0, 0, 0]) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 3, radius), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}
