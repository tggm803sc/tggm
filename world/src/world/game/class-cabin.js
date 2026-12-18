/**
 * Class cabins — one parametric interior, authored from the body it sits in.
 *
 * The Phase 1 class bodies borrowed `van-cockpit.js` / `sedan-cockpit.js`, and
 * that is exactly why they could not ship: a cabin tuned for the van's 2.12 m
 * roof and forward cab hangs out of a 1.9 m SUV roof and over its bonnet. This
 * module replaces the borrow with a build: `cabinSpecFor()` reads the class's
 * own dimensions and driver seat, and `buildClassCabin()` fits every part —
 * floor, footwell, seats, dash, console, wheel, pedals, headliner, pillars,
 * trim, cargo — inside that volume.
 *
 * The spec is the single source of truth for the cabin volume. The body
 * builders read `spec.roofY`, `spec.screenZ` and `spec.beltY` back to place the
 * roof, windscreen and glass, which is what stops the roof and the glass from
 * drifting apart again.
 *
 * The returned object is the shared vehicle contract:
 *   group, dashboard, controls, instruments, cockpitHands, wheelGrips,
 *   pedalContacts, doorCards, cargo, update
 */
import { cockpitRadioKey, cockpitTach, paintCockpitRadio, paintNeedle } from './cockpit-readout.js';
import { identifyCockpitMirror } from './cockpit-mirrors.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    metalness: 0.06,
    envMapIntensity: 0,
    ...options,
  });
}

function shell(parent, width, height, depth, radius, mat, [x, y, z], [rx, ry, rz] = [0, 0, 0]) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 2, radius), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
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

const BODY_SPECS = {
  coupe: { doors: 2, roofDrop: 0.04, dashDepth: 0.34, seatDrop: 0, trim: '#1b1d22', stitch: '#b23a3a' },
  muscle: { doors: 4, roofDrop: 0.05, dashDepth: 0.4, seatDrop: 0, trim: '#221f1c', stitch: '#c8a96a' },
  suv: { doors: 4, roofDrop: 0.05, dashDepth: 0.46, seatDrop: 0.06, trim: '#1d2126', stitch: '#8fa3b5' },
  pickup: { doors: 2, roofDrop: 0.04, dashDepth: 0.42, seatDrop: 0.02, trim: '#232019', stitch: '#a8853f' },
};

/**
 * Fit a cabin volume to one class.
 *
 * Everything is in the body's own space: `meshScale` is applied to the whole
 * vehicle afterwards, so the cabin, the shell and the seat transform all scale
 * together and stay in register.
 */
export function cabinSpecFor(config, bodyId, volume = {}) {
  const dims = config.dimensions || {};
  const paint = BODY_SPECS[bodyId] || BODY_SPECS.coupe;
  const scale = config.meshScale || { x: 1, y: 1, z: 1 };
  const baseSeat = config.driverSeat || { x: -0.38, y: 0.1, z: 0.26 };
  // The seat transform is in base-body space, exactly like the shell around
  // it: `meshScale` is applied to the finished vehicle, so the marker, the
  // cabin and the shell scale together and the seat stays under the roof.
  const seatX = baseSeat.x;
  const seatZ = baseSeat.z;
  const width = dims.width ?? 1.9;
  const height = dims.height ?? 1.42;
  const wheelRadius = dims.wheelRadius ?? 0.34;
  // The body declares the volume it actually built; the class dimensions are
  // only the fallback. A cabin fitted to the body beats a body fitted to a
  // dimension table, which is how the borrowed cabins drifted out of the roof.
  const floorY = volume.floorY ?? Math.max(0.26, wheelRadius * 0.82) + paint.seatDrop;
  const beltY = volume.beltY ?? floorY + 0.52;
  const roofY = volume.roofY ?? height - paint.roofDrop;
  // The dash sits in front of the driver; the base of the windscreen sits in
  // front of the dash. Both derive from the seat, so a longer-nosed class does
  // not push its screen into the driver's face.
  const screenZ = volume.screenZ ?? seatZ + 0.86;
  // The dash body has depth: its front face must stay behind the screen base,
  // or the dash pokes through the windscreen (which is what the fit test sees).
  // 0.72 m from the driver's hip to the dash puts the rim about 0.45 m from the
  // eye — a real driving position, not a wheel in the face.
  const dashZ = Math.min(volume.dashZ ?? seatZ + 0.72, screenZ - paint.dashDepth / 2 - 0.02);
  const rearSeatZ = volume.rearSeatZ ?? seatZ - (dims.wheelbase ?? 3) * 0.3;
  const cabinBackZ = volume.cabinBackZ ?? (config.seats.length > 2 ? rearSeatZ - 0.6 : seatZ - 0.72);
  return {
    id: bodyId,
    width,
    height,
    length: dims.length ?? 4.6,
    floorY,
    beltY,
    roofY,
    headlinerY: roofY - 0.03,
    seatX,
    seatZ,
    rearSeatZ,
    dashZ,
    screenZ,
    cabinBackZ,
    // The flat roof, not the whole cabin. A headliner stretched from the screen
    // base to the cabin back is longer than the roof on a raked body, so it
    // showed through the windscreen and stood proud behind the cab.
    roofFrontZ: volume.roofFrontZ ?? screenZ,
    roofBackZ: volume.roofBackZ ?? cabinBackZ,
    headlinerWidth: volume.headlinerWidth,
    // A body with a load bed declares it; every other class leaves it null.
    bed: volume.bed ?? null,
    // Tall bodies have a longer hood; the windshield base puts the pads beyond
    // the seated driver's reach. Their dash marks the actual footwell firewall.
    cabinFrontZ: bodyId === 'suv' || bodyId === 'pickup'
      ? Math.min(screenZ - 0.02, Math.max(dashZ + 0.02, seatZ + 0.68))
      : screenZ + 0.1,
    wheelRadius,
    trim: paint.trim,
    stitch: paint.stitch,
    doors: paint.doors,
    dashDepth: paint.dashDepth,
    hasRearSeats: config.seats.length > 2,
    seats: config.seats.length,
    driverSeat: { x: seatX, y: floorY + 0.24, z: seatZ },
  };
}

/** Build the interior for one spec and return the shared vehicle contract. */
export function buildClassCabin(spec) {
  const group = new THREE.Group();
  group.name = `${spec.id}-cabin`;

  const interior = material('#191c21', { roughness: 0.94 });
  const dashMat = material('#15181d', { roughness: 0.9, metalness: 0.05 });
  const trimMat = material(spec.trim, { roughness: 0.88 });
  const leather = material('#26211e', { roughness: 0.9 });
  const headlinerMat = material('#4a453e', { roughness: 0.98 });
  const aluminium = material('#9aa4ad', { roughness: 0.24, metalness: 0.95, envMapIntensity: 1.2 });
  const piano = material('#06080b', { roughness: 0.18, metalness: 0.4 });
  const rubber = material('#0d0f12', { roughness: 0.98 });
  const stitch = material(spec.stitch, { roughness: 0.55, metalness: 0.2 });

  const innerWidth = spec.width - 0.26;
  const cushionY = spec.floorY + 0.26;

  // ------------------------------------------------------------- floor/wells
  const floor = new THREE.Group();
  floor.name = `${spec.id}-floor`;
  group.add(floor);
  const panLength = spec.cabinFrontZ - spec.cabinBackZ;
  shell(floor, innerWidth, 0.03, panLength, 0.01, interior, [0, spec.floorY, (spec.cabinFrontZ + spec.cabinBackZ) / 2]);
  // Firewall ahead of the pedals, and the transmission tunnel between the seats.
  shell(floor, innerWidth, spec.beltY - spec.floorY, 0.05, 0.01, dashMat, [0, spec.floorY + (spec.beltY - spec.floorY) / 2, spec.cabinFrontZ]);
  shell(floor, 0.3, 0.2, panLength * 0.8, 0.04, interior, [0, spec.floorY + 0.1, (spec.cabinFrontZ + spec.cabinBackZ) / 2]);
  [-1, 1].forEach((side) => {
    shell(floor, 0.04, 0.44, 0.42, 0.01, interior, [side * (innerWidth / 2), spec.floorY + 0.22, spec.cabinFrontZ - 0.18]);
  });
  // Footwell mats.
  [spec.seatX, -spec.seatX].forEach((x) => {
    const mat = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.016, 0.46, 2, 0.02), rubber);
    mat.position.set(x, spec.floorY + 0.02, spec.seatZ + 0.34);
    floor.add(mat);
  });

  // ------------------------------------------------------------------- seats
  const seats = new THREE.Group();
  seats.name = `${spec.id}-seats`;
  group.add(seats);
  const seatCushions = [];
  const buildSeat = (x, z, name) => {
    const seat = new THREE.Group();
    seat.name = name;
    const width = 0.42;
    const cushion = shell(seat, width, 0.13, 0.48, 0.035, leather, [0, cushionY, 0]);
    seatCushions.push(cushion);
    // The headrest is placed from the headliner down, not from the cushion up:
    // a seat sized upward from the floor put the headrest through the roof on
    // the taller bodies. The backrest then fills whatever height is left.
    const headrestTop = spec.headlinerY - 0.07;
    const headrestY = headrestTop - 0.055;
    const backTop = headrestY - 0.09;
    const backBottom = cushionY + 0.08;
    const backHeight = Math.max(0.3, backTop - backBottom);
    shell(seat, width, backHeight, 0.12, 0.04, leather, [0, backBottom + backHeight / 2, -0.19], [0.1, 0, 0]);
    [-1, 1].forEach((side) => {
      shell(seat, 0.07, backHeight * 0.82, 0.15, 0.025, trimMat, [side * (width / 2 - 0.035), backBottom + backHeight * 0.45, -0.17], [0.1, 0, 0]);
    });
    shell(seat, 0.22, 0.11, 0.09, 0.03, leather, [0, headrestY, -0.24], [0.1, 0, 0]);
    // Two posts under the headrest, so it reads as adjustable and not glued on.
    [-0.07, 0.07].forEach((dx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.08, 8), aluminium);
      post.position.set(dx, headrestY - 0.08, -0.235);
      post.rotation.x = 0.1;
      seat.add(post);
    });
    shell(seat, 0.012, backHeight * 0.8, 0.01, 0.004, stitch, [0, backBottom + backHeight * 0.5, -0.128]);
    // Seat-back pocket and the belt strap that crosses the backrest.
    shell(seat, width * 0.68, backHeight * 0.42, 0.02, 0.008, material('#20242a'), [0, backBottom + backHeight * 0.34, -0.262], [0.1, 0, 0]);
    shell(seat, 0.055, backHeight * 0.78, 0.014, 0.006, material('#0f1216'), [0.06, backBottom + backHeight * 0.5, -0.124], [0.1, 0, 0.34]);
    shell(seat, 0.04, 0.05, 0.03, 0.008, aluminium, [0.06, backBottom + 0.03, -0.13], [0.1, 0, 0]);
    seat.position.set(x, 0, z);
    seats.add(seat);
    return seat;
  };
  buildSeat(spec.seatX, spec.seatZ, `${spec.id}-seat-driver`);
  buildSeat(-spec.seatX, spec.seatZ, `${spec.id}-seat-passenger`);
  if (spec.hasRearSeats) {
    buildSeat(spec.seatX, spec.rearSeatZ, `${spec.id}-seat-rear-left`);
    buildSeat(-spec.seatX, spec.rearSeatZ, `${spec.id}-seat-rear-right`);
  }
  group.userData.seatCushions = seatCushions;

  // -------------------------------------------------------------- dashboard
  const dashboard = new THREE.Group();
  dashboard.name = `${spec.id}-dashboard`;
  group.add(dashboard);
  const dashY = spec.beltY + 0.02;
  const dashWidth = innerWidth - 0.04;
  shell(dashboard, dashWidth, 0.16, spec.dashDepth, 0.04, dashMat, [0, dashY, spec.dashZ], [-0.08, 0, 0]);
  shell(dashboard, dashWidth - 0.1, 0.1, 0.14, 0.03, dashMat, [0, dashY + 0.12, spec.dashZ - 0.06], [-0.16, 0, 0]);
  // Driver binnacle, angled towards the wheel.
  shell(dashboard, 0.4, 0.2, 0.16, 0.035, dashMat, [spec.seatX, dashY + 0.2, spec.dashZ - 0.03], [-0.1, 0, 0]);
  shell(dashboard, 0.44, 0.02, 0.2, 0.01, dashMat, [spec.seatX, dashY + 0.31, spec.dashZ - 0.07], [-0.18, 0, 0]);
  // Centre stack and vents.
  shell(dashboard, 0.32, 0.24, 0.14, 0.02, piano, [-spec.seatX * 0.4, dashY + 0.03, spec.dashZ - 0.03]);
  [spec.seatX * 0.55, -spec.seatX * 1.9].forEach((x, index) => {
    const vent = new THREE.Group();
    vent.name = `${spec.id}-vent-${index}`;
    vent.position.set(x, dashY + 0.1, spec.dashZ - 0.1);
    vent.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.02), rubber));
    for (let blade = -1; blade <= 1; blade += 1) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.007, 0.01), aluminium);
      bar.position.set(0, blade * 0.016, 0.012);
      vent.add(bar);
    }
    dashboard.add(vent);
  });
  shell(dashboard, dashWidth - 0.2, 0.018, 0.018, 0.005, aluminium, [0, dashY + 0.055, spec.dashZ - spec.dashDepth / 2 - 0.005]);

  const cluster = makeScreen(320, 160, 0.28, 0.13, `${spec.id}-cluster-screen`);
  cluster.mesh.position.set(spec.seatX, dashY + 0.2, spec.dashZ - 0.11);
  cluster.mesh.rotation.set(-0.1, Math.PI, 0);
  dashboard.add(cluster.mesh);
  const centre = makeScreen(256, 320, 0.22, 0.28, `${spec.id}-centre-screen`);
  centre.mesh.position.set(-spec.seatX * 0.4, dashY + 0.04, spec.dashZ - 0.1);
  centre.mesh.rotation.y = Math.PI;
  dashboard.add(centre.mesh);

  const brakeLampMaterial = new THREE.MeshBasicMaterial({ color: '#3a1312', toneMapped: false });
  const engineLampMaterial = new THREE.MeshBasicMaterial({ color: '#3a2a18', toneMapped: false });
  const brakeLamp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.005), brakeLampMaterial);
  brakeLamp.position.set(spec.seatX - 0.11, dashY + 0.13, spec.dashZ - 0.105);
  const engineLamp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.005), engineLampMaterial);
  engineLamp.position.set(spec.seatX + 0.11, dashY + 0.13, spec.dashZ - 0.105);
  dashboard.add(brakeLamp, engineLamp);

  const start = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 16), stitch);
  start.rotation.x = Math.PI / 2;
  start.position.set(-spec.seatX * 0.4 - 0.11, dashY - 0.03, spec.dashZ - 0.105);
  dashboard.add(start);

  // Hazard switch under the centre screen, and the passenger airbag seam that
  // every real dash has across the top of the glovebox lid.
  const hazard = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.03, 0.012, 2, 0.006), rubber);
  hazard.position.set(-spec.seatX * 0.4, dashY - 0.1, spec.dashZ - 0.1);
  dashboard.add(hazard);
  const hazardLamp = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.006), new THREE.MeshBasicMaterial({ color: '#c2571f', toneMapped: false }));
  hazardLamp.position.set(-spec.seatX * 0.4, dashY - 0.1, spec.dashZ - 0.104);
  dashboard.add(hazardLamp);
  const airbagSeam = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.008, 0.012), material('#2a2f36', { roughness: 0.6 }));
  airbagSeam.position.set(-spec.seatX, dashY + 0.085, spec.dashZ - spec.dashDepth / 2 - 0.004);
  dashboard.add(airbagSeam);

  const selector = new THREE.Group();
  selector.name = `${spec.id}-gear-selector`;
  selector.position.set(-spec.seatX * 0.15, cushY(spec) + 0.16, spec.seatZ + 0.34);
  selector.add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.16), piano));
  const knob = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.05, 0.09, 2, 0.015), aluminium);
  knob.position.y = 0.04;
  selector.add(knob);
  // A stitched boot around the lever, so the selector rises out of the console.
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.075, 0.11, 10, 1, true), material('#1b1e22', { roughness: 0.96 }));
  boot.position.y = -0.035;
  selector.add(boot);
  const bootRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 6, 16), aluminium);
  bootRing.rotation.x = Math.PI / 2;
  bootRing.position.y = -0.09;
  selector.add(bootRing);
  group.add(selector);

  // ------------------------------------------------------------ centre console
  const consoleGroup = new THREE.Group();
  consoleGroup.name = `${spec.id}-console`;
  group.add(consoleGroup);
  const consoleLength = spec.seatZ - spec.cabinBackZ - 0.2;
  shell(consoleGroup, 0.28, 0.24, consoleLength, 0.04, interior, [0, spec.floorY + 0.18, spec.cabinBackZ + 0.2 + consoleLength / 2]);
  shell(consoleGroup, 0.24, 0.03, consoleLength * 0.94, 0.012, piano, [0, spec.floorY + 0.31, spec.cabinBackZ + 0.2 + consoleLength / 2]);
  // Two cupholders set into the lid, with a dark well under each ring.
  [-0.055, 0.055].forEach((dx) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.006, 6, 16), aluminium);
    ring.name = `${spec.id}-cupholder`;
    ring.rotation.x = Math.PI / 2;
    ring.position.set(dx, spec.floorY + 0.328, spec.seatZ - 0.02);
    consoleGroup.add(ring);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.05, 12), rubber);
    well.position.set(dx, spec.floorY + 0.305, spec.seatZ - 0.02);
    consoleGroup.add(well);
  });
  // Handbrake lever on the console's left flank.
  const handbrake = new THREE.Group();
  handbrake.name = `${spec.id}-handbrake`;
  handbrake.position.set(-0.07, spec.floorY + 0.32, spec.seatZ - 0.12);
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.17, 8), aluminium);
  lever.rotation.z = 0.42;
  lever.position.set(-0.02, 0.06, 0);
  handbrake.add(lever);
  const grip = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.05, 0.06, 2, 0.015), rubber);
  grip.position.set(-0.055, 0.135, 0);
  handbrake.add(grip);
  consoleGroup.add(handbrake);
  // Rear-seat air vents close the console.
  if (spec.hasRearSeats) {
    shell(consoleGroup, 0.18, 0.12, 0.04, 0.02, piano, [0, spec.floorY + 0.3, spec.rearSeatZ + 0.34]);
  }

  // ----------------------------------------------------------- steering wheel
  const steeringWheel = new THREE.Group();
  steeringWheel.name = `${spec.id}-steering-wheel`;
  steeringWheel.position.set(spec.seatX, spec.beltY + 0.06, spec.dashZ - 0.24);
  steeringWheel.rotation.x = -0.3;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.024, 12, 32), material('#34383f', { roughness: 0.48, metalness: 0.16 }));
  steeringWheel.add(rim);
  [-Math.PI / 2, Math.PI / 2, 0].forEach((angle) => {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.026, 0.03), aluminium);
    spoke.position.set(Math.sin(angle) * 0.085, -Math.cos(angle) * 0.085, 0);
    spoke.rotation.z = -angle;
    steeringWheel.add(spoke);
  });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 18), piano);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(hub);
  const gripLeft = new THREE.Object3D();
  gripLeft.name = `${spec.id}-wheel-grip-left`;
  gripLeft.position.set(-0.124, 0.11, 0);
  steeringWheel.add(gripLeft);
  const gripRight = new THREE.Object3D();
  gripRight.name = `${spec.id}-wheel-grip-right`;
  gripRight.position.set(0.124, 0.11, 0);
  steeringWheel.add(gripRight);

  const cockpitHands = new THREE.Group();
  cockpitHands.name = `${spec.id}-cockpit-hands`;
  cockpitHands.visible = false;
  const handSkin = material('#b98263', { roughness: 0.8 });
  const sleeve = material('#1a1f2a', { roughness: 0.92 });
  [-1, 1].forEach((side) => {
    const palm = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.08, 0.055, 3, 0.02), handSkin);
    palm.position.set(side * 0.124, 0.11, -0.05);
    palm.rotation.z = side * 0.12;
    cockpitHands.add(palm);
    for (let finger = 0; finger < 4; finger += 1) {
      const digit = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.032, 4, 6), handSkin);
      digit.rotation.x = Math.PI / 2;
      digit.position.set(side * 0.124 + (finger - 1.5) * 0.016, 0.098, -0.012);
      cockpitHands.add(digit);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.028, 4, 6), handSkin);
    thumb.rotation.z = side * Math.PI * 0.42;
    thumb.position.set(side * 0.082, 0.124, -0.033);
    cockpitHands.add(thumb);
    const cuff = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.26, 6, 8), sleeve);
    cuff.position.set(side * 0.17, -0.02, -0.22);
    cuff.rotation.z = side * 0.55;
    cuff.rotation.x = -0.4;
    cockpitHands.add(cuff);
  });
  steeringWheel.add(cockpitHands);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.048, 0.3, 14), dashMat);
  column.rotation.x = Math.PI / 2 - 0.3;
  column.position.set(spec.seatX, spec.beltY - 0.02, spec.dashZ - 0.1);
  group.add(column);
  group.add(steeringWheel);

  // ------------------------------------------------------------------ pedals
  const pedals = new THREE.Group();
  pedals.name = `${spec.id}-pedals`;
  group.add(pedals);
  const makePad = (name, width, height, x) => {
    const pad = new THREE.Mesh(new RoundedBoxGeometry(width, height, 0.035, 2, 0.012), rubber);
    pad.name = name;
    pad.position.set(x, spec.floorY + 0.2, spec.cabinFrontZ - 0.18);
    pad.rotation.x = -0.18;
    for (let index = 0; index < 4; index += 1) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(width * 0.8, 0.008, 0.01), aluminium);
      rib.position.set(0, (index - 1.5) * (height / 5), -0.022);
      pad.add(rib);
    }
    pedals.add(pad);
    return pad;
  };
  const tallFootwell = spec.id === 'suv' || spec.id === 'pickup';
  const brakeWidth = 0.16;
  const acceleratorWidth = 0.14;
  const insideFlank = (x, width) => {
    const inset = innerWidth / 2 - width / 2 - 0.03;
    return tallFootwell ? THREE.MathUtils.clamp(x, -inset, inset) : x;
  };
  const brakePad = makePad(`${spec.id}-brake-pedal`, brakeWidth, 0.13, insideFlank(spec.seatX - 0.08, brakeWidth));
  const acceleratorPad = makePad(`${spec.id}-accelerator-pedal`, acceleratorWidth, 0.22, insideFlank(spec.seatX + 0.16, acceleratorWidth));
  const contactBrake = new THREE.Object3D();
  contactBrake.name = `${spec.id}-toe-contact-brake`;
  contactBrake.position.set(0, 0.012, -0.024);
  brakePad.add(contactBrake);
  const contactAccelerator = new THREE.Object3D();
  contactAccelerator.name = `${spec.id}-toe-contact-accelerator`;
  contactAccelerator.position.set(0, 0.022, -0.026);
  acceleratorPad.add(contactAccelerator);
  [brakePad, acceleratorPad].forEach((pad) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.16, 0.022), aluminium);
    arm.position.set(pad.position.x, spec.floorY + 0.32, spec.cabinFrontZ - 0.16);
    arm.rotation.x = -0.16;
    pedals.add(arm);
  });
  const deadPedal = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.24, 0.035, 3, 0.02), aluminium);
  deadPedal.position.set(spec.seatX - 0.32, spec.floorY + 0.16, spec.cabinFrontZ - 0.18);
  deadPedal.rotation.x = -0.28;
  pedals.add(deadPedal);

  // --------------------------------------------------------------- headliner
  const head = new THREE.Group();
  head.name = `${spec.id}-headliner`;
  group.add(head);
  const linerFront = spec.roofFrontZ ?? spec.screenZ;
  const linerBack = spec.roofBackZ ?? spec.cabinBackZ;
  const linerLength = Math.max(0.4, linerFront - linerBack);
  const linerCentre = (linerFront + linerBack) / 2;
  const linerWidth = spec.headlinerWidth ?? innerWidth - 0.06;
  shell(head, linerWidth, 0.025, linerLength, 0.01, headlinerMat, [0, spec.headlinerY, linerCentre]);
  // Side rails instead of a centre crown: a dished centre hangs into the
  // rear headrests, and a raised one pokes through the roof.
  [-1, 1].forEach((side) => {
    shell(head, 0.1, 0.03, Math.max(0.2, linerLength - 0.2), 0.012, headlinerMat, [side * (linerWidth / 2 - 0.09), spec.headlinerY - 0.012, linerCentre]);
  });
  const dome = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.018, 0.07), new THREE.MeshBasicMaterial({ color: '#ffe6bd' }));
  dome.name = `${spec.id}-dome-light`;
  dome.position.set(0, spec.headlinerY - 0.016, spec.seatZ - 0.42);
  head.add(dome);
  const rearview = new THREE.Group();
  rearview.name = `${spec.id}-rearview-mirror`;
  const mirrorArm = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.1, 8), dashMat);
  // The mirror hangs from the roof's leading edge (the screen header), which is
  // not the screen base on a raked body.
  mirrorArm.position.set(0, spec.headlinerY - 0.06, linerFront - 0.1);
  rearview.add(mirrorArm);
  const housing = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.09, 0.035, 2, 0.012), dashMat);
  housing.position.set(0, spec.headlinerY - 0.13, linerFront - 0.12);
  rearview.add(housing);
  const glassMaterial=material('#657780',{roughness:.16,metalness:.76});
  const face=new THREE.Mesh(new THREE.BoxGeometry(.274,.064,.004),glassMaterial);
  face.position.copy(housing.position);face.position.z-=.021;
  rearview.add(identifyCockpitMirror(face,'rear'));
  // Coupe wings use the moving door glass from the body art. Taller and
  // heavier classes fit a paired wing to their existing beltline.
  if(spec.id!=='coupe')for(const side of [-1,1]){
    const x=side*(spec.width/2+.077),y=spec.beltY+.092,z=spec.dashZ-.045;
    shell(group,.172,.106,.068,.019,dashMat,[x,y,z]);
    shell(group,.16,.029,.056,.012,trimMat,[x-side*.085,y-.029,z]);
    const wing=new THREE.Mesh(new THREE.BoxGeometry(.144,.079,.004),glassMaterial);
    wing.position.set(x,y,z-.036);group.add(identifyCockpitMirror(wing,side<0?'left':'right'));
  }
  head.add(rearview);
  [-1, 1].forEach((side) => {
    const visor = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.018, 0.16, 2, 0.008), headlinerMat);
    visor.position.set(side * 0.32, spec.headlinerY - 0.05, linerFront - 0.16);
    visor.rotation.x = -0.28;
    head.add(visor);
    // Grab handle above each door, with a short strap on both ends.
    const handle = new THREE.Mesh(new RoundedBoxGeometry(0.035, 0.026, 0.2, 2, 0.01), trimMat);
    handle.position.set(side * (innerWidth / 2 - 0.09), spec.headlinerY - 0.07, spec.seatZ + 0.06);
    head.add(handle);
    [-0.09, 0.09].forEach((dz) => {
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.02), dashMat);
      mount.position.set(side * (innerWidth / 2 - 0.09), spec.headlinerY - 0.048, spec.seatZ + 0.06 + dz);
      head.add(mount);
    });
  });

  // ------------------------------------------------------- pillars and trim
  const trimGroup = new THREE.Group();
  trimGroup.name = `${spec.id}-trim`;
  group.add(trimGroup);
  const pillarRise = spec.headlinerY - spec.beltY;
  [-1, 1].forEach((side) => {
    // A-pillar follows the screen rake into the roof.
    if (spec.id === 'coupe' && spec.headlinerWidth) {
      // Match the actual raked glass instead of a tall upright block at the
      // screen base. Both ends are inset from the shell, in base-body metres.
      const pillar = (name, bottom, top) => {
        const a = new THREE.Vector3(side * bottom[0], bottom[1], bottom[2]);
        const b = new THREE.Vector3(side * top[0], top[1], top[2]);
        const dir = b.clone().sub(a);
        const part = new THREE.Mesh(new RoundedBoxGeometry(0.038, dir.length(), 0.042, 2, 0.012), trimMat);
        part.name = `coupe-${name}-pillar-${side < 0 ? 'left' : 'right'}`;
        part.position.copy(a).lerp(b, 0.5);
        part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        trimGroup.add(part);
      };
      pillar('a', [0.82, 0.83, 0.99], [0.68, 1.32, 0.46]);
      pillar('b', [0.85, 0.80, -0.64], [0.68, 1.30, -0.64]);
    } else {
      const aPillar = shell(trimGroup, 0.06, pillarRise + 0.1, 0.07, 0.02, trimMat, [side * (innerWidth / 2 - 0.02), spec.beltY + pillarRise / 2, spec.screenZ - 0.04], [-0.32, 0, 0]);
      aPillar.name = `${spec.id}-a-pillar-${side < 0 ? 'left' : 'right'}`;
      shell(trimGroup, 0.05, pillarRise, 0.06, 0.015, trimMat, [side * (innerWidth / 2 - 0.02), spec.beltY + pillarRise / 2, spec.seatZ - 0.02]);
      shell(trimGroup, 0.05, pillarRise, 0.07, 0.015, trimMat, [side * (innerWidth / 2 - 0.02), spec.beltY + pillarRise / 2, spec.cabinBackZ + 0.12], [0.24, 0, 0]);
    }
    // Sill trim along the floor.
    shell(trimGroup, 0.06, 0.1, panLength - 0.2, 0.02, trimMat, [side * (innerWidth / 2 - 0.03), spec.floorY + 0.08, (spec.cabinFrontZ + spec.cabinBackZ) / 2]);
  });

  // --------------------------------------------------------------- door cards
  const doorCards = {};
  const buildCard = (side, cardZ, id) => {
    const card = new THREE.Group();
    card.name = `${spec.id}-door-card-${id}`;
    const inward = -side;
    shell(card, 0.05, 0.5, 0.78, 0.02, trimMat, [0, spec.beltY - 0.22, 0]);
    shell(card, 0.1, 0.05, 0.4, 0.02, material('#1a1e24'), [inward * 0.045, spec.beltY - 0.14, 0.06]);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.16), aluminium);
    pull.position.set(inward * 0.055, spec.beltY - 0.02, -0.2);
    card.add(pull);
    const speaker = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.007, 6, 20), aluminium);
    speaker.rotation.y = Math.PI / 2;
    speaker.position.set(inward * 0.035, spec.floorY + 0.24, 0.22);
    card.add(speaker);
    // Window switch on the armrest, a door pocket at the sill and a grab
    // handle above the armrest.
    const windowSwitch = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.016, 0.05, 2, 0.004), piano);
    windowSwitch.position.set(inward * 0.09, spec.beltY - 0.115, 0.02);
    card.add(windowSwitch);
    shell(card, 0.02, 0.16, 0.34, 0.008, material('#22262c'), [inward * 0.036, spec.beltY - 0.4, 0.16]);
    const grab = new THREE.Mesh(new RoundedBoxGeometry(0.02, 0.03, 0.2, 2, 0.008), trimMat);
    grab.position.set(inward * 0.05, spec.beltY + 0.006, -0.14);
    grab.rotation.z = 0.06;
    card.add(grab);
    card.position.set(side * (innerWidth / 2 - 0.01), 0, cardZ);
    doorCards[id] = card;
    group.add(card);
  };
  [-1, 1].forEach((side) => {
    const name = side < 0 ? 'left' : 'right';
    buildCard(side, spec.seatZ + 0.04, `front-${name}`);
    // Four-door classes get rear cards too: armrest, sill pocket, handle and
    // speaker, so the rear cabin is not a bare painted panel above the seat.
    if (spec.doors >= 4) buildCard(side, spec.rearSeatZ + 0.04, `rear-${name}`);
  });

  // ----------------------------------------------------------------- cargo
  const cargo = new THREE.Group();
  cargo.name = `${spec.id}-cargo`;
  group.add(cargo);
  const cargoFloorY = spec.floorY;
  if (spec.id === 'pickup') {
    // The bed is behind the cab: floor, inner walls and tailgate skin, all
    // inside the body's declared bed. The front edge stays clear of the cab so
    // there is a gap band rather than cargo against the backlight.
    const bed = spec.bed || { frontZ: spec.cabinBackZ - 0.1, backZ: spec.cabinBackZ - 1.7, floorY: cargoFloorY + 0.12, wallTopY: cargoFloorY + 0.54 };
    const bedFront = bed.frontZ;
    const bedBack = bed.backZ;
    const bedFloorY = bed.floorY;
    const bedWallTop = bed.wallTopY;
    shell(cargo, spec.width - 0.24, 0.04, Math.abs(bedFront - bedBack), 0.02, interior, [0, bedFloorY, (bedFront + bedBack) / 2]);
    [-1, 1].forEach((side) => {
      shell(cargo, 0.05, bedWallTop - bedFloorY, Math.abs(bedFront - bedBack), 0.02, trimMat, [side * (spec.width / 2 - 0.12), bedFloorY + (bedWallTop - bedFloorY) / 2, (bedFront + bedBack) / 2]);
    });
    shell(cargo, spec.width - 0.24, bedWallTop - bedFloorY, 0.06, 0.02, trimMat, [0, bedFloorY + (bedWallTop - bedFloorY) / 2, bedBack]);
  } else {
    // Boot behind the rear bulkhead: floor, side trims and a parcel shelf.
    const bootFront = spec.cabinBackZ - 0.08;
    const bootBack = spec.cabinBackZ - 0.8;
    shell(cargo, innerWidth - 0.1, 0.03, Math.abs(bootFront - bootBack), 0.01, interior, [0, cargoFloorY + 0.04, (bootFront + bootBack) / 2]);
    [-1, 1].forEach((side) => {
      shell(cargo, 0.05, 0.34, Math.abs(bootFront - bootBack), 0.02, trimMat, [side * (innerWidth / 2 - 0.04), cargoFloorY + 0.2, (bootFront + bootBack) / 2]);
    });
    if (spec.hasRearSeats) {
      shell(cargo, innerWidth - 0.1, 0.02, 0.34, 0.01, headlinerMat, [0, spec.beltY - 0.04, bootFront + 0.16]);
    }
  }

  // ----------------------------------------------------------- instruments
  const instruments = {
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
  };

  const drawCluster = ({ speed, fuel, direction, engine, brake, rpm }) => {
    const { ctx, canvas, texture } = cluster;
    const { width, height } = canvas;
    ctx.fillStyle = '#05090d';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#2a333d';
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, width - 6, height - 6);
    // Speedometer face: tick ring, a tachometer ring inside it, the pale needle
    // and the hub. The old cluster drew two bare arcs and no needle.
    const cx = 70;
    const cy = height / 2;
    const sweep = Math.PI * 1.36;
    const startAngle = Math.PI * 0.82;
    ctx.strokeStyle = '#c8a96a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, startAngle, startAngle + sweep * Math.min(1, speed / 180));
    ctx.stroke();
    ctx.strokeStyle = '#7f8b95';
    ctx.lineWidth = 1.5;
    for (let tick = 0; tick <= 10; tick += 1) {
      const angle = startAngle + (sweep * tick) / 10;
      const inner = tick % 5 === 0 ? 34 : 38;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * 41, cy + Math.sin(angle) * 41);
      ctx.stroke();
    }
    ctx.strokeStyle = '#3d4c57';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 26, startAngle, startAngle + sweep * Math.min(1, Math.max(0, speed) / 220));
    ctx.stroke();
    const needleAngle = startAngle + sweep*Math.min(1,speed/180);
    paintNeedle(ctx,cx,cy,38,needleAngle,{powered:engine==='running',width:2.5});
    ctx.strokeStyle='#546572';ctx.lineWidth=1.5;ctx.beginPath();
    ctx.arc(276,77,23,startAngle,startAngle+sweep);ctx.stroke();
    paintNeedle(ctx,276,77,19,startAngle+sweep*rpm/8000,{powered:engine==='running',acc:'#b6f7ff'});
    ctx.fillStyle = '#c8a96a';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8e4ea';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 44px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(String(speed), width * 0.66, height * 0.5);
    ctx.font = '600 13px "Helvetica Neue", Arial, sans-serif';
    ctx.fillStyle = '#7f8b95';
    ctx.fillText('KM/H', width * 0.66, height * 0.72);
    ctx.textAlign = 'left';
    ctx.fillStyle = direction === 'R' ? '#ffb36b' : '#c8a96a';
    ctx.font = '700 15px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(direction, 14, height - 16);
    ctx.textAlign = 'right';
    ctx.fillStyle = brake ? '#ff7b6d' : '#39434c';
    ctx.fillText('BRAKE', width - 14, height - 16);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#39434c';
    ctx.font = '600 12px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(`FUEL ${Math.round(fuel)}%  ${engine.toUpperCase()}`, 14, 18);
    texture.needsUpdate = true;
  };

  const drawCentre = ({ speed, fuel, direction, engine, radio }) => {
    const { ctx, canvas, texture } = centre;
    const { width, height } = canvas;
    ctx.fillStyle = '#070b10';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#2a3742';
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, width - 6, height - 6);
    ctx.fillStyle = '#c8a96a';
    ctx.font = '700 13px "Helvetica Neue", Arial, sans-serif';
    paintCockpitRadio(ctx,radio,{x:16,y:23,width:220});
    const rows = [
      ['SPEED', `${speed}`],
      ['GEAR', direction],
      ['FUEL', `${Math.round(fuel)}`],
      ['ENGINE', engine.toUpperCase()],
    ];
    rows.forEach(([label, value], index) => {
      const y = 74 + index * 62;
      ctx.fillStyle = '#7f8b95';
      ctx.font = '600 11px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, 18, y);
      ctx.fillStyle = '#dfe9ec';
      ctx.font = '700 20px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(value, width - 18, y);
    });
    texture.needsUpdate = true;
  };

  const update = (vehicle, { speed = 0, fuel = 0, brake = 0, direction = 'N', engine = 'off', radio, rpm } = {}) => {
    const kmh = Math.min(180, Math.max(0, Math.round(Math.abs(Number(speed) || 0) * 3.6)));
    const fuelAmount = Math.min(100, Math.max(0, Number(fuel) || 0));
    const drive = direction === 'D' || direction === 'R' ? direction : 'N';
    const engineState = engine === 'running' ? 'running' : engine === 'stalled' ? 'stalled' : 'off';
    const brakeOn = Number(brake) > 0.05;
    const tach=cockpitTach(speed,engineState,rpm);
    const key = `${kmh}|${Math.round(fuelAmount)}|${drive}|${engineState}|${brakeOn ? 1 : 0}|${tach}|${cockpitRadioKey(radio)}`;
    if (key !== instruments.key) {
      instruments.key = key;
      const state = { speed: kmh, fuel: fuelAmount, direction: drive, engine: engineState, brake: brakeOn, rpm:tach, radio };
      drawCluster(state);
      drawCentre(state);
    }
    instruments.brakeLampMaterial.color.set(brakeOn ? '#ff5a4f' : '#3a1312');
    instruments.engineLampMaterial.color.set(
      engineState === 'running' ? '#5fe0a0' : engineState === 'stalled' ? '#ffb36b' : '#3a2a18',
    );
    instruments.speedKmh = kmh;
    instruments.rpm=tach;
    instruments.radio=radio;
    instruments.fuel = Math.round(fuelAmount);
    instruments.direction = drive;
    instruments.engine = engineState;
    instruments.brake = brakeOn;
    instruments.reversing = drive === 'R';
    return true;
  };

  const cabinLight = new THREE.PointLight('#ffd9b0', 0.9, 2.6, 2);
  cabinLight.name = `${spec.id}-cabin-light`;
  cabinLight.position.set(0, spec.headlinerY - 0.1, spec.seatZ - 0.1);
  group.add(cabinLight);

  mergeDashboard(dashboard);

  return {
    group,
    dashboard,
    doorCards,
    cargo,
    controls: {
      steeringWheel,
      accelerator: acceleratorPad,
      brakePedal: brakePad,
      gearLever: selector,
    },
    instruments,
    cockpitHands,
    wheelGrips: { left: gripLeft, right: gripRight },
    pedalContacts: { brake: contactBrake, accelerator: contactAccelerator },
    update,
    spec,
  };
}

/** Where the gear selector sits: just above the tunnel, not on the floor. */
function cushY(spec) {
  return spec.floorY + 0.3;
}

/** Merge the dashboard's static shells into one mesh per material. */
function mergeDashboard(dashboard) {
  dashboard.updateWorldMatrix(true, true);
  const toLocal = dashboard.matrixWorld.clone().invert();
  const buckets = new Map();
  const merged = [];
  dashboard.traverse((node) => {
    if (!node.isMesh || node.name) return;
    if (Array.isArray(node.material)) return;
    // Rounded boxes are indexed and planes are not: mixing them makes
    // mergeGeometries drop the whole bucket, which silently deleted the dash.
    const clone = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    if (!clone.attributes.uv) {
      const count = clone.attributes.position.count;
      clone.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    clone.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toLocal, node.matrixWorld));
    const list = buckets.get(node.material) || [];
    list.push(clone);
    buckets.set(node.material, list);
    merged.push(node);
  });
  merged.forEach((node) => node.removeFromParent());
  buckets.forEach((geometries, mat) => {
    const geometry = mergeGeometries(geometries, false);
    geometries.forEach((entry) => entry.dispose());
    if (geometry) dashboard.add(new THREE.Mesh(geometry, mat));
  });
}
