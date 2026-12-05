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

export const VEHICLE_TYPES = Object.freeze({
  CARGO_VAN: 'cargo-van',
  PERFORMANCE_SEDAN: 'performance-sedan',
});

const VAN_DRIVER_SEAT = Object.freeze({ x: -0.55, y: 0.14, z: 1.18 });

export const VEHICLE_CONFIGS = Object.freeze({
  [VEHICLE_TYPES.CARGO_VAN]: Object.freeze({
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
  }),
  [VEHICLE_TYPES.PERFORMANCE_SEDAN]: Object.freeze({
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
        passenger: Object.freeze({ hips: 0.41, spine: 0.18, spine1: 0.14, spine2: 0.08, chest: 0.08 }),
        rear: Object.freeze({ hips: 0.41, spine: 0.18, spine1: 0.14, spine2: 0.08, chest: 0.08 }),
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
  }),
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
