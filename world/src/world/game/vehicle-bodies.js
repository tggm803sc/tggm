/**
 * Class-specific vehicle bodies: coupe, muscle car, SUV and pickup.
 *
 * The nine-class collection used to be nine ids on two silhouettes (the cargo
 * van and the GT sedan). `vehicle-config.js` called that out as the open item:
 * "a body per class is still open". These four bodies close the most visible
 * half of it, because a sports coupe, a muscle car, an SUV and a pickup are
 * read from the pavement in one glance and nothing else in the collection can
 * stand in for them.
 *
 * Every builder is authored at its *base* footprint (the van for SUV/pickup,
 * the sedan for coupe/muscle) and the factory applies the class's `meshScale`
 * afterwards, exactly like the existing shared bodies. That keeps the interiors
 * authored in `van-cockpit.js` / `sedan-cockpit.js` in register: the cabin is
 * built once, at the size it was tuned for, and scales with the shell instead
 * of being re-authored per class.
 *
 * All four return the same `userData` contract as the van and the GT, so
 * seating, cameras, instruments, lighting, doors and the driving model need no
 * vehicle branch.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildClassCabin, cabinSpecFor } from './class-cabin.js';
import { buildVanCockpit, updateVanInstruments } from './van-cockpit.js';
import { material, box } from './meshes.js';
import { attachVehicleLighting, updateVehicleLighting } from './vehicle-lighting.js';
import {
  lampHalo,
  vehicleChrome,
  vehicleGlass,
  vehiclePaint,
  vehicleRubber,
  wheelRimGeometry,
} from './vehicle-finish.js';
import { updateVehicleMotion } from './vehicle-motion.js';

/**
 * One wheel: tyre, tread band, rim face and brake disc, on the shared pivot
 * contract (`steer` turns about Y, `spin` rolls about X).
 *
 * The tread band is what stops a wheel reading as a black drum at 3 m: it is a
 * slightly proud ring with a saw-tooth profile cut by alternating radii, merged
 * into a single geometry so a wheel is four draws, not forty.
 */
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
  // A rear wheel has no steering axis, so its spin group is parented straight
  // to the body and has to carry the axle position itself.
  if (!front) spin.position.set(x, y, z);

  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 26), rubber);
  tyre.rotation.z = Math.PI / 2;
  spin.add(tyre);

  // Tread: one merged ring of blocks around the crown, so the tyre has a
  // rotating texture without a map and without a draw per block.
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
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, 0.016, 20),
    discMaterial,
  );
  disc.rotation.z = Math.PI / 2;
  disc.position.x = width * 0.34;
  disc.name = `${name}-disc`;
  spin.add(disc);

  return { steer: front ? steer : null, spin, group: front ? steer : spin };
}

/** Merge two geometries without pulling in the addon for a 16-block ring. */
function mergeTwo(a, b) {
  const as = a.toNonIndexed ? (a.index ? a.toNonIndexed() : a) : a;
  const bs = b.toNonIndexed ? (b.index ? b.toNonIndexed() : b) : b;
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
 * Stamp the shared userData contract and split the shell off the wheels.
 *
 * The shell gets its own group so the body can pitch and roll over wheels that
 * stay on the road; every handle set before the re-parent survives it.
 */
function assemble({
  group,
  config,
  cockpit,
  updateCockpit,
  doors,
  wheelPivots,
  wheels,
  lights,
  body,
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

  group.userData.body = body;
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
  group.userData.doorCount = Object.keys(doors).length;
  group.userData.doors = doors;

  attachVehicleLighting(group, {
    width: lightingSpec.width,
    length: lightingSpec.length,
    lampY: lightingSpec.lampY,
    brakeRest: lightingSpec.brakeRest,
    brakeLit: lightingSpec.brakeLit,
  });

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

/** Shared exterior paint, trim and glazing for the four bodies. */
function finishes(config, { roofTint = '#101318' } = {}) {
  return {
    paint: vehiclePaint(config.paint, { roughness: 0.2, metalness: 0.66, envMapIntensity: 1.55 }),
    roofPaint: vehiclePaint(roofTint, { roughness: 0.32, metalness: 0.42, clearcoatRoughness: 0.08 }),
    dark: material('#0b0d11', { roughness: 0.74, metalness: 0.2 }),
    trim: vehicleChrome({ color: '#939ca4' }),
    rubber: vehicleRubber(),
    interior: material('#171a1f', { roughness: 0.94, metalness: 0.02 }),
    glass: vehicleGlass({ color: '#0a1219', opacity: 0.54, metalness: 0.5, envMapIntensity: 2.4 }),
    screen: vehicleGlass({ color: '#0c1720', opacity: 0.28, metalness: 0.18, roughness: 0.05 }),
    disc: material('#7b848c', { metalness: 0.82, roughness: 0.34 }),
  };
}

/* ------------------------------------------------------------------ coupe --- */

/**
 * Vortex GT — a two-door fastback.
 *
 * The silhouette is the whole point: a long bonnet, a cabin set back over the
 * rear axle and a roof that falls continuously into the tail, with wide rear
 * haunches. The GT sedan's own coupe-shaped roof would still read as a saloon
 * because of its upright C-pillar and its rear deck; this body has neither.
 */
export function makeCoupe(config) {
  const group = new THREE.Group();
  group.name = config.meshName;
  const f = finishes(config, { roofTint: '#0d1015' });
  group.userData.paint = f.paint;
  group.userData.chrome = f.trim;

  // The cabin is authored for this body, not borrowed: the volume below is the
  // greenhouse this builder actually creates, down to the cowl and the screen
  // base, and every seat, dash and liner number is fitted to it.
  const cabinSpec = cabinSpecFor(config, 'coupe', {
    floorY: 0.3,
    beltY: 0.78,
    roofY: 1.3,
    screenZ: 1.0,
    cabinBackZ: -0.9,
  });
  const cockpit = buildClassCabin(cabinSpec);
  cockpit.paint = f.paint;
  cockpit.chrome = f.trim;
  const doors = {};

  // Lower body: a long nose, a short deck and sills that tuck in under the
  // doors. Split front/mid/rear so the cabin stays a cavity.
  group.add(box(1.84, 0.46, 1.42, f.paint, [0, 0.52, 1.62]));
  group.add(box(1.8, 0.44, 1.1, f.paint, [0, 0.52, -1.82]));
  [-0.88, 0.88].forEach((x) => {
    group.add(box(0.14, 0.46, 1.9, f.paint, [x, 0.52, 0.28]));
  });
  group.add(box(1.84, 0.04, 2.0, f.interior, [0, 0.3, 0.28]));

  // Bonnet: long, low and wider at the base than the cabin, with power bulges.
  const bonnet = box(1.76, 0.07, 1.3, f.paint, [0, 0.78, 1.78]);
  bonnet.rotation.x = -0.045;
  group.add(bonnet);
  [-0.62, 0.62].forEach((x) => {
    const bulge = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.05, 1.02, 2, 0.02), f.paint);
    bulge.position.set(x, 0.79, 1.74);
    bulge.rotation.x = -0.045;
    group.add(bulge);
  });

  // Fastback greenhouse: roof short and set back, rear glass raked flat.
  // The roof runs from the tail to the windscreen header: a short roof plate
  // left a 0.6 m hole over the front seats, which read as an open cockpit.
  const roof = new THREE.Mesh(new RoundedBoxGeometry(1.66, 0.05, 2.04, 3, 0.04), f.paint);
  roof.position.set(0, 1.3, 0.03);
  group.add(roof);
  // A-pillars carry the roof over the screen, and the header closes the seam.
  [-0.78, 0.78].forEach((x) => {
    const aPillar = box(0.07, 0.58, 0.07, f.paint, [x, 1.04, 0.94]);
    aPillar.rotation.x = -0.62;
    group.add(aPillar);
  });
  group.add(box(1.62, 0.05, 0.1, f.paint, [0, 1.3, 0.98]));
  // Screen base on the cowl at 1.0, header under the roof at 1.3: the span the
  // cabin spec was fitted to, and far enough ahead of the seat for a real
  // driving position.
  const windshield = box(1.68, 0.58, 0.03, f.screen, [0, 1.04, 1.0]);
  windshield.rotation.x = -0.62;
  group.add(windshield);
  const backlight = box(1.5, 0.72, 0.03, f.glass, [0, 1.02, -1.32]);
  backlight.rotation.x = 0.92;
  group.add(backlight);
  // Flying buttresses: the roof rails sweep down to the tail instead of
  // stopping at a vertical pillar.
  [-0.84, 0.84].forEach((x) => {
    const buttress = box(0.1, 0.42, 0.5, f.paint, [x, 1.12, -1.02]);
    buttress.rotation.x = 0.72;
    group.add(buttress);
    const rail = box(0.035, 0.035, 1.0, f.trim, [x * 0.98, 1.28, -0.42]);
    group.add(rail);
  });
  // Raised haunches over the rear wheels.
  [-1, 1].forEach((side) => {
    const haunch = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.34, 1.24, 3, 0.06), f.paint);
    haunch.position.set(side * 0.9, 0.66, -1.36);
    group.add(haunch);
  });

  // Two doors, front-hinged, with frameless glass.
  [-1, 1].forEach((side) => {
    const sideSign = side;
    const label = sideSign < 0 ? 'left' : 'right';
    const door = new THREE.Group();
    door.name = `coupe-door-front-${label}`;
    door.position.set(sideSign * 0.9, 0, 0.72);
    door.add(box(0.05, 0.46, 1.34, f.paint, [sideSign * 0.006, 0.54, -0.34]));
    // Frameless glass runs from the beltline to the roof rail at 1.32 m.
    door.add(box(0.025, 0.52, 1.02, f.glass, [sideSign * -0.008, 1.02, -0.2]));
    const handle = new THREE.Mesh(new RoundedBoxGeometry(0.022, 0.032, 0.15, 2, 0.01), f.trim);
    handle.position.set(sideSign * 0.038, 0.82, -0.52);
    door.add(handle);
    group.add(door);
    doors[`front-${label}`] = { group: door, sign: -sideSign, openAngle: 1.06 };
    // Side skirt and the shoulder line that ties the door to the haunch.
    group.add(box(0.09, 0.09, 1.86, f.dark, [sideSign * 1.0, 0.3, 0.2]));
    group.add(box(0.02, 0.03, 1.72, f.trim, [sideSign * 0.932, 0.74, 0.24]));
  });

  // Front: splitter, slim quad lamps, a wide low intake and a badge.
  group.add(box(1.8, 0.09, 0.14, f.dark, [0, 0.26, 2.4]));
  group.add(box(1.86, 0.1, 0.1, f.dark, [0, 0.38, 2.38]));
  group.add(box(1.1, 0.16, 0.1, f.dark, [0, 0.56, 2.4]));
  group.add(box(1.06, 0.02, 0.02, f.trim, [0, 0.56, 2.46]));
  const headMat = new THREE.MeshBasicMaterial({ color: '#eaf7ff', toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#c8242c', toneMapped: false });
  const headlightLamps = [];
  [-0.66, 0.66].forEach((x) => {
    [0.72, 0.79].forEach((y, index) => {
      const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.045, 0.05, 2, 0.02), headMat);
      lamp.position.set(x, y, 2.4 + index * 0.005);
      group.add(lamp);
      headlightLamps.push(lamp);
    });
    group.add(lampHalo({ color: '#eaf7ff', width: 0.8, height: 0.34, opacity: 0.34, x, y: 0.76, z: 2.44 }));
  });
  const badge = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.005, 6, 20), f.trim);
  badge.position.set(0, 0.56, 2.47);
  group.add(badge);

  // Rear: full-width light bar, ducktail, diffuser, central quad exhausts.
  const tailBar = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.05, 0.045, 2, 0.015), tailMat);
  tailBar.position.set(0, 0.82, -2.36);
  group.add(tailBar);
  group.add(lampHalo({ color: '#ff2f2f', width: 1.9, height: 0.34, opacity: 0.24, y: 0.82, z: -2.4, facing: -1 }));
  const duck = box(1.5, 0.05, 0.2, f.roofPaint, [0, 0.95, -2.24]);
  duck.rotation.x = -0.1;
  group.add(duck);
  group.add(box(1.42, 0.1, 0.1, f.dark, [0, 0.3, -2.34]));
  [-0.16, -0.05, 0.05, 0.16].forEach((x) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.12, 12), f.trim);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(x, 0.34, -2.4);
    group.add(pipe);
  });
  const reverseMat = new THREE.MeshBasicMaterial({ color: '#2b3038', toneMapped: false });
  const reverseLamps = [];
  [-0.4, 0.4].forEach((x) => {
    const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.07, 0.04, 2, 0.015), reverseMat);
    lamp.position.set(x, 0.72, -2.36);
    group.add(lamp);
    reverseLamps.push(lamp);
  });

  // Exhaust note and light on the nose.
  const headlight = new THREE.SpotLight('#eaf4ff', 0, 62, Math.PI / 5.2, 0.5, 1.7);
  headlight.position.set(0, 0.76, 2.32);
  headlight.target.position.set(0, 0, 24);
  group.add(headlight, headlight.target);

  // Wheels: 19-inch, diamond-cut rim, wide rear tyre.
  const wheelPivots = new Set();
  const wheels = [];
  [
    [0.9, 0.9, 1.58, true, 0.24],
    [-0.9, 0.9, 1.58, true, 0.24],
    [0.9, 0.9, -1.52, false, 0.28],
    [-0.9, 0.9, -1.52, false, 0.28],
  ].forEach(([x, , z, front, width]) => {
    // x is authored as a side sign only: the wheel sits just inside the arch.
    const side = Math.sign(x);
    const wheel = buildWheel({
      name: `${config.id}-wheel-${side > 0 ? 'r' : 'l'}${front ? 'f' : 'r'}`,
      x: side * 0.82,
      y: 0.34,
      z,
      front,
      radius: 0.34,
      width,
      rubber: f.rubber,
      rimMaterial: f.trim,
      discMaterial: f.disc,
    });
    group.add(wheel.group);
    wheelPivots.add(wheel.group);
    wheels.push({ steer: wheel.steer, spin: wheel.spin });
  });
  // Wheel wells so the arch reads as an opening.
  [-1, 1].forEach((side) => {
    [1.58, -1.52].forEach((z) => {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 8, 26, Math.PI), f.paint);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(side * 0.93, 0.36, z);
      group.add(arch);
    });
  });

  group.add(cockpit.group);

  return assemble({
    group,
    config,
    cockpit,
    updateCockpit: cockpit.update,
    doors,
    wheelPivots,
    wheels,
    body: bonnet,
    lights: { headlight, headlightLamps, brakeLights: [tailBar], brakeMaterial: tailMat, reverseLamps, reverseMaterial: reverseMat },
    lightingSpec: { width: 1.88, length: 4.86, lampY: 0.78, brakeRest: '#c8242c', brakeLit: '#ff5a4f' },
  });
}

/* ----------------------------------------------------------------- muscle --- */

/**
 * Ironcrest Rumble — a long-bonnet two/four-door muscle car.
 *
 * Muscle is proportion, not decoration: a bonnet longer than the cabin, a
 * beltline high enough that the glass is a slot, square shoulders and a
 * ducktail. The twin stripes and the scoop are the identifiers, but the stance
 * is what makes it read at distance.
 */
export function makeMuscle(config) {
  const group = new THREE.Group();
  group.name = config.meshName;
  const f = finishes(config, { roofTint: '#14161b' });
  group.userData.paint = f.paint;
  group.userData.chrome = f.trim;
  const stripe = vehiclePaint('#e8e4d8', { roughness: 0.28, metalness: 0.2, clearcoat: 0.6 });

  const cabinSpec = cabinSpecFor(config, 'muscle', {
    floorY: 0.32,
    beltY: 0.84,
    roofY: 1.38,
    screenZ: 1.05,
    cabinBackZ: -1.1,
    rearSeatZ: -0.72,
  });
  const cockpit = buildClassCabin(cabinSpec);
  cockpit.paint = f.paint;
  cockpit.chrome = f.trim;
  const doors = {};

  // Long lower body, deep sills, squared-off tail.
  group.add(box(1.9, 0.56, 1.72, f.paint, [0, 0.56, 1.66]));
  group.add(box(1.9, 0.52, 1.18, f.paint, [0, 0.56, -1.86]));
  [-0.9, 0.9].forEach((x) => {
    group.add(box(0.16, 0.52, 1.86, f.paint, [x, 0.56, 0.2]));
  });
  group.add(box(1.86, 0.04, 2.0, f.interior, [0, 0.32, 0.2]));

  // Bonnet with a raised centre and a shaker scoop.
  const bonnet = box(1.84, 0.1, 1.45, f.paint, [0, 0.86, 1.78]);
  group.add(bonnet);
  const scoop = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.14, 0.52, 2, 0.03), f.dark);
  scoop.position.set(0, 0.95, 1.72);
  group.add(scoop);
  group.add(box(0.46, 0.03, 0.1, f.paint, [0, 0.96, 1.9]));
  // Twin stripes, bonnet to boot, laid just proud of the paint.
  [-0.2, 0.2].forEach((x) => {
    group.add(box(0.15, 0.012, 1.43, stripe, [x, 0.916, 1.78]));
  });

  // Upright cabin: taller windscreen, thick C-pillar, flat roof.
  // Roof reaches the windscreen header: the upright screen tops out at about
  // z = 0.84, so a 1.24 m plate centred at -0.34 left the cabin open in front.
  const roof = new THREE.Mesh(new RoundedBoxGeometry(1.74, 0.07, 2.24, 2, 0.03), f.paint);
  roof.position.set(0, 1.38, -0.02);
  group.add(roof);
  [-0.2, 0.2].forEach((x) => {
    group.add(box(0.15, 0.014, 2.16, stripe, [x, 1.42, -0.02]));
  });
  [-0.82, 0.82].forEach((x) => {
    const aPillar = box(0.09, 0.58, 0.09, f.paint, [x, 1.12, 0.96]);
    aPillar.rotation.x = -0.5;
    group.add(aPillar);
  });
  const windshield = box(1.74, 0.56, 0.03, f.screen, [0, 1.11, 1.05]);
  windshield.rotation.x = -0.5;
  group.add(windshield);
  const rearWindow = box(1.66, 0.5, 0.03, f.glass, [0, 1.16, -1.16]);
  rearWindow.rotation.x = 0.44;
  group.add(rearWindow);
  [-0.86, 0.86].forEach((x) => {
    const cPillar = box(0.13, 0.56, 0.22, f.paint, [x, 1.12, -1.08]);
    cPillar.rotation.x = 0.36;
    group.add(cPillar);
    group.add(box(0.05, 0.12, 1.2, f.paint, [x * 0.99, 1.34, -0.34]));
  });
  // Wide rear quarters and a bulged bonnet edge: the shoulders.
  [-1, 1].forEach((side) => {
    const quarter = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.4, 1.3, 3, 0.04), f.paint);
    quarter.position.set(side * 0.94, 0.7, -1.5);
    group.add(quarter);
  });

  // Four doors, front-hinged; rear doors carrry the same shut line family.
  [-1, 1].forEach((side) => {
    const sideSign = side;
    const label = sideSign < 0 ? 'left' : 'right';
    const specs = [
      { id: `front-${label}`, hingeZ: 0.86, length: 1.02, handleZ: 0.3, openAngle: 1.0, sign: -sideSign },
      { id: `rear-${label}`, hingeZ: -0.24, length: 0.86, handleZ: -0.6, openAngle: 0.92, sign: sideSign },
    ];
    specs.forEach((spec) => {
      const door = new THREE.Group();
      door.name = `muscle-door-${spec.id}`;
      door.position.set(sideSign * 0.92, 0, spec.hingeZ);
      door.add(box(0.05, 0.5, spec.length, f.paint, [sideSign * 0.005, 0.58, -spec.length / 2 + 0.06]));
      // Glass meets the 1.40 m roof: a 0.34 m pane stopped 9 cm short and the
      // cabin read as open above the door cards.
      door.add(box(0.024, 0.44, spec.length * 0.82, f.glass, [sideSign * -0.008, 1.19, -spec.length / 2 + 0.06]));
      const handle = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.032, 0.14, 2, 0.01), f.trim);
      handle.position.set(sideSign * 0.036, 0.88, spec.handleZ - spec.hingeZ);
      door.add(handle);
      group.add(door);
      doors[spec.id] = { group: door, sign: spec.sign, openAngle: spec.openAngle };
    });
    group.add(box(0.1, 0.1, 2.04, f.dark, [sideSign * 1.0, 0.32, 0.14]));
  });

  // Front: square headlamps in a full-width grille.
  group.add(box(1.86, 0.24, 0.1, f.dark, [0, 0.68, 2.52]));
  for (let bar = 0; bar < 3; bar += 1) {
    group.add(box(1.72, 0.03, 0.03, f.trim, [0, 0.6 + bar * 0.07, 2.56]));
  }
  group.add(box(1.9, 0.1, 0.12, f.trim, [0, 0.44, 2.5]));
  const headMat = new THREE.MeshBasicMaterial({ color: '#ffeccd', toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#c8242c', toneMapped: false });
  const headlightLamps = [];
  [-0.68, 0.68].forEach((x) => {
    const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.16, 0.05, 2, 0.015), headMat);
    lamp.position.set(x, 0.72, 2.54);
    group.add(lamp);
    headlightLamps.push(lamp);
    group.add(lampHalo({ color: '#ffeed2', width: 0.78, height: 0.4, opacity: 0.32, x, y: 0.72, z: 2.58 }));
  });

  // Rear: dual round lamps per side, a ducktail, four exhausts.
  const brakeLights = [];
  [-0.66, -0.5, 0.5, 0.66].forEach((x) => {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 16), tailMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(x, 0.78, -2.44);
    group.add(lamp);
    brakeLights.push(lamp);
  });
  group.add(lampHalo({ color: '#ff2f2f', width: 1.9, height: 0.4, opacity: 0.26, y: 0.78, z: -2.48, facing: -1 }));
  const ducktail = box(1.62, 0.06, 0.24, f.roofPaint, [0, 1.0, -2.3]);
  ducktail.rotation.x = -0.14;
  group.add(ducktail);
  [-0.76, -0.56, 0.56, 0.76].forEach((x) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.14, 12), f.trim);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(x, 0.36, -2.46);
    group.add(pipe);
  });
  const reverseMat = new THREE.MeshBasicMaterial({ color: '#2b3038', toneMapped: false });
  const reverseLamps = [];
  [-0.58, 0.58].forEach((x) => {
    const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.07, 0.04, 2, 0.012), reverseMat);
    lamp.position.set(x, 0.68, -2.44);
    group.add(lamp);
    reverseLamps.push(lamp);
  });

  const headlight = new THREE.SpotLight('#fff0d8', 0, 58, Math.PI / 5.4, 0.5, 1.7);
  headlight.position.set(0, 0.78, 2.46);
  headlight.target.position.set(0, 0, 22);
  group.add(headlight, headlight.target);

  // Big tyres with a tall sidewall; wider at the back.
  const wheelPivots = new Set();
  const wheels = [];
  [
    [0.86, 1.6, true, 0.26],
    [-0.86, 1.6, true, 0.26],
    [0.86, -1.56, false, 0.3],
    [-0.86, -1.56, false, 0.3],
  ].forEach(([x, z, front, width]) => {
    const wheel = buildWheel({
      name: `${config.id}-wheel-${x > 0 ? 'r' : 'l'}${front ? 'f' : 'r'}`,
      x,
      y: 0.36,
      z,
      front,
      radius: 0.36,
      width,
      rubber: f.rubber,
      rimMaterial: f.trim,
      discMaterial: f.disc,
      treads: 14,
    });
    group.add(wheel.group);
    wheelPivots.add(wheel.group);
    wheels.push({ steer: wheel.steer, spin: wheel.spin });
  });
  [-1, 1].forEach((side) => {
    [1.6, -1.56].forEach((z) => {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 22, Math.PI), f.dark);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(side * 0.96, 0.38, z);
      group.add(arch);
    });
  });

  group.add(cockpit.group);

  return assemble({
    group,
    config,
    cockpit,
    updateCockpit: cockpit.update,
    doors,
    wheelPivots,
    wheels,
    body: bonnet,
    lights: { headlight, headlightLamps, brakeLights, brakeMaterial: tailMat, reverseLamps, reverseMaterial: reverseMat },
    lightingSpec: { width: 1.9, length: 4.86, lampY: 0.74, brakeRest: '#c8242c', brakeLit: '#ff5a4f' },
  });
}

/* -------------------------------------------------------------------- SUV --- */

/**
 * Crown Summit — a tall four-door SUV on the van's footprint.
 *
 * An SUV is not a lifted van: it has a defined beltline, a glasshouse with
 * pillars, a tailgate rather than barn doors, roof rails and body-coloured
 * arches over black cladding. The cabin is the van cockpit, which is already
 * authored for this footprint and seat position.
 */
export function makeSuv(config) {
  const group = new THREE.Group();
  group.name = config.meshName;
  const f = finishes(config, { roofTint: '#141a1c' });
  group.userData.paint = f.paint;
  group.userData.chrome = f.trim;

  const cockpit = buildVanCockpit();
  cockpit.paint = f.paint;
  cockpit.chrome = f.trim;
  // The van's headliner sits at 2.12 m for its own roof. This body's roof is
  // at 1.94 m, so the liner group is lowered rather than left as a pale slab
  // floating over the glasshouse.
  const suvHeadliner = cockpit.group.getObjectByName('van-headliner');
  if (suvHeadliner) {
    suvHeadliner.position.y -= 0.2;
    // The van liner is centred over its cab at z = 1.6; this roof spans
    // -1.35..1.11, so the liner moves back with the cabin instead of hanging
    // over the bonnet.
    suvHeadliner.position.z -= 1.7;
  }
  const doors = {};

  // Taller floor, body-coloured sides, dark rocker cladding.
  group.add(box(2.22, 0.72, 1.5, f.paint, [0, 0.66, 1.6]));
  group.add(box(2.22, 0.72, 1.18, f.paint, [0, 0.66, -1.92]));
  [-1.06, 1.06].forEach((x) => {
    group.add(box(0.16, 0.7, 1.86, f.paint, [x, 0.66, 0.18]));
  });
  group.add(box(2.14, 0.06, 2.0, f.interior, [0, 0.36, 0.18]));
  // Rocker cladding and skid plates.
  [-1.08, 1.08].forEach((x) => {
    group.add(box(0.12, 0.16, 2.3, f.dark, [x, 0.32, 0.12]));
  });
  group.add(box(1.7, 0.1, 0.16, f.trim, [0, 0.3, 2.38]));
  group.add(box(1.7, 0.1, 0.16, f.trim, [0, 0.3, -2.4]));

  // Bonnet and a short, upright windscreen.
  const bonnet = box(2.16, 0.09, 1.34, f.paint, [0, 1.02, 1.66]);
  bonnet.rotation.x = -0.03;
  group.add(bonnet);
  // The screen runs from the cowl to the roof header. A 0.68 m screen stopped
  // 14 cm short of the roof and read as a slot rather than a windscreen.
  const windshield = box(2.08, 0.9, 0.03, f.screen, [0, 1.44, 0.84]);
  windshield.rotation.x = -0.42;
  group.add(windshield);

  // Roof with rails and a high-level brake lamp.
  const roof = new THREE.Mesh(new RoundedBoxGeometry(2.16, 0.07, 2.46, 3, 0.04), f.paint);
  roof.position.set(0, 1.94, -0.12);
  group.add(roof);
  [-0.86, 0.86].forEach((x) => {
    group.add(box(0.07, 0.07, 2.32, f.dark, [x, 2.0, -0.12]));
    const mountA = box(0.05, 0.09, 0.05, f.dark, [x, 1.97, 0.8]);
    group.add(mountA);
    group.add(box(0.05, 0.09, 0.05, f.dark, [x, 1.97, -1.3]));
  });
  const highBrake = box(1.0, 0.04, 0.04, new THREE.MeshBasicMaterial({ color: '#c8242c', toneMapped: false }), [0, 1.99, -1.42]);
  group.add(highBrake);

  // Tailgate with glass and a spoiler lip.
  const tailgate = new THREE.Group();
  tailgate.name = 'suv-tailgate';
  tailgate.position.set(0, 1.32, -2.52);
  tailgate.add(box(2.04, 0.62, 0.05, f.glass, [0, 0.28, 0]));
  tailgate.add(box(2.06, 0.5, 0.07, f.paint, [0, -0.28, 0.01]));
  group.add(tailgate);
  const spoiler = box(2.06, 0.06, 0.18, f.paint, [0, 1.9, -2.42]);
  spoiler.rotation.x = -0.12;
  group.add(spoiler);

  // Four doors with real glass and body-coloured arches over dark wells.
  [-1, 1].forEach((side) => {
    const sideSign = side;
    const label = sideSign < 0 ? 'left' : 'right';
    const specs = [
      { id: `front-${label}`, hingeZ: 0.92, length: 1.12, handleZ: 0.34, openAngle: 1.04, glassY: 1.5 },
      { id: `rear-${label}`, hingeZ: -0.2, length: 1.0, handleZ: -0.62, openAngle: 0.96, glassY: 1.5 },
    ];
    specs.forEach((spec) => {
      const door = new THREE.Group();
      door.name = `suv-door-${spec.id}`;
      door.position.set(sideSign * 1.11, 0, spec.hingeZ);
      door.add(box(0.06, 0.66, spec.length, f.paint, [sideSign * 0.005, 0.68, -spec.length / 2 + 0.08]));
      door.add(box(0.026, 0.88, spec.length * 0.8, f.glass, [sideSign * -0.01, spec.glassY, -spec.length / 2 + 0.08]));
      const handle = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.036, 0.16, 2, 0.012), f.trim);
      handle.position.set(sideSign * 0.042, 1.04, spec.handleZ - spec.hingeZ);
      door.add(handle);
      // Mirror on the front door only.
      if (spec.id.startsWith('front')) {
        const mirror = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.1, 0.05, 2, 0.02), f.dark);
        mirror.position.set(sideSign * 0.06, 1.2, 0.02);
        door.add(mirror);
      }
      group.add(door);
      doors[spec.id] = { group: door, sign: -sideSign * (spec.id.startsWith('front') ? 1 : -1), openAngle: spec.openAngle };
    });
    // Pillars between the glass panes.
    [0.96, -0.18, -1.28].forEach((z) => {
      group.add(box(0.07, 0.76, 0.1, f.paint, [sideSign * 1.1, 1.44, z]));
    });
  });

  // Front end: upright grille, roof-height lamp clusters, bumper with intakes.
  group.add(box(2.02, 0.3, 0.09, f.dark, [0, 0.86, 2.46]));
  for (let bar = 0; bar < 4; bar += 1) {
    group.add(box(1.9, 0.03, 0.03, f.trim, [0, 0.75 + bar * 0.07, 2.5]));
  }
  group.add(box(2.24, 0.26, 0.16, f.dark, [0, 0.48, 2.44]));
  const headMat = new THREE.MeshBasicMaterial({ color: '#eaf7ff', toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#c8242c', toneMapped: false });
  const headlightLamps = [];
  [-0.8, 0.8].forEach((x) => {
    const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.16, 0.05, 2, 0.018), headMat);
    lamp.position.set(x, 0.96, 2.48);
    group.add(lamp);
    headlightLamps.push(lamp);
    group.add(lampHalo({ color: '#eaf7ff', width: 0.86, height: 0.42, opacity: 0.34, x, y: 0.96, z: 2.52 }));
  });

  // Rear: tall vertical lamp clusters either side of the tailgate.
  const brakeLights = [];
  [-0.94, 0.94].forEach((x) => {
    const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.46, 0.05, 2, 0.02), tailMat);
    lamp.position.set(x, 1.1, -2.54);
    group.add(lamp);
    brakeLights.push(lamp);
  });
  group.add(lampHalo({ color: '#ff2f2f', width: 2.1, height: 0.5, opacity: 0.22, y: 1.1, z: -2.58, facing: -1 }));
  const reverseMat = new THREE.MeshBasicMaterial({ color: '#2b3038', toneMapped: false });
  const reverseLamps = [];
  [-0.7, 0.7].forEach((x) => {
    const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.08, 0.04, 2, 0.012), reverseMat);
    lamp.position.set(x, 0.86, -2.55);
    group.add(lamp);
    reverseLamps.push(lamp);
  });

  const headlight = new THREE.SpotLight('#eaf4ff', 0, 66, Math.PI / 5.0, 0.5, 1.7);
  headlight.position.set(0, 1.02, 2.4);
  headlight.target.position.set(0, 0, 26);
  group.add(headlight, headlight.target);

  // 18-inch wheels under chunky arches.
  const wheelPivots = new Set();
  const wheels = [];
  [
    [0.98, 1.58, true],
    [-0.98, 1.58, true],
    [0.98, -1.62, false],
    [-0.98, -1.62, false],
  ].forEach(([x, z, front]) => {
    const wheel = buildWheel({
      name: `${config.id}-wheel-${x > 0 ? 'r' : 'l'}${front ? 'f' : 'r'}`,
      x,
      y: 0.44,
      z,
      front,
      radius: 0.44,
      width: 0.3,
      rubber: f.rubber,
      rimMaterial: f.trim,
      discMaterial: f.disc,
      treads: 18,
    });
    group.add(wheel.group);
    wheelPivots.add(wheel.group);
    wheels.push({ steer: wheel.steer, spin: wheel.spin });
  });
  [-1, 1].forEach((side) => {
    [1.58, -1.62].forEach((z) => {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 22, Math.PI), f.dark);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(side * 1.1, 0.46, z);
      group.add(arch);
    });
  });

  group.add(cockpit.group);

  return assemble({
    group,
    config,
    cockpit,
    updateCockpit: updateVanInstruments,
    doors,
    wheelPivots,
    wheels,
    body: bonnet,
    lights: { headlight, headlightLamps, brakeLights, brakeMaterial: tailMat, reverseLamps, reverseMaterial: reverseMat },
    lightingSpec: { width: 2.3, length: 4.9, lampY: 0.96, brakeRest: '#c8242c', brakeLit: '#ff5a4f' },
  });
}

/* ----------------------------------------------------------------- pickup --- */

/**
 * Ironcrest Ranger — a crew-cab pickup on the van's footprint.
 *
 * The body is two objects, not one: a cab with a rear-hinged half door behind
 * the front door, and an open bed with rails, a tailgate and a visible ladder
 * frame. The bed is genuinely open — you can see the floor from above — which
 * is what separates a pickup from a van with the roof taken off.
 */
export function makePickup(config) {
  const group = new THREE.Group();
  group.name = config.meshName;
  const f = finishes(config, { roofTint: '#191a1d' });
  group.userData.paint = f.paint;
  group.userData.chrome = f.trim;
  const bedLiner = material('#20242a', { roughness: 0.92, metalness: 0.06 });

  const cockpit = buildVanCockpit();
  cockpit.paint = f.paint;
  cockpit.chrome = f.trim;
  // This cab's roof is at 1.86 m against the van's 2.12 m headliner.
  const pickupHeadliner = cockpit.group.getObjectByName('van-headliner');
  if (pickupHeadliner) {
    pickupHeadliner.position.y -= 0.28;
    // This cab roof is centred at z = 0.5, not the van's 1.6.
    pickupHeadliner.position.z -= 1.1;
  }
  const doors = {};

  // Cab sides and floor, then the open bed behind them.
  [-1.1, 1.1].forEach((x) => {
    group.add(box(0.16, 0.74, 1.66, f.paint, [x, 0.64, 1.32]));
  });
  group.add(box(2.24, 0.06, 1.7, f.interior, [0, 0.36, 1.32]));
  // Bed: floor, two tall sides and a front bulkhead.
  group.add(box(2.2, 0.1, 2.1, bedLiner, [0, 0.44, -1.16]));
  [-1.06, 1.06].forEach((x) => {
    group.add(box(0.1, 0.42, 2.1, f.paint, [x, 0.68, -1.16]));
    group.add(box(0.06, 0.06, 2.1, f.trim, [x, 0.9, -1.16]));
  });
  group.add(box(2.2, 0.44, 0.1, f.paint, [0, 0.68, -0.12]));
  // Bed floor ribs, so the bed reads as a floor and not a hole.
  for (let rib = 0; rib < 6; rib += 1) {
    group.add(box(2.0, 0.02, 0.06, f.trim, [0, 0.5, -0.28 - rib * 0.32]));
  }
  const tailgate = new THREE.Group();
  tailgate.name = 'pickup-tailgate';
  tailgate.position.set(0, 0.46, -2.2);
  tailgate.add(box(2.16, 0.44, 0.08, f.paint, [0, 0.22, 0]));
  tailgate.add(box(0.5, 0.06, 0.04, f.trim, [0, 0.3, 0.05]));
  group.add(tailgate);
  // Visible frame rails and a tow hitch under the bed.
  [-0.72, 0.72].forEach((x) => {
    group.add(box(0.12, 0.14, 3.4, f.dark, [x, 0.34, -0.24]));
  });
  group.add(box(0.3, 0.12, 0.2, f.dark, [0, 0.38, -2.34]));

  // Cab: bonnet, upright screen, flat roof.
  const bonnet = box(2.14, 0.1, 1.24, f.paint, [0, 1.0, 1.94]);
  group.add(bonnet);
  const windshield = box(2.06, 0.84, 0.03, f.screen, [0, 1.44, 1.1]);
  windshield.rotation.x = -0.4;
  group.add(windshield);
  const roof = new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.07, 1.34, 3, 0.04), f.paint);
  roof.position.set(0, 1.86, 0.5);
  group.add(roof);
  const rearCabGlass = box(2.0, 0.72, 0.03, f.glass, [0, 1.48, -0.18]);
  rearCabGlass.rotation.x = 0.12;
  group.add(rearCabGlass);
  // Front wings and a valance close the body between the bumper and the cab.
  // Without them the bonnet floated over two bare wheels.
  [-1, 1].forEach((side) => {
    group.add(box(0.12, 0.66, 1.28, f.paint, [side * 1.1, 0.62, 1.94]));
    group.add(box(0.14, 0.2, 1.3, f.dark, [side * 1.12, 0.34, 1.94]));
  });
  group.add(box(2.2, 0.5, 0.1, f.paint, [0, 0.66, 2.5]));
  [-0.86, 0.86].forEach((x) => {
    group.add(box(0.07, 0.07, 0.8, f.dark, [x, 1.96, 0.6]));
  });

  // Front doors plus a rear-hinged half door: four openings, one cab.
  [-1, 1].forEach((side) => {
    const sideSign = side;
    const label = sideSign < 0 ? 'left' : 'right';
    const specs = [
      { id: `front-${label}`, hingeZ: 1.0, length: 1.0, handleZ: 0.42, openAngle: 1.04, sign: -sideSign, glassY: 1.42 },
      { id: `rear-${label}`, hingeZ: -0.16, length: 0.82, handleZ: -0.52, openAngle: 0.9, sign: sideSign, glassY: 1.4 },
    ];
    specs.forEach((spec) => {
      const door = new THREE.Group();
      door.name = `pickup-door-${spec.id}`;
      door.position.set(sideSign * 1.14, 0, spec.hingeZ);
      door.add(box(0.06, 0.68, spec.length, f.paint, [sideSign * 0.005, 0.66, -spec.length / 2 + 0.08]));
      door.add(box(0.026, 0.84, spec.length * 0.78, f.glass, [sideSign * -0.01, spec.glassY, -spec.length / 2 + 0.08]));
      const handle = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.036, 0.16, 2, 0.012), f.trim);
      handle.position.set(sideSign * 0.042, 1.0, spec.handleZ - spec.hingeZ);
      door.add(handle);
      if (spec.id.startsWith('front')) {
        const mirror = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.12, 0.05, 2, 0.02), f.dark);
        mirror.position.set(sideSign * 0.07, 1.22, 0.04);
        door.add(mirror);
      }
      group.add(door);
      doors[spec.id] = { group: door, sign: spec.sign, openAngle: spec.openAngle };
    });
    // B-pillar between the doors, and the cab-to-bed shut line.
    group.add(box(0.08, 0.8, 0.12, f.paint, [sideSign * 1.13, 1.42, 0.02]));
    group.add(box(0.08, 0.8, 0.1, f.paint, [sideSign * 1.13, 1.42, -0.34]));
  });

  // Front end: upright grille, round lamps in square housings, tow hooks.
  group.add(box(2.02, 0.28, 0.1, f.dark, [0, 0.86, 2.5]));
  for (let bar = 0; bar < 3; bar += 1) {
    group.add(box(1.9, 0.035, 0.03, f.trim, [0, 0.76 + bar * 0.08, 2.54]));
  }
  group.add(box(2.26, 0.24, 0.18, f.dark, [0, 0.5, 2.48]));
  group.add(box(2.26, 0.08, 0.1, f.trim, [0, 0.36, 2.52]));
  const headMat = new THREE.MeshBasicMaterial({ color: '#ffeccd', toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#c8242c', toneMapped: false });
  const headlightLamps = [];
  [-0.82, 0.82].forEach((x) => {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 18), headMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(x, 1.0, 2.5);
    group.add(lamp);
    headlightLamps.push(lamp);
    group.add(lampHalo({ color: '#ffeed2', width: 0.8, height: 0.44, opacity: 0.34, x, y: 1.0, z: 2.54 }));
  });

  // Rear: tall lamps on the bed sides, a step bumper.
  const brakeLights = [];
  [-0.94, 0.94].forEach((x) => {
    const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.34, 0.05, 2, 0.02), tailMat);
    lamp.position.set(x, 0.76, -2.24);
    group.add(lamp);
    brakeLights.push(lamp);
  });
  group.add(lampHalo({ color: '#ff2f2f', width: 2.1, height: 0.4, opacity: 0.22, y: 0.76, z: -2.28, facing: -1 }));
  group.add(box(2.24, 0.16, 0.16, f.trim, [0, 0.4, -2.3]));
  const reverseMat = new THREE.MeshBasicMaterial({ color: '#2b3038', toneMapped: false });
  const reverseLamps = [];
  [-0.5, 0.5].forEach((x) => {
    const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.07, 0.04, 2, 0.012), reverseMat);
    lamp.position.set(x, 0.58, -2.24);
    group.add(lamp);
    reverseLamps.push(lamp);
  });

  const headlight = new THREE.SpotLight('#fff0d8', 0, 64, Math.PI / 5.1, 0.5, 1.7);
  headlight.position.set(0, 1.0, 2.44);
  headlight.target.position.set(0, 0, 26);
  group.add(headlight, headlight.target);

  // All-terrain wheels: tall sidewall, chunky tread.
  const wheelPivots = new Set();
  const wheels = [];
  [
    [0.98, 1.7, true],
    [-0.98, 1.7, true],
    [0.98, -1.66, false],
    [-0.98, -1.66, false],
  ].forEach(([x, z, front]) => {
    const wheel = buildWheel({
      name: `${config.id}-wheel-${x > 0 ? 'r' : 'l'}${front ? 'f' : 'r'}`,
      x,
      y: 0.46,
      z,
      front,
      radius: 0.46,
      width: 0.32,
      rubber: f.rubber,
      rimMaterial: f.trim,
      discMaterial: f.disc,
      treads: 12,
    });
    group.add(wheel.group);
    wheelPivots.add(wheel.group);
    wheels.push({ steer: wheel.steer, spin: wheel.spin });
  });
  [-1, 1].forEach((side) => {
    [1.7, -1.66].forEach((z) => {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.06, 8, 20, Math.PI), f.dark);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(side * 1.12, 0.48, z);
      group.add(arch);
    });
  });

  group.add(cockpit.group);

  return assemble({
    group,
    config,
    cockpit,
    updateCockpit: updateVanInstruments,
    doors,
    wheelPivots,
    wheels,
    body: bonnet,
    lights: { headlight, headlightLamps, brakeLights, brakeMaterial: tailMat, reverseLamps, reverseMaterial: reverseMat },
    lightingSpec: { width: 2.3, length: 4.9, lampY: 1.0, brakeRest: '#c8242c', brakeLit: '#ff5a4f' },
  });
}

/** Body id -> builder. Registered by `vehicle-factory.js`. */
export const CLASS_BODIES = Object.freeze({
  coupe: makeCoupe,
  muscle: makeMuscle,
  suv: makeSuv,
  pickup: makePickup,
});
