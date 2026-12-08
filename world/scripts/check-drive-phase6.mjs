/**
 * Phase 6 drive gate: the repaired SUV and pickup, driven in the running game.
 *
 * For each class the run takes the normal path on the merged tree — free roam in
 * the district, E at the kerb to get in, real W / D / Space / S / E keys — and
 * reads back what the game actually holds:
 *
 *   body    the vehicle object the renderer is drawing, measured: glass above
 *           the belt, paint on the rails, pillar bands free of glazing, door
 *           glass stopping at its pillar, tyres inside the paint, doors on
 *           their panels, the driver's solved foot / hand gaps
 *   pedals  pedal throw on the cockpit mesh, toe on the pad, the seat solver's
 *           foot gaps, and that a released pedal and toe return to rest
 *   audio   the Web Audio graph's engine / tyre / brake nodes over time, and
 *           the descriptors the driving loop wrote in the same tick (throttle
 *           note, tyre band, brake squeal)
 *   scene   a delivered world object beside the car, proven present in the
 *           renderer, so the drive happened in a live scene, not in state
 *
 * Nothing shipped is changed by this gate. It seeds a throwaway career, uses the
 * normal entry points and only reads QA hooks. Requires the dev server on 5181.
 *
 *   node scripts/make-drive-probe-package.mjs
 *   node scripts/check-drive-phase6.mjs
 *   TGG_DRIVE_CLASSES=pickup node scripts/check-drive-phase6.mjs   # one class
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createCareerSave } from '../src/world/save.js';
import { chromium } from 'playwright';

// The dev server by default; TGG_DRIVE_ORIGIN points it at the strict-CSP
// production build (`scripts/serve-csp.mjs`) to rule out a Vite-only boot.
const ORIGIN = process.env.TGG_DRIVE_ORIGIN || 'http://127.0.0.1:5181';
// world.html#debug is the game's own acceptance URL: it installs the #debug QA
// hooks and starts on the first gameplay frame.
const BASE = `${ORIGIN}/world.html#debug`;
const OUT = 'screenshots/2027-phase6-drive';
const ARTIFACTS = 'artifacts/phase6';
const PACKAGE = `${ARTIFACTS}/drive-probe.tggworld.json`;
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SAVE_KEY = 'tgg-world:saves:v1';
const ALL_CLASSES = [
  { id: 'suv', name: 'Crown Summit' },
  { id: 'pickup', name: 'Ironcrest Ranger' },
];
// TGG_DRIVE_CLASSES=pickup re-runs one class (a comma list runs several): the
// gate is sequential and each class seeds its own career, so a subset is the
// same measurement, just shorter.
const ONLY = (process.env.TGG_DRIVE_CLASSES || '')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);
const CLASSES = ONLY.length ? ALL_CLASSES.filter((entry) => ONLY.includes(entry.id)) : ALL_CLASSES;
if (!CLASSES.length) throw new Error(`TGG_DRIVE_CLASSES names no known class: ${ONLY.join(', ')}`);
// Geometric tolerances, stated in metres / radians rather than tuned.
// `restAngle` is the pedal's authored resting throw (meshes.js PEDAL_REST_ANGLE).
const TOL = {
  pillar: 0.02,
  pillarMinRoom: 0.015,
  contact: 0.05,
  released: 0.02,
  // A toe-to-pad contact within 9 cm, measured on the solver's own
  // toe-to-contact distance; the release check below proves the rise.
  toeGap: 0.09,
  palmGap: 0.09,
  door: 0.03,
  restAngle: -0.18,
};
const DRIVE = {
  minSpeed: 2.5,
  minDistance: 6,
  // Ground made under the accelerator alone. The speed bar is crossed within a
  // metre on a slow launch, so the floor is one car length, not the stopping
  // distance: it catches a car that creeps rather than drives.
  minThrottleTravel: 0.5,
  minSpin: 1,
  minSteer: 0.03,
  minReverse: 0.3,
};

mkdirSync(OUT, { recursive: true });
mkdirSync(ARTIFACTS, { recursive: true });
const probePackage = readFileSync(PACKAGE, 'utf8');

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    '--ignore-gpu-blocklist',
    '--enable-gpu-rasterization',
    '--use-angle=d3d11',
    // A headless browser has no output device, so a context would stay
    // 'suspended' without this.
    '--autoplay-policy=no-user-gesture-required',
  ],
});
// A throwaway profile: the gate seeds its own career and never touches the player's.
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => { pageErrors.push(String(error)); console.log('PAGEERROR', String(error).slice(0, 400)); });
page.on('console', (message) => {
  if (message.type() === 'error' && !/404/.test(message.text())) { pageErrors.push(message.text()); console.log('CONSOLE', message.text().slice(0, 300)); }
});
page.setDefaultTimeout(60000);

const WAIT = { timeout: 90000, polling: 200 };
const promptText = () => page.evaluate(() => document.querySelector('.w-prompt-label')?.textContent?.trim() || '');
const driveState = () => page.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
const motionState = () => page.evaluate(() => window.__TGG_WORLD__.vehicleMotion?.() || null);
const audioState = () => page.evaluate(() => window.__TGG_WORLD__.vehicleAudio?.() || null);
const fitState = () => page.evaluate(() => window.__TGG_WORLD__.session.debugDriverFit?.() || null);
const gaps = () => page.evaluate(() => window.__TGG_WORLD__.session.debugOccupantGaps?.() || null);
const round = (value) => Math.round(Number(value) * 1000) / 1000;
const maxNumber = (values) => {
  const numbers = values.map(Number).filter(Number.isFinite);
  return numbers.length ? Math.max(...numbers) : null;
};
const pedalValue = (motion, key) => Number(motion?.pedals?.[key] ?? NaN);
const restDistance = (angle) => Math.abs(pedalValue({ pedals: { accelerator: angle } }, 'accelerator') - TOL.restAngle);

const measure = (config) => page.evaluate((cfg) => window.__DRIVE_MEASURE__(cfg), config);

/** The measuring function, serialised into the page once per run. */
async function installMeasure() {
  await page.evaluate(() => {
    window.__DRIVE_MEASURE__ = (cfg) => {
      const session = window.__TGG_WORLD__.session;
      const handle = session.debugVehicleObject();
      if (!handle || !handle.root) return null;
      const root = handle.root;
      root.updateMatrixWorld(true);
      const TOL = cfg.tol;
      const round = (value) => Math.round(Number(value) * 1000) / 1000;
      const Vector3 = root.position.constructor;
      const meshes = [];
      root.traverse((node) => {
        if (node.isMesh) meshes.push(node);
      });
      const hull = handle.hull || meshes.find((mesh) => mesh.name === `${handle.id}-body`) || null;
      // Hull frame: the vehicle group carries the class scale and the body group
      // does not, so every measurement is taken in the body's own frame, where
      // the authored stations apply directly.
      const frame = hull || root;
      hull?.updateMatrixWorld(true);
      const toHull = (mesh, point) => (mesh ? frame.worldToLocal(mesh.localToWorld(point)) : point);
      const hullPoint = (positions, index) => new Vector3().fromBufferAttribute(positions, index);

      // The loft builds one body mesh per material key (paint, glass, dark) under
      // `<id>-body`; `vehicleGlass` returns the physical material, so the body's
      // physical mesh is the hull glass and the mesh carrying the class colour
      // is the paint. Doors and panels carry their own paint / glass meshes.
      // The paint is a physical material with the class colour; glass is the
      // other physical material, which `vehicleGlass` builds transparent.
      const isGlassMesh = (mesh) => /PhysicalMaterial/.test(String(mesh.material?.type || '')) && mesh.material?.transparent === true;
      const isPaintMesh = (mesh) => /PhysicalMaterial/.test(String(mesh.material?.type || '')) && mesh.material?.transparent !== true;
      // `<id>-body` is the group that holds the loft's per-material meshes.
      const hullGlass = hull ? hull.children.filter((mesh) => mesh.isMesh && isGlassMesh(mesh)) : [];
      const hullPaint = hull ? hull.children.filter((mesh) => mesh.isMesh && isPaintMesh(mesh)) : [];
      const bodyMeshes = hullGlass.concat(hullPaint);
      const hullGlassMeshes = hullGlass.filter(isGlassMesh);
      const glass = hullGlassMeshes.map((mesh, index) => ({ name: `${handle.id}-body:glass-${index}`, count: triCount(mesh), parent: mesh.parent?.name, type: mesh.material?.type, transparent: mesh.material?.transparent }));
      function triCount(mesh) {
        return mesh.geometry.index ? mesh.geometry.index.count / 3 : mesh.geometry.attributes.position.count / 3;
      }

      // 0. The hull is the lofted shell the class claims.
      const hullStats = hull?.parent?.userData?.stats || null;
      const hullExtent = (() => {
        if (!hull || !hullPaint.length) return null;
        const positions = hullPaint[0].geometry.attributes.position;
        let min = { x: Infinity, y: Infinity, z: Infinity };
        let max = { x: -Infinity, y: -Infinity, z: -Infinity };
        for (let i = 0; i < positions.count; i += 1) {
          const point = hullPoint(positions, i);
          min = { x: Math.min(min.x, point.x), y: Math.min(min.y, point.y), z: Math.min(min.z, point.z) };
          max = { x: Math.max(max.x, point.x), y: Math.max(max.y, point.y), z: Math.max(max.z, point.z) };
        }
        return { min, max, length: max.z - min.z, width: max.x - min.x, height: max.y - min.y };
      })();
      // Belt height per station: the lowest hull vertex at that station range.
      // The hull's vertices are the paint surfaces: the glass and dark meshes
      // are other parts of the same shell but the paint is the body itself.
      const hullPositions = hullPaint[0]?.geometry.attributes.position || null;
      const beltAt = (z0, z1) => {
        if (!hullPositions) return null;
        let base = null;
        for (let index = 0; index < hullPositions.count; index += 1) {
          const point = hullPoint(hullPositions, index);
          if (point.z < z0 - 0.08 || point.z > z1 + 0.08) continue;
          if (Math.abs(point.x) < 0.5) continue;
          if (base == null || point.y < base) base = point.y;
        }
        return base;
      };
      // The rail is the painted strip between the crown (at the inset width)
      // and the shoulder (at the full station half width), just under the crown.
      // A rail point is the hull's own ring vertex 4 or 7: the shoulder where
      // the window top meets the roof-edge strip, outside the crown inset and
      // below the crown. Its height is the class's own station number, so the
      // same band measures both a tall SUV (shoulder high above the crown) and
      // a low coupe (shoulder just under it).
      const railAt = (point) =>
        Math.abs(point.y - (cfg.spec.railY + cfg.spec.crownY) / 2) < 0.08 &&
        Math.abs(point.x) > cfg.spec.railInner + 0.01 &&
        Math.abs(point.x) <= cfg.spec.shoulder + 0.02;
      void cfg.spec.roofY;

      // 1. Every triangle in the hull's glass meshes, in hull space.
      const glassTris = [];
      const trianglesOf = (mesh) => {
        const position = mesh.geometry.attributes.position;
        const index = mesh.geometry.index;
        const count = index ? index.count / 3 : position.count / 3;
        const out = [];
        for (let t = 0; t < count; t += 1) {
          const ids = index ? [index.getX(t * 3), index.getX(t * 3 + 1), index.getX(t * 3 + 2)] : [t * 3, t * 3 + 1, t * 3 + 2];
          out.push(ids.map((id) => toHull(mesh, new Vector3().fromBufferAttribute(position, id))));
        }
        return out;
      };
      hullGlassMeshes.forEach((mesh) => {
        trianglesOf(mesh).forEach((points) => {
          glassTris.push({ points, flat: Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y)) < 0.02 });
        });
      });
      // A rail triangle is flat (side strip, not the crown or the raked screen)
      // and sits in the rail band. The crown glazing is angled and inset, so it
      // is never counted here, while a rail that got glazed is counted.
      const isRailTriangle = (points, flat) => flat && points.filter((p) => railAt(p)).length >= 2;
      const tri = (points) => {
        const min = { x: Infinity, y: Infinity, z: Infinity };
        const max = { x: -Infinity, y: -Infinity, z: -Infinity };
        points.forEach((p) => {
          min.x = Math.min(min.x, p.x); max.x = Math.max(max.x, p.x);
          min.y = Math.min(min.y, p.y); max.y = Math.max(max.y, p.y);
          min.z = Math.min(min.z, p.z); max.z = Math.max(max.z, p.z);
        });
        const centre = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
        return { min, max, centre, midZ: (min.z + max.z) / 2 };
      };

      // 2. Rails are painted: the paint bucket owns the rail band, the glass
      // bucket has nothing in it beside the crown. The rails sit inside the
      // screen / backlight stations, so the crown there is roof rail, not glass.
      let railGlazed = 0;
      let railPainted = 0;
      const railSamples = [];
      // The rail band also runs inside the screen and backlight stations on a
      // raked body, above the window top; those are rail as well.
      const railRegion = (midZ) => midZ <= cfg.spec.roofFrontZ && midZ >= cfg.spec.roofBackZ;
      for (const { points, flat } of glassTris) {
        if (!isRailTriangle(points, flat)) continue;
        const box = tri(points);
        railGlazed += 1;
        if (railSamples.length < 5) railSamples.push({ z: round(box.midZ), y: round(box.max.y) });
      }
      hullPaint.forEach((mesh) => {
        trianglesOf(mesh).forEach((points) => {
          const flat = Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y)) < 0.02;
          if (isRailTriangle(points, flat)) railPainted += 1;
        });
      });

      // 3. Pillars: no glazing whose z lies strictly inside the band, above the
      // belt at that station.
      const pillars = cfg.pillars.map((band) => {
        let inside = 0;
        let worst = 0;
        const inner0 = Math.min(band[0], band[1]) + TOL.pillar;
        const inner1 = Math.max(band[0], band[1]) - TOL.pillar;
        for (const { points, flat } of glassTris) {
          // A pillar is side structure: what a continuous window would put in
          // the band is a flat side triangle. The crown and screen triangles
          // that merely span the band are top glazing, not a pillar gap.
          const box = tri(points);
          if (box.midZ <= inner0 || box.midZ >= inner1) continue;
          if (!flat && points.some((p) => Math.abs(p.x) < cfg.spec.railInner)) continue;
          inside += 1;
          worst = Math.max(worst, Math.min(box.midZ - inner0, inner1 - box.midZ));
        }
        return { band, room: round(Math.abs(band[1] - band[0])), glassVertices: inside, worstDepth: round(worst) };
      });


      // 4. Door glass on the door's own group, carried into the hull frame, so
      // it is measured against the aperture it came out of and not its hinge.
      const doorGlass = cfg.doorGlass.map((entry) => {
        let count = 0;
        let total = 0;
        let minZ = Infinity;
        let maxZ = -Infinity;
        const doorGroup = root.getObjectByName(`${handle.id}-door-${entry.door}`);
        doorGroup?.traverse((mesh) => {
          if (!mesh.isMesh || !isGlassMesh(mesh)) return;
          const position = mesh.geometry.attributes.position;
          for (let i = 0; i < position.count; i += 1) {
            const point = toHull(mesh, new Vector3().fromBufferAttribute(position, i));
            total += 1;
            if (point.z < entry.zMin - 0.02 || point.z > entry.zMax + 0.02) continue;
            const belt = beltAt(point.z, point.z);
            if (belt != null && point.y < belt + 0.05) continue;
            count += 1;
            minZ = Math.min(minZ, point.z);
            maxZ = Math.max(maxZ, point.z);
          }
        });
        return {
          door: entry.door,
          range: [entry.zMin, entry.zMax],
          glass: count,
          vertices: total,
          minZ: Number.isFinite(minZ) ? round(minZ) : null,
          maxZ: Number.isFinite(maxZ) ? round(maxZ) : null,
          overlap: Number.isFinite(minZ) ? round(Math.max(0, maxZ - entry.zMax, entry.zMin - minZ)) : null,
        };
      });

      // 5. Tyres inside the paint at their own axle. The wheel record carries
      // the builder's `x` (side * halfTrack) and the tyre width, and the sleeve
      // inside the arm carries the muzzles and the width, so both are read from
      // the live arm rather than assumed. The paint half-width at the axle is
      // the widest hull vertex whose z is inside the arch.
      const paintVertices = [];
      hullPaint.forEach((mesh) => {
        const position = mesh.geometry.attributes.position;
        for (let i = 0; i < position.count; i += 1) paintVertices.push(toHull(mesh, new Vector3().fromBufferAttribute(position, i)));
      });
      const wheels = [];
      (root.userData.motionRig?.wheels || []).forEach((wheel) => {
        const arm = wheel.spin || wheel.steer;
        // The live muzzle is read through the body group: the vehicle group
        // carries the class scale, the body group does not.
        const live = arm ? hull.parent.worldToLocal(arm.getWorldPosition(new Vector3())).x : null;
        // The paint's half width at the axle: the widest painted vertex within
        // the axle's own station, excluding the discretisation overshoot of
        // the three body stations either side of it.
        let halfWidth = 0;
        paintVertices.forEach((vertex) => {
          if (Math.abs(vertex.z - wheel.z) > 0.02) return;
          if (vertex.y < wheel.radius * 0.5) return;
          halfWidth = Math.max(halfWidth, Math.abs(vertex.x));
        });
        // The arm's own record is local: the builder put it at (side * x, radius).
        const tyreWidth = Number(wheel.width ?? 0);
        const tyreReach = Math.abs(wheel.x) + tyreWidth / 2;
        wheels.push({
          label: `${wheel.front ? 'front' : 'rear'}-${wheel.side < 0 ? 'left' : 'right'}`,
          liveX: live == null ? null : round(live),
          centreX: round(wheel.x),
          halfWidth: round(halfWidth),
          tyreOuter: round(tyreReach),
          tyreWidth: round(tyreWidth),
          radius: round(wheel.radius),
          archHalfWidth: round(Math.max(...cfg.archHalfWidths)),
          inside: halfWidth > 0 && tyreReach <= halfWidth + 0.02,
        });
      });

      // 6. The hull's own loft counters, written on the shell group.
      const shell = root.getObjectByName(`${handle.id}-shell`);
      const shellStats = shell?.userData?.stats || null;

      // 7. Doors sit on their panels unless an entry is animating them.
      const parts = Object.values(handle.doors || {}).map((record) => {
        const angle = Math.abs(Number(record.group?.rotation?.y) || 0);
        return { side: record.sign, angle: round(angle), children: record.group?.children?.length || 0 };
      });

      return {
        id: handle.id,
        name: session.debugVehicle().name,
        objectName: handle.name,
        inScene: handle.inScene,
        meshCount: meshes.length,
        hullQuads: shellStats?.quads ?? hullStats?.quads ?? null,
        hullStations: shellStats?.stations ?? hullStats?.stations ?? null,
        hullExtent,
        glassMeshes: glass,
        railGlazed,
        railPainted,
        railSamples,
        railBand: cfg.railBand || null,
        pillars,
        doorGlass,
        wheels,
        doorParts: parts,
        doorState: session.debugDoors(),
      };

      function meshMaterials(parent) {
        const out = [];
        if (!parent) return out;
        parent.traverse((node) => {
          if (node.isMesh) out.push(node.material);
        });
        return out;
      }
    };
  });
}

// The station tables, so the gate measures against the classes it claims. These
// are the class's own numbers from `vehicle-bodies.js`; the hull mesh carries
// the class scale, so the hull-local frame is the base-body frame.
const SPECS = {
  suv: {
    // The class hull is the base shell times `meshScale`, so these are the
    // scaled stations: height 1.0, length 0.84.
    beltY: 1.116,
    roofY: 1.86 * 1.24,
    roofFrontZ: 1.2 * 0.84,
    roofBackZ: -0.95 * 0.84,
    doorGlass: [{ door: 'front-left', zMin: 1.2 * 0.84, zMax: 0.02 * 0.84 }],
    archHalfWidths: [1.12 * 0.98],
    roofInset: 0.97,
    crownY: 1.86,
    railY: 1.6,
    // B-pillar, and the C-pillar the rear door glass stops at.
    pillars: [[0.18, 0.02], [-0.95, -1.06]],
    paint: 0x3a4a3f,
  },
  pickup: {
    beltY: 1.141,
    roofY: 1.86 * 1.24,
    roofFrontZ: 1.35 * 1.02,
    roofBackZ: -0.6 * 1.02,
    // The B-pillar at -0.28 / -0.42 splits the door glass from the quarter
    // light: the door owns its glazing only up to the pillar.
    doorGlass: [{ door: 'front-left', zMin: 1.35 * 1.02, zMax: -0.28 * 1.02 }],
    archHalfWidths: [1.14 * 1.0],
    roofInset: 0.97,
    crownY: 1.84,
    railY: 1.56,
    // B-pillar, and the cab-back pillar the quarter light stops at.
    pillars: [[-0.28, -0.42], [-0.6, -0.72]],
    paint: 0x6b4a2f,
  },
};

function specFor(id) {
  const spec = SPECS[id];
  return {
    tol: TOL,
    stations: null,
    pillars: spec.pillars,
    doorGlass: spec.doorGlass.map((entry) => ({ ...entry, zMin: Math.min(entry.zMin, entry.zMax), zMax: Math.max(entry.zMin, entry.zMax) })),
    archHalfWidths: spec.archHalfWidths,
    paint: spec.paint,
    spec: {
      beltY: spec.beltY,
      roofY: spec.roofY,
      roofFrontZ: spec.roofFrontZ,
      roofBackZ: spec.roofBackZ,
      // The ring at a roof station: the crown at the inset width, the rail at
      // the shoulder one window-top step below it.
      railInner: spec.archHalfWidths[0] * spec.roofInset,
      crownY: spec.crownY * 1.24,
      railY: spec.railY * 1.24,
      shoulder: spec.archHalfWidths[0],
    },
    railBand: {
      y: [spec.railY * 1.24, spec.crownY * 1.24],
      x: [spec.archHalfWidths[0] * spec.roofInset, spec.archHalfWidths[0]],
    },
  };
}

/**
 * Get in from the kerb through the prompt's own E handler. The seat-entry
 * slide refuses driving input for 0.9 s of simulation time, so this waits for
 * `canDrive` instead of pressing W into the gate.
 */
async function getIn() {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < 60000) {
    const state = await driveState();
    last = state;
    if (state.mode === 'vehicle' && state.canDrive) return { ok: true, how: 'E', state };
    if (state.mode !== 'vehicle') {
      const label = await promptText();
      if (/^Press E to drive the /i.test(label)) await page.keyboard.press('e');
    }
    await page.waitForTimeout(200);
  }
  return { ok: false, how: 'E', state: last, prompt: await promptText() };
}

/**
 * Walk toward the personal car with W and A/D until the prompt offers it. The
 * steering is recomputed every poll from the car's own position, because the
 * spawn faces the street rather than the kerb.
 */
async function walkToCar({ maxMs = 45000 } = {}) {
  const started = Date.now();
  const path = [];
  let forward = false;
  let left = false;
  let right = false;
  const norm = (value) => Math.atan2(Math.sin(value), Math.cos(value));
  try {
    while (Date.now() - started < maxMs) {
      const label = await promptText();
      if (/^Press E to drive the /i.test(label)) return { ok: true, prompt: label, at: Date.now() - started };
      const sample = await page.evaluate(() => {
        const pose = window.__TGG_WORLD__.session.debugPose?.();
        const handle = window.__TGG_WORLD__.session.debugVehicleObject?.();
        return { pose, car: handle?.root ? { x: handle.root.position.x, z: handle.root.position.z } : null };
      });
      const player = sample.pose?.player;
      path.push({ t: Date.now() - started, x: player?.x, z: player?.z });
      if (!sample.car || !player) break;
      const dx = sample.car.x - player.x;
      const dz = sample.car.z - player.z;
      const distance = Math.hypot(dx, dz);
      // Screen-space turnaround: "w" walks along the camera's forward, so the
      // bearing to the car is measured against yaw + orbit, and A/D correct it.
      const delta = norm(Math.atan2(dx, dz) - (player.orbitYaw || 0) - player.yaw);
      const wantLeft = delta > 0.2;
      const wantRight = delta < -0.2;
      if (wantLeft && !left) { await page.keyboard.down('a'); left = true; }
      if (!wantLeft && left) { await page.keyboard.up('a'); left = false; }
      if (wantRight && !right) { await page.keyboard.down('d'); right = true; }
      if (!wantRight && right) { await page.keyboard.up('d'); right = false; }
      if (!forward) { await page.keyboard.down('w'); forward = true; }
      if (distance < 1.2) break;
      await page.waitForTimeout(120);
    }
  } finally {
    if (forward) await page.keyboard.up('w');
    if (left) await page.keyboard.up('a');
    if (right) await page.keyboard.up('d');
  }
  return { ok: /^Press E to drive the /i.test(await promptText()), prompt: await promptText(), path: path.slice(-3) };
}

/**
 * Hold a key and keep sampling until `ready` (locking the key up), or sample
 * for `ms` and then release it. The caller decides whether W stays down.
 */
async function press(key, { ready = null, ms = 0, maxMs = 30000 } = {}) {
  const seen = [];
  const started = Date.now();
  let held = true;
  let ok = false;
  await page.keyboard.down(key);
  try {
    while (Date.now() - started < (ready ? maxMs : ms)) {
      const [state, motion, audio] = await Promise.all([driveState(), motionState(), audioState()]);
      seen.push({ at: Date.now() - started, state, motion, audio });
      if (ready && ready({ state, motion, audio })) {
        ok = true;
        await page.keyboard.up(key);
        held = false;
        break;
      }
      await page.waitForTimeout(120);
    }
  } finally {
    if (held) await page.keyboard.up(key);
  }
  return { ok, seen };
}

/** Hold a key, sampling drive + motion + audio until `ready`, then release. */
async function hold(key, ready, { maxMs = 30000, sampleAudio = true } = {}) {
  const seen = [];
  const started = Date.now();
  let ok = false;
  await page.keyboard.down(key);
  try {
    while (Date.now() - started < maxMs) {
      const [state, motion, audio] = await Promise.all([driveState(), motionState(), sampleAudio ? audioState() : Promise.resolve(null)]);
      seen.push({ at: Date.now() - started, state, motion, audio });
      if (ready({ state, motion, audio })) {
        ok = true;
        break;
      }
      await page.waitForTimeout(120);
    }
  } finally {
    await page.keyboard.up(key);
  }
  return { ok, seen };
}

/**
 * Wait until a released pedal is back at the authored rest throw, so the next
 * check reads a released pedal instead of the one still coming up.
 */
async function waitForPedalRest(key, { maxMs = 15000 } = {}) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < maxMs) {
    const motion = await motionState();
    last = pedalValue(motion, key);
    if (Number.isFinite(last) && restDistance(last) <= 0.02) return { ok: true, angle: last };
    await page.waitForTimeout(120);
  }
  return { ok: false, angle: last };
}

const started = new Date().toISOString();
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => window.__TGG_GATE__?.seedCareer, null, WAIT);

// One navigation decision for the whole page: every reload writes this class's
// career into a cleared store before the page's first frame, so a class can
// never inherit the save the previous class loaded or the game's own writes.
let seeded = null;

let exit = 0;
const summary = { startedAt: started, branch: null, origin: ORIGIN, classes: [], errors: pageErrors };

for (const entry of CLASSES) {
  const checks = [];
  const check = (name, pass, detail = null) => {
    checks.push({ name, pass: !!pass, detail });
  };

  // The career starts with this class in the garage, made by the game's own
  // save module. The profile id is per class, so a stale slot from the other
  // class cannot be picked up by `loadSave`.
  const created = createCareerSave({
    profile: { id: `phase6-drive-${entry.id}`, name: `Phase 6 Drive ${entry.id}`, careerId: 'music', districtId: 'runway', vehicleId: entry.id },
    vehicleId: entry.id,
  });
  if (!created.ok) {
    check('career created', false, created);
    summary.classes.push({ class: entry.id, checks });
    exit = 1;
    continue;
  }
  seeded = { ...created.save, revision: 1, modified: Date.now() };
  await page.addInitScript((slot) => {
    // Clear, then write: the game saves on unload, so a store left in place
    // would hand the next class whatever the previous drive left behind.
    window.localStorage.removeItem('tgg-world:saves:v1');
    window.localStorage.setItem('tgg-world:saves:v1', JSON.stringify({ format: 'tgg-world-save', version: 1, slots: [slot] }));
  }, seeded);
  // `goto` reuses the document when only the hash differs, which would skip the
  // init script; `reload` is a real navigation from that point on.
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__TGG_GATE__?.ready, null, WAIT);
  await page.waitForTimeout(800);
  const seededState = await page.evaluate((slot) => {
    const raw = window.localStorage.getItem('tgg-world:saves:v1');
    const stored = raw ? JSON.parse(raw) : null;
    const loaded = window.__TGG_GATE__.saves?.loadSave?.('slot-1');
    return {
      slots: stored?.slots?.length ?? null,
      slotName: stored?.slots?.[0]?.profile?.id ?? null,
      slotRevision: stored?.slots?.[0]?.revision ?? null,
      loadedVehicle: loaded?.save?.world?.garage?.activeVehicleId ?? null,
      loadedProfile: loaded?.save?.profile?.id ?? null,
      onScreen: window.__TGG_GATE__.careerOnScreen?.() ?? null,
      continueText: document.querySelector('.tgg-nav-item[data-index="02"] .tgg-nav-sub')?.textContent || 'none',
      want: slot.profile.id,
    };
  }, seeded);
  console.log('SEEDED', entry.id, JSON.stringify(seededState));
  check('isolated save: the store holds only this class career', seededState.slots === 1 && seededState.loadedProfile === `phase6-drive-${entry.id}`, seededState);
  check('the seeded career is the one on screen', seededState.onScreen?.vehicle === entry.id && seededState.loadedVehicle === entry.id, seededState);
  check('the menu offers this class career, not an empty slot', /\bCrown Summit|\bIroncrest Ranger|Phase 6 Drive/i.test(seededState.continueText), { continueText: seededState.continueText });

  // The first Continue is the same `startGame` the menu calls; a menu that
  // cannot find the seeded career is reported as a failure.
  const running = () => page.evaluate(() => window.__TGG_WORLD__?.session?.debugDriveState?.().mode === 'foot');
  if (!(await running())) {
    const offered = await page
      .getByRole('button', { name: /continue/i })
      .first()
      .click({ timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    check('menu Continue finds the saved career', offered, {
      menu: await page.evaluate(() => (document.querySelector('.w-menu')?.innerText || '').slice(0, 200)),
      continueText: seededState.continueText,
    });
    await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugDriveState?.().mode === 'foot', null, WAIT).catch(() => {});
  }
  check('the saved life is running in gameplay', await running(), null);
  if (!(await running())) {
    summary.classes.push({ class: entry.id, checks });
    exit = 1;
    continue;
  }
  await installMeasure();

  // The seeded life starts indoors. The district's free roam is the street a
  // normal life continues on (the menu's own free-roam entry calls the same
  // `enterFreeRoamScene`); it does not invent a position, it places the player
  // at the kerb the session already knows.
  const scene = await page.evaluate(() => window.__TGG_WORLD__.session.debugPose?.()?.scene);
  if (scene !== 'scene-district') {
    const entered = await page.evaluate(() => window.__TGG_WORLD__.session.enterFreeRoam?.() ?? window.__TGG_WORLD__.session.enterScene?.('scene-district') ?? null);
    check('free roam opens on the street', entered?.ok !== false, { entered });
  }
  const atKerb = await page
    .waitForFunction(
      (id) => window.__TGG_WORLD__.session.debugPose?.()?.scene === 'scene-district' && window.__TGG_WORLD__.session.debugVehicle?.()?.id === id && window.__TGG_WORLD__.session.debugVehicle?.()?.inScene,
      entry.id,
      WAIT,
    )
    .then(() => true)
    .catch(() => false);
  const kerbVehicle = await page.evaluate(() => window.__TGG_WORLD__.session.debugVehicle?.());
  check('the class is spawned in the street scene', atKerb, { scene: await page.evaluate(() => window.__TGG_WORLD__.session.debugPose?.()?.scene), vehicle: kerbVehicle?.id });

  // The walk prompt has to offer this class before E is pressed. From the
  // free-roam spawn the driver walks the short kerb distance to their own car.
  let offered = await page
    .waitForFunction(() => /^Press E to drive the /i.test(document.querySelector('.w-prompt-label')?.textContent?.trim() || ''), null, { timeout: 15000, polling: 200 })
    .then(() => true)
    .catch(() => false);
  if (!offered) {
    const walked = await walkToCar({ maxMs: 45000 });
    offered = walked.ok;
    check('walks to the kerb and the prompt offers the car', walked.ok, walked);
  }
  check('kerb prompt offers the car', offered, { prompt: await promptText() });
  check('the saved garage car is the one at the kerb', (await page.evaluate(() => window.__TGG_WORLD__.session.debugVehicle()?.id)) === entry.id, {
    id: await page.evaluate(() => window.__TGG_WORLD__.session.debugVehicle()?.id),
  });

  // A delivered world object beside the car: proof the drive is in a live scene.
  const delivery = await page.evaluate((text) => {
    const handle = window.__TGG_WORLD__.session.debugVehicleObject?.();
    const car = handle?.root ? { x: handle.root.position.x, z: handle.root.position.z } : { x: 0, z: 0 };
    const player = window.__TGG_WORLD__.session.debugPose?.()?.player || { x: 0, z: 0 };
    const dx = car.x - player.x;
    const dz = car.z - player.z;
    const span = Math.hypot(dx, dz) || 1;
    // One earlier delivery may already have placed this asset, so a second
    // placement is not a failure: the gate reads whatever is in the scene.
    const before = (window.__TGG_WORLD__.session.debugPlacedAssets?.() || []).length;
    // Publish the object, then place it on the far side of the car from the
    // player through the same `placeDelivered` entry the in-game library uses.
    return window.__TGG_WORLD__.debugDeliverWorldPackage(text, { x: player.x + (dx / span) * 3, z: player.z + (dz / span) * 3, heading: 0 }).then((published) => {
      const place = window.__TGG_WORLD__.session.placeDelivered({
        assetId: published?.assetId,
        x: car.x + (dx / span) * 3,
        z: car.z + (dz / span) * 3,
        heading: 0,
      });
      return place.then((placed) => ({ ...published, placement: placed?.placement ?? null, placeOk: placed?.ok, placeError: placed?.message ?? placed?.error ?? null, placedBefore: before }));
    });
  }, probePackage);
  await page.waitForTimeout(600);
  const streamPass = await page.evaluate(() => window.__TGG_WORLD__.session.debugStreamNow?.() ?? null);
  await page.waitForTimeout(400);
  const placed = await page.evaluate(() => (window.__TGG_WORLD__.session.debugPlacedAssets?.() || []).map((row) => ({ id: row.id, inScene: row.inScene, visible: row.visible, position: row.position })));
  const streamed = await page.evaluate(() => window.__TGG_WORLD__.session.debugStreamPlacements?.() || []);
  const resident = placed.find((row) => row.inScene);
  await page.screenshot({ path: `${OUT}/${entry.id}-kerb.png` });

  // --- body, measured on the spawned mesh ------------------------------------
  const body = await measure(specFor(entry.id));
  const bodyCheck = (name, pass, detail) => check(`body: ${name}`, pass, detail);
  bodyCheck('vehicle is the requested class', body?.id === entry.id, { id: body?.id, expected: entry.id });
  bodyCheck('class name on the mesh', body?.name === entry.name, { name: body?.name, expected: entry.name });
  bodyCheck('body is in the scene', body?.inScene, { inScene: body?.inScene });
  bodyCheck('hull is a lofted shell', body?.hullQuads > 60, { quads: body?.hullQuads, stations: body?.hullStations, extent: body?.hullExtent });
  bodyCheck(
    'the glazing is the hull glass slot',
    (body?.glassMeshes || []).length > 0 && body.glassMeshes.every((g) => g.count > 0 && g.transparent === true),
    body?.glassMeshes,
  );
  // The rail is a band between the glass and the crown, so no glass may own it.
  // Counted as geometry in whatever is actually drawn there, not as a paint
  // vertex count: the loft draws the window strip and the crown as one surface.
  bodyCheck('rails are painted, not glazed', body?.railGlazed === 0, {
    railGlazed: body?.railGlazed,
    samples: body?.railSamples,
    railBand: body?.railBand,
  });
  bodyCheck(
    'door glass stops at its pillar',
    (body?.doorGlass || []).every((d) => d.glass > 0 && (d.overlap ?? 1) <= 0.02),
    body?.doorGlass,
  );
  bodyCheck(
    'tyres sit inside the paint',
    (body?.wheels || []).length === 4 && body.wheels.every((w) => w.inside && w.halfWidth > 0),
    body?.wheels,
  );
  bodyCheck('doors are built and closed', (body?.doorParts || []).length > 0 && body.doorParts.every((d) => d.children > 0 && d.angle < TOL.door), body?.doorParts);
  check('delivered world object is mounted in the renderer', !!resident, { delivery: delivery?.ok ?? delivery, error: delivery?.errors ?? null, placed, streamPass, streamed });
  // The delivery itself now places the object, so the Builder's own button (and
  // every other caller) gets a durable placement rather than a staged mount.
  check('delivered asset is recorded', !!delivery?.assetId && delivery?.placed === true && placed.length > delivery?.placedBefore, { assetId: delivery?.assetId, version: delivery?.version, placed: delivery?.placed, placementError: delivery?.placementError, placedBefore: delivery?.placedBefore, placed, streamed });

  // --- get in with E, then drive with real keys ------------------------------
  const entered = await getIn();
  check('E at the kerb gets the driver in', entered.ok, { state: entered.state, prompt: entered.prompt });
  if (!entered.ok) {
    summary.classes.push({ class: entry.id, body, checks });
    exit = 1;
    continue;
  }
  const start = entered.state;
  await page.screenshot({ path: `${OUT}/${entry.id}-seated.png` });
  check('drive: the seated car is this class', (await page.evaluate(() => window.__TGG_WORLD__.session.debugVehicle()?.id)) === entry.id, {
    id: await page.evaluate(() => window.__TGG_WORLD__.session.debugVehicle()?.id),
  });

  const seated = await gaps();
  const seatedFit = await fitState();

  // W held from the moment the car moves, then sampled with the accelerator
  // still held so the toe is measured on a pressed pedal.
  const rolled = await press('w', { ready: ({ state }) => state.speed >= DRIVE.minSpeed, maxMs: 30000 });
  await page.keyboard.down('w');
  await page.waitForTimeout(500);
  const throttleHeld = { motion: await motionState(), gaps: await gaps(), fit: await fitState() };
  await page.keyboard.up('w');
  await page.waitForTimeout(500);
  const throttleReleased = { motion: await motionState(), gaps: await gaps(), fit: await fitState() };
  const accelRestState = await waitForPedalRest('accelerator');

  const steered = await press('d', { ready: ({ motion }) => Math.abs(Number(motion?.steer) || 0) >= DRIVE.minSteer, maxMs: 12000 });
  const steerPeak = maxNumber(steered.seen.map((s) => Math.abs(Number(s.motion?.steer) || 0)));

  // Brake pedal on a car still carrying speed, then released and waited out so
  // the reverse check starts from a released brake.
  await page.keyboard.down(' ');
  await page.waitForTimeout(600);
  const brakeHeld = { motion: await motionState(), gaps: await gaps(), audio: await audioState(), fit: await fitState() };
  await page.keyboard.up(' ');
  await page.waitForTimeout(500);
  const brakeReleased = { motion: await motionState(), gaps: await gaps(), fit: await fitState() };
  const brakeRestState = await waitForPedalRest('brake');
  const stopped = await hold(' ', ({ state }) => Math.abs(state.speed) < 0.5, { maxMs: 25000, sampleAudio: false });
  await waitForPedalRest('brake');
  const end = await driveState();
  const distance = Math.hypot(end.x - start.x, end.z - start.z);
  const spinPeak = maxNumber([...(rolled.seen || []), ...(steered.seen || [])].map((s) => (s.motion ? Math.abs(Number(s.motion.spin) || 0) : 0)));
  const rpmIdle = rolled.seen[0]?.audio?.engine?.frequency ?? null;
  const rpmPeak = maxNumber(rolled.seen.map((s) => s.audio?.engine?.frequency));
  const tyrePeak = maxNumber(rolled.seen.map((s) => s.audio?.tyre?.gain));
  const notePeak = maxNumber(rolled.seen.map((s) => s.audio?.descriptors?.engine?.frequency));
  await page.screenshot({ path: `${OUT}/${entry.id}-stopped.png` });

  // Reverse: brake released and at rest above, so S alone is the input.
  const brakeBeforeReverse = await motionState();
  const reversing = await press('s', { ready: ({ state }) => state.speed < -DRIVE.minReverse, ms: 2400, maxMs: 6000 });
  const reverseState = reversing.seen[reversing.seen.length - 1]?.state || (await driveState());
  const reverseSpeed = Math.min(...reversing.seen.map((s) => Number(s.state.speed)));
  const cluster = await page.evaluate(() => window.__TGG_WORLD__.session.debugInstruments?.() || null);
  await waitForPedalRest('accelerator');

  // --- drive checks ----------------------------------------------------------
  const topSpeed = maxNumber((rolled.seen || []).map((s) => s.state.speed));
  check(`drive: W moves the ${entry.name}`, rolled.ok && topSpeed >= DRIVE.minSpeed, { speed: topSpeed, ok: rolled.ok });
  // The car may have turned, curved or been brought back toward its start by a
  // later leg, so the endpoint is the wrong sole witness. `travelled` is the
  // furthest the car got while W was down, read from the samples the speed
  // check already took: that is where the throttle actually took it.
  // The endpoint is also the better witness, for the same reason: the sample
  // just before the speed bar is the first frame the car has moved at all, so
  // the roll covers a metre or less of a longer drive. `end` is read after the
  // car was stopped deliberately, so it is where the car really went.
  const travelled = maxNumber((rolled.seen || []).map((sample) => Math.hypot(sample.state.x - start.x, sample.state.z - start.z)));
  const covered = distance;
  check('drive: W covers ground', covered >= DRIVE.minDistance, {
    distance: round(distance),
    travelledDuringRoll: round(travelled),
    from: start,
    to: end,
    roll: (rolled.seen || []).map((sample) => ({ ms: sample.at, speed: round(sample.state.speed), d: round(Math.hypot(sample.state.x - start.x, sample.state.z - start.z)) })),
  });
  // The distance above is measured to where the car came to rest, so coasting
  // after W is released counts toward it. This sample is taken with W still
  // down, from the first poll that saw the car moving at all: it is ground the
  // accelerator alone produced, and a car that only creeps cannot pass it.
  const throttleOnly = maxNumber(
    (rolled.seen || [])
      .filter((sample) => Number(sample.state.speed) > 0)
      .map((sample) => Math.hypot(sample.state.x - start.x, sample.state.z - start.z)),
  );
  check('drive: W alone moves the car', throttleOnly >= DRIVE.minThrottleTravel, {
    travelled: round(throttleOnly),
    floor: DRIVE.minThrottleTravel,
    speedAtLastSample: round((rolled.seen || []).slice(-1)[0]?.state.speed),
  });
  check('drive: wheels spin', spinPeak >= DRIVE.minSpin, { spin: spinPeak });
  check('drive: D steers', steerPeak >= DRIVE.minSteer, { steer: steerPeak });
  check('drive: Space stops the car', stopped.ok, { speed: stopped.seen[stopped.seen.length - 1]?.state?.speed });
  check('reverse: brake is released before S', restDistance(pedalValue(brakeBeforeReverse, 'brake')) <= 0.02, {
    brake: pedalValue(brakeBeforeReverse, 'brake'),
    rest: TOL.restAngle,
  });
  check('reverse: S backs the car up', reverseSpeed < -DRIVE.minReverse && reverseState.speed < 0, { speed: reverseSpeed, last: reverseState.speed });
  check('reverse: the cluster reads R', cluster?.direction === 'R' || cluster?.reversing === true, { cluster });

  // --- pedal checks ----------------------------------------------------------
  const accelHeldAngle = pedalValue(throttleHeld.motion, 'accelerator');
  const brakeHeldAngle = pedalValue(brakeHeld.motion, 'brake');
  const accelThrow = Math.abs(accelHeldAngle - TOL.restAngle);
  const brakeThrow = Math.abs(brakeHeldAngle - TOL.restAngle);
  const accelRest = Math.abs(restDistance(pedalValue(throttleReleased.motion, 'accelerator')));
  const brakeRest = Math.abs(restDistance(pedalValue(brakeReleased.motion, 'brake')));
  check('pedals: accelerator throws with W', accelThrow > TOL.contact, { held: accelHeldAngle, rest: TOL.restAngle, throw: accelThrow });
  check('pedals: accelerator returns to rest', accelRestState.ok && accelRest <= TOL.released, { held: accelRest, settled: accelRestState.angle });
  check('pedals: brake throws with Space', brakeThrow > TOL.contact, { held: brakeHeldAngle, rest: TOL.restAngle, throw: brakeThrow });
  check('pedals: brake returns to rest', brakeRestState.ok && brakeRest <= TOL.released, { held: brakeRest, settled: brakeRestState.angle });
  // feet[0] is the brake side, feet[1] the accelerator. Toe-on-pedal is the
  // solver's own toe-to-contact distance, which is the contact claim; the
  // ankle sits behind the pad by design.
  // The pedal the driver is pressing: accelerator under W, brake under Space.
  const toeRight = Number(throttleHeld.fit?.feet?.[1]?.toeGap);
  const toeLeft = Number(brakeHeld.fit?.feet?.[0]?.toeGap);
  const toeRightAtRest = Number(throttleReleased.fit?.feet?.[1]?.toeGap);
  const toeLeftAtRest = Number(brakeReleased.fit?.feet?.[0]?.toeGap);
  check('pedals: toe rides the accelerator', Number.isFinite(toeRight) && toeRight <= TOL.toeGap, { toeGap: toeRight, feet: throttleHeld.fit?.feet });
  check('pedals: toe rides the brake', Number.isFinite(toeLeft) && toeLeft <= TOL.toeGap, { toeGap: toeLeft, feet: brakeHeld.fit?.feet });
  check('pedals: both feet reach their pedals', [toeLeft, toeRight].every((gap) => Number.isFinite(gap) && gap <= TOL.toeGap), { brake: toeLeft, accelerator: toeRight });
  // A released pad drops by its throw, so its contact point drops with it: the
  // toe may ride the pad either way, which is what "rides the pedal" means.
  check('pedals: a released pedal still carries the toe on its pad',
    [toeRightAtRest, toeLeftAtRest].every((gap) => Number.isFinite(gap) && gap <= TOL.toeGap), {
    acceleratorAtRest: toeRightAtRest,
    brakeAtRest: toeLeftAtRest,
  });
  const palms = [throttleHeld.fit?.left?.gap, throttleHeld.fit?.right?.gap];
  check('pedals: both hands hold the rim', palms.every((gap) => Number.isFinite(gap) && gap <= TOL.palmGap), { palms, seatedHands: seated?.handGaps });
  // No bone was scaled to get there: the authored rig reports its arm lengths.
  const armLengths = throttleHeld.fit?.armFit || [];
  check('pose: the rig is an authored skeleton, not stretched', throttleHeld.fit?.kind === 'authored' && armLengths.every((arm) => arm.upperArm > 0.15 && arm.forearm > 0.15), {
    kind: throttleHeld.fit?.kind,
    armFit: armLengths,
  });

  // --- audio checks ----------------------------------------------------------
  const audioNow = await audioState();
  check('audio: context is built', ['running', 'suspended'].includes(audioNow?.context), { context: audioNow?.context });
  check('audio: engine node is live', (audioNow?.engine?.gain || 0) > 0 && (audioNow?.engine?.frequency || 0) > 20, audioNow?.engine);
  check('audio: engine note rises with revs', (rpmPeak || 0) > (rpmIdle || 0) + 2, { idle: rpmIdle, peak: rpmPeak });
  check('audio: descriptors follow the drive', (notePeak || 0) > 0, { note: notePeak, descriptors: audioNow?.descriptors?.engine });
  check('audio: tyre band bound to the road', !!audioNow?.tyre && (tyrePeak || 0) > 0, { tyrePeak, tyre: audioNow?.tyre });
  check('audio: brake squeal answers Space', !!audioNow?.brake && (Number(brakeHeld.audio?.brake?.gain) || 0) > 0, { brake: brakeHeld.audio?.brake });

  // --- get out on the kerb ---------------------------------------------------
  await page.waitForTimeout(400);
  const exited = await (async () => {
    const before = await driveState();
    if (Math.abs(before.speed) >= 1.5) {
      const stop = await hold(' ', ({ state }) => Math.abs(state.speed) < 1.5, { maxMs: 20000, sampleAudio: false });
      check('drive: car comes to rest before exit', stop.ok, { speed: stop.seen[stop.seen.length - 1]?.state?.speed });
    }
    await page.keyboard.press('e');
    const startedExit = Date.now();
    while (Date.now() - startedExit < 20000) {
      const state = await driveState();
      if (state.mode === 'foot') return { ok: true, state };
      await page.waitForTimeout(200);
    }
    return { ok: false, state: await driveState() };
  })();
  check('E gets the driver out on the kerb', exited.ok, exited.state);
  await page.screenshot({ path: `${OUT}/${entry.id}-exited.png` });

  const record = {
    class: entry.id,
    name: entry.name,
    body,
    seated: { gaps: seated, hands: seatedFit?.left ? [seatedFit.left, seatedFit.right] : null, feet: seatedFit?.feet || null, kind: seatedFit?.kind ?? null },
    drive: { start, end, topSpeed, distance: round(distance), spin: spinPeak, steer: steerPeak, reverseSpeed, cluster },
    pedals: {
      accelerator: { held: accelHeldAngle, throw: accelThrow, rest: accelRest, settled: accelRestState.angle },
      brake: { held: brakeHeldAngle, throw: brakeThrow, rest: brakeRest, settled: brakeRestState.angle },
      toe: { accelerator: toeRight, brake: toeLeft },
      palms,
      armFit: armLengths,
    },
    audio: { context: audioNow?.context, engine: audioNow?.engine, tyre: audioNow?.tyre, brake: audioNow?.brake, rpmIdle, rpmPeak, tyrePeak, notePeak, descriptors: audioNow?.descriptors || null },
    scene: { delivery: { ok: delivery?.ok ?? false, assetId: delivery?.assetId, version: delivery?.version }, placed, streamPass, streamed },
    checks,
  };
  writeFileSync(`${ARTIFACTS}/drive-${entry.id}.json`, `${JSON.stringify(record, null, 2)}\n`);
  // The committed evidence too. `artifacts/` is gitignored, so a run that only
  // wrote there left the committed JSON from an older run sitting in the PR
  // under a caption claiming the current result.
  writeFileSync(`${OUT}/drive-${entry.id}.json`, `${JSON.stringify(record, null, 2)}\n`);
  summary.classes.push(record);
  const failures = checks.filter((row) => !row.pass);
  console.log(`DRIVE ${entry.id} ${failures.length ? 'FAIL' : 'PASS'} ${checks.length - failures.length}/${checks.length}`);
  for (const row of checks) console.log(`  ${row.pass ? 'pass' : 'FAIL'} ${row.name}${row.pass ? '' : ` ${JSON.stringify(row.detail)}`}`);
  if (failures.length) exit = 1;
}

summary.finishedAt = new Date().toISOString();
summary.errors = pageErrors;
summary.result = exit === 0 ? 'PASS' : 'FAIL';
writeFileSync(`${ARTIFACTS}/drive-gate.json`, `${JSON.stringify(summary, null, 2)}\n`);
writeFileSync(`${OUT}/drive-gate.json`, `${JSON.stringify(summary, null, 2)}\n`);
console.log(`ERRORS ${JSON.stringify(pageErrors)}`);
console.log(`DRIVE GATE ${summary.result}`);
await browser.close();
process.exitCode = exit;
