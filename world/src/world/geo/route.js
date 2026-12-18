/**
 * A navigable road graph built from the real road network.
 *
 * Every place's OSM ways become edges between shared vertices, so two streets
 * that meet at the same OSM node are connected in the graph. Places are joined
 * to each other by explicit `links` that carry the corridor distance the game
 * compresses, so a route from the family house in Chester to the apartment in
 * Charlotte is one continuous path rather than a menu jump.
 *
 * Nothing here renders. It answers: where is the nearest road, what is the
 * route, what are the turns, and how far is left.
 */

const METRES_PER_DEG = 110574;

function key(x, z, cell = 2) {
  return `${Math.round(x / cell)}:${Math.round(z / cell)}`;
}

function projectPoint(transform, x, z) {
  const scale = transform.scale ?? 1;
  const rotation = transform.rotation ?? 0;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const sx = x * scale;
  const sz = z * scale;
  return {
    x: (transform.x ?? 0) + sx * cos - sz * sin,
    z: (transform.z ?? 0) + sx * sin + sz * cos,
  };
}

/** Road class cost: motorways are faster, service lanes slower. */
const SPEED = {
  motorway: 30, motorway_link: 16, trunk: 26, trunk_link: 15,
  primary: 20, primary_link: 13, secondary: 18, secondary_link: 12,
  tertiary: 16, tertiary_link: 11, residential: 11, unclassified: 10,
  living_street: 6, service: 5,
};

export function travelSpeed(kind) {
  return SPEED[kind] || 10;
}

/**
 * @param places  [{ slug, data, transform, name? }]
 * @param options.links  [{ from:{slug,x,z}, to:{slug,x,z}, kind, metres }]
 */
export function buildRoadGraph(places, { links = [], radius = 900, cell = 2 } = {}) {
  const nodes = [];
  const nodeByKey = new Map();
  const edges = [];
  const adjacency = new Map();

  const nodeFor = (x, z) => {
    const k = key(x, z, cell);
    let id = nodeByKey.get(k);
    if (id === undefined) {
      id = nodes.length;
      nodes.push({ id, x, z, keys: [k] });
      nodeByKey.set(k, id);
      adjacency.set(id, []);
    }
    return id;
  };
  const addEdge = (a, b, meta) => {
    if (a === b) return;
    const dx = nodes[b].x - nodes[a].x;
    const dz = nodes[b].z - nodes[a].z;
    const length = Math.hypot(dx, dz);
    if (length < 0.5) return;
    const speed = travelSpeed(meta.kind);
    const edge = {
      id: edges.length,
      a, b, length, speed,
      kind: meta.kind,
      name: meta.name || '',
      slug: meta.slug,
      oneway: Boolean(meta.oneway),
      seconds: length / Math.max(1, speed),
      bridge: Boolean(meta.bridge),
    };
    edges.push(edge);
    adjacency.get(a).push({ to: b, edge });
    if (!meta.oneway) adjacency.get(b).push({ to: a, edge: { ...edge, id: edge.id, a: b, b: a } });
  };

  // Pass 1: every retained vertex becomes a node, and every road segment is
  // registered in a coarse grid.
  const segments = [];
  const grid = new Map();
  const CELL = 40;
  const cellIds = (ax, az, bx, bz) => {
    const out = [];
    const minX = Math.floor(Math.min(ax, bx) / CELL);
    const maxX = Math.floor(Math.max(ax, bx) / CELL);
    const minZ = Math.floor(Math.min(az, bz) / CELL);
    const maxZ = Math.floor(Math.max(az, bz) / CELL);
    for (let cx = minX; cx <= maxX; cx++) for (let cz = minZ; cz <= maxZ; cz++) out.push(`${cx}:${cz}`);
    return out;
  };
  for (const place of places) {
    const transform = place.transform || {};
    const slug = place.slug;
    for (const road of place.data.roads) {
      const points = road.points;
      if (!points || points.length < 2) continue;
      let previous = null;
      for (const [x, z] of points) {
        const scene = projectPoint(transform, x, z);
        const inside = Math.hypot(x, z) < radius
          || Math.hypot(scene.x - (transform.x || 0), scene.z - (transform.z || 0)) < radius;
        if (!inside) { previous = null; continue; }
        const id = nodeFor(scene.x, scene.z);
        if (previous !== null) {
          const index = segments.length;
          segments.push({
            a: previous, b: id,
            ax: nodes[previous].x, az: nodes[previous].z,
            bx: nodes[id].x, bz: nodes[id].z,
            meta: { kind: road.kind, name: road.name || road.ref, slug, oneway: road.oneway, bridge: road.bridge },
            splits: [],
          });
          for (const cellKey of cellIds(nodes[previous].x, nodes[previous].z, nodes[id].x, nodes[id].z)) {
            if (!grid.has(cellKey)) grid.set(cellKey, []);
            grid.get(cellKey).push(index);
          }
        }
        previous = id;
      }
    }
  }

  // Pass 2: split segments where they cross another segment. The fetch
  // simplifies polylines, which drops the shared vertex at a junction when the
  // road runs straight through it, so topology has to be recovered here or two
  // crossing streets would never be connected.
  const TOLERANCE = 0.05;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const candidates = new Set();
    for (const cellKey of cellIds(s.ax, s.az, s.bx, s.bz)) {
      for (const other of grid.get(cellKey) || []) if (other !== i) candidates.add(other);
    }
    for (const j of candidates) {
      if (j < i) continue; // each pair once
      const t = segments[j];
      const hit = segmentIntersection(s, t);
      if (!hit) continue;
      // Record the crossing point so both segments share one node.
      const point = { x: s.ax + (s.bx - s.ax) * hit.u, z: s.az + (s.bz - s.az) * hit.u };
      if (hit.u > TOLERANCE && hit.u < 1 - TOLERANCE) s.splits.push({ u: hit.u, point });
      if (hit.v > TOLERANCE && hit.v < 1 - TOLERANCE) t.splits.push({ u: hit.v, point });
    }
  }

  // Pass 2b: snap road *ends* onto any segment they land on. A T-junction in
  // OSM is usually a node in the middle of another way, and simplification can
  // leave the two polylines a metre apart instead of sharing a vertex.
  const SNAP = 3.0;
  const snapCells = (x, z) => {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const out = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) out.push(`${cx + dx}:${cz + dz}`);
    return out;
  };
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    for (const end of [{ node: s.a, x: s.ax, z: s.az }, { node: s.b, x: s.bx, z: s.bz }]) {
      const candidates = new Set();
      for (const cellKey of snapCells(end.x, end.z)) {
        for (const other of grid.get(cellKey) || []) if (other !== i) candidates.add(other);
      }
      for (const j of candidates) {
        const t = segments[j];
        if (Math.hypot(t.ax - t.bx, t.az - t.bz) < SNAP) continue;
        const rx = t.bx - t.ax;
        const rz = t.bz - t.az;
        const lengthSq = rx * rx + rz * rz;
        let u = ((end.x - t.ax) * rx + (end.z - t.az) * rz) / lengthSq;
        if (u <= 0.02 || u >= 0.98) continue;
        const px = t.ax + rx * u;
        const pz = t.az + rz * u;
        if (Math.hypot(px - end.x, pz - end.z) > SNAP) continue;
        t.splits.push({ u, point: { x: end.x, z: end.z } });
      }
    }
  }

  // Pass 3: emit edges between consecutive split points.
  for (const s of segments) {
    const marks = [];
    for (const split of s.splits) {
      const t = split.u;
      const point = split.point || { x: s.ax + (s.bx - s.ax) * t, z: s.az + (s.bz - s.az) * t };
      marks.push({ t, point });
    }
    marks.sort((a, b) => a.t - b.t);
    let previousNode = s.a;
    let previousPoint = { x: s.ax, z: s.az };
    for (const mark of marks) {
      if (mark.t <= 0.001 || mark.t >= 0.999) continue;
      const id = nodeFor(mark.point.x, mark.point.z);
      if (id === previousNode) continue;
      addEdge(previousNode, id, s.meta);
      previousNode = id;
      previousPoint = mark.point;
    }
    void previousPoint;
    addEdge(previousNode, s.b, s.meta);
  }

  // Stitch near-touching fragments: OSM ways that stop a few metres short of a
  // junction (a gate, a footway link, a rounding of the simplified polyline)
  // leave a town as several disconnected islands. Joining nodes from different
  // components within 30 m makes each town one drivable network.
  stitchNearby(nodes, adjacency, addEdge, 30);

  // Explicit inter-city links: the game's compressed corridor between places.
  // They attach to the main road component, never to a detached driveway at the
  // edge of an extract, or the journey would dead-end on a private lane.
  const linkNodes = [];
  const mainComponent = new Set(largestComponent(adjacency).nodes);
  // Attach to a node that actually joins roads (degree ≥ 2). A nearest-node
  // search alone lands on dead-end stubs and detached drives, which is how a
  // corridor link ends up pointing at a car park instead of the highway.
  const nearestJunction = (x, z, reach) => {
    let best = null;
    let bestDistance = reach;
    for (const node of nodes) {
      if ((adjacency.get(node.id) || []).length < 2) continue;
      const d = Math.hypot(node.x - x, node.z - z);
      if (d < bestDistance) { bestDistance = d; best = node; }
    }
    return best || nearestNodeTo(nodes, x, z, reach);
  };
  for (const link of links) {
    const reach = link.maxDistance ?? 3000;
    const from = nearestJunction(link.from.x, link.from.z, reach);
    const to = nearestJunction(link.to.x, link.to.z, reach);
    if (!from || !to || from.id === to.id) continue;
    if (!from || !to) continue;
    const metres = link.metres || 1000;
    const edge = {
      id: edges.length,
      a: from.id, b: to.id, length: metres,
      speed: link.speed || 26,
      kind: link.kind || 'interstate',
      name: link.name || 'I-77',
      slug: 'link',
      oneway: false,
      seconds: metres / (link.speed || 26),
      bridge: false,
      link: true,
    };
    edges.push(edge);
    adjacency.get(from.id).push({ to: to.id, edge });
    adjacency.get(to.id).push({ to: from.id, edge: { ...edge, a: to.id, b: from.id } });
    linkNodes.push({ from: from.id, to: to.id, metres });
  }

  // The corridor spine: each link end joins the next link's start, so the
  // interstate is one continuous chain even where a town's own streets are
  // fragmented. A spur at each end reaches the nearest junction, so the last
  // mile into a town is always drivable.
  for (let i = 0; i + 1 < linkNodes.length; i++) {
    const a = linkNodes[i].to;
    const b = linkNodes[i + 1].from;
    if (a !== b) {
      const length = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
      const edge = {
        id: edges.length, a, b, length, speed: 24, kind: 'interstate',
        name: 'I-77', slug: 'spine', oneway: false, seconds: length / 24, bridge: false, link: true,
      };
      edges.push(edge);
      adjacency.get(a).push({ to: b, edge });
      adjacency.get(b).push({ to: a, edge: { ...edge, a: b, b: a } });
    }
  }
  for (const end of linkNodes) {
    for (const id of [end.from, end.to]) {
      let best = null;
      let bestDistance = 2000;
      for (const node of nodes) {
        if (node.id === id) continue;
        if ((adjacency.get(node.id) || []).length < 2) continue;
        const d = Math.hypot(node.x - nodes[id].x, node.z - nodes[id].z);
        if (d < bestDistance) { bestDistance = d; best = node; }
      }
      if (!best) continue;
      if ((adjacency.get(id) || []).some(link => link.to === best.id)) continue;
      const length = Math.max(1, bestDistance);
      const edge = {
        id: edges.length, a: id, b: best.id, length, speed: 12, kind: 'residential',
        name: 'Local street', slug: 'spur', oneway: false, seconds: length / 12, bridge: false, link: true,
      };
      edges.push(edge);
      adjacency.get(id).push({ to: best.id, edge });
      adjacency.get(best.id).push({ to: id, edge: { ...edge, a: best.id, b: id } });
    }
  }

  const graph = {
    nodes, edges, adjacency,
    mainComponent,
    stats: {
      nodes: nodes.length,
      edges: edges.length,
      places: places.length,
      connected: nodes.length ? largestComponent(adjacency).size : 0,
    },
  };
  return graph;
}

/** Union-find stitching of components that physically nearly touch. */
function stitchNearby(nodes, adjacency, addEdge, gap = 30) {
  if (!nodes.length) return 0;
  const parent = nodes.map((_, i) => i);
  const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const union = (a, b) => { const ra = find(a); const rb = find(b); if (ra !== rb) parent[rb] = ra; };
  for (const [id, list] of adjacency) for (const { to } of list) union(id, to);
  const CELL = gap;
  const buckets = new Map();
  for (const node of nodes) {
    const k = `${Math.floor(node.x / CELL)}:${Math.floor(node.z / CELL)}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(node.id);
  }
  let joined = 0;
  for (const node of nodes) {
    const cx = Math.floor(node.x / CELL);
    const cz = Math.floor(node.z / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = buckets.get(`${cx + dx}:${cz + dz}`);
        if (!bucket) continue;
        for (const other of bucket) {
          if (other === node.id) continue;
          if (find(node.id) === find(other)) continue;
          const target = nodes[other];
          if (Math.hypot(target.x - node.x, target.z - node.z) > gap) continue;
          const before = adjacency.get(node.id) || [];
          addEdge(node.id, other, { kind: 'service', name: 'Connector', slug: 'stitch' });
          if (before.length) joined += 1;
          union(node.id, other);
        }
      }
    }
  }
  return joined;
}

/** Segment/segment intersection in the XZ plane, with a small parallel guard. */
function segmentIntersection(s, t) {
  const rx = s.bx - s.ax;
  const rz = s.bz - s.az;
  const qx = t.bx - t.ax;
  const qz = t.bz - t.az;
  const denom = rx * qz - rz * qx;
  if (Math.abs(denom) < 1e-6) return null; // parallel or collinear
  const ox = t.ax - s.ax;
  const oz = t.az - s.az;
  const u = (ox * qz - oz * qx) / denom;
  const v = (ox * rz - oz * rx) / denom;
  if (u < 0.02 || u > 0.98 || v < 0.02 || v > 0.98) return null;
  return { u, v };
}

function largestComponent(adjacency) {
  const seen = new Set();
  let best = { size: 0, nodes: [] };
  for (const start of adjacency.keys()) {
    if (seen.has(start)) continue;
    const stack = [start];
    const component = new Set();
    while (stack.length) {
      const id = stack.pop();
      if (component.has(id)) continue;
      component.add(id);
      seen.add(id);
      for (const { to } of adjacency.get(id) || []) if (!component.has(to)) stack.push(to);
    }
    if (component.size > best.size) best = { size: component.size, nodes: [...component] };
  }
  return best;
}

export function nearestNodeTo(nodes, x, z, maxDistance = 400) {
  let best = null;
  let bestDistance = maxDistance;
  for (const node of nodes) {
    const d = Math.hypot(node.x - x, node.z - z);
    if (d < bestDistance) { bestDistance = d; best = node; }
  }
  return best;
}

export function nearestNode(graph, x, z, maxDistance = 400) {
  return nearestNodeTo(graph.nodes, x, z, maxDistance);
}

/**
 * Nearest node inside the graph's main road component. Destinations and start
 * points snap here, so a route never begins or ends on a detached driveway.
 */
export function nearestMainNode(graph, x, z, maxDistance = 900) {
  let best = null;
  let bestDistance = maxDistance;
  for (const node of graph.nodes) {
    if ((graph.adjacency.get(node.id) || []).length < 2) continue;
    const d = Math.hypot(node.x - x, node.z - z);
    if (d < bestDistance) { bestDistance = d; best = node; }
  }
  return best || nearestNodeTo(graph.nodes, x, z, maxDistance);
}

/** A* over travel time, with Euclidean distance as the admissible heuristic. */
export function findRoute(graph, from, to, { maxNodes = 200000 } = {}) {
  const start = typeof from === 'number' ? from : nearestMainNode(graph, from.x, from.z);
  const goal = typeof to === 'number' ? to : nearestMainNode(graph, to.x, to.z);
  if (start == null || goal == null) return null;
  const startId = typeof start === 'number' ? start : start.id;
  const goalId = typeof goal === 'number' ? goal : goal.id;
  if (startId === goalId) return { nodes: [startId], edges: [], metres: 0, seconds: 0, steps: [] };

  const goalNode = graph.nodes[goalId];
  const open = new Map([[startId, 0]]);
  const gScore = new Map([[startId, 0]]);
  const cameFrom = new Map();
  const closed = new Set();
  let visited = 0;
  const heuristic = id => {
    const node = graph.nodes[id];
    return Math.hypot(node.x - goalNode.x, node.z - goalNode.z) / 30;
  };

  while (open.size) {
    let current = null;
    let currentF = Infinity;
    for (const [id, f] of open) if (f < currentF) { current = id; currentF = f; }
    open.delete(current);
    if (current === goalId) break;
    if (closed.has(current)) continue;
    closed.add(current);
    if (++visited > maxNodes) break;
    for (const { to: next, edge } of graph.adjacency.get(current) || []) {
      if (closed.has(next)) continue;
      const tentative = (gScore.get(current) ?? Infinity) + edge.seconds;
      if (tentative < (gScore.get(next) ?? Infinity)) {
        cameFrom.set(next, { from: current, edge });
        gScore.set(next, tentative);
        open.set(next, tentative + heuristic(next));
      }
    }
  }

  if (!cameFrom.has(goalId) && startId !== goalId) return null;
  const path = [goalId];
  const usedEdges = [];
  let cursor = goalId;
  while (cursor !== startId) {
    const step = cameFrom.get(cursor);
    if (!step) return null;
    usedEdges.unshift(step.edge);
    cursor = step.from;
    path.unshift(cursor);
  }
  const metres = usedEdges.reduce((sum, edge) => sum + edge.length, 0);
  const seconds = usedEdges.reduce((sum, edge) => sum + edge.seconds, 0);
  return {
    nodes: path,
    edges: usedEdges,
    metres,
    seconds,
    steps: turnByTurn(graph, path, usedEdges),
    geometry: path.map(id => ({ x: graph.nodes[id].x, z: graph.nodes[id].z })),
  };
}

/** Merge consecutive edges into readable instructions. */
export function turnByTurn(graph, path, edges) {
  const steps = [];
  let index = 0;
  while (index < edges.length) {
    const name = edges[index].name || edges[index].kind;
    let length = 0;
    let seconds = 0;
    let last = index;
    while (last < edges.length && (edges[last].name || edges[last].kind) === name) {
      length += edges[last].length;
      seconds += edges[last].seconds;
      last += 1;
    }
    const startNode = graph.nodes[path[index]];
    const endNode = graph.nodes[path[Math.min(path.length - 1, last)]];
    let turn = 'straight';
    if (steps.length) {
      const previous = steps[steps.length - 1];
      const ax = startNode.x - previous.end.x;
      const az = startNode.z - previous.end.z;
      const bx = endNode.x - startNode.x;
      const bz = endNode.z - startNode.z;
      const cross = ax * bz - az * bx;
      const dot = ax * bx + az * bz;
      const angle = Math.atan2(cross, dot);
      if (Math.abs(angle) > 2.2) turn = 'uturn';
      else if (angle > 0.5) turn = 'right';
      else if (angle < -0.5) turn = 'left';
      else turn = 'straight';
    }
    steps.push({
      name,
      kind: edges[index].kind,
      turn,
      metres: Math.round(length),
      seconds: Math.round(seconds),
      start: { x: startNode.x, z: startNode.z },
      end: { x: endNode.x, z: endNode.z },
    });
    index = last;
  }
  return steps;
}

/** Distance left along a route from the point closest to (x,z). */
export function remainingDistance(route, x, z) {
  if (!route || !route.geometry?.length) return 0;
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < route.geometry.length; i++) {
    const point = route.geometry[i];
    const d = Math.hypot(point.x - x, point.z - z);
    if (d < bestDistance) { bestDistance = d; best = i; }
  }
  let metres = 0;
  for (let i = best; i < route.edges.length; i++) metres += route.edges[i].length;
  return metres;
}

/**
 * Which instruction a driver at (x,z) is currently following, and what comes
 * next. Steps are contiguous edge ranges grouped by road name, so the index is
 * recovered by grouping the edges the same way the route did.
 */
export function nextInstruction(route, x, z) {
  if (!route?.steps?.length || !route.edges.length) return null;
  const edgeStep = [];
  let stepIndex = 0;
  let name = null;
  for (let i = 0; i < route.edges.length; i++) {
    const edge = route.edges[i];
    const edgeName = edge.name || edge.kind;
    if (i > 0 && edgeName !== name) stepIndex += 1;
    name = edgeName;
    edgeStep.push(stepIndex);
  }
  let bestEdge = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < route.geometry.length; i++) {
    const d = Math.hypot(route.geometry[i].x - x, route.geometry[i].z - z);
    if (d < bestDistance) { bestDistance = d; bestEdge = i; }
  }
  const current = Math.min(route.steps.length - 1, edgeStep[Math.min(bestEdge, edgeStep.length - 1)] ?? 0);
  const step = route.steps[current];
  return {
    now: step,
    next: route.steps[current + 1] || null,
    inMetres: Math.max(0, Math.round(Math.hypot(step.end.x - x, step.end.z - z))),
    remaining: Math.round(remainingDistance(route, x, z)),
  };
}
