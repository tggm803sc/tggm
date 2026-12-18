/**
 * Shared TGG World vehicle definitions.
 *
 * Every vehicle-specific number lives here: body dimensions, seats, door
 * entry/exit, camera poses, collision radius, control tuning and instrument
 * range. The driving, seating, animation, camera and instrument systems read
 * these definitions; none of them branch on a vehicle name.
 *
 * Cameras are local vehicle-space poses. The van values are the authored 2.4
 * poses and must not drift: the vehicle-camera defaults mirror them.
 */

import { MOTORS_CLASSES, MOTORS_ID } from './motors-archetypes.js';

export const VEHICLE_TYPES = Object.freeze({
  CARGO_VAN: 'cargo-van',
  PERFORMANCE_SEDAN: 'performance-sedan',
  COMPACT_SEDAN: 'compact-sedan',
  FAMILY_SEDAN: 'family-sedan',
  SPORTS_COUPE: 'sports-coupe',
  MUSCLE_CAR: 'muscle-car',
  LUXURY_SEDAN: 'luxury-sedan',
  SUV: 'suv',
  PICKUP: 'pickup',
  ELECTRIC_SEDAN: 'electric-sedan',
  MOTORCYCLE: 'motorcycle',
  MOTORS_COUPE: MOTORS_ID.COUPE,
  MOTORS_BANDIT: MOTORS_ID.BANDIT,
  MOTORS_VELVET: MOTORS_ID.VELVET,
  MOTORS_HAULER: MOTORS_ID.HAULER,
  MOTORS_STING: MOTORS_ID.STING,
  MOTORS_SLIDE: MOTORS_ID.SLIDE,
  MOTORS_SONATA: MOTORS_ID.SONATA,
});

const VAN_DRIVER_SEAT = Object.freeze({ x: -0.55, y: 0.14, z: 1.18 });

const VAN_CONFIG = Object.freeze({
    id: VEHICLE_TYPES.CARGO_VAN,
    name: 'Meridian Cargo Van',
    shortName: 'van',
    promptName: 'cargo van',
    bodyStyle: 'cargo van',
    meshName: 'cargo-van',
    source: 'procedural',
    paint: '#e6e2d6',
    dimensions: Object.freeze({
      width: 2.3,
      height: 2.3,
      length: 4.9,
      wheelbase: 3.1,
      wheelRadius: 0.44,
    }),
    seats: Object.freeze([
      Object.freeze({ id: 'driver', label: 'Driver', x: -0.55, y: 0.14, z: 1.18 }),
      Object.freeze({ id: 'passenger', label: 'Passenger', x: 0.55, y: 0.14, z: 1.18 }),
    ]),
    driverSeat: VAN_DRIVER_SEAT,
    driverLean: 0.06,
    entry: Object.freeze({ fromX: -2.15, duration: 0.42 }),
    exit: Object.freeze({ x: -2.6, duration: 0.38 }),
    collision: Object.freeze({ radius: 1.45, halfWidth: 1.15, halfLength: 1.3 }),
    camera: Object.freeze({
      minBoom: 1.55,
      chase: Object.freeze({
        // A rear-follow camera low enough to read the road surface, not the
        // cargo roof: the lens sits just above the cab line and the aim point
        // is well ahead. `lookAhead` is the metres of forward target travel the
        // solver adds at full speed.
        // Raised and aimed further down the road than the original 2.85 m /
        // 6.2 m pairing: at the old height the cargo roof filled the bottom
        // third of the frame and the near lane was hidden behind it.
        position: Object.freeze({ x: 0, y: 3.4, z: -7.0 }),
        zoomZ: -0.25,
        zoomClamp: Object.freeze({ min: -10, max: -7.0 }),
        heightPitch: 0.55,
        target: Object.freeze({ x: 0, y: 1.28, z: 9.5 }),
        targetLift: 1.1,
        lookAhead: 2.6,
        fov: 72,
      }),
      // Tighter chase for threading traffic: closer, lower and further forward
      // so the cab fills more of the frame and the near lane reads clearly.
      chaseClose: Object.freeze({
        // Close follow stays behind the bumper; it no longer rides beside the
        // driver door where the vehicle blocks the road view.
        position: Object.freeze({ x: 0, y: 2.35, z: -4.9 }),
        heightPitch: 0.5,
        target: Object.freeze({ x: 0, y: 1.14, z: 4.8 }),
        lookAhead: 1.6,
        fov: 76,
      }),
      // Pulled-back chase for reading the street ahead: further out, higher and
      // behind the cab, so the van sits small and the road dominates.
      chaseFar: Object.freeze({
        // Elevated city-read camera: centred, well back and aimed down the
        // street so traffic, junctions and upcoming landmarks stay visible.
        position: Object.freeze({ x: 0, y: 4.0, z: -10.6 }),
        heightPitch: 0.5,
        target: Object.freeze({ x: 0, y: 1.2, z: 7.6 }),
        lookAhead: 1.2,
        fov: 68,
      }),
      driver: Object.freeze({
        position: Object.freeze({ x: -4.4, y: 1.72, z: 1.35 }),
        target: Object.freeze({ x: -0.55, y: 1.36, z: 1.28 }),
        heightPitch: 1.6,
        fov: 54,
      }),
      cockpit: Object.freeze({
        eye: Object.freeze({ x: -0.55, y: 1.64, z: 1.22 }),
        aim: Object.freeze({ x: -0.55, y: 1.44, z: 1.22 }),
        heightPitch: 0.16,
        yawScale: 0.75,
        pitchOffset: 0.22,
        pitchScale: 0.5,
        lookDistance: 4,
        fov: 72,
      }),
      // Mounted over the nose, aimed down the road. The body stays visible so
      // the front of the van frames the bottom of the shot.
      hood: Object.freeze({
        position: Object.freeze({ x: -0.55, y: 1.58, z: 2.32 }),
        heightPitch: 0.45,
        yawScale: 0.6,
        pitchScale: 0.5,
        lookDistance: 26,
        fov: 76,
      }),
      // Mounted just inside the rear doors looking back: the reversing view.
      // The lens sits inboard of the 2.45 m body so it can never be outside the
      // rear bumper when the van backs up to a wall.
      rear: Object.freeze({
        position: Object.freeze({ x: 0, y: 1.72, z: -2.42 }),
        heightPitch: 0.45,
        yawScale: 0.6,
        pitchScale: 0.5,
        lookDistance: 26,
        fov: 74,
      }),
      // The passenger rides at the same eye height on the other side of the
      // cab. The van has no hinged doors, so seat access is still a slide.
      seats: Object.freeze({
        passenger: Object.freeze({
          eye: Object.freeze({ x: 0.55, y: 1.64, z: 1.22 }),
          aim: Object.freeze({ x: 0.55, y: 1.44, z: 1.22 }),
          heightPitch: 0.16,
          yawScale: 0.75,
          pitchOffset: 0.22,
          pitchScale: 0.5,
          lookDistance: 4,
          fov: 72,
        }),
      }),
      cinematic: Object.freeze({
        position: Object.freeze({ x: 3.7, y: 1.55, z: 5.35 }),
        target: Object.freeze({ x: -0.55, y: 1.32, z: 1.2 }),
        heightPitch: 0.8,
        drift: 0.8,
        fov: 46,
      }),
    }),
    tuning: Object.freeze({
      maxSpeed: 26,
      reverseSpeed: 7,
      acceleration: 10.5,
      brakeForce: 26,
      engineBrake: 1.6,
      drag: 0.5,
      rollingResistance: 1.1,
      wheelbase: 3.1,
      maxSteer: 0.6,
      steerSpeed: 3.8,
      steerReturn: 5.4,
      grip: 0.94,
      handbrakeYaw: 1.22,
    }),
    instruments: Object.freeze({ cluster: 'analog', maxSpeedKmh: 120 }),
    garageDefaults: Object.freeze({ name: 'Meridian Cargo Van', plate: 'TGG 808', fuel: 82, condition: 100 }),
});

/**
 * Velocity Cycle.
 *
 * A motorcycle is not a shortened car: it has one wheel at each end, a narrow
 * centre line, a handlebar instead of a steering wheel and a two-person saddle.
 * The camera profiles keep the shared mode contract while sitting closer and
 * lower, because a bike's silhouette disappears under a car-sized chase boom.
 */
const MOTORCYCLE_CONFIG = Object.freeze({
  id: VEHICLE_TYPES.MOTORCYCLE,
  name: 'Velocity Cycle',
  shortName: 'motorcycle',
  promptName: 'motorcycle',
  bodyStyle: 'sport motorcycle',
  meshName: 'motorcycle',
  source: 'procedural',
  paint: '#b7322b',
  dimensions: Object.freeze({ width: 0.86, height: 1.28, length: 2.3, wheelbase: 1.6, wheelRadius: 0.31 }),
  seats: Object.freeze([
    Object.freeze({ id: 'driver', label: 'Rider', x: 0, y: 0.74, z: -0.1 }),
    Object.freeze({ id: 'pillion', label: 'Pillion', x: 0, y: 0.8, z: -0.68 }),
  ]),
  driverSeat: Object.freeze({ x: 0, y: 0.74, z: -0.1 }),
  driverLean: 0.12,
  seatFit: Object.freeze({ bodyY: -0.52, bodyPitch: 0, proceduralBodyY: -0.62 }),
  entry: Object.freeze({ fromX: -1.2, duration: 0.32 }),
  exit: Object.freeze({ x: -1.35, duration: 0.28 }),
  collision: Object.freeze({ radius: 0.92, halfWidth: 0.48, halfLength: 1.08 }),
  camera: Object.freeze({
    minBoom: 1.1,
    chase: Object.freeze({
      position: Object.freeze({ x: 0, y: 1.72, z: -3.9 }),
      zoomZ: -0.2,
      zoomClamp: Object.freeze({ min: -5.4, max: -3.9 }),
      heightPitch: 0.5,
      target: Object.freeze({ x: 0, y: 0.82, z: 5.2 }),
      targetLift: 0.75,
      lookAhead: 2.2,
      fov: 74,
    }),
    chaseClose: Object.freeze({
      position: Object.freeze({ x: 0, y: 1.36, z: -2.7 }),
      heightPitch: 0.48,
      target: Object.freeze({ x: 0, y: 0.72, z: 3.4 }),
      lookAhead: 1.4,
      fov: 78,
    }),
    chaseFar: Object.freeze({
      position: Object.freeze({ x: 0, y: 2.25, z: -6.0 }),
      heightPitch: 0.5,
      target: Object.freeze({ x: 0, y: 0.78, z: 5.4 }),
      lookAhead: 1.0,
      fov: 70,
    }),
    driver: Object.freeze({
      position: Object.freeze({ x: -2.05, y: 1.3, z: 0.25 }),
      target: Object.freeze({ x: 0, y: 0.9, z: 0.1 }),
      heightPitch: 1.4,
      fov: 54,
    }),
    cockpit: Object.freeze({
      eye: Object.freeze({ x: 0, y: 1.36, z: 0.28 }),
      aim: Object.freeze({ x: 0, y: 1.18, z: 0.28 }),
      heightPitch: 0.16,
      yawScale: 0.72,
      pitchOffset: 0.22,
      pitchScale: 0.5,
      lookDistance: 4,
      fov: 76,
    }),
    hood: Object.freeze({
      position: Object.freeze({ x: 0, y: 1.32, z: 1.0 }),
      heightPitch: 0.45,
      yawScale: 0.6,
      pitchScale: 0.5,
      lookDistance: 24,
      fov: 78,
    }),
    rear: Object.freeze({
      position: Object.freeze({ x: 0, y: 1.42, z: -1.3 }),
      heightPitch: 0.45,
      yawScale: 0.6,
      pitchScale: 0.5,
      lookDistance: 24,
      fov: 76,
    }),
    seats: Object.freeze({
      pillion: Object.freeze({
        eye: Object.freeze({ x: 0, y: 1.38, z: -0.7 }),
        aim: Object.freeze({ x: 0, y: 1.2, z: 0.3 }),
        heightPitch: 0.16,
        yawScale: 0.72,
        pitchOffset: 0.22,
        pitchScale: 0.5,
        lookDistance: 4,
        fov: 76,
      }),
    }),
    cinematic: Object.freeze({
      position: Object.freeze({ x: 2.2, y: 1.0, z: 3.0 }),
      target: Object.freeze({ x: 0, y: 0.82, z: 0.1 }),
      heightPitch: 0.7,
      drift: 0.55,
      fov: 44,
    }),
  }),
  tuning: Object.freeze({
    maxSpeed: 34,
    reverseSpeed: 5,
    acceleration: 18,
    brakeForce: 30,
    engineBrake: 1.2,
    drag: 0.5,
    rollingResistance: 0.7,
    wheelbase: 1.6,
    maxSteer: 0.5,
    steerSpeed: 6.4,
    steerReturn: 8.2,
    grip: 1.04,
    handbrakeYaw: 1.1,
  }),
  instruments: Object.freeze({ cluster: 'digital', maxSpeedKmh: 200 }),
  garageDefaults: Object.freeze({ name: 'Velocity Cycle', plate: 'TGG 09', fuel: 88, condition: 100 }),
  // A bike leans, it does not roll on springs. `max` is the deepest lean the
  // motion rig will hold (about 32 degrees, a hard but survivable cornering
  // angle) and `rate` is how fast the lean chases the target. The rig writes
  // this into the vehicle group itself, so the rider, the bars and the wheels
  // lean together around the tyre contact line.
  lean: Object.freeze({ max: 0.56, rate: 3.4, stopSpeed: 1.2 }),
});

const SEDAN_CONFIG = Object.freeze({
    id: VEHICLE_TYPES.PERFORMANCE_SEDAN,
    name: 'Meridian GT',
    shortName: 'sedan',
    promptName: 'performance sedan',
    bodyStyle: 'four-door performance sedan',
    meshName: 'performance-sedan',
    source: 'procedural',
    paint: '#1f3a5f',
    dimensions: Object.freeze({
      width: 1.88,
      height: 1.42,
      length: 4.86,
      wheelbase: 3.05,
      wheelRadius: 0.34,
    }),
    seats: Object.freeze([
      Object.freeze({ id: 'driver', label: 'Driver', x: -0.38, y: 0.1, z: 0.26, door: 'front-left' }),
      Object.freeze({ id: 'passenger', label: 'Passenger', x: 0.38, y: 0.1, z: 0.26, door: 'front-right' }),
      Object.freeze({ id: 'rear-left', label: 'Rear left', x: -0.4, y: 0.1, z: -0.72, door: 'rear-left' }),
      Object.freeze({ id: 'rear-right', label: 'Rear right', x: 0.4, y: 0.1, z: -0.72, door: 'rear-right' }),
    ]),
    driverSeat: Object.freeze({ x: -0.38, y: 0.1, z: 0.26 }),
    driverLean: 0.02,
    // Body metrics the shell is built from. `sedan.js` reads these instead of
    // carrying its own invented numbers, so the boot, the cabin and the
    // overhangs stay a sedan: the lid closes at `deckY` across the full width
    // between `bootFrontZ` and `bootBackZ`, and the roof stops at `roofBackZ`,
    // which leaves a deck a sedan has and a pickup does not.
    bodyMetrics: Object.freeze({
      beltY: 0.96,
      deckY: 0.985,
      bootFrontZ: -1.12,
      bootBackZ: -2.34,
      rearOverhang: 0.84,
      roofFrontZ: 0.6,
      roofBackZ: -1.0,
    }),
    // The authored sit clip keeps the standing hip height. A whole-body drop
    // cleared the roof but put the knees and feet through the floor, so the
    // sedan fit now seats the pelvis on a slightly lowered cushion, reclines
    // the pelvis/spine under the low roof, and solves the legs to the pedals or
    // the footwell. No bone is scaled and the original GLB is untouched. The
    // procedural fallback keeps the earlier root drop because its body is taller
    // in the seat than the licensed rig.
    seatFit: Object.freeze({
      bodyY: -0.37,
      bodyPitch: 0,
      proceduralBodyY: -0.54,
      seatCushionDrop: 0.04,
      kneePole: Object.freeze({ x: 0, y: 1, z: 0.15 }),
      pose: Object.freeze({
        driver: Object.freeze({ hips: 0.41, spine: 0.18, spine1: 0.14, spine2: 0.08, chest: 0.08 }),
        // Keep passenger head clearance with normalized rotation blends.
        // This small upper-body recline leaves the fitted hip and feet alone.
        passenger: Object.freeze({ hips: 0.41, spine: 0.18, spine1: 0.14, spine2: 0.08, chest: 0.13 }),
        rear: Object.freeze({ hips: 0.41, spine: 0.18, spine1: 0.14, spine2: 0.08, chest: 0.13 }),
      }),
      feet: Object.freeze({
        passenger: Object.freeze({ forward: 0.38, lift: 0.37, side: 0.12 }),
        'rear-left': Object.freeze({ forward: 0.36, lift: 0.37, side: 0.11 }),
        'rear-right': Object.freeze({ forward: 0.36, lift: 0.37, side: 0.11 }),
      }),
      hands: Object.freeze({
        passenger: Object.freeze({ forward: 0.2, lift: 0.64, side: 0.18 }),
        'rear-left': Object.freeze({ forward: 0.18, lift: 0.62, side: 0.17 }),
        'rear-right': Object.freeze({ forward: 0.18, lift: 0.62, side: 0.17 }),
      }),
    }),
    entry: Object.freeze({ fromX: -1.85, duration: 0.4 }),
    exit: Object.freeze({ x: -2.15, duration: 0.36 }),
    collision: Object.freeze({ radius: 1.18, halfWidth: 0.94, halfLength: 1.49 }),
    camera: Object.freeze({
      minBoom: 1.55,
      chase: Object.freeze({
        // The GT uses the same rear-centred composition as the cargo van, at
        // the height of a low fastback rather than a cargo box.
        position: Object.freeze({ x: 0, y: 2.05, z: -6.9 }),
        zoomZ: -0.25,
        zoomClamp: Object.freeze({ min: -10, max: -6.9 }),
        heightPitch: 0.55,
        target: Object.freeze({ x: 0, y: 0.86, z: 6.0 }),
        targetLift: 0.9,
        lookAhead: 2.6,
        fov: 72,
      }),
      // Same close/far framing as the van, authored against the GT's lower roof
      // and shorter nose.
      chaseClose: Object.freeze({
        position: Object.freeze({ x: 0, y: 1.75, z: -4.9 }),
        heightPitch: 0.5,
        target: Object.freeze({ x: 0, y: 0.82, z: 4.6 }),
        lookAhead: 1.6,
        fov: 76,
      }),
      chaseFar: Object.freeze({
        position: Object.freeze({ x: 0, y: 3.1, z: -10.2 }),
        heightPitch: 0.5,
        target: Object.freeze({ x: 0, y: 0.9, z: 7.4 }),
        lookAhead: 1.2,
        fov: 68,
      }),
      driver: Object.freeze({
        position: Object.freeze({ x: -3.2, y: 1.28, z: 0.55 }),
        target: Object.freeze({ x: -0.38, y: 0.92, z: 0.26 }),
        heightPitch: 1.2,
        fov: 52,
      }),
      cockpit: Object.freeze({
        eye: Object.freeze({ x: -0.38, y: 1.12, z: 0.26 }),
        aim: Object.freeze({ x: -0.38, y: 0.94, z: 0.26 }),
        heightPitch: 0.12,
        yawScale: 0.7,
        pitchOffset: 0.22,
        pitchScale: 0.45,
        lookDistance: 4,
        fov: 70,
      }),
      hood: Object.freeze({
        position: Object.freeze({ x: -0.3, y: 1.16, z: 1.95 }),
        heightPitch: 0.45,
        yawScale: 0.6,
        pitchScale: 0.5,
        lookDistance: 24,
        fov: 74,
      }),
      rear: Object.freeze({
        position: Object.freeze({ x: 0, y: 1.24, z: -2.4 }),
        heightPitch: 0.45,
        yawScale: 0.6,
        pitchScale: 0.5,
        lookDistance: 24,
        fov: 72,
      }),
      // One cockpit pose per passenger seat. The eye sits above its own seat so
      // a rear passenger sees the cabin and the road ahead, not the driver's
      // A-pillar from the wrong side.
      seats: Object.freeze({
        passenger: Object.freeze({
          eye: Object.freeze({ x: 0.38, y: 1.12, z: 0.26 }),
          aim: Object.freeze({ x: 0.38, y: 0.94, z: 0.26 }),
          heightPitch: 0.12,
          yawScale: 0.7,
          pitchOffset: 0.22,
          pitchScale: 0.45,
          lookDistance: 4,
          fov: 70,
        }),
        // The rear eye leans 22 cm forward and 10 cm inboard of the seat:
        // a rear passenger who sits square is staring at the front-seat
        // headrest, so the presentation eye is the lean-in view between the
        // front seats. The body is still seated at z = -0.72.
        'rear-left': Object.freeze({
          eye: Object.freeze({ x: -0.1, y: 1.26, z: -0.5 }),
          aim: Object.freeze({ x: -0.1, y: 1.05, z: -0.5 }),
          heightPitch: 0.12,
          yawScale: 0.7,
          pitchOffset: 0.22,
          pitchScale: 0.45,
          lookDistance: 4,
          fov: 66,
        }),
        'rear-right': Object.freeze({
          eye: Object.freeze({ x: 0.1, y: 1.26, z: -0.5 }),
          aim: Object.freeze({ x: 0.1, y: 1.05, z: -0.5 }),
          heightPitch: 0.12,
          yawScale: 0.7,
          pitchOffset: 0.22,
          pitchScale: 0.45,
          lookDistance: 4,
          fov: 66,
        }),
      }),
      cinematic: Object.freeze({
        position: Object.freeze({ x: 3.4, y: 1.05, z: 4.9 }),
        target: Object.freeze({ x: -0.18, y: 0.72, z: 0.3 }),
        heightPitch: 0.6,
        drift: 0.7,
        fov: 42,
      }),
    }),
    tuning: Object.freeze({
      maxSpeed: 32,
      reverseSpeed: 8,
      acceleration: 12.5,
      brakeForce: 30,
      engineBrake: 1.4,
      drag: 0.44,
      rollingResistance: 0.9,
      wheelbase: 3.05,
      maxSteer: 0.56,
      steerSpeed: 4.4,
      steerReturn: 6,
      grip: 0.97,
      handbrakeYaw: 1.25,
    }),
    instruments: Object.freeze({ cluster: 'digital', maxSpeedKmh: 160 }),
    garageDefaults: Object.freeze({ name: 'Meridian GT', plate: 'TGG GT', fuel: 82, condition: 100 }),
});

/**
 * The rest of the personal collection.
 *
 * Every class is a real vehicle config, not a label: the body it borrows decides
 * which procedural builder runs, and `scale` gives it its own width, height,
 * length, wheelbase, seat positions, entry/exit distance and collision box. The
 * handling is its own `tuning`, which the driving model already reads per
 * vehicle, so a compact sedan and a muscle car do not drive the same.
 *
 * Two procedural bodies carry the nine classes. A body per class is still open;
 * what is not open is nine ids that all secretly spawn the same van.
 */
const VARIANTS = [
  {
    id: VEHICLE_TYPES.COMPACT_SEDAN,
    name: 'Meridian Metro',
    body: VEHICLE_TYPES.PERFORMANCE_SEDAN,
    scale: [0.92, 0.94, 0.88],
    seats: 4,
    paint: '#8d99a6',
    plate: 'TGG 21',
    tuning: { maxSpeed: 24, acceleration: 8.5, grip: 0.96 },
  },
  {
    id: VEHICLE_TYPES.FAMILY_SEDAN,
    camera: Object.freeze({
      ...SEDAN_CONFIG.camera,
      cockpit: Object.freeze({
        ...SEDAN_CONFIG.camera.cockpit,
        portraitEye: SEDAN_CONFIG.camera.cockpit.eye,
        portraitAim: SEDAN_CONFIG.camera.cockpit.aim,
        eye: Object.freeze({x:-.38,y:1.30,z:.26}),
        aim: Object.freeze({x:-.38,y:1.27,z:.26}),
      }),
    }),
    name: 'Meridian Horizon',
    body: VEHICLE_TYPES.PERFORMANCE_SEDAN,
    scale: [0.98, 1.04, 1.02],
    seats: 4,
    paint: '#77857a',
    plate: 'TGG 14',
    tuning: { maxSpeed: 27, acceleration: 9.5, grip: 0.95 },
  },
  {
    id: VEHICLE_TYPES.SPORTS_COUPE,
    name: 'Vortex GT',
    body: VEHICLE_TYPES.PERFORMANCE_SEDAN,
    // Lofted two-door fastback (vehicle-hull.js) with its own fitted cabin.
    bodyId: 'coupe',
    scale: [0.98, 0.82, 0.94],
    seats: 2,
    paint: '#b23a2e',
    plate: 'TGG 33',
    tuning: { maxSpeed: 40, acceleration: 17, maxSteer: 0.5, grip: 1.0 },
  },
  {
    id: VEHICLE_TYPES.MUSCLE_CAR,
    name: 'Ironcrest Rumble',
    body: VEHICLE_TYPES.PERFORMANCE_SEDAN,
    bodyId: 'muscle',
    scale: [1.04, 0.98, 1.06],
    seats: 4,
    paint: '#2b2b2f',
    plate: 'TGG 44',
    tuning: { maxSpeed: 37, acceleration: 15, brakeForce: 26, grip: 0.9, handbrakeYaw: 1.4 },
  },
  {
    id: VEHICLE_TYPES.LUXURY_SEDAN,
    name: 'Crown Regent',
    body: VEHICLE_TYPES.PERFORMANCE_SEDAN,
    scale: [1.02, 1.0, 1.1],
    seats: 4,
    paint: '#1b2430',
    plate: 'TGG 77',
    tuning: { maxSpeed: 30, acceleration: 11, grip: 0.99, steerSpeed: 3.8 },
  },
  {
    id: VEHICLE_TYPES.ELECTRIC_SEDAN,
    name: 'Voltaris Lumen',
    body: VEHICLE_TYPES.PERFORMANCE_SEDAN,
    scale: [1.0, 1.0, 1.04],
    seats: 4,
    paint: '#c8d3d8',
    plate: 'TGG EV',
    tuning: { maxSpeed: 34, acceleration: 20, drag: 0.4, grip: 0.98 },
  },
  {
    id: VEHICLE_TYPES.SUV,
    name: 'Crown Summit',
    body: VEHICLE_TYPES.CARGO_VAN,
    // Lofted four-door SUV shell with a B-pillar and split door/quarter glass.
    bodyId: 'suv',
    scale: [0.98, 1.0, 0.84],
    seats: 2,
    paint: '#3a4a3f',
    plate: 'TGG 51',
    tuning: { maxSpeed: 24, acceleration: 8, grip: 0.93 },
  },
  {
    id: VEHICLE_TYPES.PICKUP,
    name: 'Ironcrest Ranger',
    body: VEHICLE_TYPES.CARGO_VAN,
    // Lofted regular-cab pickup: B-pillar, quarter light and an open load bed.
    bodyId: 'pickup',
    scale: [1.0, 0.9, 1.02],
    seats: 2,
    paint: '#6b4a2f',
    plate: 'TGG 62',
    tuning: { maxSpeed: 26, acceleration: 9.5, grip: 0.92 },
  },
];

const round3 = (value) => Math.round(value * 1000) / 1000;

/** One variant: the body's geometry and cameras, the class's own numbers. */
function deriveVariant(base, spec) {
  const [width, height, length] = spec.scale;
  const seats = base.seats.slice(0, spec.seats).map((seat) =>
    Object.freeze({ ...seat, x: round3(seat.x * width), z: round3(seat.z * length) }),
  );
  if (!seats.some((seat) => seat.id === 'driver') && base.seats[0]) {
    seats.unshift(Object.freeze({ ...base.seats[0], x: round3(base.seats[0].x * width), z: round3(base.seats[0].z * length) }));
  }
  return Object.freeze({
    ...base,
    id: spec.id,
    name: spec.name,
    shortName: spec.id,
    promptName: spec.name.toLowerCase(),
    // `body` picks the config the class derives its numbers from; `bodyId`
    // picks the shell it is built on. They are the same for the shared bodies
    // and differ for the four class-specific shells in `vehicle-bodies.js`.
    bodyId: spec.bodyId || spec.body,
    meshName: spec.id,
    camera: spec.camera || base.camera,
    paint: spec.paint || base.paint,
    meshScale: Object.freeze({ x: width, y: height, z: length }),
    dimensions: Object.freeze({
      width: round3(base.dimensions.width * width),
      height: round3(base.dimensions.height * height),
      length: round3(base.dimensions.length * length),
      wheelbase: round3(base.dimensions.wheelbase * length),
      wheelRadius: round3(base.dimensions.wheelRadius * height),
    }),
    seats: Object.freeze(seats),
    driverSeat: Object.freeze({
      ...base.driverSeat,
      x: round3(base.driverSeat.x * width),
      z: round3(base.driverSeat.z * length),
    }),
    entry: Object.freeze({ fromX: round3(base.entry.fromX * width), duration: base.entry.duration }),
    exit: Object.freeze({ x: round3(base.exit.x * width), duration: base.exit.duration }),
    collision: Object.freeze({
      radius: round3(base.collision.radius * ((width + length) / 2)),
      halfWidth: round3(base.collision.halfWidth * width),
      halfLength: round3(base.collision.halfLength * length),
    }),
    tuning: Object.freeze({
      ...base.tuning,
      wheelbase: round3(base.tuning.wheelbase * length),
      ...spec.tuning,
    }),
    instruments: Object.freeze({ ...base.instruments, maxSpeedKmh: Math.round(base.instruments.maxSpeedKmh * (spec.scale[2] || 1)) }),
    garageDefaults: Object.freeze({ name: spec.name, plate: spec.plate, fuel: 92, condition: 100 }),
  });
}

function motorsVariant(spec) {
  const base=spec.body==='motorcycle'?MOTORCYCLE_CONFIG:spec.body==='cargo-van'?VAN_CONFIG:SEDAN_CONFIG;
  const variant=deriveVariant(base,spec);
  const [sx,sy,sz]=spec.scale;
  const addedRear=spec.id===MOTORS_ID.HAULER?[
    ['rear',.3],['third',-.70],
  ].flatMap(([row,z])=>[-1,1].map(side=>Object.freeze({
    id:`${row}-${side<0?'left':'right'}`,label:`${row==='third'?'Third row':'Rear'} ${side<0?'left':'right'}`,
    x:round3(side*.55*sx),y:round3(.14*sy),z:round3(z*sz),
    door:side<0?'rear-left':'rear-right',
  }))):[];
  const seats=variant.seats.map((seat,i)=>Object.freeze({
    ...seat,y:round3(seat.y*sy),
    ...(spec.bodyId==='motorcycle'?{}:{door:['front-left','front-right','rear-left','rear-right'][i]}),
  }));
  const scalePoint=(p)=>p&&Object.freeze({x:round3(p.x*sx),y:round3(p.y*sy),z:round3(p.z*sz)});
  const camera={...variant.camera,cockpit:Object.freeze({...base.camera.cockpit,
    eye:scalePoint(base.camera.cockpit.eye),aim:scalePoint(base.camera.cockpit.aim),
  })};
  if(addedRear.length){
    const rear=Object.fromEntries(addedRear.map(seat=>[seat.id,Object.freeze({
      ...base.camera.cockpit,eye:Object.freeze({x:seat.x,y:1.60*sy,z:seat.z-.04}),
      aim:Object.freeze({x:seat.x,y:1.42*sy,z:seat.z+.16}),
    })]));
    camera.seats=Object.freeze({...base.camera.seats,...rear});
  }
  return Object.freeze({...variant,motors:spec.motors,bodyStyle:spec.motors.label,
    seats:Object.freeze([...seats,...addedRear]),driverSeat:seats[0],camera:Object.freeze(camera),
    instruments:Object.freeze({...variant.instruments,maxSpeedKmh:Math.ceil(spec.tuning.maxSpeed*3.6/20)*20}),
  });
}

export const VEHICLE_CONFIGS = Object.freeze({
  [VEHICLE_TYPES.CARGO_VAN]: VAN_CONFIG,
  [VEHICLE_TYPES.PERFORMANCE_SEDAN]: SEDAN_CONFIG,
  ...Object.fromEntries(
    VARIANTS.map((spec) => [
      spec.id,
      deriveVariant(spec.body === VEHICLE_TYPES.CARGO_VAN ? VAN_CONFIG : SEDAN_CONFIG, spec),
    ]),
  ),
  // Keep the established car order stable and add the motorcycle as its own
  // body after the shared sedan/van variants.
  [VEHICLE_TYPES.MOTORCYCLE]: MOTORCYCLE_CONFIG,
  ...Object.fromEntries(MOTORS_CLASSES.map(spec=>[spec.id,motorsVariant(spec)])),
});

export const VEHICLE_IDS = Object.freeze(Object.keys(VEHICLE_CONFIGS));

/** Resolve a vehicle definition; unknown ids fall back to the cargo van. */
export function vehicleConfig(id) {
  return VEHICLE_CONFIGS[id] || VEHICLE_CONFIGS[VEHICLE_TYPES.CARGO_VAN];
}

/** True only for an id that has a real definition (no silent fallback). */
export function isVehicleType(id) {
  return Object.prototype.hasOwnProperty.call(VEHICLE_CONFIGS, id);
}

/** The driver seat for a definition or an id. */
export function driverSeatFor(vehicle) {
  const config = typeof vehicle === 'string' ? vehicleConfig(vehicle) : vehicle;
  return (config || vehicleConfig()).driverSeat;
}
