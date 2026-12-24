/**
 * Driving guidance for the connected world.
 *
 * `route.js` answers "what is the best path between two nodes"; this module
 * answers the question a driver actually asks while moving: how far is the next
 * thing I have to do, which way is it, and have I arrived. It works on the road
 * polylines a scene already publishes in `map.roads`, so it can never point at a
 * road the scene did not build.
 *
 * Distances here are scene metres. The inter-city frame in `navigation.js`
 * compresses real kilometres for the journey plan; a scene still drives in its
 * own metres, and a HUD that mixed the two would be lying about both.
 */

import { TOWN_EXIT } from '../life/neighborhood.js';
import { SC9_DECK } from '../game/corridor-markings.js';

const RAD = Math.PI / 180;

/**
 * Scene gates: where a drive leaves one built place and continues in the next.
 *
 * `sense` is the side of the threshold the drive leaves through. It has to be
 * explicit: the return gate sits at a small positive z, so inferring direction
 * from the sign of `at` made a southbound gate fire anywhere up the corridor.
 */
export const SCENE_GATES = Object.freeze({
  'scene-neighborhood': Object.freeze({
    outbound: Object.freeze({ axis: 'x', sense: 'gte', at: TOWN_EXIT.triggerX, crossMin:TOWN_EXIT.from.z-TOWN_EXIT.width/2, crossMax:TOWN_EXIT.from.z+TOWN_EXIT.width/2, scene: 'scene-corridor', label: 'I-77 on-ramp' }),
    inbound: null,
  }),
  'scene-corridor': Object.freeze({
    outbound: Object.freeze({ axis: 'z', sense: 'gte', at: 908, crossMin: -3, crossMax: 35, scene: 'scene-apartments', label: '721 East Apartments' }),
    // The north gate spans the built arrival forecourt. The south gate is
    // constrained to the visible SC-9 deck, not the entire verge.
    // Southbound is the return trip: the same corridor, the other direction.
    inbound: Object.freeze({ axis: 'z', sense: 'lte', at: 12, crossMin: SC9_DECK.minX, crossMax: SC9_DECK.maxX, scene: 'scene-neighborhood', label: 'Chester' }),
  }),
});

/** The net one-way chain, used to describe a journey before it is driven. */
export const OUTBOUND_CHAIN = Object.freeze(['scene-neighborhood', 'scene-corridor', 'scene-apartments']);

export const DESTINATIONS = Object.freeze({
  charlotte: Object.freeze({ id: 'charlotte', label: 'Charlotte · 721 East', finalScene: 'scene-apartments' }),
  chester: Object.freeze({ id: 'chester', label: 'Chester · family home', finalScene: 'scene-neighborhood' }),
  // Meridian is reached through #300's authored apartment-to-city link: the
  // drive is Charlotte first, then east out of the 721 East lot.
  meridian: Object.freeze({
    id: 'meridian',
    label: 'Meridian · Main City',
    finalScene: 'scene-district',
    via: 'charlotte',
  }),
  airport: Object.freeze({
    id: 'airport', label: 'Meridian Airport', finalScene: 'scene-airport', via: 'meridian',
  }),
});

/** "420 m" / "1.4 km" — never "0.4 km" for something a driver can see. */
export function formatDistance(metres) {
  if (!Number.isFinite(metres)) return '—';
  const m = Math.max(0, Math.round(metres));
  if (m < 1000) return `${m} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

/**
 * The spine candidates of a scene map: every road at (or within 2 % of) the
 * longest. A divided carriageway publishes each lane as its own polyline of
 * the same length, so both are the spine and the driver's lane picks one.
 */
export function polylineCandidates(roads = []) {
  const lines = [];
  for (const road of roads) {
    if (!road?.from || !road?.to) continue;
    const points = [road.from, ...(road.via || []), road.to].map((p) => ({ x: p.x, z: p.z }));
    lines.push({ points, width: road.width || 8, length: polylineLength(points) });
  }
  if (!lines.length) return [];
  const longest = Math.max(...lines.map((line) => line.length));
  return lines.filter((line) => line.length >= longest * 0.98);
}

/**
 * The spine of a scene map, optionally the one nearest a point. Returns null
 * rather than inventing a route when a scene publishes only rectangles.
 */
export function polylineFromRoads(roads = [], origin = null) {
  const lines = polylineCandidates(roads);
  if (!lines.length) return null;
  if (!origin || !Number.isFinite(origin.x) || !Number.isFinite(origin.z) || lines.length === 1) return lines[0];
  let best = lines[0];
  let bestDistance = Infinity;
  for (const line of lines) {
    const hit = projectOnPolyline(line.points, origin.x, origin.z);
    if (hit && hit.lateral < bestDistance) {
      bestDistance = hit.lateral;
      best = line;
    }
  }
  return best;
}

export function polylineLength(points = []) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return total;
}

/**
 * Nearest point on the spine, its distance along the spine and how far the
 * driver has strayed sideways. Lateral error is what rerouting keys off: being
 * 3 m off centre is a lane, being 60 m off is a wrong street.
 */
export function projectOnPolyline(points, x, z) {
  if (!points || points.length < 2) return null;
  let along = 0;
  let best = null;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lengthSq)) : 0;
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const lateral = Math.hypot(x - px, z - pz);
    const segmentLength = Math.sqrt(lengthSq);
    if (!best || lateral < best.lateral) {
      best = {
        x: px,
        z: pz,
        lateral,
        along: along + segmentLength * t,
        segment: i - 1,
        heading: Math.atan2(dx, dz),
      };
    }
    along += segmentLength;
  }
  if (!best) return null;
  best.total = along;
  best.remaining = Math.max(0, along - best.along);
  return best;
}

/**
 * Build the guidance for one scene.
 *
 * `milestones` are named places on the spine (`{ x, z, label }`), so the next
 * instruction is "Exit 82 · Rock Hill in 420 m" rather than a bare distance.
 * `arrival` marks the end of the leg; `gate` is where the drive continues into
 * the next scene, which is a separate event from arriving.
 */
/** Consecutive off-route frames before the route is rebuilt onto the nearest road. */
export const REJOIN_FRAMES = 45;

export function createGuidance({ sceneId = null, map = null, milestones = [], arrival = null, gate = null, destination = null } = {}) {
  const candidates = polylineCandidates(map?.roads);
  // The lane the car is in, re-read every frame: crossing from one carriageway
  // to the other must move the route line with it, not report "off route".
  let spine = candidates[0] || null;
  let points = spine?.points || null;
  // Every published road is a re-plan candidate, including the ramps that are
  // too short to be a spine. A driver who leaves the carriageway gets the route
  // rebuilt onto the nearest real road instead of a warning for the whole trip.
  const allRoads = (map?.roads || [])
    .filter((road) => road?.from && road?.to)
    .map((road) => {
      const line = [road.from, ...(road.via || []), road.to].map((p) => ({ x: p.x, z: p.z }));
      return { points: line, width: road.width || 8, length: polylineLength(line) };
    })
    .filter((line) => line.length >= 20);
  let offRouteFrames = 0;
  let replanCount = 0;
  let missedHomeExit = false;
  let plannedChesterExit = null;

  /**
   * Preview the authored return connector before a southbound driver has
   * already found its left-hand bend. Keep this display plan independent of
   * nearest-road projection, collision, gate latching and missed-exit logic.
   */
  function chesterConnectorPlan(x, z) {
    const exit = sceneId === 'scene-corridor' && gate?.sense === 'lte' ? map?.homewardExit : null;
    const ramp = exit?.ramps.find(road => road.from.z === exit.rampMouthZ);
    if (!ramp || z > ramp.from.z + 120 || z < gate.at) return null;
    const deck = map.roads.find(road => road.from.z <= gate.at && road.to.z >= ramp.to.z
      && road.from.x === road.to.x && Math.abs(road.from.x - ramp.to.x) <= road.width / 2);
    if (!deck) return null;
    const goal = { x:deck.from.x, z:gate.at };
    if (z >= ramp.from.z) {
      if (x < exit.south.minX - .5 || x > exit.south.maxX + .5) return null;
      const approach = z > ramp.from.z + .05 ? [{ x:ramp.from.x, z }] : [];
      return { label:exit.label, toTurn:z-ramp.from.z, line:[...approach,ramp.from,ramp.to,goal] };
    }
    if (z > ramp.to.z) {
      const hit = projectOnPolyline([ramp.from,ramp.to],x,z);
      // A player on the parallel through road must not see a shortcut
      // across the verge. The missed-exit state will handle that case.
      if (!hit || hit.lateral > ramp.width / 2 + .75) return null;
      return { label:exit.label, toTurn:null, line:[{x:hit.x,z:hit.z},ramp.to,goal] };
    }
    if (Math.abs(x - deck.from.x) > deck.width / 2) return null;
    return { label:exit.label, toTurn:null, line:[{x:deck.from.x,z},goal] };
  }

  function passedChesterRamp(x, z) {
    const exit = sceneId === 'scene-corridor' && gate?.sense === 'lte' ? map?.homewardExit : null;
    if (!exit || z >= exit.rampMouthZ - 2 || x < exit.south.minX || x > exit.south.maxX + 0.75) return null;
    const onRamp = exit.ramps.some(road => {
      const projection = projectOnPolyline([road.from, road.to], x, z);
      return projection && projection.lateral <= road.width / 2 + 0.75;
    });
    return onRamp ? null : exit;
  }

  function nearestRoad(pool, x, z, skip = null) {
    let best = null;
    let bestDistance = Infinity;
    for (const line of pool) {
      if (line === skip) continue;
      const hit = projectOnPolyline(line.points, x, z);
      if (hit && hit.lateral < bestDistance) {
        bestDistance = hit.lateral;
        best = line;
      }
    }
    return best;
  }

  /**
   * The road the car is actually on.
   *
   * A scene's spine candidates are only its longest roads, which is right for
   * the carriageways and wrong at both ends of a trip: the Exit 78 ramp and the
   * SC-9 approach are short roads that the drive home is genuinely on, and a
   * guide that could only pick the carriageway read the last 80 m of the way to
   * the gate as "Off route · turn back 70 m" while the car drove straight down
   * the asphalt. So the choice is made over every published road, and the
   * carriageway only wins when it is what the car is nearest.
   */
  function nearestSpine(x, z) {
    if (candidates.length <= 1) return candidates[0] || null;
    const any = nearestRoad(allRoads, x, z);
    if (!any) return candidates[0] || null;
    const best = projectOnPolyline(any.points, x, z);
    // Stay on the carriageway through a lane change, and only leave it once the
    // other road is genuinely under the wheels rather than merely closer.
    if (spine && best && best.lateral > 6) {
      const current = projectOnPolyline(spine.points, x, z);
      if (current && current.lateral <= best.lateral + 1.5) return spine;
    }
    return candidates.includes(any) || any.length >= 20 ? any : candidates[0] || null;
  }

  /**
   * Which side of the car the route is on. Uses the car's own heading, so the
   * answer is "turn left" rather than a bearing the driver would have to decode.
   */
  function rejoinSide(hit, x, z, heading) {
    if (!Number.isFinite(heading) || !hit) return 'turn back';
    const toX = hit.x - x;
    const toZ = hit.z - z;
    // Forward in this engine is +z rotated by heading; the sign of the cross
    // product says whether the target sits to the left or the right.
    const forwardX = Math.sin(heading);
    const forwardZ = Math.cos(heading);
    const cross = forwardX * toZ - forwardZ * toX;
    const dot = forwardX * toX + forwardZ * toZ;
    if (Math.abs(cross) < Math.abs(dot) * 0.35) return dot >= 0 ? 'straight ahead' : 'turn back';
    return cross > 0 ? 'turn left' : 'turn right';
  }

  function updateAt(x, z, heading = null) {
    let active = nearestSpine(x, z);
    if (!active) {
      return { ok: false, reason: 'no-spine', remaining: null, instruction: null, next: null, lateral: null, arrived: false };
    }
    let hit = projectOnPolyline(active.points, x, z);
    if (!hit) {
      return { ok: false, reason: 'no-projection', remaining: null, instruction: null, next: null, lateral: null, arrived: false };
    }
    // Automatic re-plan: a sustained stray is a wrong road, so the guide picks
    // the nearest published road and continues from there. A single frame off
    // the line (a lane change, a pothole in the geometry) is not a re-plan.
    const homeward = sceneId === 'scene-corridor' && gate?.sense === 'lte';
    // The built SC-9 approach is shorter than the highway spine. Follow it
    // immediately when the vehicle is actually on its published pavement.
    if (homeward && z < 86) {
      const road = nearestRoad(allRoads, x, z);
      const approach = road && projectOnPolyline(road.points, x, z);
      if (approach && approach.lateral <= road.width / 2 + 2) {
        active = road;
        hit = approach;
      }
    }
    let replanned = false;
    const exit = passedChesterRamp(x, z);
    plannedChesterExit = exit ? null : chesterConnectorPlan(x, z);
    if (exit) {
      // The longitudinal gate distance is not a safe route on this side of
      // the divider. Do not draw a straight shortcut across it or the verge.
      replanned = !missedHomeExit;
      if (replanned) replanCount += 1;
      missedHomeExit = true;
      offRouteFrames = 0;
      const back = exit.rampMouthZ - z;
      return { ok:true, remaining:null, remainingLabel:'—',
        instruction:'Missed Exit 78 · return to the ramp when clear',
        next:{ label:exit.label, distance:back }, lateral:hit.lateral,
        offRoute:true, replanned, arrived:false, progress:0 };
    }
    missedHomeExit = false;
    if (hit.lateral > 45) {
      offRouteFrames += 1;
      const rejoin = offRouteFrames >= REJOIN_FRAMES ? nearestRoad(allRoads, x, z, active) : null;
      if (rejoin) {
        active = rejoin;
        hit = projectOnPolyline(active.points, x, z) || hit;
        offRouteFrames = 0;
        replanned = true;
        replanCount += 1;
      }
    } else {
      offRouteFrames = 0;
    }
    spine = active;
    points = active.points;
    // Which way along the spine the car is pointing. The corridor is driven
    // both ways, so "ahead" is increasing z on the way out and decreasing z on
    // the way home; without this a southbound driver is told the exit they just
    // passed is still to come.
    let travelSign = 1;
    if (Number.isFinite(heading)) {
      const dot = Math.sin(hit.heading) * Math.sin(heading) + Math.cos(hit.heading) * Math.cos(heading);
      travelSign = dot < -0.2 ? -1 : 1;
    }
    // A leg with a gate is driven through it: the journey, not the moment, says
    // which way the mileposts run. The heading is only trusted on a leg with no
    // gate, where there is no other direction to go on. On a short road the
    // heading is the road's own orientation, not the journey's (the Exit 78 ramp
    // runs north-east to the diverge), and following it told a driver heading
    // home to turn back toward Rock Hill.
    if (gate) travelSign = gate.sense === 'lte' ? -1 : 1;
    const alongCar = hit.along;
    // Is this the carriageway the mileposts live on, or a short road that runs
    // off it to the gate?
    const carriagewayLength = Math.max(0, ...candidates.map((line) => line.length));
    const offCarriageway = active.length < carriagewayLength * 0.5;
    // A milestone behind the driver is passed; the next one ahead is the
    // instruction. Ties go to the further point so "you are here" never freezes
    // the HUD on the milestone the car is standing on.
    const unit = travelUnit(points, travelSign);
    const ahead = milestones
      .map((mark) => {
        const at = projectOnPolyline(points, mark.x, mark.z);
        // Distance is from the car, not from the start of the spine: a car on
        // the on-ramp must not be told the exit is 400 m away when it is 477.
        // It also says which side of the car the place is really on: past the
        // end of the spine every milestone projects onto the last node, so a
        // place 130 m behind a southbound car still read as 130 m ahead. The
        // point itself, measured the way the car is driving, never lies.
        const side = (mark.x - x) * unit.x + (mark.z - z) * unit.z;
        return at ? { ...mark, along: at.along, side, distance: Math.hypot(mark.x - x, mark.z - z) } : null;
      })
      .filter((mark) => mark && mark.distance > 1.5 && (travelSign > 0 ? mark.along >= alongCar - 2 : mark.along <= alongCar + 2))
      // Off the carriageway (the Exit 78 ramp, the SC-9 approach) the outbound
      // mileposts are all behind the car; a landmark that only got here by being
      // clamped onto a short road is not something to announce next. On the
      // carriageway the mileposts are real and lead the driver to the exit.
      .filter((mark) => !offCarriageway || mark.side * travelSign >= -2)
      .sort((a, b) => (a.along - b.along) * travelSign);
    // Announced in the order the car will actually reach them. Landmarks are
    // listed north-to-south in the scene, so a southbound car must walk the
    // spine the other way or it is told "Fort Mill in 115 m" 80 m past Fort
    // Mill, and counts down to the Charlotte exit it has already passed.
    const routeDistance = new Map();
    for (const mark of ahead) {
      routeDistance.set(mark, travelSign > 0 ? mark.along - alongCar : alongCar - mark.along);
    }
    // Only what is still in front of the car can be the next instruction. Past
    // the last node of the route (the arrival lane runs on beyond it) the
    // projection clamps every landmark to that node, so its along-distance says
    // nothing about which side of the car it is on: a place 130 m behind a
    // southbound car read as 130 m ahead. There the car's own position decides;
    // inside the built route the along-route order is exact and is used as is.
    const pastLastNode = hit.remaining <= 0.5;
    // `side` is how far along the car's own direction of travel the place is:
    // positive is ahead, negative is behind, whichever way the route runs.
    const aheadOfCar = (mark) => (pastLastNode ? mark.side * travelSign >= -2 : routeDistance.get(mark) >= -2);
    let next = ahead
      .filter(aheadOfCar)
      .sort((a, b) => routeDistance.get(a) - routeDistance.get(b))[0] || null;
    // Interstate mileposts are shared across carriageways. Their longitudinal
    // distance, not the median width, determines whether they have been passed.
    if (homeward) {
      next = milestones.filter(mark => Number.isFinite(mark.z) && mark.z < z - 1.5 &&
          mark.z >= gate.at && mark.label !== '721 East Apartments')
        .sort((a, b) => b.z - a.z)
        .map(mark => ({ ...mark, distance: z - mark.z }))[0] || null;
    }
    // The end of this leg: the built arrival anchor when this scene is the
    // destination, otherwise the gate the drive leaves through. A gate leg is
    // measured on the gate's own axis, so the drive home counts down to Main
    // Street instead of to the far end of the carriageway.
    const gateRemaining = gate ? Math.abs((gate.axis === 'x' ? x : z) - gate.at) : null;
    // A gate only ends the leg if the car is pointing through it: the return
    // gate is behind a car driving north, so it must not read as 300 m away.
    const gateAhead = gate ? (gate.sense === 'lte' ? travelSign < 0 : travelSign > 0) : false;
    // Standing in the scene the journey ends in is arrival, whatever the drive
    // recorded on the way: Chester ends in Chester, not at a gate beyond it.
    const atDestinationScene = Boolean(destination?.finalScene && destination.finalScene === sceneId);
    const remaining = atDestinationScene
      ? 0
      : homeward && gateAhead
        ? gateRemaining
        : arrival
          ? Math.hypot(arrival.x - x, arrival.z - z)
          : gate && gateAhead
            ? gateRemaining
            : travelSign > 0
              ? hit.remaining
              : hit.along;
    // A return leg cannot arrive at the outbound Charlotte anchor. Preserve
    // local arrival-radius behavior for other legs and destination-free guides.
    const returning = homeward;
    const arrived = atDestinationScene || (!returning && Boolean(arrival) && Math.hypot(arrival.x - x, arrival.z - z) <= (arrival.radius || 8));
    let instruction;
    const offRoute = hit.lateral > 45;
    if (arrived) instruction = `Arrived · ${destination?.label || departureLabel(arrival)}`;
    else if (offRoute) instruction = `Off route · ${rejoinSide(hit, x, z, heading)} ${formatDistance(hit.lateral)}`;
    else if (plannedChesterExit?.toTurn != null) {
      const turn = plannedChesterExit.toTurn;
      instruction = `${plannedChesterExit.label} · ramp bends left${turn > 2 ? ' in ' + formatDistance(turn) : ' here'}`;
    }
    else if (next) instruction = `${next.label} in ${formatDistance(next.distance)}`;
    else if (gate && gateAhead) instruction = `${gate.label} in ${formatDistance(gateRemaining)}`;
    else if (gate) instruction = `Turn back · ${gate.label} in ${formatDistance(gateRemaining)}`;
    else instruction = `Continue ${formatDistance(hit.remaining)}`;
    // A re-plan is announced on the frame it happens, so the driver knows the
    // route moved rather than wondering why the distance jumped.
    if (replanned) instruction = `Re-route · ${instruction}`;
    return {
      ok: true,
      remaining,
      remainingLabel: formatDistance(remaining),
      instruction,
      next: next ? { label: next.label, distance: next.distance } : null,
      lateral: hit.lateral,
      offRoute,
      replanned,
      arrived,
      progress: hit.total > 0
        ? Math.max(0, Math.min(1, travelSign > 0 ? 1 - hit.remaining / hit.total : hit.along / hit.total))
        : 0,
    };
  }

  /** Gate crossing with hysteresis: the car has to be moving through it. */
  let gateLatched = false;
  function crossedGate(x, z) {
    if (!gate || !Number.isFinite(x) || !Number.isFinite(z) || passedChesterRamp(x, z)) return null;
    const value = gate.axis === 'x' ? x : z;
    if (!Number.isFinite(value)) return null;
    // The side of the threshold is declared on the gate, never guessed from the
    // sign of its coordinate.
    const beyond = gate.sense === 'lte' ? value <= gate.at : value >= gate.at;
    if (!beyond) {
      gateLatched = false;
      return null;
    }
    if (gateLatched) return null;
    const cross=gate.axis==='x'?z:x;
    if(Number.isFinite(gate.crossMin)&&(cross<gate.crossMin||cross>gate.crossMax))return null;
    gateLatched = true;
    return { scene: gate.scene, label: gate.label };
  }

  /** Route points for the minimap, optionally clipped to the current view. */
  function routePoints() {
    if (!points || missedHomeExit) return [];
    if (plannedChesterExit) return plannedChesterExit.line.map(p=>({ x:p.x, z:p.z }));
    const line = points.map((p) => ({ x: p.x, z: p.z }));
    // The minimap line has to reach the destination, not stop at the last node.
    if (arrival && Number.isFinite(arrival.x) && Number.isFinite(arrival.z)) line.push({ x: arrival.x, z: arrival.z });
    return line;
  }

  return {
    sceneId,
    updateAt,
    crossedGate,
    routePoints,
    get hasSpine() {
      return Boolean(points);
    },
    get length() {
      return spine?.length || 0;
    },
    get replans() {
      return replanCount;
    },
  };
}

function departureLabel(arrival) {
  return arrival?.label || 'destination';
}

/**
 * The unit direction the car is driving along the spine, from its last segment.
 * The spine is published node to node, so the last segment is the way the route
 * leaves the built road, and `travelSign` flips it for the return trip.
 */
function travelUnit(points, travelSign = 1) {
  if (!points || points.length < 2) return { x: 0, z: travelSign };
  const end = points[points.length - 1];
  const previous = points[points.length - 2];
  const dx = end.x - previous.x;
  const dz = end.z - previous.z;
  const length = Math.hypot(dx, dz);
  if (!(length > 0)) return { x: 0, z: travelSign };
  return { x: (dx / length) * travelSign, z: (dz / length) * travelSign };
}

/** A forward-driving vehicle may change its journey anywhere in the corridor.
 * A stop, reverse or nearly transverse turn is not a destination change.
 * Physical road collision still controls where the vehicle can travel.
 */
export function corridorTravelDestination({ x, z, heading, speed } = {}) {
  if (![x,z,heading,speed].every(Number.isFinite) || speed < 1.5) return null;
  const forward = Math.cos(heading);
  if (forward < -0.25) return 'chester';
  if (forward > 0.25) return 'charlotte';
  return null;
}

/** The next legitimate gate for a journey, honouring direction of travel. */
export function gateForScene(sceneId, { destination = 'charlotte' } = {}) {
  const gates = SCENE_GATES[sceneId];
  if (!gates) return null;
  // The town's physical exit is independent of GPS selection.
  if (sceneId === 'scene-neighborhood') return gates.outbound;
  // Driving home uses the inbound gates; driving to Charlotte uses outbound.
  return destination === 'chester' ? gates.inbound : gates.outbound;
}

/**
 * Fallback milestones for a scene that publishes none of its own.
 *
 * A scene that builds a sign, an exit or an arrival gate should publish those
 * places as `milestones` on its map, so the instruction and the sign cannot
 * drift apart. This table only covers places with no landmark of their own yet.
 */
export const SCENE_MILESTONES = Object.freeze({
  'scene-neighborhood': Object.freeze([
    Object.freeze({ x: TOWN_EXIT.triggerX, z: TOWN_EXIT.from.z, label: 'SC-9 East · I-77 Exit 65' }),
  ]),
});

/**
 * The milestones a scene actually built: its published landmarks when it has
 * them, the fallback table otherwise. A point without a finite position or a
 * name is dropped rather than rendered as "undefined in 400 m".
 */
export function milestonesForScene(sceneId, sceneInfo = null) {
  const published = sceneInfo?.milestones || sceneInfo?.map?.milestones;
  const list = Array.isArray(published) && published.length ? published : SCENE_MILESTONES[sceneId] || [];
  return list
    .filter((mark) => Number.isFinite(mark?.x) && Number.isFinite(mark?.z) && mark.label)
    .map((mark) => ({ x: mark.x, z: mark.z, label: mark.label }));
}

/**
 * A journey is a list of legs with the speed a driver carried across a scene
 * boundary. Keeping it here (rather than in the session) means the handoff can
 * be tested without a renderer.
 */
export function createJourney(destinationId = 'charlotte') {
  const destination = DESTINATIONS[destinationId] || DESTINATIONS.charlotte;
  return { destination, legs: [], active: true };
}

/**
 * The destinations the phone offers, with which one is being driven and which
 * one the player is already standing in. A destination ends in a scene; when
 * that scene is the current one there is no drive left to plan.
 */
export function journeyChoices(journey = null, sceneId = null) {
  const active = journey?.destination?.id || null;
  return Object.values(DESTINATIONS).map((entry) => ({
    id: entry.id,
    label: entry.label,
    active: entry.id === active,
    here: entry.finalScene === sceneId,
    // A city you reach through another destination is still a real destination:
    // the drive is Charlotte first, then #300's lot-to-Meridian link.
    via: entry.via || null,
    viaLabel: entry.via ? DESTINATIONS[entry.via]?.label || null : null,
  }));
}

/**
 * Handoff decision at a gate: returns the scene to load and the speed to
 * preserve, or null when the car is not crossing anything.
 *
 * Speed is preserved within the range the destination scene can show: a 4 m/s
 * crawl stays a crawl, and 60 m/s does not become a slingshot through town.
 */
export function handoffAt(sceneId, guidance, van, journey) {
  if (!guidance || !van) return null;
  const crossed = guidance.crossedGate(van.x, van.z);
  if (!crossed) return null;
  const speed = Math.max(0, Math.min(24, Math.abs(van.speed || 0)));
  return {
    from: sceneId,
    to: crossed.scene,
    label: crossed.label,
    speed,
    heading: van.heading,
    destination: journey?.destination?.id || null,
  };
}

/** Compass octant, for "turn right in 300 m" phrasing on a real heading. */
export function compass(heading = 0) {
  const deg = ((heading / RAD) % 360 + 360) % 360;
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
}
