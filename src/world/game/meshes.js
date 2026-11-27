/**
 * Procedural meshes for TGG World.
 *
 * Everything is built from primitives and canvas textures at runtime: no
 * downloaded art, no external asset dependency, and the result is small enough
 * for a mobile WebGL profile.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { resolveAvatarPalette } from '../avatar-config.js';

const cache = new Map();

export function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.12, ...options });
}

export function box(width, height, depth, mat, position = [0, 0, 0]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
  mesh.position.set(position[0], position[1], position[2]);
  return mesh;
}

export function signTexture(text, { background = '#0e1118', color = '#f0a35e', sub = '', width = 512, height = 160, align = 'center' } = {}) {
  const key = `sign:${text}:${background}:${color}:${sub}:${width}:${height}:${align}`;
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.5;
  ctx.strokeRect(10, 10, width - 20, height - 20);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const x = align === 'center' ? width / 2 : 28;
  ctx.font = `700 ${Math.round(height * 0.34)}px "Helvetica Neue", Arial, sans-serif`;
  ctx.fillText(text.toUpperCase(), x, height * (sub ? 0.4 : 0.52), width - 56);
  if (sub) {
    ctx.font = `500 ${Math.round(height * 0.15)}px "Helvetica Neue", Arial, sans-serif`;
    ctx.globalAlpha = 0.8;
    ctx.fillText(sub.toUpperCase(), x, height * 0.72, width - 56);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  cache.set(key, texture);
  return texture;
}

export function signBoard(text, sub, { width = 8, height = 2.4, color = '#f0a35e', background = '#0b0e14' } = {}) {
  const texture = signTexture(text, { sub, color, background });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }),
  );
  return mesh;
}

export function roadMarking(width, length, position, rotationY = 0) {
  const mark = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    new THREE.MeshStandardMaterial({ color: '#d8d2bf', roughness: 0.9, emissive: '#2a2418', emissiveIntensity: 0.25 }),
  );
  mark.rotation.x = -Math.PI / 2;
  mark.rotation.z = rotationY;
  mark.position.set(position[0], 0.02, position[2]);
  return mark;
}

/** Yellow objective ring that pulses; used for pickup and delivery marks. */
export function objectiveRing(radius = 4) {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.72, radius, 40),
    new THREE.MeshBasicMaterial({ color: '#f0a35e', transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.92, radius * 0.92, 6, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: '#f0a35e', transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false }),
  );
  beam.position.y = 3;
  group.add(beam);
  group.userData.pulse = { ring, beam };
  return group;
}

/** A small dashboard readout; redrawn only when its displayed values change. */
function makeClusterScreen() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.31, 0.21),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  return { canvas, ctx, texture, mesh };
}

function drawClusterScreen(screen, speed, fuel, direction, engine, brake) {
  const { ctx, canvas, texture } = screen;
  ctx.fillStyle = '#071014';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#29454a';
  ctx.lineWidth = 2;
  ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#d9f1ed';
  ctx.font = '700 46px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(String(speed).padStart(3, '0'), 148, 58);
  ctx.fillStyle = '#8fb5b2';
  ctx.font = '600 11px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('KM/H', 148, 74);
  ctx.textAlign = 'center';
  ctx.fillStyle = direction === 'R' ? '#ff9b6a' : direction === 'D' ? '#f0c47a' : '#9fb7b3';
  ctx.font = '700 42px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(direction, 205, 60);
  ctx.fillStyle = '#8fb5b2';
  ctx.font = '600 10px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('DRIVE', 205, 76);
  ctx.fillStyle = '#13272b';
  ctx.fillRect(12, 89, 142, 7);
  ctx.fillStyle = fuel <= 15 ? '#ff7b6d' : '#6fd2b0';
  ctx.fillRect(12, 89, 142 * Math.max(0, Math.min(100, fuel)) / 100, 7);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb7b3';
  ctx.font = '600 10px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(`FUEL ${Math.round(fuel)}%`, 12, 84);
  ctx.textAlign = 'right';
  ctx.fillStyle = engine === 'running' ? '#6fd2b0' : '#ffb36b';
  ctx.fillText(engine === 'running' ? 'ENGINE RUN' : engine === 'stalled' ? 'ENGINE STALL' : 'ENGINE OFF', 244, 84);
  if (brake) {
    ctx.fillStyle = '#ff7b6d';
    ctx.fillText('BRAKE', 244, 104);
  }
  texture.needsUpdate = true;
}

/** Local anchor for the driver: the character origin sits at the van floor. */
export const VAN_DRIVER_SEAT = Object.freeze({ x: -0.55, y: 0.14, z: 1.18 });

export function makeVan() {
  const group = new THREE.Group();
  group.name = 'cargo-van';
  const paint = material('#e6e2d6', { roughness: 0.45, metalness: 0.25 });
  const dark = material('#191d24', { roughness: 0.6 });
  const trim = material('#343941', { roughness: 0.65, metalness: 0.18 });
  const interior = material('#20242b', { roughness: 0.92, metalness: 0.04 });
  const dashMat = material('#161a20', { roughness: 0.74, metalness: 0.08 });
  const metal = material('#727b85', { roughness: 0.32, metalness: 0.72 });
  const seatMat = material('#2a2520', { roughness: 0.94 });
  const glass = new THREE.MeshStandardMaterial({
    color: '#9fc3d6',
    roughness: 0.08,
    metalness: 0.45,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  const windshieldGlass = glass.clone();
  windshieldGlass.opacity = 0.46;
  const mirrorGlass = new THREE.MeshStandardMaterial({ color: '#9dc4d8', roughness: 0.06, metalness: 0.82 });

  // The cargo shell is solid; the cab is built from a floor, roof, pillars and
  // thin glazing so a seated driver is actually visible inside it. A single
  // solid box would hide the identity behind the van's paint.
  const lower = box(2.3, 0.68, 4.9, paint, [0, 0.68, 0]);
  const cargo = box(2.3, 1.15, 3.35, paint, [0, 1.67, -0.775]);
  group.add(lower, cargo);
  group.add(box(2.26, 0.14, 1.65, paint, [0, 2.2, 1.55]));
  [-1.1, 1.1].forEach((x) => {
    group.add(box(0.12, 1.02, 0.16, paint, [x, 1.66, 2.24]));
    group.add(box(0.12, 1.02, 0.16, paint, [x, 1.66, 0.94]));
  });
  const windshield = box(2.02, 0.86, 0.06, windshieldGlass, [0, 1.64, 2.29]);
  windshield.rotation.x = -0.12;
  group.add(windshield);
  [-1.1, 1.1].forEach((x) => {
    group.add(box(0.035, 0.9, 1.16, glass, [x, 1.67, 1.58]));
    group.add(box(0.1, 0.06, 1.3, dark, [x, 1.12, 1.58]));
    group.add(box(0.12, 0.04, 0.3, dark, [x * 1.02, 1.32, 1.02]));
  });

  // Cab floor, door cards and the driver's side step. These are visible in the
  // driver-side and cockpit cameras; they are not a second exterior body.
  group.add(box(2.02, 0.1, 1.48, interior, [0, 0.38, 1.62]));
  [-1.145, 1.145].forEach((x) => {
    group.add(box(0.06, 0.82, 1.2, interior, [x, 1.08, 1.48]));
    group.add(box(0.07, 0.07, 0.32, metal, [x * 0.98, 1.37, 1.22]));
    group.add(box(0.02, 0.34, 0.56, dark, [x * 1.03, 0.54, 1.58]));
  });

  // Dashboard: a full-width top, driver binnacle, touchscreen and HVAC vents.
  const dashboard = new THREE.Group();
  dashboard.name = 'van-dashboard';
  dashboard.add(box(2.04, 0.17, 0.5, dashMat, [0, 1.22, 1.97]));
  dashboard.add(box(1.98, 0.34, 0.27, dashMat, [0, 0.98, 2.08]));
  dashboard.add(box(0.48, 0.22, 0.1, dashMat, [-0.55, 1.46, 1.94]));
  // The gauge faces sit on the forward lip of the binnacle, behind the wheel
  // rim but in front of the housing so the housing cannot occlude them.
  const gaugeFace = new THREE.MeshStandardMaterial({ color: '#0d151b', emissive: '#3f7d88', emissiveIntensity: 0.28, roughness: 0.42 });
  const gaugeTick = new THREE.MeshBasicMaterial({ color: '#6c9395' });
  const speedNeedleMat = new THREE.MeshBasicMaterial({ color: '#ffb36b', toneMapped: false });
  const fuelNeedleMat = new THREE.MeshBasicMaterial({ color: '#7fe0c2', toneMapped: false });
  // Two analog gauges read real speed and real garage fuel. The needles turn
  // around a local pivot, so animation touches rotations only, never geometry.
  const buildGauge = (x, needleMat, name) => {
    const gauge = new THREE.Group();
    gauge.name = `van-gauge-${name}`;
    gauge.position.set(x, 1.53, 1.88);
    gauge.rotation.y = Math.PI;
    gauge.add(new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), gaugeFace));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.101, 0.005, 6, 28), metal);
    ring.position.z = 0.004;
    gauge.add(ring);
    for (let index = 0; index <= 8; index += 1) {
      const angle = -2.2 + (index / 8) * 4.4;
      const tick = box(0.005, index % 4 === 0 ? 0.018 : 0.011, 0.002, gaugeTick, [
        Math.sin(angle) * 0.083,
        Math.cos(angle) * 0.083,
        0.006,
      ]);
      tick.rotation.z = -angle;
      gauge.add(tick);
    }
    const needle = box(0.006, 0.078, 0.003, needleMat, [0, 0.038, 0.011]);
    needle.name = `van-${name}-needle`;
    gauge.add(needle);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 10), metal);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 0.013;
    gauge.add(hub);
    dashboard.add(gauge);
    return needle;
  };
  const speedNeedle = buildGauge(-0.65, speedNeedleMat, 'speed');
  const fuelNeedle = buildGauge(-0.45, fuelNeedleMat, 'fuel');
  speedNeedle.rotation.z = 2.2;
  fuelNeedle.rotation.z = 2.2;
  dashboard.add(box(0.38, 0.26, 0.04, dashMat, [0.04, 1.38, 1.82]));
  const clusterScreen = makeClusterScreen();
  clusterScreen.mesh.name = 'van-cluster-screen';
  clusterScreen.mesh.position.set(0.04, 1.38, 1.798);
  clusterScreen.mesh.rotation.y = Math.PI;
  dashboard.add(clusterScreen.mesh);
  // Warning lamps sit outside the wheel rim so they stay readable from the
  // driver's eye instead of sitting behind a spoke.
  const brakeLampMaterial = new THREE.MeshBasicMaterial({ color: '#3a1312', toneMapped: false });
  const engineLampMaterial = new THREE.MeshBasicMaterial({ color: '#3a2a18', toneMapped: false });
  const brakeLamp = box(0.045, 0.018, 0.006, brakeLampMaterial, [-0.79, 1.4, 1.87]);
  const engineLamp = box(0.045, 0.018, 0.006, engineLampMaterial, [-0.31, 1.4, 1.87]);
  brakeLamp.name = 'van-brake-lamp';
  engineLamp.name = 'van-engine-lamp';
  dashboard.add(brakeLamp, engineLamp);
  const cabinLight = new THREE.PointLight('#ffd6a4', 0.55, 2.8, 2);
  cabinLight.position.set(0.1, 1.98, 1.3);
  group.add(cabinLight);
  [-0.95, 0.95].forEach((x) => dashboard.add(box(0.16, 0.075, 0.03, metal, [x, 1.05, 1.76])));
  group.add(dashboard);

  // Steering wheel and column. The wheel is a separate group so the drive
  // animation can turn it with the real steering input.
  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'van-steering-wheel';
  steeringWheel.position.set(-0.55, 1.31, 1.78);
  steeringWheel.rotation.x = -0.25;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.028, 10, 28), dark);
  steeringWheel.add(rim);
  steeringWheel.add(box(0.3, 0.035, 0.035, metal, [0, 0, 0]));
  steeringWheel.add(box(0.035, 0.3, 0.035, metal, [0, 0, 0]));
  steeringWheel.add(box(0.1, 0.09, 0.05, trim, [0, 0, 0.02]));
  // First-person hands. The body is hidden in cockpit so the eye does not sit
  // inside a head; these hands keep the wheel grip readable and turn with it.
  // The seated driver's hands are aimed at these two rim points every frame.
  // They are empties, not geometry, so the reach solver and its acceptance
  // measurement share one source of truth for where the wheel actually is.
  const gripLeft = new THREE.Object3D();
  gripLeft.name = 'van-wheel-grip-left';
  gripLeft.position.set(-0.135, 0.118, 0);
  steeringWheel.add(gripLeft);
  const gripRight = new THREE.Object3D();
  gripRight.name = 'van-wheel-grip-right';
  gripRight.position.set(0.135, 0.118, 0);
  steeringWheel.add(gripRight);
  const cockpitHands = new THREE.Group();
  cockpitHands.name = 'van-cockpit-hands';
  cockpitHands.visible = false;
  const handSkin = material('#c98f70', { roughness: 0.78 });
  const sleeveMat = material('#252a35', { roughness: 0.9 });
  [-1, 1].forEach((side) => {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), handSkin);
    hand.scale.set(1.05, 0.9, 0.78);
    hand.position.set(side * 0.13, 0.02, 0.075);
    cockpitHands.add(hand);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.32, 6, 8), sleeveMat);
    forearm.rotation.z = side * 0.66;
    forearm.position.set(side * 0.22, -0.17, -0.03);
    cockpitHands.add(forearm);
  });
  steeringWheel.add(cockpitHands);
  group.add(steeringWheel);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.4, 10), dark);
  column.rotation.x = Math.PI / 2 - 0.25;
  column.position.set(-0.55, 1.25, 1.96);
  group.add(column);

  // Driver and passenger seats with headrests.
  [-0.55, 0.55].forEach((x) => {
    group.add(box(0.56, 0.14, 0.56, seatMat, [x, 1.02, 1.18]));
    group.add(box(0.56, 0.62, 0.12, seatMat, [x, 1.34, 0.93]));
    group.add(box(0.28, 0.16, 0.08, seatMat, [x, 1.72, 0.89]));
    group.add(box(0.04, 0.26, 0.04, metal, [x, 1.56, 0.9]));
  });

  // Centre console, gear lever and pedals.
  group.add(box(0.34, 0.38, 0.92, dashMat, [0.1, 0.72, 1.52]));
  const gearLever = new THREE.Group();
  gearLever.name = 'van-gear-lever';
  gearLever.position.set(0.1, 0.92, 1.48);
  gearLever.add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.26, 8), metal));
  const gearKnob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), dark);
  gearKnob.position.y = 0.14;
  gearLever.add(gearKnob);
  group.add(gearLever);
  // Mounted where the seated ankles actually land, not at the front bumper of
  // the footwell. The leg reach targets these same meshes, so pedal travel and
  // foot placement cannot drift apart.
  const accelerator = box(0.16, 0.2, 0.04, trim, [-0.36, 0.56, 1.88]);
  const brakePedal = box(0.19, 0.14, 0.04, metal, [-0.62, 0.56, 1.88]);
  accelerator.rotation.x = -0.18;
  brakePedal.rotation.x = -0.18;
  group.add(accelerator, brakePedal);

  // Wing mirrors and an interior mirror.
  [-1.2, 1.2].forEach((x) => {
    group.add(box(0.16, 0.035, 0.035, metal, [x * 0.94, 1.47, 2.03]));
    const mirror = box(0.18, 0.14, 0.05, mirrorGlass, [x, 1.48, 2.1]);
    group.add(mirror);
  });
  const rearview = box(0.6, 0.11, 0.04, mirrorGlass, [0, 2.02, 1.98]);
  group.add(rearview);
  group.add(box(0.04, 0.12, 0.04, dark, [0, 2.1, 1.97]));

  const bumper = box(2.4, 0.32, 0.32, dark, [0, 0.52, 2.5]);
  group.add(bumper);
  const rearBumper = box(2.4, 0.3, 0.3, dark, [0, 0.55, -2.48]);
  group.add(rearBumper);
  // Wheels
  const wheelGeometry = new THREE.CylinderGeometry(0.44, 0.44, 0.34, 18);
  const wheelMat = material('#121317', { roughness: 0.95 });
  [
    [1.12, 0.44, 1.55],
    [-1.12, 0.44, 1.55],
    [1.12, 0.44, -1.6],
    [-1.12, 0.44, -1.6],
  ].forEach(([x, y, z]) => {
    const wheel = new THREE.Mesh(wheelGeometry, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, y, z);
    group.add(wheel);
  });
  // Headlights and tail lights. The tail material is shared by both lamps and
  // brightened by animateVan when the brake is held.
  const headMat = new THREE.MeshBasicMaterial({ color: '#ffe3b0' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#d8453a' });
  const headlightLamps = [];
  const brakeLights = [];
  [0.78, -0.78].forEach((x) => {
    const lamp = box(0.38, 0.24, 0.1, headMat, [x, 0.94, 2.48]);
    group.add(lamp);
    headlightLamps.push(lamp);
    const tail = box(0.32, 0.2, 0.08, tailMat, [x * 1.1, 0.72, -2.48]);
    group.add(tail);
    brakeLights.push(tail);
  });
  const headlight = new THREE.SpotLight('#ffe7c2', 0, 55, Math.PI / 5.2, 0.5, 1.7);
  headlight.position.set(0, 1.4, 2.4);
  headlight.target.position.set(0, 0, 22);
  group.add(headlight, headlight.target);
  group.userData.headlight = headlight;

  // Cargo decal
  const decal = signBoard('MERIDIAN AIR CARGO', 'NIGHT SHIFT · IF FOUND CALL TARIQ', {
    width: 2.6,
    height: 0.9,
    color: '#1c2433',
    background: '#e6e2d6',
  });
  decal.position.set(0, 1.27, -2.47);
  decal.rotation.y = Math.PI;
  group.add(decal);
  group.userData.body = cargo;
  group.userData.driverSeat = VAN_DRIVER_SEAT;
  group.userData.paint = paint;
  group.userData.dashboard = dashboard;
  group.userData.controls = { steeringWheel, gearLever, accelerator, brakePedal };
  group.userData.instruments = {
    speedNeedle,
    fuelNeedle,
    screen: clusterScreen,
    brakeLamp,
    engineLamp,
    brakeLampMaterial,
    engineLampMaterial,
    speedKmh: 0,
    fuel: 0,
    direction: 'N',
    engine: 'off',
    brake: false,
    key: '',
  };
  group.userData.cockpitHands = cockpitHands;
  group.userData.wheelGrips = { left: gripLeft, right: gripRight };
  group.userData.lights = { headlight, headlightLamps, brakeLights, brakeMaterial: tailMat };
  return group;
}

/**
 * Animate the physical controls from the same state that moves the van. This is
 * deliberately a small presentation layer: no geometry, materials or event
 * listeners are created per frame.
 */
export function animateVanControls(van, { steer = 0, throttle = 0, brake = 0, speed = 0 } = {}) {
  const controls = van?.userData?.controls;
  if (!controls) return false;
  const clampedSteer = Math.max(-1, Math.min(1, Number(steer) || 0));
  controls.steeringWheel.rotation.z = clampedSteer * 0.72;
  controls.accelerator.rotation.x = -0.18 - Math.max(0, Math.min(1, Number(throttle) || 0)) * 0.18;
  controls.brakePedal.rotation.x = -0.18 - Math.max(0, Math.min(1, Number(brake) || 0)) * 0.16;
  // The lever sits forward in drive, back in reverse; it does not animate while
  // coasting at a steady speed.
  controls.gearLever.rotation.z = Number(speed) < -0.2 ? -0.28 : 0.14;
  const brakeMaterial = van.userData.lights?.brakeMaterial;
  if (brakeMaterial) brakeMaterial.color.set(Number(brake) > 0.05 ? '#ff7b6d' : '#d8453a');
  return true;
}

/**
 * Write simulation state into the cockpit instruments. The analog needles and
 * warning lamps update every frame; the digital panel redraws only when the
 * displayed speed, fuel, direction, engine or brake state changes.
 */
export function updateVanInstruments(van, { speed = 0, fuel = 0, brake = 0, direction = 'N', engine = 'off' } = {}) {
  const instruments = van?.userData?.instruments;
  if (!instruments) return false;
  const kmh = Math.min(120, Math.max(0, Math.round(Math.abs(Number(speed) || 0) * 3.6)));
  const fuelAmount = Math.min(100, Math.max(0, Number(fuel) || 0));
  const drive = direction === 'D' || direction === 'R' ? direction : 'N';
  const engineState = engine === 'running' ? 'running' : engine === 'stalled' ? 'stalled' : 'off';
  const brakeOn = Number(brake) > 0.05;
  instruments.speedNeedle.rotation.z = 2.2 - (kmh / 120) * 4.4;
  instruments.fuelNeedle.rotation.z = 2.2 - (fuelAmount / 100) * 4.4;
  instruments.brakeLampMaterial.color.set(brakeOn ? '#ff5a4f' : '#3a1312');
  instruments.engineLampMaterial.color.set(
    engineState === 'running' ? '#5fe0a0' : engineState === 'stalled' ? '#ffb36b' : '#3a2a18',
  );
  const key = `${kmh}|${Math.round(fuelAmount)}|${drive}|${engineState}|${brakeOn ? 1 : 0}`;
  if (key !== instruments.key) {
    instruments.key = key;
    drawClusterScreen(instruments.screen, kmh, fuelAmount, drive, engineState, brakeOn);
  }
  instruments.speedKmh = kmh;
  instruments.fuel = Math.round(fuelAmount);
  instruments.direction = drive;
  instruments.engine = engineState;
  instruments.brake = brakeOn;
  return true;
}

export function makeCrate({ label = '808' } = {}) {
  const group = new THREE.Group();
  const wood = material('#8a6a45', { roughness: 0.85 });
  const strap = material('#2a2a2c', { roughness: 0.7, metalness: 0.35 });
  const crate = box(1.5, 1.35, 1.5, wood, [0, 0.68, 0]);
  group.add(crate);
  group.add(box(1.56, 0.14, 1.56, strap, [0, 1.12, 0]));
  group.add(box(1.56, 0.14, 1.56, strap, [0, 0.28, 0]));
  group.add(box(0.16, 1.36, 1.56, strap, [0, 0.68, 0]));
  const label3d = signBoard(label, 'STUDIO 808 · FRAGILE', { width: 1.1, height: 0.5, color: '#f0a35e', background: '#1a1512' });
  label3d.position.set(0, 0.74, 0.78);
  group.add(label3d);
  return group;
}

export function makePlane() {
  const group = new THREE.Group();
  const bodyMat = material('#cfd6dc', { roughness: 0.55, metalness: 0.35 });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 26, 20), bodyMat);
  fuselage.rotation.z = Math.PI / 2;
  fuselage.position.y = 3.6;
  group.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.9, 4.2, 20), bodyMat);
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(15, 3.6, 0);
  group.add(nose);
  const wing = box(3.2, 0.34, 22, bodyMat, [0, 3.4, 0]);
  group.add(wing);
  const tail = box(0.3, 3.2, 6.4, bodyMat, [-11.5, 5.2, 0]);
  group.add(tail);
  const stabiliser = box(2.2, 0.24, 4.4, bodyMat, [-11.4, 3.9, 0]);
  group.add(stabiliser);
  const engineMat = material('#6d7780', { metalness: 0.6, roughness: 0.4 });
  [-5.6, 5.6].forEach((z) => {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 3.4, 16), engineMat);
    engine.rotation.z = Math.PI / 2;
    engine.position.set(2.2, 2.3, z);
    group.add(engine);
  });
  const lightMat = new THREE.MeshBasicMaterial({ color: '#ff5f4a' });
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), lightMat);
  light.position.set(0, 7.2, 0);
  group.add(light);
  return group;
}

/**
 * Merge a rig piece's meshes by material. Limbs stay separate pivots so the
 * walk cycle still animates, but the dozen cosmetic parts inside each pivot
 * become a few draw calls instead of one per buckle and cuff.
 */
export function mergeGroupByMaterial(group) {
  mergeRigPiece(group, [...group.children]);
}

function mergeRigPiece(parent, children) {
  const groups = new Map();
  children.forEach((child) => {
    if (!child?.isMesh) return;
    const key = child.material?.uuid || 'none';
    if (!groups.has(key)) groups.set(key, { material: child.material, meshes: [] });
    groups.get(key).meshes.push(child);
  });
  groups.forEach(({ material: source, meshes }) => {
    if (meshes.length < 2) return;
    const geometries = meshes.map((mesh) => {
      mesh.updateMatrix();
      return mesh.geometry.clone().applyMatrix4(mesh.matrix);
    });
    const merged = mergeGeometries(geometries, false);
    geometries.forEach((geometry) => geometry.dispose());
    meshes.forEach((mesh) => {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    });
    if (!merged) return;
    parent.add(new THREE.Mesh(merged, source));
  });
}

/**
 * Build a playable humanoid from avatar parameters. Returns a group with
 * animatable limbs; the runtime drives the walk cycle.
 */
/**
 * Low-detail pedestrian: one mesh per material, no separate limb pivots. Used
 * for the ambient crowd at street distance, where faces and cuffs are never
 * legible and the draw calls are better spent on the street itself.
 */
function simpleAvatar(palette, height, build, group) {
  const skin = material(palette.skin.color, { roughness: 0.82 });
  const top = material(palette.outfit.top, { roughness: 0.78 });
  const bottom = material(palette.outfit.bottom, { roughness: 0.8 });
  const shoes = material(palette.outfit.shoes, { roughness: 0.65 });
  const hairMat = material(palette.hairColor.color, { roughness: 0.9 });
  const accent = material(palette.outfit.accent || palette.accent, { emissive: palette.outfit.accent || palette.accent, emissiveIntensity: 0.3 });
  const legLength = height * 0.46;
  const torsoLength = height * 0.3;
  const shoulder = 0.42 * build;
  const parts = [];
  [-1, 1].forEach((side) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.105 * build, legLength * 0.62, 4, 6), bottom);
    leg.position.set(side * 0.18 * build, legLength * 0.5, 0);
    parts.push(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.22 * build, 0.13, 0.36), shoes);
    foot.position.set(side * 0.18 * build, 0.07, 0.08);
    parts.push(foot);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075 * build, torsoLength * 0.72, 4, 6), top);
    arm.position.set(side * (shoulder + 0.1), legLength + torsoLength * 0.55, 0);
    parts.push(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085 * build, 6, 5), skin);
    hand.position.set(side * (shoulder + 0.1), legLength + torsoLength * 0.1, 0);
    parts.push(hand);
  });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(shoulder * 0.98, shoulder * 0.84, torsoLength, 8, 1), top);
  torso.scale.z = 0.6;
  torso.position.set(0, legLength + torsoLength / 2, 0);
  parts.push(torso);
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(shoulder * 0.84, shoulder * 0.78, 0.22, 8, 1), bottom);
  hips.scale.z = 0.62;
  hips.position.set(0, legLength + 0.08, 0);
  parts.push(hips);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19 * build, 10, 8), skin);
  head.position.set(0, legLength + torsoLength + 0.3, 0);
  parts.push(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.205 * build, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
  hair.position.set(0, legLength + torsoLength + 0.33, 0);
  parts.push(hair);
  const collar = new THREE.Mesh(new THREE.BoxGeometry(shoulder * 1.05, 0.09, 0.3 * build), accent);
  collar.position.set(0, legLength + torsoLength - 0.03, 0.01);
  parts.push(collar);
  const root = new THREE.Group();
  root.add(...parts);
  mergeRigPiece(root, parts);
  group.add(root);
  group.userData.rig = { simple: true, root, legs: [], arms: [], headGroup: root, height, torsoLength, legLength };
  group.userData.palette = palette;
  return group;
}

export function makeAvatar(avatarConfig, { scale = 1, simple = false } = {}) {
  const palette = resolveAvatarPalette(avatarConfig);
  const group = new THREE.Group();
  const height = palette.height * scale;
  const build = palette.build;
  if (simple) return simpleAvatar(palette, height, build, group);
  const skin = material(palette.skin.color, { roughness: 0.66, metalness: 0.02 });
  const top = material(palette.outfit.top, { roughness: 0.86 });
  const bottom = material(palette.outfit.bottom, { roughness: 0.88 });
  const shoes = material(palette.outfit.shoes, { roughness: 0.6, metalness: 0.08 });
  const hairMat = material(palette.hairColor.color, { roughness: 0.95 });
  const accentMat = material(palette.outfit.accent || palette.accent, { emissive: palette.outfit.accent || palette.accent, emissiveIntensity: 0.35 });

  // Longer legs and a slightly narrower shoulder line keep the rig from
  // reading as a squat block at the over-shoulder camera.
  const legLength = height * 0.48;
  const torsoLength = height * 0.29;
  const shoulder = 0.4 * build;
  const hip = 0.18 * build;

  const root = new THREE.Group();
  root.name = 'avatar-root';
  group.add(root);

  // Legs pivot at the hip.
  const legs = [];
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * hip, legLength, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.102 * build, legLength * 0.4, 4, 8), bottom);
    thigh.position.set(0, -legLength * 0.3, 0);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.086 * build, legLength * 0.3, 4, 8), bottom);
    shin.position.set(0, -legLength * 0.74, 0);
    const foot = box(0.2 * build, 0.12, 0.34, shoes, [0, -legLength * 0.96, 0.06]);
    pivot.add(thigh, shin, foot);
    mergeRigPiece(pivot, [thigh, shin, foot]);
    root.add(pivot);
    legs.push(pivot);
  });

  // Tapered torso and hips: rounded volumes read as a body, not a crate.
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(shoulder * 0.98, shoulder * 0.84, torsoLength, 10, 1), top);
  torso.scale.z = 0.58;
  torso.position.set(0, legLength + torsoLength / 2, 0);
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(shoulder * 0.84, shoulder * 0.78, 0.22, 10, 1), bottom);
  hips.scale.z = 0.6;
  hips.position.set(0, legLength + 0.08, 0);
  // Jacket detail: collar, zip line and belt give the torso a front.
  const collar = box(shoulder * 1.05, 0.09, 0.3 * build, accentMat, [0, legLength + torsoLength - 0.03, 0.01]);
  const zip = box(0.03, torsoLength * 0.82, 0.02, material('#20242a', { metalness: 0.45 }), [0, legLength + torsoLength * 0.5, 0.135 * build]);
  const belt = box(shoulder * 1.74, 0.085, 0.3 * build, material('#1a1b1f', { roughness: 0.55, metalness: 0.25 }), [0, legLength + 0.15, 0]);
  const shoulderCaps = [-1, 1].map((side) => {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.095 * build, 10, 8), top);
    cap.position.set(side * (shoulder + 0.075), legLength + torsoLength - 0.08, 0);
    return cap;
  });
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'avatar-torso';
  torsoGroup.add(torso, hips, collar, zip, belt, ...shoulderCaps);
  root.add(torsoGroup);
  mergeRigPiece(torsoGroup, [torso, hips, collar, zip, belt, ...shoulderCaps]);

  // Arms pivot at the shoulder.
  const arms = [];
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (shoulder + 0.075), legLength + torsoLength - 0.08, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.064 * build, torsoLength * 0.36, 4, 8), top);
    upper.position.set(0, -torsoLength * 0.26, 0);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.056 * build, torsoLength * 0.3, 4, 8), skin);
    fore.position.set(0, -torsoLength * 0.68, 0);
    const cuff = box(0.13 * build, 0.05, 0.135 * build, accentMat, [0, -torsoLength * 0.52, 0]);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.082 * build, 10, 10), skin);
    hand.scale.set(0.9, 1.1, 0.75);
    hand.position.set(0, -torsoLength * 0.92, 0);
    pivot.add(upper, fore, cuff, hand);
    mergeRigPiece(pivot, [upper, fore, cuff, hand]);
    root.add(pivot);
    arms.push(pivot);
  });

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * build, 0.1 * build, 0.12, 12), skin);
  neck.position.set(0, legLength + torsoLength + 0.08, 0);
  root.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, legLength + torsoLength + 0.3, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19 * build, 18, 16), skin);
  head.scale.set(1, 1.16, 1.02);
  headGroup.add(head);
  // A jaw, nose and ears keep the silhouette human at street distance instead
  // of reading as a sphere on a box.
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.152 * build, 12, 10), skin);
  jaw.scale.set(1.0, 0.78, 0.94);
  jaw.position.set(0, -0.075, 0.01);
  headGroup.add(jaw);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03 * build, 0.07, 6), skin);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.012, 0.178 * build);
  headGroup.add(nose);
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042 * build, 8, 8), skin);
    ear.scale.set(0.6, 1, 1);
    ear.position.set(side * 0.182 * build, 0.004, -0.005);
    headGroup.add(ear);
  });
  // Simple readable face: eyes, brows and a mouth line.
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#14100d' });
  [-0.07, 0.07].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
    eye.position.set(x * build, 0.03, 0.172 * build);
    headGroup.add(eye);
    const brow = box(0.072 * build, 0.014, 0.014, hairMat, [x * build, 0.076, 0.166 * build]);
    headGroup.add(brow);
  });
  const mouth = box(0.068 * build, 0.014, 0.012, eyeMat, [0, -0.062, 0.158 * build]);
  headGroup.add(mouth);

  if (palette.hair.shape !== 'none') {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.205 * build, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hair.position.y = 0.03;
    hair.scale.set(1, 1.1, 1.04);
    headGroup.add(hair);
    if (palette.hair.shape === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11 * build, 12, 10), hairMat);
      bun.position.set(0, 0.14, -0.12);
      headGroup.add(bun);
    }
    if (palette.hair.shape === 'locs' || palette.hair.shape === 'curls') {
      const count = palette.hair.shape === 'locs' ? 9 : 12;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2;
        const lock = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.035, palette.hair.shape === 'locs' ? 0.2 : 0.08, 4, 6),
          hairMat,
        );
        lock.position.set(Math.sin(angle) * 0.17 * build, 0.02, Math.cos(angle) * 0.17 * build);
        lock.rotation.z = Math.sin(angle) * 0.4;
        lock.rotation.x = Math.cos(angle) * 0.4;
        headGroup.add(lock);
      }
    }
    if (palette.hair.shape === 'fade') {
      const fade = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * build, 0.21 * build, 0.08, 16), hairMat);
      fade.position.y = 0.11;
      headGroup.add(fade);
    }
    if (palette.hair.shape === 'waves') {
      const wave = new THREE.Mesh(new THREE.TorusGeometry(0.16 * build, 0.03, 6, 18, Math.PI), hairMat);
      wave.rotation.x = Math.PI / 2;
      wave.position.set(0, 0.13, 0.02);
      headGroup.add(wave);
    }
  }
  root.add(headGroup);
  // One head mesh per material instead of one per ear, brow and lock.
  mergeRigPiece(headGroup, [...headGroup.children]);

  if (palette.accessory.id === 'cap') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.216 * build, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), accentMat);
    cap.position.y = legLength + torsoLength + 0.34;
    root.add(cap);
    const brim = box(0.24, 0.03, 0.2, accentMat, [0, legLength + torsoLength + 0.33, 0.2]);
    root.add(brim);
  }
  if (palette.accessory.id === 'glasses') {
    const glassMat = new THREE.MeshStandardMaterial({ color: '#1a1a1e', roughness: 0.2, metalness: 0.7 });
    const frame = box(0.32, 0.08, 0.03, glassMat, [0, legLength + torsoLength + 0.34, 0.19]);
    headGroup.add(frame);
  }
  if (palette.accessory.id === 'phones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.2 * build, 0.025, 6, 16, Math.PI), accentMat);
    band.position.y = legLength + torsoLength + 0.42;
    band.rotation.z = 0;
    root.add(band);
    [-0.2, 0.2].forEach((x) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12), accentMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(x * build, legLength + torsoLength + 0.28, 0);
      root.add(cup);
    });
  }
  if (palette.accessory.id === 'chain') {
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.014, 6, 20), material('#e8c76a', { metalness: 0.9, roughness: 0.25 }));
    chain.position.set(0, legLength + torsoLength - 0.06, 0.16);
    chain.rotation.x = Math.PI / 2.2;
    root.add(chain);
  }

  group.userData.rig = { legs, arms, headGroup, root, torso, height, torsoLength, legLength };
  group.userData.palette = palette;
  return group;
}

export function animateAvatar(avatar, { speed = 0, time = 0, talking = false, performing = false } = {}) {
  const rig = avatar?.userData?.rig;
  if (!rig) return;
  // Studio 2026 rig: knees and elbows bend, the chest breathes, the eyelids
  // blink and the mouth moves when speaking. Still procedural and still cheap;
  // a player is a single figure, so it can afford joints the crowd cannot.
  if (rig.studio) {
    const stride = Math.min(speed / 4.2, 1.35);
    const pace = time * (5.4 + speed * 1.5);
    const swing = Math.sin(pace) * 0.55 * stride;
    rig.legs[0].rotation.x = swing;
    rig.legs[1].rotation.x = -swing;
    if (rig.knees?.[0]) {
      rig.knees[0].rotation.x = Math.max(0, -swing) * 0.9 + 0.04;
      rig.knees[1].rotation.x = Math.max(0, swing) * 0.9 + 0.04;
    }
    if (performing) {
      const beat = time * 3.1;
      rig.arms[0].rotation.set(-0.6 + Math.sin(beat) * 0.7, 0, -0.55 - Math.cos(beat) * 0.25);
      rig.arms[1].rotation.set(-0.4 + Math.cos(beat * 1.1) * 0.6, 0, 0.5 + Math.sin(beat) * 0.2);
      if (rig.elbows?.[0]) {
        rig.elbows[0].rotation.x = 0.9 + Math.sin(beat * 2) * 0.4;
        rig.elbows[1].rotation.x = 0.8 + Math.cos(beat * 2) * 0.35;
      }
      rig.root.position.y = Math.abs(Math.sin(beat * 2)) * 0.02;
    } else {
      rig.arms[0].rotation.x = -swing * 0.78;
      rig.arms[1].rotation.x = swing * 0.78;
      rig.arms[0].rotation.z = -0.05 + Math.sin(time * 1.1) * 0.015;
      rig.arms[1].rotation.z = 0.05 - Math.sin(time * 1.1) * 0.015;
      if (rig.elbows?.[0]) {
        rig.elbows[0].rotation.x = 0.12 + Math.max(0, swing) * 0.5;
        rig.elbows[1].rotation.x = 0.12 + Math.max(0, -swing) * 0.5;
      }
      rig.root.position.y = Math.abs(Math.sin(pace)) * 0.035 * stride + (talking ? Math.sin(time * 2.4) * 0.004 : 0);
    }
    // Breathing: the ribcage expands, it does not scale the whole body.
    if (rig.torso) {
      const breath = 1 + Math.sin(time * 1.7) * 0.012;
      rig.torso.scale.x = breath;
      rig.torso.scale.y = 1 + Math.sin(time * 1.7) * 0.008;
    }
    rig.headGroup.rotation.y = talking ? Math.sin(time * 5.5) * 0.06 : Math.sin(time * 0.37) * 0.09;
    rig.headGroup.rotation.x = talking ? Math.sin(time * 3.1) * 0.02 : Math.sin(time * 0.23) * 0.02;
    // Blink every ~4.6 s, with a fast close and slower open.
    const blinkPhase = time % 4.6;
    const blink = blinkPhase > 4.38 ? Math.min(1, (blinkPhase - 4.38) / 0.09) * (1 - Math.max(0, (blinkPhase - 4.47) / 0.13)) : 0;
    rig.studio.eyes?.forEach((eye) => {
      const lids = eye.userData?.lids;
      if (!lids) return;
      lids.upper.rotation.x = -0.34 + blink * 0.85;
      lids.lower.rotation.x = 0.22 - blink * 0.22;
    });
    if (talking && rig.studio.mouth) {
      const jaw = Math.abs(Math.sin(time * 8.2)) * 0.007;
      const restY = rig.studio.mouth.lowerLip.userData.restY ?? -0.03;
      rig.studio.mouth.lowerLip.position.y = restY - jaw;
      rig.studio.mouth.mouthLine.scale.y = 1 + jaw * 40;
    }
    return;
  }
  if (rig.simple) {
    const stride = Math.min(speed / 4.2, 1.3);
    rig.root.position.y = Math.abs(Math.sin(time * (6 + speed * 1.4))) * 0.05 * stride;
    rig.root.rotation.z = Math.sin(time * (3 + speed)) * 0.025 * stride;
    return;
  }
  const stride = Math.min(speed / 4.2, 1.35);
  const swing = Math.sin(time * (6 + speed * 1.4)) * 0.55 * stride;
  rig.legs[0].rotation.x = swing;
  rig.legs[1].rotation.x = -swing;
  rig.arms[0].rotation.x = -swing * 0.8;
  rig.arms[1].rotation.x = swing * 0.8;
  rig.root.position.y = Math.abs(Math.sin(time * (6 + speed * 1.4))) * 0.045 * stride;
  rig.headGroup.rotation.y = talking ? Math.sin(time * 5.5) * 0.07 : Math.sin(time * 0.4) * 0.04;
  if (!stride) {
    rig.arms[0].rotation.z = Math.sin(time * 1.2) * 0.02;
    rig.arms[1].rotation.z = -Math.sin(time * 1.2) * 0.02;
  }
}

/** Cast avatar config from the authored look fields. */
export function castAvatarConfig(character) {
  return {
    name: character.name,
    bodyType: 'athletic',
    skin: character.look?.skin || 'umber',
    hair: character.look?.hair || 'crop',
    hairColor: character.look?.hairColor || 'black',
    outfit: character.look?.outfit || 'street',
    accessory: 'none',
    heightScale: 1,
    buildScale: 1,
    accent: character.look?.accentColor || '#7cf6c9',
  };
}

export function disposeGroup(group) {
  group.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((mat) => {
        Object.values(mat).forEach((value) => {
          if (value && value.isTexture) value.dispose();
        });
        mat.dispose();
      });
    }
  });
}
