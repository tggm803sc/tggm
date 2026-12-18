/**
 * Class-specific vehicle bodies: coupe, muscle car, SUV and pickup.
 *
 * Phase 1 built these from separate boxes and they read as separate boxes on
 * the real GPU. Phase 3 rebuilds them as lofted hulls (`vehicle-hull.js`): each
 * body is a set of cross-sections along its length, stitched into one
 * continuous surface, with glass, doors, arches, bonnet, boot and bed taken out
 * of that same surface. Panels are flush because they are the same ring
 * coordinates; shut lines are the seams between two panels built from them.
 *
 * The interior is `class-cabin.js`, fitted to the same volume, and every body
 * keeps the shared userData contract so seating, cameras, lighting and motion
 * need no vehicle branch.
 *
 * Stations are authored in base-body space; `meshScale` maps them to the class.
 */
import { hingePanel, buildVehicleEngineBay, buildVehicleSubwooferBay, installVehicleShowcase } from './vehicle-showcase.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildLoftBody, archFor, refineAtArches, refineAtZ } from './vehicle-hull.js';
import { buildClassCabin, cabinSpecFor } from './class-cabin.js';
import { material, box } from './meshes.js';
import { attachVehicleLighting, updateVehicleLighting } from './vehicle-lighting.js';
import {
  vehicleChrome,
  vehicleGlass,
  vehiclePaint,
  vehicleRubber,
  wheelRimGeometry,
} from './vehicle-finish.js';
import { updateVehicleMotion } from './vehicle-motion.js';

/* ------------------------------------------------------------------ wheel --- */

function mergeTwo(a, b) {
  const as = a.index ? a.toNonIndexed() : a;
  const bs = b.index ? b.toNonIndexed() : b;
  const position = new Float32Array((as.attributes.position.count + bs.attributes.position.count) * 3);
  position.set(as.attributes.position.array, 0);
  position.set(bs.attributes.position.array, as.attributes.position.array.length);
  const normal = new Float32Array((as.attributes.normal.count + bs.attributes.normal.count) * 3);
  normal.set(as.attributes.normal.array, 0);
  normal.set(bs.attributes.normal.array, as.attributes.normal.array.length);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return geometry;
}

/**
 * Vortex GT wheel: a hollow, rounded tyre with an exposed alloy rim and brake
 * assembly. Axis X is the existing motion rig axle. The caliper is mounted to
 * the steering carrier, not the rotating wheel. No extra lights or textures.
 */
function buildSportWheel({ name, x, y, z, front, radius, width, rubber, rimMaterial, discMaterial }) {
  const steer = new THREE.Group();
  steer.name = name;
  steer.position.set(x, y, z);
  const spin = new THREE.Group();
  spin.name = `${name}-spin`;
  steer.add(spin);
  const side = Math.sign(x);
  const lathe = (points) => {
    const geometry = new THREE.LatheGeometry(points.map(([r, a]) => new THREE.Vector2(r * radius, a * width)), 32);
    geometry.rotateZ(Math.PI / 2);
    return geometry;
  };
  // Closed annular cross-section: unlike a solid cylinder, no rubber covers
  // the alloy face or the brake rotor. Rounded shoulder and flat tread.
  const tyre = new THREE.Mesh(lathe([
    [0.73, -0.48], [0.88, -0.49], [0.97, -0.39], [1, -0.24],
    [1, 0.24], [0.97, 0.39], [0.88, 0.49], [0.73, 0.48],
    [0.73, -0.48],
  ]), rubber);
  tyre.name = `${name}-tyre`;
  spin.add(tyre);

  // Two staggered rows of shallow tread blocks, merged into one mesh. Keep
  // the rolling radius practically unchanged and leave the rim opening clear.
  let treadGeometry = null;
  for (let row = 0; row < 2; row += 1) {
    for (let i = 0; i < 24; i += 1) {
      const angle = (i + row * 0.5) * Math.PI / 12;
      const block = new THREE.BoxGeometry(width * 0.20, radius * 0.024, radius * 0.20);
      block.translate((row === 0 ? -1 : 1) * width * 0.125, radius * 0.997, 0);
      block.rotateX(angle);
      if (!treadGeometry) {
        treadGeometry = block;
      } else {
        const next = mergeTwo(treadGeometry, block);
        treadGeometry.dispose();
        block.dispose();
        treadGeometry = next;
      }
    }
  }
  const tread = new THREE.Mesh(treadGeometry, rubber);
  tread.name = `${name}-tread`;
  spin.add(tread);

  const faceX = side * width * 0.47;
  let alloy = lathe([[0.67, -0.05], [0.78, -0.05], [0.78, 0.05], [0.67, 0.05], [0.67, -0.05]]);
  alloy.translate(faceX, 0, 0);
  // Merge ten sculpted spokes and the hub into a single alloy draw call.
  for (let i = 0; i < 10; i += 1) {
    const spoke = new THREE.BoxGeometry(width * 0.12, radius * 0.56, radius * 0.085);
    spoke.translate(0, radius * 0.42, 0);
    spoke.rotateX(i * Math.PI / 5 + (i % 2 ? 0.09 : -0.09));
    spoke.translate(faceX, 0, 0);
    const next = mergeTwo(alloy, spoke);
    alloy.dispose();
    spoke.dispose();
    alloy = next;
  }
  const hub = new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width * 0.14, 20);
  hub.rotateZ(Math.PI / 2);
  hub.translate(faceX, 0, 0);
  const rimGeometry = mergeTwo(alloy, hub);
  alloy.dispose();
  hub.dispose();
  const rim = new THREE.Mesh(rimGeometry, rimMaterial);
  rim.name = `${name}-alloy`;
  spin.add(rim);

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width * 0.065, 28), discMaterial);
  disc.rotation.z = Math.PI / 2;
  disc.position.x = side * width * 0.22;
  disc.name = `${name}-disc`;
  spin.add(disc);
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.18, radius * 0.48, radius * 0.24),
    material('#a91c24', { roughness: 0.38, metalness: 0.35 }));
  caliper.position.set(side * width * 0.32, radius * 0.40, -radius * 0.32);
  caliper.name = `${name}-caliper`;
  steer.add(caliper);
  return { steer: front ? steer : null, spin, group: steer, mount: steer };
}

/** One wheel: tyre, tread band, rim face and brake disc on the shared pivot contract. */
function buildWheel({
  name,
  x,
  y,
  z,
  front,
  radius = 0.34,
  width = 0.24,
  rubber,
  rimMaterial,
  discMaterial,
  treads = 16,
}) {
  const steer = new THREE.Group();
  steer.name = name;
  steer.position.set(x, y, z);
  const spin = new THREE.Group();
  spin.name = `${name}-spin`;
  steer.add(spin);
  if (!front) spin.position.set(x, y, z);

  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 26), rubber);
  tyre.rotation.z = Math.PI / 2;
  spin.add(tyre);

  const treadParts = [];
  for (let index = 0; index < treads; index += 1) {
    const angle = (index / treads) * Math.PI * 2;
    const block = new THREE.BoxGeometry(width * 0.78, radius * 0.1, radius * 0.16);
    block.translate(0, radius - radius * 0.03, 0);
    block.applyMatrix4(new THREE.Matrix4().makeRotationX(angle));
    treadParts.push(block);
  }
  const treadGeometry = treadParts.reduce((merged, part) => {
    if (!merged) return part;
    const next = mergeTwo(merged, part);
    merged.dispose();
    part.dispose();
    return next;
  }, null);
  if (treadGeometry) {
    const tread = new THREE.Mesh(treadGeometry, rubber);
    tread.name = `${name}-tread`;
    spin.add(tread);
  }

  const rimGeometry = wheelRimGeometry({ radius: radius * 0.66, depth: width * 1.02, spokes: 5 });
  if (rimGeometry) {
    const rim = new THREE.Mesh(rimGeometry, rimMaterial);
    rim.rotation.z = Math.PI / 2;
    spin.add(rim);
  }
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, 0.016, 20), discMaterial);
  disc.rotation.z = Math.PI / 2;
  disc.position.x = width * 0.34;
  disc.name = `${name}-disc`;
  spin.add(disc);

  return { steer, spin, group: steer };
}

/** Four wheels at the class's axle positions, expressed in base-body space. */
function addWheels(group, config, { maxHalfW = 0.94 } = {}) {
  const dims = config.dimensions || {};
  const scale = config.meshScale || { x: 1, y: 1, z: 1 };
  const radius = (dims.wheelRadius ?? 0.34) / scale.y;
  const wheelWidth = Math.max(0.2, radius * 0.7);
  // The tyre face sits just inside the widest body station, so the wheels are
  // visibly attached under the arches instead of bolted on outside the paint.
  // Measuring from the hull (not the inherited class box) is what fixed the SUV
  // and pickup, whose borrowed van width put the tyres outside the bodywork.
  const halfTrack = Math.max(0.4, maxHalfW - wheelWidth * 0.5 - 0.02);
  const halfBase = ((dims.wheelbase ?? 3.05) / 2) / scale.z;
  const f = finishes(config);
  group.userData.rimMaterial = f.trim;
  const wheelPivots = new Set();
  const wheels = [];
  for (const [front, z] of [
    [true, halfBase],
    [false, -halfBase],
  ]) {
    for (const side of [-1, 1]) {
      const label = `${front ? 'front' : 'rear'}-${side < 0 ? 'left' : 'right'}`;
      const sport = config.bodyId === 'coupe';
      const wheel = (sport ? buildSportWheel : buildWheel)({
        name: `${config.id}-wheel-${label}`,
        x: side * halfTrack,
        y: radius,
        z,
        front,
        radius,
        width: wheelWidth,
        rubber: f.rubber,
        rimMaterial: f.trim,
        discMaterial: f.disc,
      });
      if (sport) {
        group.add(wheel.group);
        wheelPivots.add(wheel.group);
      } else if (front) {
        group.add(wheel.steer);
        wheelPivots.add(wheel.steer);
      } else {
        group.add(wheel.spin);
        wheelPivots.add(wheel.spin);
      }
      wheels.push({ ...wheel, radius, front, side, z, x: side * halfTrack });
    }
  }
  return { wheelPivots, wheels, radius, halfTrack, halfBase };
}

/* -------------------------------------------------------------- materials --- */

function finishes(config, { roofTint = '#101318' } = {}) {
  return {
    paint: vehiclePaint(config.paint, { roughness: 0.2, metalness: 0.66, envMapIntensity: 1.55 }),
    dark: material('#0b0d11', { roughness: 0.74, metalness: 0.2 }),
    trim: vehicleChrome({ color: '#939ca4' }),
    rubber: vehicleRubber(),
    // Tinted but legible: under 0.5 the glass reads as a hole and the roof
    // above it looks detached, which is exactly what the first capture showed.
    glass: vehicleGlass({ color: '#0a1219', opacity: 0.78, metalness: 0.55, envMapIntensity: 2.4 }),
    screen: vehicleGlass({ color: '#0c1720', opacity: 0.74, metalness: 0.4, roughness: 0.06, envMapIntensity: 2.2 }),
    disc: material('#7b848c', { metalness: 0.82, roughness: 0.34 }),
  };
}

/**
 * Lamps: headlights, brake lamps, reverse lamps and indicators.
 *
 * Every lamp is an emissive quad slightly proud of the hull, so it reads as
 * glass over a reflector rather than a painted rectangle. The indicator pair is
 * exposed at `userData.lights.indicators` with its own material so Team B's
 * hazard/indicator channel can flash it without touching geometry.
 */
function buildLamps(group, f, { noseZ, tailZ, width, lampY, outwardFaces = false }) {
  const headlightLamps = [];
  const brakeLights = [];
  const reverseLamps = [];
  const indicatorLamps = [];
  const brakeMaterial = new THREE.MeshBasicMaterial({ color: '#c8242c', toneMapped: false });
  const reverseMaterial = new THREE.MeshBasicMaterial({ color: '#c8ccd0', toneMapped: false });
  const indicatorMaterial = new THREE.MeshBasicMaterial({ color: '#5a4416', toneMapped: false });
  const lensMaterial = new THREE.MeshBasicMaterial({ color: '#fff3d2', toneMapped: false });

  const halfWidth = width / 2;
  for (const side of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.13), lensMaterial);
    head.name = `headlight-${side < 0 ? 'left' : 'right'}`;
    head.position.set(side * (halfWidth - 0.34), lampY, noseZ + 0.015);
    head.rotation.y = outwardFaces ? 0 : Math.PI;
    group.add(head);
    headlightLamps.push(head);

    const brake = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.12), brakeMaterial);
    brake.name = `brake-${side < 0 ? 'left' : 'right'}`;
    brake.position.set(side * (halfWidth - 0.36), lampY + 0.06, tailZ - 0.015);
    if (outwardFaces) brake.rotation.y = Math.PI;
    group.add(brake);
    brakeLights.push(brake);

    const reverse = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.09), reverseMaterial);
    reverse.position.set(side * (halfWidth - 0.72), lampY, tailZ - 0.015);
    if (outwardFaces) reverse.rotation.y = Math.PI;
    group.add(reverse);
    reverseLamps.push(reverse);

    const indicator = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.08), indicatorMaterial);
    indicator.name = `indicator-${side < 0 ? 'left' : 'right'}`;
    indicator.position.set(side * (halfWidth - 0.12), lampY + 0.02, noseZ - 0.02);
    indicator.rotation.y = outwardFaces ? 0 : Math.PI;
    if (outwardFaces) indicator.position.z = noseZ + 0.015;
    group.add(indicator);
    indicatorLamps.push(indicator);

    const tailIndicator = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.07), indicatorMaterial);
    tailIndicator.position.set(side * (halfWidth - 0.12), lampY + 0.02, tailZ - 0.02);
    if (outwardFaces) { tailIndicator.rotation.y = Math.PI; tailIndicator.position.z = tailZ - 0.015; }
    group.add(tailIndicator);
    indicatorLamps.push(tailIndicator);
  }

  const headlight = new THREE.SpotLight('#ffe7c2', 0, 42, 0.5, 0.45, 1.4);
  headlight.name = 'headlight-beam';
  headlight.position.set(0, lampY + 0.1, noseZ - 0.1);
  headlight.target.position.set(0, 0, noseZ + 12);
  group.add(headlight, headlight.target);

  return {
    headlight,
    headlightLamps,
    brakeLights,
    brakeMaterial,
    reverseLamps,
    reverseMaterial,
    indicators: indicatorLamps,
    indicatorMaterial,
    lensMaterial,
  };
}

/* ---------------------------------------------------------------- assembly --- */

function assemble({
  group,
  config,
  cockpit,
  updateCockpit,
  doors,
  wheelPivots,
  wheels,
  lights,
  lightingSpec,
}) {
  const updateInstruments = (vehicle, state = {}) => {
    updateCockpit(vehicle, state);
    updateVehicleMotion(vehicle, state.dt ?? 0, {
      speed: state.speed ?? 0,
      brake: state.brake ?? 0,
      steer: state.steer ?? 0,
      throttle: state.throttle ?? 0,
    });
    if (!(Number(state.dt) > 0)) {
      updateVehicleLighting(vehicle, {
        dt: 0,
        brake: state.brake ?? 0,
        speed: state.speed ?? 0,
        ...(state.lighting || {}),
      });
    }
    return true;
  };

  group.userData.body = 'class-shell';
  group.userData.driverSeat = config.driverSeat;
  group.userData.seats = config.seats;
  group.userData.vehicleId = config.id;
  group.userData.vehicleConfig = config;
  group.userData.paint = cockpit.paint || group.userData.paint;
  group.userData.chrome = cockpit.chrome || group.userData.chrome;
  group.userData.dashboard = cockpit.dashboard;
  group.userData.controls = cockpit.controls;
  group.userData.instruments = cockpit.instruments;
  group.userData.updateInstruments = updateInstruments;
  group.userData.cockpitHands = cockpit.cockpitHands;
  group.userData.wheelGrips = cockpit.wheelGrips;
  group.userData.pedalContacts = cockpit.pedalContacts;
  group.userData.lights = lights;
  group.userData.seatCushions = cockpit.group?.userData?.seatCushions || [];
  group.userData.seatCount = config.seats.length;
  group.userData.doorCount = Object.keys(doors).filter(id=>id!=='hood'&&id!=='trunk').length;
  group.userData.doors = doors;

  attachVehicleLighting(group, lightingSpec);

  const bodyGroup = new THREE.Group();
  bodyGroup.name = `${config.id}-shell`;
  for (const child of [...group.children]) {
    if (!wheelPivots.has(child)) bodyGroup.add(child);
  }
  group.add(bodyGroup);

  const dims = config.dimensions || {};
  group.userData.motionRig = {
    wheels,
    body: bodyGroup,
    wheelRadius: dims.wheelRadius ?? 0.34,
    wheelbase: dims.wheelbase ?? 3.05,
    track: (dims.width ?? 1.88) - 0.24,
  };
  return group;
}

/* -------------------------------------------------------------- stations ---- */

const COUPE = [
  { z: 2.43, halfW: 0.66, bottom: 0.44, belt: 0.58, roof: 0.64, phase: 'nose' },
  { z: 2.2, halfW: 0.82, bottom: 0.36, belt: 0.68, roof: 0.74, phase: 'nose' },
  { z: 1.8, halfW: 0.9, bottom: 0.3, belt: 0.76, roof: 0.82, phase: 'bonnet' },
  { z: 1.35, halfW: 0.92, bottom: 0.28, belt: 0.79, roof: 0.85, phase: 'bonnet' },
  { z: 1.02, halfW: 0.92, bottom: 0.28, belt: 0.8, roof: 0.86, phase: 'cowl' },
  { z: 0.72, halfW: 0.91, bottom: 0.28, belt: 0.8, roof: 1.24, phase: 'screen' },
  { z: 0.45, halfW: 0.91, bottom: 0.28, belt: 0.8, roof: 1.3, phase: 'roof' },
  { z: -0.55, halfW: 0.91, bottom: 0.28, belt: 0.8, roof: 1.29, phase: 'roof' },
  { z: -1.05, halfW: 0.9, bottom: 0.3, belt: 0.82, roof: 1.16, phase: 'backlight' },
  { z: -1.6, halfW: 0.93, bottom: 0.32, belt: 0.84, roof: 0.98, phase: 'backlight' },
  { z: -2.1, halfW: 0.9, bottom: 0.34, belt: 0.84, roof: 0.94, phase: 'deck' },
  { z: -2.43, halfW: 0.78, bottom: 0.44, belt: 0.82, roof: 0.9, phase: 'tail' },
];

const MUSCLE = [
  { z: 2.43, halfW: 0.68, bottom: 0.44, belt: 0.6, roof: 0.66, phase: 'nose' },
  { z: 2.15, halfW: 0.86, bottom: 0.36, belt: 0.7, roof: 0.76, phase: 'nose' },
  { z: 1.75, halfW: 0.92, bottom: 0.3, belt: 0.78, roof: 0.84, phase: 'bonnet' },
  { z: 1.3, halfW: 0.94, bottom: 0.28, belt: 0.82, roof: 0.88, phase: 'bonnet' },
  { z: 1.05, halfW: 0.94, bottom: 0.28, belt: 0.84, roof: 0.9, phase: 'cowl' },
  { z: 0.75, halfW: 0.94, bottom: 0.28, belt: 0.86, roof: 1.28, phase: 'screen' },
  { z: 0.45, halfW: 0.94, bottom: 0.28, belt: 0.86, roof: 1.38, phase: 'roof' },
  { z: -0.55, halfW: 0.94, bottom: 0.28, belt: 0.86, roof: 1.37, phase: 'roof' },
  { z: -0.95, halfW: 0.93, bottom: 0.3, belt: 0.88, roof: 1.3, phase: 'roof' },
  { z: -1.3, halfW: 0.92, bottom: 0.3, belt: 0.88, roof: 1.14, phase: 'backlight' },
  { z: -1.85, halfW: 0.94, bottom: 0.32, belt: 0.88, roof: 0.98, phase: 'backlight' },
  { z: -2.25, halfW: 0.9, bottom: 0.34, belt: 0.88, roof: 0.94, phase: 'deck' },
  { z: -2.43, halfW: 0.8, bottom: 0.44, belt: 0.86, roof: 0.92, phase: 'tail' },
];

const SUV = [
  { z: 2.45, halfW: 0.86, bottom: 0.5, belt: 0.72, roof: 0.82, phase: 'nose' },
  { z: 2.25, halfW: 1.02, bottom: 0.42, belt: 0.84, roof: 0.94, phase: 'nose' },
  { z: 1.9, halfW: 1.1, bottom: 0.4, belt: 0.9, roof: 0.98, phase: 'bonnet' },
  { z: 1.82, halfW: 1.11, bottom: 0.4, belt: 0.9, roof: 1.0, phase: 'cowl' },
  { z: 1.5, halfW: 1.11, bottom: 0.4, belt: 0.9, roof: 1.6, phase: 'screen' },
  { z: 1.2, halfW: 1.12, bottom: 0.4, belt: 0.9, roof: 1.86, phase: 'roof' },
  { z: -0.95, halfW: 1.12, bottom: 0.4, belt: 0.9, roof: 1.86, phase: 'roof' },
  { z: -1.4, halfW: 1.1, bottom: 0.42, belt: 0.9, roof: 1.74, phase: 'backlight' },
  { z: -1.95, halfW: 1.08, bottom: 0.44, belt: 0.9, roof: 1.3, phase: 'backlight' },
  { z: -2.3, halfW: 1.04, bottom: 0.5, belt: 0.9, roof: 1.04, phase: 'deck' },
  { z: -2.45, halfW: 0.94, bottom: 0.56, belt: 0.88, roof: 0.96, phase: 'tail' },
];

const PICKUP = [
  { z: 2.45, halfW: 0.88, bottom: 0.5, belt: 0.74, roof: 0.84, phase: 'nose' },
  { z: 2.25, halfW: 1.04, bottom: 0.42, belt: 0.86, roof: 0.96, phase: 'nose' },
  { z: 2.02, halfW: 1.12, bottom: 0.4, belt: 0.92, roof: 1.0, phase: 'bonnet' },
  { z: 1.96, halfW: 1.13, bottom: 0.4, belt: 0.92, roof: 1.02, phase: 'cowl' },
  { z: 1.65, halfW: 1.13, bottom: 0.4, belt: 0.92, roof: 1.56, phase: 'screen' },
  { z: 1.35, halfW: 1.14, bottom: 0.4, belt: 0.92, roof: 1.84, phase: 'roof' },
  { z: -0.6, halfW: 1.14, bottom: 0.4, belt: 0.92, roof: 1.86, phase: 'roof' },
  { z: -0.85, halfW: 1.14, bottom: 0.4, belt: 0.94, roof: 1.62, phase: 'backlight' },
  { z: -1.1, halfW: 1.14, bottom: 0.44, belt: 1.06, roof: 1.1, phase: 'deck' },
  { z: -2.2, halfW: 1.14, bottom: 0.44, belt: 1.02, roof: 1.06, phase: 'bed' },
  { z: -2.45, halfW: 1.06, bottom: 0.5, belt: 1.0, roof: 1.04, phase: 'bed' },
];

/**
 * Cabin volumes, already at base-body height.
 *
 * The four station tables are authored with the Greenhouse at a readable
 * proportion and `heightScale` applies the class's real height, so a 1.3 m
 * sports-coupe cabin and a 2.3 m SUV cabin come from the same authoring pass.
 * The cabin is fitted to these numbers, and the fit test reads the same table,
 * so a body cannot drift away from its own interior without failing a test.
 */
export const CLASS_VOLUMES = Object.freeze({
  // `roofFrontZ`/`roofBackZ` are where the flat roof actually starts and ends.
  // The headliner is hung from them, not from the windscreen base to the cabin
  // back, which is what made it poke out over the screen on the tall bodies.
  coupe: { floorY: 0.324, beltY: 0.864, roofY: 1.382, screenZ: 1.02, cabinBackZ: -1.05, roofFrontZ: 0.40, roofBackZ: -0.50, headlinerWidth: 1.30 },
  muscle: { floorY: 0.309, beltY: 0.865, roofY: 1.401, screenZ: 1.05, cabinBackZ: -1.15, roofFrontZ: 0.45, roofBackZ: -0.95, rearSeatZ: -0.7 },
  suv: { floorY: 0.521, beltY: 1.116, roofY: 2.257, screenZ: 1.78, cabinBackZ: -1.35, roofFrontZ: 1.2, roofBackZ: -0.95, rearSeatZ: 0.3 },
  pickup: {
    floorY: 0.546, beltY: 1.141, roofY: 2.257, screenZ: 1.95, cabinBackZ: -0.85, roofFrontZ: 1.35, roofBackZ: -0.6,
    // The load bed, in the body's own space: a floor, walls whose top is the
    // rail, and a front edge held clear of the cab so cargo never rides against
    // the backlight. A truck is defined by these numbers, not by a missing lid.
    bed: { frontZ: -1.18, backZ: -2.42, floorY: 0.74, wallTopY: 1.27, halfWidth: 1.05 },
  },
});

/** Shared body pipeline: hull, wheels, cabin, lamps, assembly. */
function buildClassBody(config, spec) {
  const group = new THREE.Group();
  group.name = config.meshName;
  const f = finishes(config, { roofTint: spec.roofTint });
  group.userData.paint = f.paint;
  group.userData.chrome = f.trim;

  const maxHalfW = Math.max(...spec.stations.map((station) => station.halfW));
  const { wheelPivots, wheels, radius, halfTrack, halfBase } = addWheels(group, config, { maxHalfW });

  // The greenhouse scale raises only the roof: belt and sill stay where the
  // body was designed. Scaling the belt with the roof lifted the door panels
  // until they closed over the door glass on the tall bodies.
  const h = spec.heightScale ?? 1;
  const stations = h === 1
    ? spec.stations
    : spec.stations.map((station) => ({ ...station, roof: station.roof * h }));

  // The arch is cut around the wheel's own centre. Using the scaled greenhouse
  // radius put the cut ten centimetres above the tyre on the tall bodies, so
  // the wheels hung below the arches.
  const arches = [
    archFor({ z: halfBase, wheelRadius: radius }),
    archFor({ z: -halfBase, wheelRadius: radius }),
  ];

  const archSamples = spec.preciseArches ? arches.flatMap((arch) => {
    const r = arch.radius + arch.clearance;
    return Array.from({ length: 17 }, (_, index) =>
      arch.z + r * Math.cos(Math.PI * index / 16));
  }) : [];
  const seamStations = refineAtZ(stations, [...(spec.seamZs || []), ...archSamples]);
  const hull = buildLoftBody({
    id: spec.id,
    stations: refineAtArches(seamStations, arches),
    materials: { paint: f.paint, glass: f.screen, dark: f.dark, chrome: f.trim },
    doors: spec.doors,
    panels: spec.panels,
    arches,
    glassPhases: spec.glassPhases,
    glassTopRanges: spec.glassTopRanges,
    openTopPhases: spec.openTopPhases,
    greenhouse: spec.greenhouse,
    pillarRanges: spec.pillarRanges,
    doorGlassRanges: spec.doorGlassRanges,
    sideGlassRanges: spec.sideGlassRanges,
    preciseArches: spec.preciseArches,
    smoothPaint: spec.smoothPaint,
  });
  group.add(hull.group);
  // The existing lofted sections retain their exact closed silhouette.
  // Register the panels alongside swing doors, on independent pitch hinges.
  let engine=null, subwoofer=null;
  for(const panel of spec.panels ?? []){
    const skin=hull.panels[panel.id];
    if(!skin?.children.length)continue;
    const hood=panel.id==='hood';
    const z=hood?Math.min(...panel.range):Math.max(...panel.range);
    const station=stations.reduce((near,st)=>Math.abs(st.z-z)<Math.abs(near.z-z)?st:near);
    const depth=Math.abs(panel.range[0]-panel.range[1]);
    const mid=panel.range.reduce((sum,v)=>sum+v,0)/2;
    const id=hood?'hood':'trunk';
    hull.doors[id]=hingePanel(hull.group,[skin],{id,y:station.roof,z,sign:hood?-1:1,openAngle:panel.openAngle});
    if(hood)engine=buildVehicleEngineBay(group,{z:mid,y:station.roof-.31,width:1.25,depth:depth*.74});
    else subwoofer=buildVehicleSubwooferBay(group,{z:mid,y:station.roof-.26,width:1.16,radius:.119,depth:Math.min(depth*.74,.30),towardUp:true});
  }
  installVehicleShowcase(group,engine,subwoofer);
  // The loft owns a clone of the body paint. Publish that actual material
  // rather than the unused source material so garage resprays affect the shell.
  if (spec.id === 'coupe') group.userData.paint = hull.materials.paint;

  // Rocker: a sill strip under the doors, inset behind the wheel faces. A box
  // as wide as the widest station read as a black rail sticking past the tyres.
  const doorRange = spec.doors[0].range;
  const bodyBottom = Math.min(...stations.map((station) => station.bottom));
  const rocker = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(maxHalfW, halfTrack - radius * 0.9) * 2, 0.1, Math.abs(doorRange[0] - doorRange[1])),
    f.dark,
  );
  rocker.position.set(0, bodyBottom - 0.02, (doorRange[0] + doorRange[1]) / 2);
  group.add(rocker);

  // Wheel liners: a dark arch inside each cut, so the tyre is set into the body
  // rather than floating beside it. Cheap open half-cylinder, two draw calls.
  for (const side of [-1, 1]) {
    for (const z of [halfBase, -halfBase]) {
      const liner = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + 0.03, radius + 0.03, 0.34, 12, 1, true, 0, Math.PI),
        f.dark,
      );
      liner.rotation.set(Math.PI / 2, 0, Math.PI / 2);
      liner.position.set(side * (maxHalfW - 0.28), radius, z);
      liner.material.side = THREE.DoubleSide;
      group.add(liner);
    }
  }

  const cabinSpec = cabinSpecFor(config, spec.id, spec.volume);
  const cockpit = buildClassCabin(cabinSpec);
  cockpit.paint = group.userData.paint;
  cockpit.chrome = f.trim;
  group.add(cockpit.group);

  const lights = buildLamps(group, f, {
    noseZ: stations[0].z - (spec.id === 'coupe' ? 0 : 0.02),
    tailZ: stations[stations.length - 1].z + (spec.id === 'coupe' ? 0 : 0.02),
    width: (spec.id === 'coupe' ? stations[0] : stations[Math.floor(stations.length / 2)]).halfW * 2,
    lampY: spec.lampY * h,
    outwardFaces: spec.id === 'coupe',
  });

  return { group, cockpit, doors: hull.doors, wheelPivots, wheels, lights, hull };
}

/* ------------------------------------------------------------------ coupe --- */

export function makeCoupe(config) {
  const { group, cockpit, doors, wheelPivots, wheels, lights } = buildClassBody(config, {
    id: 'coupe',
    roofTint: '#0d1015',
    stations: COUPE,
    lampY: 0.53,
    greenhouse: { windowTop: 0.84, roofInset: 0.79, windowInset: 0.83 },
    sideGlassRanges: [[0.72, -1.02]],
    preciseArches: true,
    smoothPaint: true,
    seamZs: [1.04, 1.02, 0.98, 0.72, 0.45, -0.55, -0.73, -0.9, -1.02, -1.62, 2.4, -2.4],
    pillarRanges: [[-0.73, -0.55]],
    doors: [
      { id: 'front-left', side: 'left', range: [0.98, -0.9], hingeZ: 0.98, sign: 1, openAngle: 1.06 },
      { id: 'front-right', side: 'right', range: [0.98, -0.9], hingeZ: 0.98, sign: -1, openAngle: 1.06 },
    ],
    panels: [
      { id: 'hood', range: [1.02, 2.4], kind: 'top', openAngle: 0.7, name: 'coupe-hood' },
      { id: 'trunk', range: [-2.4, -1.62], kind: 'top', openAngle: 0.8, name: 'coupe-trunk' },
    ],
    glassTopRanges: [[0.45, 1.04], [-1.62, -1.02]],
    heightScale: 1.08,
    volume: CLASS_VOLUMES.coupe,
  });

  // Compact fascia details sit on the actual nose and tail, not on floating
  // panels. All are ordinary meshes, usable in the showroom and driving scene.
  const intake = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.095, 0.026), material('#101319', { roughness: 0.52, metalness: 0.2 }));
  intake.name = 'coupe-centre-grille';
  intake.position.set(0, 0.575, 2.437);
  group.add(intake);
  addCoupeExteriorDetails(group, doors);
  return assemble({
    group,
    config,
    cockpit,
    updateCockpit: cockpit.update,
    doors,
    wheelPivots,
    wheels,
    lights,
    lightingSpec: { width: 1.88, length: 4.6, lampY: 0.57, brakeRest: '#c8242c', brakeLit: '#ff5a4f' },
  });
}

/** Sculpted trim is attached to the moving door groups in local coordinates.
 * The metal shell, mirror housings and handles share the factory paint.
 * No additional lights or texture downloads are introduced. */
function addCoupeExteriorDetails(group, doors) {
  const paint = group.userData.paint;
  const trim = new THREE.MeshStandardMaterial({ color: '#161b20', roughness: 0.55, metalness: 0.22 });
  const reflective = new THREE.MeshStandardMaterial({ color: '#a9b9c5', roughness: 0.12, metalness: 0.92 });
  const add = (parent, name, size, position, mat, radius = 0.015) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, radius), mat);
    mesh.name = name;
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
  };
  for (const side of [-1, 1]) {
    const id = side < 0 ? 'front-left' : 'front-right';
    const door = doors[id].group;
    const hinge = door.position.z;
    const local = (x, y, z) => [side * x, y, z - hinge];
    add(door, `coupe-handle-recess-${id}`, [0.022, 0.047, 0.16], local(0.912, 0.74, -0.40), trim, 0.008);
    add(door, `coupe-handle-${id}`, [0.025, 0.024, 0.115], local(0.928, 0.74, -0.40), paint, 0.009);
    add(door, `coupe-mirror-mount-${id}`, [0.19, 0.05, 0.09], local(0.91, 0.89, 0.67), trim, 0.018);
    add(door, `coupe-mirror-${id}`, [0.22, 0.10, 0.15], local(1.025, 0.94, 0.66), paint, 0.035);
    add(door, `coupe-mirror-glass-${id}`, [0.17, 0.066, 0.012], local(1.025, 0.94, 0.579), reflective, 0.005);
  }
  // An understated front splitter and rear diffuser give the lower body a
  // deliberate material break, without changing the collision or axle fit.
  add(group, 'coupe-front-splitter', [1.22, 0.05, 0.22], [0, 0.42, 2.32], trim, 0.02);
  add(group, 'coupe-rear-diffuser', [1.34, 0.09, 0.15], [0, 0.42, -2.32], trim, 0.025);
  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.011, 8, 20), reflective);
    pipe.name = `coupe-exhaust-${side < 0 ? 'left' : 'right'}`;
    pipe.position.set(side * 0.45, 0.39, -2.41);
    group.add(pipe);
  }
}

/* ----------------------------------------------------------------- muscle --- */

export function makeMuscle(config) {
  const { group, cockpit, doors, wheelPivots, wheels, lights } = buildClassBody(config, {
    id: 'muscle',
    roofTint: '#14161b',
    stations: MUSCLE,
    lampY: 0.7,
    doors: [
      { id: 'front-left', side: 'left', range: [1.0, -0.08], hingeZ: 1.0, sign: 1, openAngle: 1.0 },
      { id: 'front-right', side: 'right', range: [1.0, -0.08], hingeZ: 1.0, sign: -1, openAngle: 1.0 },
      { id: 'rear-left', side: 'left', range: [-0.08, -1.1], hingeZ: -0.08, sign: 1, openAngle: 0.92 },
      { id: 'rear-right', side: 'right', range: [-0.08, -1.1], hingeZ: -0.08, sign: -1, openAngle: 0.92 },
    ],
    panels: [
      { id: 'hood', range: [1.05, 2.4], kind: 'top', openAngle: 0.7, name: 'muscle-hood' },
      { id: 'trunk', range: [-2.4, -1.88], kind: 'top', openAngle: 0.8, name: 'muscle-trunk' },
    ],
    glassTopRanges: [[0.42, 1.08], [-1.88, -1.28]],
    heightScale: 1.03,
    volume: CLASS_VOLUMES.muscle,
  });

  // Twin stripes across the roof only. A full-length stripe at one height
  // floated over the sloping bonnet, which is worse than no stripe.
  const stripe = vehiclePaint('#e8e4d8', { roughness: 0.28, metalness: 0.2, clearcoat: 0.6 });
  [-0.2, 0.2].forEach((x) => {
    group.add(box(0.15, 0.012, 1.3, stripe, [x, 1.43, -0.15]));
  });

  return assemble({
    group,
    config,
    cockpit,
    updateCockpit: cockpit.update,
    doors,
    wheelPivots,
    wheels,
    lights,
    lightingSpec: { width: 1.96, length: 4.9, lampY: 0.74, brakeRest: '#c8242c', brakeLit: '#ff5a4f' },
  });
}

/* -------------------------------------------------------------------- SUV --- */

export function makeSuv(config) {
  const { group, cockpit, doors, wheelPivots, wheels, lights } = buildClassBody(config, {
    id: 'suv',
    roofTint: '#12161b',
    stations: SUV,
    lampY: 0.82,
    doors: [
      { id: 'front-left', side: 'left', range: [1.2, 0.1], hingeZ: 1.2, sign: 1, openAngle: 1.0 },
      { id: 'front-right', side: 'right', range: [1.2, 0.1], hingeZ: 1.2, sign: -1, openAngle: 1.0 },
      { id: 'rear-left', side: 'left', range: [0.1, -1.15], hingeZ: 0.1, sign: 1, openAngle: 0.94 },
      { id: 'rear-right', side: 'right', range: [0.1, -1.15], hingeZ: 0.1, sign: -1, openAngle: 0.94 },
    ],
    panels: [
      { id: 'hood', range: [1.82, 2.44], kind: 'top', openAngle: 0.6, name: 'suv-hood' },
      { id: 'tailgate', range: [-2.44, -1.95], kind: 'top', openAngle: 0.7, name: 'suv-tailgate' },
    ],
    // A tall greenhouse: the glass runs to the roof rail, the crown is inset,
    // and body-colour bands split the door glass at the B-pillar and close the
    // side glazing at the C-pillar.
    greenhouse: { windowTop: 0.95, roofInset: 0.97 },
    pillarRanges: [[0.18, 0.02], [-0.95, -1.06]],
    seamZs: [1.2, 0.1, 0.18, 0.02, -0.95, -1.06, -1.15],
    // Rear doors carry their own panel and glass up to the C-pillar, so the
    // quarter behind the rear door stays body colour instead of glassing past it.
    doorGlassRanges: { 'rear-left': [0.02, -0.95], 'rear-right': [0.02, -0.95] },
    glassTopRanges: [[1.18, 1.84], [-1.98, -1.38]],
    heightScale: 1.24,
    volume: CLASS_VOLUMES.suv,
  });

  return assemble({
    group,
    config,
    cockpit,
    updateCockpit: cockpit.update,
    doors,
    wheelPivots,
    wheels,
    lights,
    lightingSpec: { width: 2.25, length: 4.1, lampY: 0.86, brakeRest: '#c8242c', brakeLit: '#ff5a4f' },
  });
}

/* ----------------------------------------------------------------- pickup --- */

export function makePickup(config) {
  const { group, cockpit, doors, wheelPivots, wheels, lights } = buildClassBody(config, {
    id: 'pickup',
    roofTint: '#15181c',
    stations: PICKUP,
    lampY: 0.86,
    doors: [
      { id: 'front-left', side: 'left', range: [1.3, -0.35], hingeZ: 1.3, sign: 1, openAngle: 1.0 },
      { id: 'front-right', side: 'right', range: [1.3, -0.35], hingeZ: 1.3, sign: -1, openAngle: 1.0 },
    ],
    // The tailgate is built as its own panel below, in the bed's own frame: as
    // a lofted top quad it hung inside the bed instead of closing the tail.
    panels: [
      { id: 'hood', range: [1.96, 2.44], kind: 'top', openAngle: 0.6, name: 'pickup-hood' },
    ],
    openTopPhases: ['bed'],
    // Regular cab: the door glass ends at a B-pillar, a short quarter light
    // follows, and the cab back closes the glazing.
    greenhouse: { windowTop: 0.95, roofInset: 0.97 },
    pillarRanges: [[-0.28, -0.42], [-0.6, -0.72]],
    seamZs: [1.35, -0.28, -0.42, -0.6, -0.72],
    // The door glass stops at the B-pillar: only the quarter light behind it stays.
    doorGlassRanges: { 'front-left': [1.35, -0.28], 'front-right': [1.35, -0.28] },
    glassTopRanges: [[1.33, 1.98], [-1.12, -0.83]],
    heightScale: 1.24,
    volume: CLASS_VOLUMES.pickup,
  });

  // ------------------------------------------------------------- load bed
  // The bed is built here rather than left as a hole in the shell: a floor plate,
  // two inner walls with a painted cap rail, a bulkhead behind the cab, and a
  // visible gap band in front of it. The tailgate is the lofted panel above.
  const bed = CLASS_VOLUMES.pickup.bed;
  const bedPaint = group.userData.paint;
  const bedLength = Math.abs(bed.backZ - bed.frontZ);
  const bedCentreZ = (bed.frontZ + bed.backZ) / 2;
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(bed.halfWidth * 2 - 0.06, 0.05, bedLength), new THREE.MeshStandardMaterial({ color: '#262a2f', roughness: 0.88, metalness: 0.22 }));
  bedFloor.name = 'pickup-bed-floor';
  bedFloor.position.set(0, bed.floorY, bedCentreZ);
  bedFloor.receiveShadow = true;
  group.add(bedFloor);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.08, bed.wallTopY - bed.floorY, bedLength), bedPaint);
    wall.name = `pickup-bed-wall-${side < 0 ? 'left' : 'right'}`;
    wall.position.set(side * (bed.halfWidth - 0.04), bed.floorY + (bed.wallTopY - bed.floorY) / 2, bedCentreZ);
    group.add(wall);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, bedLength + 0.02), bedPaint);
    rail.name = `pickup-bed-rail-${side < 0 ? 'left' : 'right'}`;
    rail.position.set(side * (bed.halfWidth - 0.04), bed.wallTopY + 0.02, bedCentreZ);
    group.add(rail);
  }
  const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(bed.halfWidth * 2, bed.wallTopY - bed.floorY + 0.06, 0.07), bedPaint);
  bulkhead.name = 'pickup-bed-bulkhead';
  bulkhead.position.set(0, bed.floorY + (bed.wallTopY - bed.floorY) / 2, bed.frontZ + 0.035);
  group.add(bulkhead);
  const tailgate = new THREE.Mesh(new THREE.BoxGeometry(bed.halfWidth * 2, bed.wallTopY - bed.floorY + 0.06, 0.07), bedPaint);
  tailgate.name = 'pickup-tailgate';
  tailgate.position.set(0, bed.floorY + (bed.wallTopY - bed.floorY) / 2, bed.backZ - 0.02);
  group.add(tailgate);
  doors.trunk=hingePanel(group,[tailgate],{id:'trunk',y:bed.floorY,z:tailgate.position.z,sign:-1,openAngle:1.30});
  const subwoofer=buildVehicleSubwooferBay(group,{z:bed.frontZ-.34,y:bed.floorY+.16,width:1.22,radius:.14,depth:.29});
  installVehicleShowcase(group,group.userData.showcase.engine,subwoofer);

  return assemble({
    group,
    config,
    cockpit,
    updateCockpit: cockpit.update,
    doors,
    wheelPivots,
    wheels,
    lights,
    lightingSpec: { width: 2.3, length: 5.0, lampY: 0.9, brakeRest: '#c8242c', brakeLit: '#ff5a4f' },
  });
}
