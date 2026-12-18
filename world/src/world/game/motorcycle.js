/**
 * Velocity Cycle — the TGG World motorcycle.
 *
 * This is a real third procedural body, not a scaled sedan: one front and one
 * rear wheel on a narrow centre line, raked forks, handlebars, a tank, a stepped
 * two-person seat, a exposed engine and a high tail. It returns the same
 * userData contract as the car builders, so seating, cameras, lighting and the
 * driving model need no motorcycle branch. The rider pose is a seat fit rather
 * than a bespoke animation clip; there is no lean animation yet.
 */
import * as THREE from 'three';
import { vehicleConfig, VEHICLE_TYPES } from './vehicle-config.js';
import { material, box } from './meshes.js';
import { attachVehicleLighting, updateVehicleLighting } from './vehicle-lighting.js';
import { lampHalo, vehicleChrome, vehiclePaint } from './vehicle-finish.js';
import { updateVehicleMotion } from './vehicle-motion.js';

const config = vehicleConfig(VEHICLE_TYPES.MOTORCYCLE);

/** One thin wheel with a visible rim, hub and brake disc. */
function buildWheel({ x, y, z, radius, width, chrome, rubber, name, front }) {
  const steer = new THREE.Group();
  steer.name = name;
  steer.position.set(x, y, z);
  const spin = new THREE.Group();
  spin.name = `${name}-spin`;
  steer.add(spin);

  const tyre = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.055, 0.07, 10, 28), rubber);
  tyre.rotation.y = Math.PI / 2;
  spin.add(tyre);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.14, 0.022, 8, 24), chrome);
  rim.rotation.y = Math.PI / 2;
  spin.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, width, 12), chrome);
  hub.rotation.z = Math.PI / 2;
  spin.add(hub);
  for (let spoke = 0; spoke < 5; spoke += 1) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.84, 0.022, radius * 1.22), chrome);
    bar.rotation.x = (spoke / 5) * Math.PI;
    spin.add(bar);
  }
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, 0.012, 18), material('#7d858c', { metalness: 0.8, roughness: 0.35 }));
  disc.rotation.z = Math.PI / 2;
  disc.position.x = width * 0.42;
  spin.add(disc);

  // Keep both axle mounts attached. Only the front mount may steer;
  // returning the rear spin alone would discard its translated axle mount.
  return { steer: front ? steer : null, spin, group: steer };
}

export function makeMotorcycle() {
  const group = new THREE.Group();
  group.name = config.meshName;

  const paint = vehiclePaint(config.paint, { roughness: 0.2, metalness: 0.72, envMapIntensity: 1.55 });
  const dark = material('#101216', { roughness: 0.82, metalness: 0.3 });
  const rubber = material('#090b0e', { roughness: 0.98 });
  const chrome = vehicleChrome({ color: '#aab3ba', roughness: 0.18, envMapIntensity: 1.5 });
  const alloy = vehicleChrome({ color: '#aab3ba', roughness: 0.18, envMapIntensity: 1.5 });
  group.userData.rimMaterial = alloy;
  const leather = material('#201b18', { roughness: 0.88 });
  const engine = material('#3b4249', { metalness: 0.78, roughness: 0.42 });
  const engineDark = material('#1d2227', { metalness: 0.5, roughness: 0.62 });

  // ---------------------------------------------------------------- frame ---
  // The spine runs above the engine, from the steering head to the rear shock.
  const spine = box(0.11, 0.1, 1.22, paint, [0, 0.72, -0.06]);
  spine.rotation.x = -0.04;
  group.add(spine);
  [-0.13, 0.13].forEach((x) => {
    const rail = box(0.055, 0.07, 1.03, paint, [x, 0.55, -0.12]);
    rail.rotation.x = -0.16;
    group.add(rail);
  });
  // Engine cases and cylinder bank.
  group.add(box(0.42, 0.34, 0.46, engine, [0, 0.5, 0.08]));
  const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.3, 12), engine);
  cylinder.rotation.x = -0.42;
  cylinder.position.set(0, 0.72, 0.28);
  group.add(cylinder);
  for (let fin = 0; fin < 4; fin += 1) {
    const cooling = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.018, 0.18), engineDark);
    cooling.rotation.x = -0.42;
    cooling.position.set(0, 0.62 + fin * 0.055, 0.245 - fin * 0.023);
    group.add(cooling);
  }
  // Exhaust: a header sweeping down and a short muffler on the right.
  const header = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 10), chrome);
  header.rotation.x = 0.2;
  header.rotation.z = 0.15;
  header.position.set(0.19, 0.42, 0.38);
  group.add(header);
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.62, 12), chrome);
  muffler.rotation.x = Math.PI / 2;
  muffler.name = 'vehicle-exhaust-right';
  muffler.position.set(0.28, 0.36, -0.5);
  group.add(muffler);

  // ------------------------------------------------------------------ tank ---
  const tank = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 10), paint);
  tank.scale.set(0.86, 0.62, 1.3);
  tank.position.set(0, 0.85, 0.3);
  group.add(tank);
  group.add(box(0.07, 0.035, 0.72, chrome, [0, 0.98, 0.31]));
  const filler = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 12), chrome);
  filler.position.set(0, 1.035, 0.42);
  group.add(filler);

  // ------------------------------------------------------------------ seat ---
  const riderSeat = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.1, 0.55), leather);
  riderSeat.position.set(0, 0.86, -0.32);
  riderSeat.rotation.x = -0.03;
  group.add(riderSeat);
  const pillion = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.085, 0.34), leather);
  pillion.position.set(0, 0.94, -0.75);
  pillion.rotation.x = 0.08;
  group.add(pillion);
  // High tail and tail lamp.
  const tail = box(0.28, 0.16, 0.48, paint, [0, 0.95, -1.0]);
  tail.rotation.x = 0.24;
  group.add(tail);
  const tailMat = new THREE.MeshBasicMaterial({ color: '#b62026', toneMapped: false });
  const tailLamp = box(0.18, 0.055, 0.035, tailMat, [0, 0.98, -1.24]);
  group.add(tailLamp);
  group.add(lampHalo({ color: '#ff2f2f', width: 0.46, height: 0.22, opacity: 0.28, y: 0.98, z: -1.27, facing: -1 }));
  // Rear fender and shock.
  const fender = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.038, 8, 20, Math.PI * 0.8), paint);
  fender.rotation.y = Math.PI / 2;
  fender.rotation.z = Math.PI * 0.1;
  fender.position.set(0, 0.39, -0.72);
  group.add(fender);
  const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.38, 9), chrome);
  shock.position.set(0.17, 0.5, -0.63);
  shock.rotation.x = -0.34;
  group.add(shock);

  // ------------------------------------------------------------------ front ---
  // Raked forks connect the steering head to the front axle.
  [-0.15, 0.15].forEach((x) => {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.84, 10), chrome);
    fork.position.set(x, 0.62, 0.86);
    fork.rotation.x = -0.32;
    group.add(fork);
  });
  const triple = box(0.38, 0.08, 0.12, dark, [0, 0.98, 0.67]);
  triple.rotation.x = -0.32;
  group.add(triple);
  const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.7, 10), chrome);
  bars.rotation.z = Math.PI / 2;
  bars.position.set(0, 1.11, 0.6);
  group.add(bars);
  [-0.4, 0.4].forEach((x) => {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 10), rubber);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(x, 1.11, 0.6);
    group.add(grip);
  });
  // Headlight, front indicator and a small instrument pod.
  const headMat = new THREE.MeshBasicMaterial({ color: '#eaf7ff', toneMapped: false });
  const headlamp = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), headMat);
  headlamp.scale.set(1, 0.9, 0.5);
  headlamp.position.set(0, 0.9, 0.93);
  group.add(headlamp);
  group.add(lampHalo({ color: '#eaf7ff', width: 0.52, height: 0.34, opacity: 0.4, y: 0.9, z: 0.99 }));
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.06, 12), engineDark);
  pod.rotation.x = Math.PI / 2.2;
  pod.position.set(0, 1.13, 0.72);
  group.add(pod);
  const podFace = new THREE.Mesh(new THREE.CircleGeometry(0.075, 16), new THREE.MeshBasicMaterial({ color: '#58c9d8', toneMapped: false }));
  podFace.rotation.x = -Math.PI / 2.2;
  podFace.position.set(0, 1.13, 0.755);
  group.add(podFace);

  // Front mudguard.
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 8, 18, Math.PI * 0.68), paint);
  guard.rotation.y = Math.PI / 2;
  guard.rotation.z = Math.PI * 0.16;
  guard.position.set(0, 0.34, 0.83);
  group.add(guard);

  // ---------------------------------------------------------------- wheels ---
  const frontWheel = buildWheel({
    x: 0, y: 0.31, z: 0.88, radius: 0.31, width: 0.11, chrome: alloy, rubber,
    name: 'motorcycle-wheel-front', front: true,
  });
  const rearWheel = buildWheel({
    x: 0, y: 0.31, z: -0.72, radius: 0.31, width: 0.14, chrome: alloy, rubber,
    name: 'motorcycle-wheel-rear', front: false,
  });
  group.add(frontWheel.group, rearWheel.group);

  // ------------------------------------------------------------- rider rig ---
  // The shared seating solver targets these grips. A motorcycle's hands are
  // apart on the bars rather than on a wheel, and the feet sit on pegs behind
  // the engine instead of on pedals.
  const leftGrip = new THREE.Object3D();
  leftGrip.position.set(-0.4, 1.11, 0.6);
  leftGrip.name = 'motorcycle-grip-left';
  const rightGrip = new THREE.Object3D();
  rightGrip.position.set(0.4, 1.11, 0.6);
  rightGrip.name = 'motorcycle-grip-right';
  group.add(leftGrip, rightGrip);
  const leftPeg = new THREE.Object3D();
  leftPeg.position.set(-0.24, 0.32, -0.08);
  leftPeg.name = 'motorcycle-peg-left';
  const rightPeg = new THREE.Object3D();
  rightPeg.position.set(0.24, 0.32, -0.08);
  rightPeg.name = 'motorcycle-peg-right';
  group.add(leftPeg, rightPeg);

  // Headlight beam. It is one SpotLight and one lamp, not a car's pair.
  const headlight = new THREE.SpotLight('#eaf4ff', 0, 48, Math.PI / 5.4, 0.5, 1.7);
  headlight.position.set(0, 0.9, 0.9);
  headlight.target.position.set(0, 0, 20);
  group.add(headlight, headlight.target);

  const instruments = {
    cluster: 'digital',
    speedKmh: 0,
    fuel: config.garageDefaults.fuel,
    direction: 'N',
    engine: 'off',
    brake: 0,
  };
  const updateInstruments = (vehicle, state = {}) => {
    const kmh = Math.round(Math.abs(Number(state.speed) || 0) * 3.6);
    instruments.speedKmh = kmh;
    instruments.fuel = Math.round(Number(state.fuel) || 0);
    instruments.direction = state.direction || (Number(state.speed) < -0.2 ? 'R' : 'N');
    instruments.engine = state.engine || 'running';
    instruments.brake = Number(state.brake) || 0;
    updateVehicleMotion(vehicle, Number(state.dt) || 0, {
      speed: Number(state.speed) || 0,
      steer: Number(state.steer) || 0,
      throttle: Number(state.throttle) || 0,
      brake: Number(state.brake) || 0,
    });
    if (!(Number(state.dt) > 0)) {
      updateVehicleLighting(vehicle, {
        dt: 0,
        brake: Number(state.brake) || 0,
        speed: Number(state.speed) || 0,
        ...(state.lighting || {}),
      });
    }
    return true;
  };

  group.userData.body = tank;
  group.userData.driverSeat = config.driverSeat;
  group.userData.seats = config.seats;
  group.userData.vehicleId = config.id;
  group.userData.vehicleConfig = config;
  group.userData.paint = paint;
  group.userData.chrome = chrome;
  group.userData.instruments = instruments;
  group.userData.updateInstruments = updateInstruments;
  group.userData.wheelGrips = { left: leftGrip, right: rightGrip };
  group.userData.footPegs = { left: leftPeg, right: rightPeg };
  group.userData.lights = {
    headlight,
    headlightLamps: [headlamp],
    brakeLights: [tailLamp],
    brakeMaterial: tailMat,
    reverseLamps: [],
    reverseMaterial: null,
  };
  group.userData.seatCushions = [riderSeat, pillion];
  group.userData.seatCount = config.seats.length;
  group.userData.doorCount = 0;
  group.userData.doors = {};

  // Shell and wheels are separate objects: the frame pitches and rolls, the
  // wheels stay on the road and spin. The lighting decals attach after the
  // re-parent so they stay flat on the asphalt.
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'motorcycle-shell';
  for (const child of [...group.children]) {
    if (child !== frontWheel.group && child !== rearWheel.group && child !== leftGrip && child !== rightGrip && child !== leftPeg && child !== rightPeg && child !== headlight && child !== headlight.target) {
      bodyGroup.add(child);
    }
  }
  group.add(bodyGroup);
  group.userData.motionRig = {
    wheels: [frontWheel, rearWheel],
    body: bodyGroup,
    wheelRadius: 0.31,
    wheelbase: 1.6,
    track: 0.24,
    // The bike leans as one object. `lean.object` is the vehicle group itself,
    // so the frame, both wheels and the seated rider tilt together about the
    // tyre contact line, and the shell stops rolling on the car channel.
    lean: { object: group },
    maxLean: config.lean?.max ?? 0.56,
    leanRate: config.lean?.rate ?? 3.4,
    leanStopSpeed: config.lean?.stopSpeed ?? 1.2,
  };

  attachVehicleLighting(group, {
    width: 0.86,
    length: 2.3,
    lampY: 0.9,
    brakeRest: '#b62026',
    brakeLit: '#ff5148',
  });
  return group;
}

export { config as MOTORCYCLE_CONFIG };
