#!/usr/bin/env node
/**
 * Headless movement check for the district crowd and traffic.
 *
 * Runs the real `createTraffic()` over the real district data — same graph, same
 * beats, same lanes — for a simulated duration and reports, per pedestrian and
 * per vehicle, the distance travelled, the laps of its own route, where its route
 * came from, and the two things that would mean a broken route: standing still
 * while it should be moving, and sitting further off its route than a body or a
 * car can legitimately be.
 *
 * No browser and no renderer: the meshes are built but never drawn, so this is
 * the headless half of movement QA. It proves routing and continuity; it does not
 * prove how the walk looks.
 *
 * Usage:
 *   node scripts/movement-cycle-check.mjs
 *   node scripts/movement-cycle-check.mjs --seconds=300 --hours=12,16,21
 *   node scripts/movement-cycle-check.mjs --json > artifacts/movement.json
 *
 * Exit status is 0 only when every tolerance below holds.
 */
import * as THREE from 'three';
import { pathToFileURL } from 'node:url';
import { createTraffic } from '../src/world/game/traffic.js';
import { buildNavigationGraph } from '../src/world/game/nav-graph.js';
import { venueFrontageRoutes } from '../src/world/game/pedestrian-routes.js';
import {
  DISTRICT_BUILDINGS,
  DISTRICT_LANDMARKS,
  FORECOURT_LINKS,
  PAVEMENT_LINKS,
  PED_ROUTES,
  TRAFFIC_LANES,
  loopLength,
} from '../src/world/data/district.js';

/**
 * Movement tolerances.
 *
 * A pedestrian is not a point on a line. The body is about 0.6 m wide and
 * `separationFor()` pushes it up to 1.15 m sideways to pass someone on a narrow
 * pavement, so a walking body may sit up to 2 m off the centreline and still be
 * on its route. Beyond that the route itself is wrong, not the crowd.
 */
export const PEDESTRIAN_ROUTE_TOLERANCE = 2;

/**
 * A corner costs a turn step or two, and a squeeze past another body can cost a
 * frame without displacement. Walking without moving for longer than this is a
 * stall, not a turn.
 */
export const PEDESTRIAN_STALL_TOLERANCE = 1.5;

/**
 * A car is a point on its lane and carries no separation force. The only
 * legitimate offset is the 0.9 s lane-change blend, whose frames are excluded.
 */
export const VEHICLE_ROUTE_TOLERANCE = 0.5;

/**
 * A car stopped for a light, a gap, the van, a body or an obstacle reports
 * `waiting`. Standing still without that excuse for longer than this is a stall.
 */
export const VEHICLE_STALL_TOLERANCE = 2;

/** How far the authored beats and lanes are from the district graph's answer. */
const ROUTE_SHAPE_TOLERANCE = 0.5;

/**
 * Clearance an authored loiter point needs from the nearest lane centre. A lane
 * is 7 m wide, so a body standing 3.5 m from the centreline is on the pavement
 * side of the kerb; anything closer is a person standing in live traffic, which
 * the cars correctly refuse to drive through.
 */
export const ANCHOR_CARRIAGEWAY_CLEARANCE = 3.5;

const STEP = 1 / 60;

function parseArgs(argv) {
  const options = { seconds: 300, hours: [12, 16, 21], json: false };
  argv.forEach((arg) => {
    if (arg === '--json') options.json = true;
    else if (arg.startsWith('--seconds=')) options.seconds = Number(arg.split('=')[1]) || options.seconds;
    else if (arg.startsWith('--hours=')) {
      const hours = arg.split('=')[1].split(',').map(Number).filter((hour) => Number.isFinite(hour));
      if (hours.length) options.hours = hours;
    }
  });
  return options;
}

/** Distance from a point to the nearest segment of a closed polyline. */
function gapToLoop(points, point) {
  let best = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const spanSquared = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / spanSquared));
    best = Math.min(best, Math.hypot(a.x + t * dx - point.x, a.z + t * dz - point.z));
  }
  return best;
}

export function buildGraph() {
  return buildNavigationGraph({
    sidewalks: PED_ROUTES,
    footpaths: [
      ...venueFrontageRoutes({ landmarks: DISTRICT_LANDMARKS, buildings: DISTRICT_BUILDINGS }),
      ...PAVEMENT_LINKS,
      ...FORECOURT_LINKS,
    ],
    lanes: TRAFFIC_LANES,
    venues: DISTRICT_LANDMARKS.filter((landmark) => landmark.entrance),
  });
}

function emptyPedestrian(ped) {
  return {
    id: ped.citizen.id,
    source: ped.route.source,
    routeLength: ped.route.length,
    speed: ped.citizen.speed,
    travelled: 0,
    laps: 0,
    walkSeconds: 0,
    holdSeconds: 0,
    stall: 0,
    maxStall: 0,
    offRoute: 0,
    last: { x: ped.citizen.position.x, z: ped.citizen.position.z },
  };
}

function emptyVehicle(car) {
  return {
    id: car.id,
    lane: car.laneId,
    source: null,
    routeLength: car.length,
    cruise: car.cruise,
    travelled: 0,
    laps: 0,
    waitingSeconds: 0,
    stall: 0,
    maxStall: 0,
    offRoute: 0,
    last: { x: car.x, z: car.z },
  };
}

export function run({ graph, hour, seconds }) {
  const traffic = createTraffic({
    scene: new THREE.Scene(),
    lanes: TRAFFIC_LANES,
    routes: PED_ROUTES,
    navGraph: graph,
    density: 1,
    hour,
  });
  const lanes = traffic.laneSnapshot();
  const laneSource = new Map(lanes.map((lane) => [lane.id, lane.source]));
  const pedestrians = traffic.peds.map(emptyPedestrian);
  const vehicles = traffic.ai.cars.map((car) => ({ ...emptyVehicle(car), source: laneSource.get(car.laneId) || null }));
  const failures = [];

  const frames = Math.round(seconds / STEP);
  for (let frame = 0; frame < frames; frame += 1) {
    traffic.update(STEP, {
      hour,
      obstacles: [],
      weather: { rain: 0 },
      playerOnFoot: false,
      player: null,
      van: null,
    });

    pedestrians.forEach((record, index) => {
      const citizen = traffic.peds[index].citizen;
      const moved = Math.hypot(citizen.position.x - record.last.x, citizen.position.z - record.last.z);
      record.travelled += moved;
      if (citizen.state === 'walk') {
        record.walkSeconds += STEP;
        // Deviation is only meaningful while the body is meant to be moving: a
        // worker standing at its post is at an anchor, not on its loop.
        record.offRoute = Math.max(record.offRoute, gapToLoop(citizen.route, citizen.position));
        if (moved < 1e-3) {
          record.stall += STEP;
          record.maxStall = Math.max(record.maxStall, record.stall);
        } else record.stall = 0;
      } else {
        record.holdSeconds += STEP;
        if (record.stall > 0) {
          record.maxStall = Math.max(record.maxStall, record.stall);
          record.stall = 0;
        }
      }
      record.last = { x: citizen.position.x, z: citizen.position.z };
    });

    vehicles.forEach((record, index) => {
      const car = traffic.ai.cars[index];
      const moved = Math.hypot(car.x - record.last.x, car.z - record.last.z);
      record.travelled += moved;
      if (car.waiting) {
        record.waitingSeconds += STEP;
        if (record.stall > 0) {
          record.maxStall = Math.max(record.maxStall, record.stall);
          record.stall = 0;
        }
      } else {
        // The lane-change blend slides the car between two lanes by design.
        if (!car.blend) record.offRoute = Math.max(record.offRoute, gapToLoop(car.points, car));
        if (moved < 1e-3) {
          record.stall += STEP;
          record.maxStall = Math.max(record.maxStall, record.stall);
        } else record.stall = 0;
      }
      record.last = { x: car.x, z: car.z };
    });
  }

  pedestrians.forEach((record) => {
    record.laps = record.travelled / record.routeLength;
    if (record.source !== 'graph') failures.push(`${record.id}: route source is ${record.source}`);
    if (record.maxStall > PEDESTRIAN_STALL_TOLERANCE) {
      failures.push(`${record.id}: stalled ${record.maxStall.toFixed(2)} s while walking`);
    }
    if (record.offRoute > PEDESTRIAN_ROUTE_TOLERANCE) {
      failures.push(`${record.id}: ${record.offRoute.toFixed(2)} m off its route while walking`);
    }
    // A body that was walking long enough to lap its route must have lapped it.
    const needed = record.routeLength / (record.speed || 1);
    if (record.walkSeconds > 20 && record.walkSeconds >= needed && record.laps < 0.95) {
      failures.push(`${record.id}: walked ${record.walkSeconds.toFixed(0)} s of a ${needed.toFixed(0)} s lap but covered ${record.laps.toFixed(2)}`);
    }
  });

  vehicles.forEach((record) => {
    record.laps = record.travelled / record.routeLength;
    if (record.source !== 'graph') failures.push(`${record.id}: lane source is ${record.source}`);
    if (record.maxStall > VEHICLE_STALL_TOLERANCE) {
      failures.push(`${record.id}: stood still ${record.maxStall.toFixed(2)} s without waiting`);
    }
    if (record.offRoute > VEHICLE_ROUTE_TOLERANCE) {
      failures.push(`${record.id}: ${record.offRoute.toFixed(2)} m off its lane`);
    }
    const needed = record.routeLength / (record.cruise || 1);
    if (seconds >= needed * 1.5 && record.laps < 0.9) {
      failures.push(`${record.id}: covered ${record.laps.toFixed(2)} laps in ${seconds} s of a ${needed.toFixed(0)} s lap`);
    }
  });

  lanes.forEach((lane) => {
    const authored = TRAFFIC_LANES.find((entry) => entry.id === lane.id);
    if (!authored) return;
    const expected = loopLength(authored.points);
    if (lane.length != null && Math.abs(lane.length - expected) > ROUTE_SHAPE_TOLERANCE) {
      failures.push(`${lane.id}: routed ${lane.length} m but authored ${expected.toFixed(1)} m`);
    }
  });

  return { hour, seconds, lanes, pedestrians, vehicles, failures, count: traffic.count };
}

/**
 * No authored loiter point may sit in a carriageway.
 *
 * A beat's `work`/`idle` anchor is where its people stand for hours. The load-in
 * crew used to stand at (-4, -86) — inside the avenue's northbound lane — and the
 * avenue queued behind them until the shift ended. This is the check that would
 * have caught it without waiting for a lap count to fall short.
 */
export function checkAnchors() {
  const failures = [];
  PED_ROUTES.forEach((route) => {
    const anchors = [
      { when: 'place', ...route.place },
      ...(route.schedule || []).filter((entry) => entry.at).map((entry) => ({ when: `${entry.state} ${entry.from}-${entry.to}`, ...entry.at })),
    ];
    anchors.filter((anchor) => Number.isFinite(anchor.x) && Number.isFinite(anchor.z)).forEach((anchor) => {
      TRAFFIC_LANES.forEach((lane) => {
        const clearance = gapToLoop(lane.points, anchor);
        if (clearance < ANCHOR_CARRIAGEWAY_CLEARANCE) {
          failures.push(`${route.id} ${anchor.when} (${anchor.x}, ${anchor.z}) stands ${clearance.toFixed(1)} m from lane ${lane.id}`);
        }
      });
    });
  });
  return failures;
}

/** The fallback is only real if it fires: no graph must still move the crowd. */
export function checkFallback(graph) {
  const traffic = createTraffic({
    scene: new THREE.Scene(),
    lanes: TRAFFIC_LANES,
    routes: PED_ROUTES,
    navGraph: null,
    density: 1,
    hour: 12,
  });
  const failures = [];
  traffic.peds.forEach((ped) => {
    if (ped.route.source !== 'authored') failures.push(`${ped.citizen.id}: fallback source is ${ped.route.source}`);
  });
  traffic.laneSnapshot().forEach((lane) => {
    if (lane.source !== 'authored') failures.push(`${lane.id}: fallback lane source is ${lane.source}`);
  });
  const before = traffic.peds.map((ped) => ({ ...ped.citizen.position }));
  for (let frame = 0; frame < 600; frame += 1) {
    traffic.update(STEP, { hour: 12, obstacles: [], weather: { rain: 0 }, playerOnFoot: false, player: null, van: null });
  }
  traffic.peds.forEach((ped, index) => {
    const moved = Math.hypot(ped.citizen.position.x - before[index].x, ped.citizen.position.z - before[index].z);
    if (ped.citizen.state === 'walk' && moved < 1e-3) failures.push(`${ped.citizen.id}: authored fallback did not move`);
  });
  return { pedestrians: traffic.peds.length, failures };
}

export function report(result) {
  const line = (cells, widths) => cells.map((cell, index) => String(cell).padEnd(widths[index])).join(' ');
  console.log(`\n== hour ${result.hour} · ${result.seconds} s · ${result.count.peds} pedestrians · ${result.count.cars} vehicles · ${result.lanes.length} lanes ==`);
  console.log(line(['pedestrian', 'source', 'route', 'travelled', 'laps', 'walk', 'hold', 'stall', 'offRoute'], [26, 8, 7, 10, 6, 5, 5, 6, 8]));
  result.pedestrians.forEach((record) => console.log(line([
    record.id, record.source, record.routeLength.toFixed(1), record.travelled.toFixed(1),
    record.laps.toFixed(2), record.walkSeconds.toFixed(0), record.holdSeconds.toFixed(0),
    record.maxStall.toFixed(2), record.offRoute.toFixed(2),
  ], [26, 8, 7, 10, 6, 5, 5, 6, 8])));
  console.log(line(['vehicle', 'lane', 'source', 'route', 'travelled', 'laps', 'waiting', 'stall', 'offRoute'], [20, 18, 8, 7, 10, 6, 8, 6, 8]));
  result.vehicles.forEach((record) => console.log(line([
    record.id, record.lane, record.source, record.routeLength.toFixed(1), record.travelled.toFixed(1),
    record.laps.toFixed(2), record.waitingSeconds.toFixed(0), record.maxStall.toFixed(2), record.offRoute.toFixed(2),
  ], [20, 18, 8, 7, 10, 6, 8, 6, 8])));
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const graph = buildGraph();
  const results = options.hours.map((hour) => run({ graph, hour, seconds: options.seconds }));
  const fallback = checkFallback(graph);
  const anchorFailures = checkAnchors();
  const failures = [...results.flatMap((result) => result.failures), ...fallback.failures, ...anchorFailures];

  if (options.json) {
    console.log(JSON.stringify({
      tolerances: {
        pedestrianRoute: PEDESTRIAN_ROUTE_TOLERANCE,
        pedestrianStall: PEDESTRIAN_STALL_TOLERANCE,
        vehicleRoute: VEHICLE_ROUTE_TOLERANCE,
        vehicleStall: VEHICLE_STALL_TOLERANCE,
        routeShape: ROUTE_SHAPE_TOLERANCE,
        anchorClearance: ANCHOR_CARRIAGEWAY_CLEARANCE,
      },
      results,
      fallback,
      anchors: { failures: anchorFailures, clearance: ANCHOR_CARRIAGEWAY_CLEARANCE },
      failures,
    }, null, 2));
  } else {
    console.log(`Tolerances: walking body ≤ ${PEDESTRIAN_ROUTE_TOLERANCE} m off its route, ≤ ${PEDESTRIAN_STALL_TOLERANCE} s still while walking;`);
    console.log(`            vehicle ≤ ${VEHICLE_ROUTE_TOLERANCE} m off its lane, ≤ ${VEHICLE_STALL_TOLERANCE} s still without waiting;`);
    console.log(`            routed lane within ${ROUTE_SHAPE_TOLERANCE} m of the authored lane;`);
    console.log(`            every loiter anchor ≥ ${ANCHOR_CARRIAGEWAY_CLEARANCE} m from a lane centre.`);
    results.forEach(report);
    console.log(`\nFallback without a graph: ${fallback.pedestrians} pedestrians on authored loops, ${fallback.failures.length} problems.`);
    if (failures.length) {
      console.log(`\nFAIL (${failures.length})`);
      failures.forEach((failure) => console.log(`  - ${failure}`));
    } else {
      console.log('\nPASS');
    }
  }

  process.exitCode = failures.length ? 1 : 0;
}

// Run as a command, but stay importable so the test suite can call the pieces.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
