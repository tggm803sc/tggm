/**
 * Procedural meshes for TGG World.
 *
 * Everything is built from primitives and canvas textures at runtime: no
 * downloaded art, no external asset dependency, and the result is small enough
 * for a mobile WebGL profile.
 */
import { hingePanel, buildVehicleEngineBay, buildVehicleSubwooferBay, installVehicleShowcase } from './vehicle-showcase.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { resolveAvatarPalette } from '../avatar-config.js';
import { buildVanCockpit, updateVanInstruments } from './van-cockpit.js';
import { attachVehicleLighting, updateVehicleLighting } from './vehicle-lighting.js';
import { applyPedals, pedalTravel, updateVehicleMotion } from './vehicle-motion.js';
import { lampHalo, vehicleChrome, vehicleGlass, vehiclePaint, wheelRimGeometry } from './vehicle-finish.js';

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
  // A single double-sided plane samples its map mirrored from behind, which is
  // what turned fascia lettering into reversed text on every block seen from
  // the far side. Two front-facing planes 2 cm apart read correctly both ways
  // and still cost one material.
  const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.FrontSide });
  const geometry = new THREE.PlaneGeometry(width, height);
  const front = new THREE.Mesh(geometry, material);
  // The rear is the front turned by pi with the front's UVs. The turn is what
  // un-mirrors the map for a viewer on the far side; flipping U as well (the
  // earlier attempt) reversed it a second time, which is why The Crown's QUEUE
  // sign read backwards from its own forecourt.
  const backGeometry = geometry.clone().rotateY(Math.PI).translate(0, 0, -0.02);
  // The rear face hangs off the front mesh so callers keep receiving a Mesh
  // (position, rotation, material and geometry all behave as before).
  front.add(new THREE.Mesh(backGeometry, material));
  return front;
}

export function roadMarking(width, length, position, rotationY = 0) {
  const mark = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    // Lane paint carries a little night lift so a dark street still reads as a
    // street. Additive light is avoided here: the paint is under the beam, not
    // a lamp of its own.
    new THREE.MeshStandardMaterial({ color: '#d8d2bf', roughness: 0.9, emissive: '#3a3122', emissiveIntensity: 0.42 }),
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

/** Local anchor for the driver: the character origin sits at the van floor. */
export const VAN_DRIVER_SEAT = Object.freeze({ x: -0.55, y: 0.14, z: 1.18 });

export function makeVan() {
  const group = new THREE.Group();
  group.name = 'cargo-van';
  // Clear-coated paint and a polished grille are what make the van read as a
  // vehicle rather than a painted box: the coat picks up the street's HDR probe
  // and the sun, so the body has a highlight that moves with the camera.
  const paint = vehiclePaint('#e6e2d6', { roughness: 0.3, metalness: 0.5, envMapIntensity: 1.35 });
  const chrome = vehicleChrome();
  const dark = material('#191d24', { roughness: 0.6 });
  const interior = material('#20242b', { roughness: 0.92, metalness: 0.04 });
  const glass = vehicleGlass({ color: '#0b1822', opacity: 0.5, metalness: 0.45 });
  // Keep the windscreen clearer than the side glass so the dash and the driver
  // read through it from the cockpit camera.
  const windshieldGlass = vehicleGlass({
    color: '#0d1b26',
    opacity: 0.3,
    metalness: 0.16,
    roughness: 0.07,
    envMapIntensity: 1.8,
  });

  // The cargo shell is solid; the cab is built from a floor, roof, pillars and
  // thin glazing so a seated driver is actually visible inside it. A single
  // solid box would hide the identity behind the van's paint.
  // The lower body is not one solid box: the cab needs a real footwell, or its
  // painted deck shows through the dash and the pedals sit inside the chassis.
  // Cargo keeps the full-height box; the cab keeps side sills and a low floor.
  const lower = box(2.3, 0.68, 3.35, paint, [0, 0.68, -0.775]);
  const cabFloor = box(2.3, 0.06, 1.55, paint, [0, 0.35, 1.675]);
  const cargo = new THREE.Group();cargo.name='van-real-cargo-compartment';
  cargo.add(box(2.30,.07,3.35,paint,[0,2.209,-.775]),box(2.28,1.15,.10,paint,[0,1.67,.851]));
  for(const side of [-1,1])cargo.add(box(.11,1.15,3.35,paint,[side*1.095,1.67,-.775]));
  group.add(lower,cabFloor,cargo);
  // The chase camera looks straight at the back of the cargo box, so that face
  // gets the detail a real van has: roof ribs every 0.6 m, a roof vent, the
  // door split, hinges and a rubber edge. Without them the body reads as one
  // white slab from the driver's seat.
  for (let i = 0; i < 5; i += 1) {
    group.add(box(2.26, 0.04, 0.045, dark, [0, 2.272, -2.2 + i * 0.62]));
  }
  group.add(box(0.72, 0.09, 0.52, dark, [0.35, 2.28, -1.05]));
  const cargoGate=[box(2.22,1.10,.075,paint,[0,1.66,-2.428]),
    box(.035,1.09,.03,dark,[0,1.67,-2.477]),box(2.22,.03,.03,dark,[0,1.13,-2.478])];
  [-0.98, 0.98].forEach((x) => {
    cargoGate.push(box(0.1, 0.1, 0.035, chrome, [x, 2.0, -2.48]),box(0.1, 0.1, 0.035, chrome, [x, 1.52, -2.48]));
  });
  [-1.075, 1.075].forEach((x) => {
    group.add(box(0.15, 0.68, 1.55, paint, [x, 0.68, 1.675]));
  });
  group.add(box(2.30,.34,.15,paint,[0,.51,2.375]));
  for(const side of [-1,1])group.add(box(.43,.40,.15,paint,[side*.935,.87,2.375]));
  const serviceFlap=[box(1.42,.41,.074,paint,[0,.909,2.427])];
  group.add(box(2.26, 0.14, 1.65, paint, [0, 2.2, 1.55]));
  // Chrome shoulder line down both flanks and across the nose: one bright
  // specular edge is what separates the body from the road at night.
  [-1.155, 1.155].forEach((x) => {
    group.add(box(0.02, 0.05, 3.3, chrome, [x, 0.72, -0.775]));
  });
  serviceFlap.push(box(1.42,.05,.03,chrome,[0,.733,2.479]));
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
    // Mirror: a chrome arm carrying a body-coloured housing and a glass face.
    group.add(box(0.18, 0.035, 0.035, chrome, [x * 1.06, 1.32, 1.02]));
    group.add(box(0.12, 0.18, 0.06, paint, [x * 1.16, 1.36, 1.02]));
    group.add(box(0.01, 0.14, 0.05, glass, [x * 1.23, 1.36, 1.02]));
  });

  // Cab floor and the complete interior. The cockpit module owns the
  // dashboard, wheel, seats, doors, headliner, mirrors and pedals; makeVan
  // keeps the exterior shell.
  group.add(box(2.02, 0.02, 1.48, interior, [0, 0.39, 1.62]));
  const cockpit = buildVanCockpit();
  group.add(cockpit.group);
  group.add(box(0.04, 0.12, 0.04, dark, [0, 2.1, 1.97]));

  const bumper = box(2.4, 0.32, 0.32, dark, [0, 0.52, 2.5]);
  group.add(bumper);
  group.add(box(2.42, 0.07, 0.1, chrome, [0, 0.4, 2.62]));
  const rearBumper = box(2.4, 0.3, 0.3, dark, [0, 0.55, -2.48]);
  group.add(rearBumper);
  group.add(box(2.42, 0.06, 0.1, chrome, [0, 0.44, -2.6]));
  // Grille: three bright bars in a dark recess.
  serviceFlap.push(box(1.3, 0.26, 0.04, dark, [0, 0.80, 2.52]));
  for (let bar = 0; bar < 3; bar += 1) {
    serviceFlap.push(box(1.26, 0.035, 0.03, chrome, [0, 0.72 + bar * 0.075, 2.55]));
  }
  // Wheels are pivot groups, not loose meshes: a steer pivot turns the front
  // pair about Y, and a spin child rolls the tyre about the axle. Keeping them
  // separate is what stops steering from also rolling the wheel.
  const wheelPivots = new Set();
  const wheels = [];
  const wheelGeometry = new THREE.CylinderGeometry(0.44, 0.44, 0.34, 18);
  const wheelMat = material('#121317', { roughness: 0.95 });
  const rimGeometry = wheelRimGeometry({ radius: 0.24, depth: 0.35 });
  const rimMaterial = chrome.clone();
  // The tyres are 0.34 wide, so at x = 1.12 their outer face sat 80 mm outside
  // the 2.42 m body and read as wheels bolted onto the sides of the van. Tuck
  // them under the arches instead.
  [
    [1.02, 0.44, 1.55, true],
    [-1.02, 0.44, 1.55, true],
    [1.02, 0.44, -1.6, false],
    [-1.02, 0.44, -1.6, false],
  ].forEach(([x, y, z, front]) => {
    const steer = new THREE.Group();
    steer.name = `cargo-van-wheel-${x > 0 ? 'r' : 'l'}${front ? 'f' : 'r'}`;
    steer.position.set(x, y, z);
    const spin = new THREE.Group();
    spin.name = `${steer.name}-spin`;
    steer.add(spin);
    const wheel = new THREE.Mesh(wheelGeometry, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    spin.add(wheel);
    if (rimGeometry) {
      const rim = new THREE.Mesh(rimGeometry, rimMaterial);
      rim.rotation.z = Math.PI / 2;
      rim.position.x = Math.sign(x) * 0.01;
      spin.add(rim);
    }
    // A rear wheel has no steering axis; the pivot is still a group so both
    // axles share one rig contract.
    if (front) {
      group.add(steer);
      wheelPivots.add(steer);
      wheels.push({ steer, spin });
    } else {
      group.add(spin);
      spin.position.set(x, y, z);
      wheelPivots.add(spin);
      wheels.push({ steer: null, spin });
    }
  });
  // Headlights and tail lights. The tail material is shared by both lamps and
  // brightened by animateVan when the brake is held.
  const headMat = new THREE.MeshBasicMaterial({ color: '#ffe3b0', toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#d8453a', toneMapped: false });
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
  // Reverse lamps sit inboard of the tail lamps and only light when the van is
  // backing up; the material is shared so one write drives both.
  // Unlit and untone-mapped so "on" is the authored white: inside the tone
  // curve a small lamp on a dark road washed out to grey.
  const reverseMat = new THREE.MeshBasicMaterial({ color: '#2b3038', toneMapped: false });
  const reverseLamps = [];
  // Inboard of the tail lamps and proud of the panel behind them: the first
  // placement sat inside the tail lamp boxes and z-fought with them, which read
  // as pink lamps rather than white ones.
  [0.56, -0.56].forEach((x) => {
    const lamp = box(0.3, 0.12, 0.05, reverseMat, [x, 0.68, -2.56]);
    group.add(lamp);
    reverseLamps.push(lamp);
  });
  // A soft additive wash around each lit lens. Geometry, not a light: it costs
  // no per-fragment shading and it is what makes the lamps read as switched on
  // from across the street at night.
  [0.78, -0.78].forEach((x) => {
    group.add(lampHalo({ color: '#ffe7c2', width: 0.95, height: 0.7, opacity: 0.4, x, y: 0.94, z: 2.56 }));
    group.add(lampHalo({ color: '#ff4b3e', width: 0.75, height: 0.55, opacity: 0.26, x: x * 1.1, y: 0.72, z: -2.56, facing: -1 }));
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
  cargoGate.push(decal);
  group.userData.doors={
    hood:hingePanel(group,serviceFlap,{id:'hood',y:1.115,z:2.415,sign:-1,openAngle:1.22}),
    trunk:hingePanel(group,cargoGate,{id:'trunk',y:2.215,z:-2.411,sign:1,openAngle:1.40}),
  };
  const engineBay=buildVehicleEngineBay(group,{z:2.152,y:.683,width:1.35,depth:.39});
  const subwoofer=buildVehicleSubwooferBay(group,{z:-2.03,y:1.20,width:1.41,radius:.155,depth:.29});
  installVehicleShowcase(group,engineBay,subwoofer);
  group.userData.body = cargo;
  group.userData.chrome = chrome;
  group.userData.rimMaterial = rimMaterial;
  group.userData.driverSeat = VAN_DRIVER_SEAT;
  group.userData.vehicleId = 'cargo-van';
  group.userData.seatCount = 2;
  group.userData.doorCount = 2;
  group.userData.updateInstruments = updateVanInstruments;
  group.userData.paint = paint;
  group.userData.dashboard = cockpit.dashboard;
  group.userData.controls = cockpit.controls;
  group.userData.instruments = cockpit.instruments;
  group.userData.cockpitHands = cockpit.cockpitHands;
  group.userData.wheelGrips = cockpit.wheelGrips;
  group.userData.pedalContacts = cockpit.pedalContacts;
  group.userData.lights = { headlight, headlightLamps, brakeLights, brakeMaterial: tailMat, reverseLamps, reverseMaterial: reverseMat };
  // Beam cone, road pool and contact shadow. The lens is at 0.94 m, the body is
  // 2.3 m wide and 4.9 m long; the module takes those numbers, not a vehicle id.
  attachVehicleLighting(group, { width: 2.3, length: 4.9, lampY: 0.94, brakeRest: '#d8453a', brakeLit: '#ff7b6d' });
  // One body group over the wheels. The shell dives, rolls and heaves; the tyres
  // stay planted, which is the whole read of suspension. Re-parenting keeps
  // every userData handle valid because those are object references.
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'cargo-van-shell';
  for (const child of [...group.children]) {
    if (!wheelPivots.has(child)) bodyGroup.add(child);
  }
  group.add(bodyGroup);
  group.userData.motionRig = {
    wheels,
    body: bodyGroup,
    wheelRadius: 0.44,
    wheelbase: 3.15,
    track: 2.04,
  };
  return group;
}

// The angle `makePedal` authored the pad at. Pedal travel is measured from the
// released position, so the rest pose is put back on top of it.
const PEDAL_REST_ANGLE = -0.18;

/**
 * Animate the physical controls from the same state that moves the van. This is
 * deliberately a small presentation layer: no geometry, materials or event
 * listeners are created per frame.
 */
export function animateVanControls(van, { steer = 0, throttle = 0, brake = 0, speed = 0, dt = 0, lighting = null, motion = true } = {}) {
  const controls = van?.userData?.controls;
  if (!controls) return false;
  const clampedSteer = Math.max(-1, Math.min(1, Number(steer) || 0));
  const throttleAmount = Math.max(0, Math.min(1, Number(throttle) || 0));
  const brakeAmount = Math.max(0, Math.min(1, Number(brake) || 0));
  controls.steeringWheel.rotation.z = clampedSteer * 0.72;
  // The mechanical layer owns pedal throw, and this is its only writer: the
  // session does not assign a pedal rotation anywhere else. The toe contacts
  // ride the pads, so the seated feet follow the same numbers.
  applyPedals(
    controls,
    van?.userData?.pedalContacts,
    pedalTravel({ brake: brakeAmount, throttle: throttleAmount }),
    { restAngle: PEDAL_REST_ANGLE },
  );
  // The lever sits forward in drive, back in reverse; it does not animate while
  // coasting at a steady speed.
  controls.gearLever.rotation.z = Number(speed) < -0.2 ? -0.28 : 0.14;
  // One call drives the wheel, the pedals and the lamps. With a frame delta the
  // brake lamp ramps; without one (a direct call from a test or the garage) it
  // answers immediately.
  // A caller that supplies a frame delta (the session) owns the per-frame lamp
  // update, so the lamps keep running when the driver seat is empty. A direct
  // call with no delta answers immediately.
  if (!(Number(dt) > 0)) {
    updateVehicleLighting(van, {
      dt,
      brake: Number(brake) || 0,
      speed: Number(speed) || 0,
      ...(lighting || {}),
    });
  }
  // Wheels, steering and body movement. `motion: false` is for a caller that has
  // already stepped the rig this frame with the road profile under each wheel:
  // a second step would integrate the springs twice and flatten the suspension.
  if (motion) {
    updateVehicleMotion(van, dt, {
      speed: Number(speed) || 0,
      steer: clampedSteer,
      throttle: throttleAmount,
      brake: brakeAmount,
    });
  }
  return true;
}

export { updateVanInstruments };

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
 * Animated street proxy.
 *
 * The ambient pedestrian used to be one merged mesh, which meant it could
 * only bob up and down: no stride, no arm swing, no idle weight shift. This
 * builds the same silhouette around four pivots (two hips, two shoulders) plus
 * a head group, so `animateAvatar` can drive a real walk cycle while each
 * pivot's parts are still merged into one mesh per material.
 */
function riggedProxy(palette, height, build, group) {
  const skin = material(palette.skin.color, { roughness: 0.82 });
  const top = material(palette.outfit.top, { roughness: 0.78 });
  const bottom = material(palette.outfit.bottom, { roughness: 0.8 });
  const shoes = material(palette.outfit.shoes, { roughness: 0.6, metalness: 0.06 });
  const hairMat = material(palette.hairColor.color, { roughness: 0.9 });
  const accent = material(palette.outfit.accent || palette.accent, { emissive: palette.outfit.accent || palette.accent, emissiveIntensity: 0.3 });
  const dark = material('#14100d', { roughness: 0.7 });
  const legLength = height * 0.46;
  const torsoLength = height * 0.3;
  const shoulder = 0.42 * build;
  const hipX = 0.105 * build;

  const root = new THREE.Group();
  root.name = 'avatar-root';
  group.add(root);

  const makePart = (parent, list) => (geometry, materialRef, [x, y, z], rotation = null, scale = null) => {
    const mesh = new THREE.Mesh(geometry, materialRef);
    mesh.position.set(x, y, z);
    if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
    parent.add(mesh);
    list.push(mesh);
  };

  // Legs pivot at the hip; everything below is built in pivot-local space so a
  // rotation.x is a stride.
  const legs = [];
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.name = `avatar-leg-${side < 0 ? 'l' : 'r'}`;
    pivot.position.set(side * hipX, legLength, 0);
    const parts = [];
    const add = makePart(pivot, parts);
    add(new THREE.CapsuleGeometry(0.1 * build, legLength * 0.3, 3, 7), bottom, [0, -legLength * 0.22, 0]);
    add(new THREE.SphereGeometry(0.092 * build, 8, 6), bottom, [0, -legLength * 0.44, 0]);
    add(new THREE.CapsuleGeometry(0.076 * build, legLength * 0.26, 3, 7), bottom, [0, -legLength * 0.68, 0]);
    add(new THREE.BoxGeometry(0.15 * build, 0.11, 0.3), shoes, [0, -legLength * 0.94, 0.06]);
    add(new THREE.BoxGeometry(0.14 * build, 0.055, 0.12), shoes, [0, -legLength * 0.9, 0.19]);
    mergeRigPiece(pivot, parts);
    root.add(pivot);
    legs.push(pivot);
  });

  // Arms pivot at the shoulder, with a cuff and a hand at the end.
  const arms = [];
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.name = `avatar-arm-${side < 0 ? 'l' : 'r'}`;
    const ax = side * (shoulder + 0.03);
    pivot.position.set(ax, legLength + torsoLength - 0.06, 0);
    const parts = [];
    const add = makePart(pivot, parts);
    add(new THREE.CapsuleGeometry(0.062 * build, torsoLength * 0.36, 3, 7), top, [0, -torsoLength * 0.2, 0], [0, 0, side * 0.06]);
    add(new THREE.SphereGeometry(0.057 * build, 8, 6), top, [0, -torsoLength * 0.42, 0]);
    add(new THREE.CapsuleGeometry(0.05 * build, torsoLength * 0.28, 3, 7), palette.sleeves === 'short' ? skin : top, [0, -torsoLength * 0.64, 0]);
    add(new THREE.BoxGeometry(0.1 * build, 0.045, 0.1 * build), accent, [0, -torsoLength * 0.81, 0]);
    add(new THREE.SphereGeometry(0.071 * build, 8, 7), skin, [0, -torsoLength * 0.88, 0], null, [0.85, 1.15, 0.7]);
    mergeRigPiece(pivot, parts);
    root.add(pivot);
    arms.push(pivot);
  });

  // Hips, torso, chest, collar and belt: one merged group that can breathe.
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'avatar-torso';
  const torsoParts = [];
  const addTorso = makePart(torsoGroup, torsoParts);
  addTorso(new THREE.CylinderGeometry(shoulder * 0.85, shoulder * 0.78, 0.24, 10, 1), bottom, [0, legLength + 0.06, 0], null, [1, 1, 0.62]);
  addTorso(new THREE.CylinderGeometry(shoulder * 0.97, shoulder * 0.8, torsoLength * 0.92, 10, 1), top, [0, legLength + torsoLength * 0.5, 0], null, [1, 1, 0.6]);
  addTorso(new THREE.SphereGeometry(shoulder * 0.82, 10, 8), top, [0, legLength + torsoLength * 0.86, 0], null, [1, 0.55, 0.62]);
  addTorso(new THREE.BoxGeometry(0.05, torsoLength * 0.7, 0.03), dark, [0, legLength + torsoLength * 0.55, 0.14 * build]);
  addTorso(new THREE.BoxGeometry(shoulder * 1.7, 0.075, 0.26 * build), dark, [0, legLength + 0.16, 0]);
  addTorso(new THREE.BoxGeometry(shoulder * 1.02, 0.08, 0.26 * build), accent, [0, legLength + torsoLength - 0.04, 0.01]);
  mergeRigPiece(torsoGroup, torsoParts);
  root.add(torsoGroup);

  // Head on its own pivot so it can look around and turn while walking.
  const headGroup = new THREE.Group();
  headGroup.name = 'avatar-head';
  const headY = legLength + torsoLength + 0.28;
  headGroup.position.set(0, headY, 0);
  const headParts = [];
  const addHead = makePart(headGroup, headParts);
  addHead(new THREE.CylinderGeometry(0.074 * build, 0.086 * build, 0.14, 10), skin, [0, -0.16, 0]);
  addHead(new THREE.SphereGeometry(0.185 * build, 12, 10), skin, [0, 0, 0], null, [1, 1.13, 1.02]);
  addHead(new THREE.SphereGeometry(0.145 * build, 10, 8), skin, [0, -0.07, 0.012], null, [1, 0.78, 0.94]);
  addHead(new THREE.ConeGeometry(0.028 * build, 0.07, 6), skin, [0, -0.01, 0.168 * build], [Math.PI / 2, 0, 0]);
  [-1, 1].forEach((side) => {
    addHead(new THREE.SphereGeometry(0.04 * build, 7, 6), skin, [side * 0.175 * build, 0.005, -0.004], null, [0.55, 1, 1]);
    addHead(new THREE.SphereGeometry(0.02, 7, 6), dark, [side * 0.066 * build, 0.025, 0.163 * build]);
    addHead(new THREE.BoxGeometry(0.062 * build, 0.012, 0.012), dark, [side * 0.066 * build, 0.066, 0.158 * build]);
  });
  addHead(new THREE.BoxGeometry(0.058 * build, 0.012, 0.012), dark, [0, -0.06, 0.15 * build]);
  if (palette.hair.shape !== 'none') {
    addHead(new THREE.SphereGeometry(0.198 * build, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat, [0, 0.026, -0.004], null, [1, 1.08, 1.03]);
    if (palette.hair.shape === 'bun') addHead(new THREE.SphereGeometry(0.1 * build, 9, 8), hairMat, [0, 0.14, -0.11]);
    if (palette.hair.shape === 'curls' || palette.hair.shape === 'locs') {
      const count = palette.hair.shape === 'locs' ? 7 : 9;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2;
        addHead(new THREE.SphereGeometry(0.06 * build, 7, 6), hairMat, [Math.cos(angle) * 0.15 * build, 0.08 + (i % 3) * 0.03, Math.sin(angle) * 0.15 * build]);
      }
    }
  }
  mergeRigPiece(headGroup, headParts);
  root.add(headGroup);

  group.userData.rig = {
    simple: true,
    rigged: true,
    root,
    legs,
    arms,
    headGroup,
    torso: torsoGroup,
    height,
    torsoLength,
    legLength,
  };
  group.userData.palette = palette;
  return group;
}

export function makeAvatar(avatarConfig, { scale = 1, simple = false } = {}) {
  const palette = resolveAvatarPalette(avatarConfig);
  const group = new THREE.Group();
  const height = palette.height * scale;
  const build = palette.build;
  if (simple) return riggedProxy(palette, height, build, group);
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

export function animateAvatar(avatar, { speed = 0, time = 0, delta, talking = false, performing = false, pose = null, poseWeight = 1 } = {}) {
  const rig = avatar?.userData?.rig;
  if (!rig) return;
  // Gait phase accumulates with real elapsed steps instead of being recomputed
  // from absolute time, so changing speed mid-stride cannot teleport the swing
  // (sin(time * freq(speed)) jumps whenever freq changes). Callers that pass
  // delta (the session) get exact steps; time-only callers (tests, previews)
  // derive the step from the monotonic clock, clamped so a tab switch or a
  // teleport cannot spin the legs.
  const stepDt = (() => {
    const last = rig._gaitLastTime ?? 0;
    let dt = Number.isFinite(delta) ? Math.max(0, delta) : Math.max(0, time - last);
    if (dt > 0.5) dt = 0.5;
    rig._gaitLastTime = time;
    return dt;
  })();
  const poseBlend = pose === 'sit' || pose === 'drive' ? Math.min(1, Math.max(0, poseWeight)) : 0;
  // Studio 2026 rig: knees and elbows bend, the chest breathes, the eyelids
  // blink and the mouth moves when speaking. Still procedural and still cheap;
  // a player is a single figure, so it can afford joints the crowd cannot.
  if (rig.studio) {
    const stride = Math.min(speed / 4.2, 1.35);
    rig._gaitPhase = (rig._gaitPhase || 0) + stepDt * (5.4 + speed * 1.5);
    const pace = rig._gaitPhase;
    const swing = Math.sin(pace) * 0.55 * stride;
    const run = Math.min(1, Math.max(0, (speed - 3.2) / 2.6));
    rig.legs[0].rotation.x = swing;
    rig.legs[1].rotation.x = -swing;
    if (rig.knees?.[0]) {
      const lift = Math.cos(pace) * stride;
      rig.knees[0].rotation.x = Math.max(0, -lift) * (.48 + run * .32) + 0.04;
      rig.knees[1].rotation.x = Math.max(0, lift) * (.48 + run * .32) + 0.04;
      rig.ankles?.forEach((ankle, i) => {
        const hip = rig.legs[i].rotation.x;
        const knee = rig.knees[i].rotation.x;
        const passing = Math.max(0, i ? lift : -lift);
        // Counter flex keeps the shoe near horizontal in stance; toe-off
        // relaxes into the lifted leg rather than sliding a stiff foot.
        ankle.rotation.x = Math.max(-.72, Math.min(.48, -hip - knee + passing * .29));
      });
    }
    if (performing) {
      const beat = time * 3.1;
      rig.arms[0].rotation.set(-0.6 + Math.sin(beat) * 0.7, 0, -0.55 - Math.cos(beat) * 0.25);
      rig.arms[1].rotation.set(-0.4 + Math.cos(beat * 1.1) * 0.6, 0, 0.5 + Math.sin(beat) * 0.2);
      if (rig.elbows?.[0]) {
        rig.elbows[0].rotation.x = 0.9 + Math.sin(beat * 2) * 0.4;
        rig.elbows[1].rotation.x = 0.8 + Math.cos(beat * 2) * 0.35;
      }
      rig.root.rotation.x = 0;
      rig.root.position.y = Math.abs(Math.sin(beat * 2)) * 0.02;
    } else {
      // Running is not a faster walk: past a jog the elbows stay bent and pump
      // close to the chest, and the whole figure leans into the stride.
      const runBlend = run;
      const pump = runBlend * (0.55 + Math.abs(swing) * 0.35);
      rig.arms[0].rotation.x = -swing * 0.78 - pump * 0.45;
      rig.arms[1].rotation.x = swing * 0.78 - pump * 0.45;
      rig.arms[0].rotation.z = -0.05 + Math.sin(time * 1.1) * 0.015 + runBlend * 0.1;
      rig.arms[1].rotation.z = 0.05 - Math.sin(time * 1.1) * 0.015 - runBlend * 0.1;
      if (rig.elbows?.[0]) {
        rig.elbows[0].rotation.x = 0.12 + Math.max(0, swing) * 0.5 + runBlend * 0.85;
        rig.elbows[1].rotation.x = 0.12 + Math.max(0, -swing) * 0.5 + runBlend * 0.85;
      }
      rig.root.rotation.x = runBlend * 0.15;
      rig.root.position.y = Math.abs(Math.sin(pace)) * 0.035 * stride + (talking ? Math.sin(time * 2.4) * 0.004 : 0);
    }
    const rest = Math.max(0, 1 - stride * 2) * (1 - poseBlend);
    rig.root.rotation.z = Math.sin(time * .84) * .018 * rest;
    if (talking && !performing && rest > 0) {
      const phrase = Math.pow(.5 + .5 * Math.sin(time * 2.8), 2) * rest;
      rig.arms[1].rotation.x -= .32 * phrase;
      rig.arms[1].rotation.z += .22 * phrase;
      if (rig.elbows?.[1]) rig.elbows[1].rotation.x += .68 * phrase;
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
      if (!lids?.upper) return;
      // Studio 2026 lids close by height inside the eye aperture; a lid shell
      // rotating around the eyeball no longer exists on this head.
      lids.upper.scale.y = Math.max(0.0001, blink);
    });
    if (talking && rig.studio.mouth) {
      const jaw = Math.abs(Math.sin(time * 8.2)) * 0.007;
      const restY = rig.studio.mouth.lowerLip.userData.restY ?? -0.03;
      rig.studio.mouth.lowerLip.position.y = restY - jaw;
      rig.studio.mouth.mouthLine.scale.y = 1 + jaw * 40;
    }
    // Seated poses blend every joint the walk cycle just posed: hips fold to
    // horizontal, knees fold back, and the arms settle instead of hanging
    // through the seat (sit: forearms toward the thighs; drive: hands up
    // toward a wheel). Weight lets a furniture sit-down rise/fall smoothly.
    if (poseBlend > 0) {
      const w = poseBlend;
      const hipX = pose === 'drive' ? -1.35 : -Math.PI / 2;
      const kneeX = pose === 'drive' ? 1.35 : Math.PI / 2;
      const armX = pose === 'drive' ? -1.0 : -0.52;
      const elbowX = pose === 'drive' ? 0.85 : 0.55;
      rig.legs?.forEach((leg) => { leg.rotation.x += (hipX - leg.rotation.x) * w; });
      rig.knees?.forEach((knee) => { knee.rotation.x += (kneeX - knee.rotation.x) * w; });
      rig.ankles?.forEach((ankle) => { ankle.rotation.x *= 1 - w; });
      rig.arms?.forEach((arm) => { arm.rotation.x += (armX - arm.rotation.x) * w; });
      rig.elbows?.forEach((elbow) => { elbow.rotation.x += (elbowX - elbow.rotation.x) * w; });
      rig.root.rotation.x = (rig.root.rotation.x || 0) * (1 - w) + (pose === 'drive' ? 0.06 : 0.02) * w;
      rig.root.position.y = (rig.root.position.y || 0) * (1 - w);
    }
    return;
  }
  if (rig.simple) {
    const stride = Math.min(speed / 4.2, 1.3);
    rig._gaitPhase = (rig._gaitPhase || 0) + stepDt * (5.2 + speed * 1.6);
    const pace = rig._gaitPhase;
    const swing = Math.sin(pace) * 0.5 * stride;
    // Walk: hips counter-swing, arms follow opposite, the body rises on each
    // step. Standing still, the stride collapses to an idle weight shift and a
    // slow look-around instead of a dead freeze.
    if (rig.legs?.[0]) {
      rig.legs[0].rotation.x = swing;
      rig.legs[1].rotation.x = -swing;
    }
    if (rig.arms?.[0]) {
      rig.arms[0].rotation.x = -swing * 0.8;
      rig.arms[1].rotation.x = swing * 0.8;
      rig.arms[0].rotation.z = -0.04 + Math.sin(time * 1.1) * 0.02 * (1 - stride);
      rig.arms[1].rotation.z = 0.04 - Math.sin(time * 1.1) * 0.02 * (1 - stride);
    }
    rig.root.position.y = Math.abs(Math.sin(pace)) * 0.045 * stride;
    rig.root.rotation.z = Math.sin(time * (3 + speed)) * 0.02 * stride + (1 - stride) * Math.sin(time * 0.9) * 0.012;
    if (rig.headGroup) {
      rig.headGroup.rotation.y = Math.sin(time * 0.41) * 0.16 * (1 - stride * 0.5);
      rig.headGroup.rotation.x = Math.sin(time * 0.27) * 0.035;
    }
    if (poseBlend > 0) {
      const w = poseBlend;
      rig.legs?.forEach((leg) => { leg.rotation.x += (-Math.PI / 2 - leg.rotation.x) * w; });
      rig.arms?.forEach((arm) => { arm.rotation.x += (-0.52 - arm.rotation.x) * w; });
      rig.root.position.y = (rig.root.position.y || 0) * (1 - w);
    }
    return;
  }
  const stride = Math.min(speed / 4.2, 1.35);
  rig._gaitPhase = (rig._gaitPhase || 0) + stepDt * (6 + speed * 1.4);
  const swing = Math.sin(rig._gaitPhase) * 0.55 * stride;
  rig.legs[0].rotation.x = swing;
  rig.legs[1].rotation.x = -swing;
  rig.arms[0].rotation.x = -swing * 0.8;
  rig.arms[1].rotation.x = swing * 0.8;
  rig.root.position.y = Math.abs(Math.sin(rig._gaitPhase)) * 0.045 * stride;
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

/**
 * A multi-line road-sign face on a canvas, or null when there is no DOM.
 *
 * `signTexture` above paints a title-and-subtitle plate; carriageway guide signs
 * are stacked lines on a coloured panel, and the corridor and the Chester
 * on-ramp gantry must letter them identically.
 */
export function roadSignTexture(label, { bg = '#1d5a38', fg = '#f2f1e8', width = 512, height = 192 } = {}) {
  if (typeof label !== 'string' || !label.trim()) return null;
  if (typeof document === 'undefined') return null;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 64 || height < 48) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx?.fillText || !ctx?.fillRect) return null;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = Math.max(2, Math.min(8, height * 0.035));
  const pad = Math.max(6, Math.round(height * 0.075));
  ctx.strokeRect?.(pad, pad, width - 2 * pad, height - 2 * pad);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = label.split('\n').map(line => line.trim()).filter(Boolean);
  const lineHeight = (height - pad * 3) / lines.length;
  const size = Math.max(1, Math.min(100, Math.floor(lineHeight * 0.78)));
  const maxWidth = width - pad * 4;
  const fitted = [];
  lines.forEach((line, index) => {
    ctx.font = `700 ${size}px "Arial Narrow", Arial, sans-serif`;
    const measured = ctx.measureText?.(line)?.width || 0;
    const fontSize = Math.max(1, Math.floor(size * Math.min(1, maxWidth / Math.max(1, measured))));
    ctx.font = `700 ${fontSize}px "Arial Narrow", Arial, sans-serif`;
    ctx.fillText(line, width / 2, height / 2 + (index - (lines.length - 1) / 2) * lineHeight, maxWidth);
    fitted.push(fontSize);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.userData.tggSign = { text: lines.join('\n'), minFontPx: Math.min(...fitted), width, height };
  return texture;
}

/** Night-readable, correctly oriented sign faces; no extra scene lights. */
export function readableSignMaterial(label, options = {}) {
  const map = roadSignTexture(label, options);
  const mat = new THREE.MeshBasicMaterial({ color: map ? 0xffffff : (options.bg || '#1d5a38'), map, toneMapped: false });
  mat.userData.tggSign = { text: typeof label === 'string' ? label.trim() : '', textureReady: Boolean(map) };
  return mat;
}
