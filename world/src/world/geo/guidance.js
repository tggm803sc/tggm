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

const RAD = Math.PI / 180;

/** Scene gates: where a drive leaves one built place and continues in the next. */
export const SCENE_GATES = Object.freeze({
  'scene-neighborhood': Object.freeze({
    outbound: Object.freeze({ axis: 'x', at: 52, sense: 'gte', scene: 'scene-corridor', label: 'I-77 on-ramp' }),
    inbound: null,
  }),
  'scene-corridor': Object.freeze({
    outbound: Object.freeze({ axis: 'z', at: 908, sense: 'gte', scene: 'scene-apartments', label: '721 East Apartments' }),
    // Southbound is the return trip: the same corridor, the other direction.
    inbound: Object.freeze({ axis: 'z', at: 12, sense: 'lte', scene: 'scene-neighborhood', label: 'Chester' }),
  }),
});

/** The net one-way chain, used to describe a journey before it is driven. */
export const OUTBOUND_CHAIN = Object.freeze(['scene-neighborhood', 'scene-corridor', 'scene-apartments']);

export const DESTINATIONS = Object.freeze({
  charlotte: Object.freeze({ id: 'charlotte', label: 'Charlotte · 721 East', finalScene: 'scene-apartments' }),
  chester: Object.freeze({ id: 'chester', label: 'Chester · family home', finalScene: 'scene-neighborhood' }),
});

/** "420 m" / "1.4 km" — never "0.4 km" for something a driver can see. */
export function formatDistance(metres) {
  if (!Number.isFinite(metres)) return '—';
  const m = Math.max(0, Math.round(metres));
  if (m < 1000) return `${m} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

/**
 * The longest polyline in a scene map is its spine: Main Street in Chester,
 * the carriageway in the corridor. Returns null rather than inventing a route
 * when a scene publishes only rectangles.
 */
export function polylineFromRoads(roads = []) {
  let best = null;
  let bestLength = 0;
  for (const road of roads) {
    if (!road?.from || !road?.to) continue;
    const points = [road.from, ...(road.via || []), road.to].map((p) => ({ x: p.x, z: p.z }));
    const length = polylineLength(points);
    if (length > bestLength) {
      bestLength = length;
      best = { points, width: road.width || 8, length };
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
export function createGuidance({ sceneId = null, map = null, milestones = [], arrival = null, gate = null, destination = null } = {}) {
  const spine = polylineFromRoads(map?.roads);
  const points = spine?.points || null;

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
    if (!points) {
      return { ok: false, reason: 'no-spine', remaining: null, instruction: null, next: null, lateral: null, arrived: false };
    }
    const hit = projectOnPolyline(points, x, z);
    if (!hit) {
      return { ok: false, reason: 'no-projection', remaining: null, instruction: null, next: null, lateral: null, arrived: false };
    }
    // A milestone behind the driver is passed; the next one ahead is the
    // instruction. Ties go to the further point so "you are here" never freezes
    // the HUD on the milestone the car is standing on.
    const ahead = milestones
      .map((mark) => {
        const at = projectOnPolyline(points, mark.x, mark.z);
        // Distance is from the car, not from the start of the spine: a car on
        // the on-ramp must not be told the exit is 400 m away when it is 477.
        return at ? { ...mark, along: at.along, distance: Math.hypot(mark.x - x, mark.z - z) } : null;
      })
      .filter((mark) => mark && mark.distance > 1.5 && mark.along >= hit.along - 2)
      .sort((a, b) => a.along - b.along);
    const next = ahead[0] || null;
    const remaining = arrival ? Math.hypot(arrival.x - x, arrival.z - z) : hit.remaining;
    const arrived = Boolean(arrival) && Math.hypot(arrival.x - x, arrival.z - z) <= (arrival.radius || 8);
    let instruction;
    const offRoute = hit.lateral > 45;
    if (arrived) instruction = `Arrived · ${destination?.label || departureLabel(arrival)}`;
    else if (offRoute) instruction = `Off route · ${rejoinSide(hit, x, z, heading)} ${formatDistance(hit.lateral)}`;
    else if (next) instruction = `${next.label} in ${formatDistance(next.distance)}`;
    else instruction = `Continue ${formatDistance(hit.remaining)}`;
    return {
      ok: true,
      remaining,
      remainingLabel: formatDistance(remaining),
      instruction,
      next: next ? { label: next.label, distance: next.distance } : null,
      lateral: hit.lateral,
      offRoute,
      arrived,
      progress: hit.total > 0 ? Math.max(0, Math.min(1, 1 - hit.remaining / hit.total)) : 0,
    };
  }

  /** Gate crossing with hysteresis: the car has to be moving through it. */
  let gateLatched = false;
  function crossedGate(x, z) {
    if (!gate) return null;
    const value = gate.axis === 'x' ? x : z;
    if (!Number.isFinite(value)) return null;
    // Threshold sign is a coordinate, not a direction of travel. The
    // southbound Chester exit has a positive coordinate and decreasing z.
    const sense = gate.sense || (gate.at >= 0 ? 'gte' : 'lte');
    const beyond = sense === 'lte' ? value <= gate.at : value >= gate.at;
    if (!beyond) {
      gateLatched = false;
      return null;
    }
    if (gateLatched) return null;
    gateLatched = true;
    return { scene: gate.scene, label: gate.label };
  }

  /** Route points for the minimap, optionally clipped to the current view. */
  function routePoints() {
    if (!points) return [];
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
  };
}

function departureLabel(arrival) {
  return arrival?.label || 'destination';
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
  // Driving home uses the inbound gates; driving to Charlotte uses outbound.
  return destination === 'chester' ? gates.inbound : gates.outbound;
}

/** Named points a driver should see called out on each leg. */
export const SCENE_MILESTONES = Object.freeze({
  'scene-neighborhood': Object.freeze([
    Object.freeze({ x: 52, z: 12, label: 'Main Street · I-77 on-ramp' }),
  ]),
  'scene-corridor': Object.freeze([
    Object.freeze({ x: 7, z: 486, label: 'Exit 82 · Rock Hill' }),
    Object.freeze({ x: 7, z: 700, label: 'NC state line' }),
    Object.freeze({ x: 7, z: 800, label: 'Fort Mill' }),
    Object.freeze({ x: 7, z: 916, label: '721 East Apartments' }),
  ]),
});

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
