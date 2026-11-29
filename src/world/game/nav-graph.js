/**
 * One navigation graph for the district.
 *
 * Pedestrians, venue beats and traffic each carried their own private path
 * shape: `PED_ROUTES` and `TRAFFIC_LANES` are closed loops of points, and a
 * venue's beat is a frontage line built from its footprint. Nothing joined
 * them, so no system could answer "can a person walk from here to that door" or
 * "do these two lanes actually meet". This module builds one node/edge graph
 * from all three sources, with the crossings and junctions where their polylines
 * intersect, and answers reachability questions over it.
 *
 * No three.js and no scene state: the graph is data, so it is testable without
 * a browser and cheap enough to rebuild whenever the district data changes.
 */

/** Layers an edge can belong to. */
export const NAV_LAYERS = Object.freeze(['sidewalk', 'venue', 'road']);

/** What a pedestrian may walk on. Roads are for vehicles only. */
export const WALKABLE_LAYERS = Object.freeze(['sidewalk', 'venue']);

const EPSILON = 1e-6;
/** Nodes within this many metres of each other are the same node. */
export const SNAP = 0.05;

const nodeKey = (x, z) => `${Math.round(x / SNAP)},${Math.round(z / SNAP)}`;

function segmentIntersection(a, b, c, d) {
  const rx = b.x - a.x;
  const rz = b.z - a.z;
  const sx = d.x - c.x;
  const sz = d.z - c.z;
  const denominator = rx * sz - rz * sx;
  if (Math.abs(denominator) < EPSILON) return null;
  const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / denominator;
  const u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / denominator;
  if (t < -EPSILON || t > 1 + EPSILON || u < -EPSILON || u > 1 + EPSILON) return null;
  return { x: a.x + t * rx, z: a.z + t * rz, t, u };
}

/**
 * Build the district's graph.
 *
 * `sidewalks` and `lanes` are lists of `{ id, points: [{x,z}], ... }`. A route is
 * closed by default, because both the pedestrian beats and the traffic lanes are
 * loops; pass `closed: false` for a line. `venues` are `{ id, entrance: {x,z} }`
 * and become a door node joined to the nearest pavement node.
 */
export function buildNavigationGraph({
  sidewalks = [],
  footpaths = [],
  lanes = [],
  venues = [],
  connectorRadius = 6,
  closed = true,
} = {}) {
  /** @type {Map<string, {id:number,x:number,z:number}>} */
  const nodes = new Map();
  /** Node ids are their index here, so `nodeList[id]` is the node. */
  const nodeList = [];
  const edges = [];

  const nodeAt = (x, z) => {
    const key = nodeKey(x, z);
    let node = nodes.get(key);
    if (!node) {
      node = { id: nodeList.length, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 };
      nodeList.push(node);
      nodes.set(key, node);
    }
    return node;
  };

  // Polylines keep their identity so a crossing can be found between any two of
  // them, and so an edge can name the route it came from.
  const polylines = [];
  const addPolyline = (route, layer) => {
    const points = (route.points || []).filter((point) => Number.isFinite(point?.x) && Number.isFinite(point?.z));
    if (points.length < 2) return;
    polylines.push({ id: route.id || `route-${polylines.length}`, layer, points, isClosed: route.closed ?? closed });
  };
  // Beats and venue frontages are both pavement, so they share the walkable
  // layer and join wherever their lines cross; the route id still says which
  // producer drew the edge.
  [...sidewalks, ...footpaths].forEach((route) => addPolyline(route, 'sidewalk'));
  lanes.forEach((route) => addPolyline(route, 'road'));

  // Every crossing between two polylines becomes a split point on both, so the
  // two lanes that meet at an intersection share one node instead of passing
  // over each other. Without this a road graph is five unconnected loops.
  const splits = new Map();
  const splitListFor = (index) => {
    if (!splits.has(index)) splits.set(index, []);
    return splits.get(index);
  };
  const segmentsOf = (poly) => {
    const segments = [];
    for (let i = 0; i < poly.points.length - 1; i += 1) {
      segments.push({ index: i, a: poly.points[i], b: poly.points[i + 1] });
    }
    if (poly.isClosed) {
      segments.push({ index: poly.points.length - 1, a: poly.points[poly.points.length - 1], b: poly.points[0] });
    }
    return segments;
  };
  for (let i = 0; i < polylines.length; i += 1) {
    for (let j = i + 1; j < polylines.length; j += 1) {
      segmentsOf(polylines[i]).forEach((first) => {
        segmentsOf(polylines[j]).forEach((second) => {
          const hit = segmentIntersection(first.a, first.b, second.a, second.b);
          if (!hit) return;
          splitListFor(i).push({ segment: first.index, point: hit });
          splitListFor(j).push({ segment: second.index, point: hit });
        });
      });
    }
  }

  // Insert each polyline, honouring the splits in order along each segment.
  polylines.forEach((poly, index) => {
    const pointSplits = splitListFor(index);
    const points = poly.isClosed ? [...poly.points, poly.points[0]] : poly.points;
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const along = (point) => {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const span = Math.hypot(dx, dz) || 1;
        return ((point.x - a.x) * dx + (point.z - a.z) * dz) / span;
      };
      const between = pointSplits
        .filter((split) => split.segment === i)
        .map((split) => split.point)
        .filter((point) => {
          const t = along(point);
          const span = Math.hypot(b.x - a.x, b.z - a.z);
          return t > EPSILON && t < span - EPSILON;
        })
        .sort((first, second) => along(first) - along(second));
      let previous = nodeAt(a.x, a.z);
      [...between, b].forEach((point) => {
        const next = nodeAt(point.x, point.z);
        if (next.id !== previous.id) {
          edges.push({
            a: previous.id,
            b: next.id,
            length: Math.hypot(next.x - previous.x, next.z - previous.z),
            layer: poly.layer,
            route: poly.id,
          });
        }
        previous = next;
      });
    }
  });

  /**
   * Closest point on each pavement route, which may be part-way along an edge.
   * A door can stand within reach of more than one pavement — a venue frontage
   * and the beat that runs beside it are parallel lines about 2 m apart — so this
   * reports the nearest landing per route rather than one global nearest.
   */
  const pavementLandings = (point, radius) => {
    const best = new Map();
    edges.forEach((edge, index) => {
      if (edge.layer !== 'sidewalk') return;
      const a = nodeList[edge.a];
      const b = nodeList[edge.b];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const spanSquared = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / spanSquared));
      const x = a.x + t * dx;
      const z = a.z + t * dz;
      const distance = Math.hypot(x - point.x, z - point.z);
      if (distance > radius) return;
      const current = best.get(edge.route);
      if (!current || distance < current.distance) best.set(edge.route, { index, edge, point: { x, z }, t, distance });
    });
    return [...best.values()].sort((first, second) => first.distance - second.distance);
  };

  /** The nearest landing on one named pavement route, recomputed after a split. */
  const nearestOnRoute = (point, route) => {
    let best = null;
    edges.forEach((edge, index) => {
      if (edge.layer !== 'sidewalk' || edge.route !== route) return;
      const a = nodeList[edge.a];
      const b = nodeList[edge.b];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const spanSquared = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / spanSquared));
      const x = a.x + t * dx;
      const z = a.z + t * dz;
      const distance = Math.hypot(x - point.x, z - point.z);
      if (!best || distance < best.distance) best = { index, edge, point: { x, z }, t, distance };
    });
    return best;
  };

  /** Join a door to the pavement, splitting that pavement edge where it lands. */
  const connectToPavement = (nearest) => {
    const a = nodeList[nearest.edge.a];
    const b = nodeList[nearest.edge.b];
    let pavementNode;
    // A landing at an end reuses that end; a landing mid-edge splits it, so the
    // door meets the pavement where it actually is rather than at a corner 20 m
    // down the block.
    if (nearest.t <= EPSILON) pavementNode = a;
    else if (nearest.t >= 1 - EPSILON) pavementNode = b;
    else {
      pavementNode = nodeAt(nearest.point.x, nearest.point.z);
      edges.splice(nearest.index, 1, {
        a: a.id,
        b: pavementNode.id,
        length: Math.hypot(pavementNode.x - a.x, pavementNode.z - a.z),
        layer: 'sidewalk',
        route: nearest.edge.route,
      }, {
        a: pavementNode.id,
        b: b.id,
        length: Math.hypot(b.x - pavementNode.x, b.z - pavementNode.z),
        layer: 'sidewalk',
        route: nearest.edge.route,
      });
    }
    return { node: pavementNode, distance: nearest.distance };
  };

  // A venue door is a node on the pavement in front of it. The connector is its
  // own layer so a pedestrian may step from the pavement to a door and back, but
  // a path can still be asked for pavements only.
  const venueEntrances = venues.map((venue) => {
    const entrance = venue.entrance;
    if (!entrance) return { id: venue.id, connected: false, reason: 'no entrance' };
    const door = nodeAt(entrance.x, entrance.z);
    const landings = pavementLandings(entrance, connectorRadius);
    if (!landings.length) {
      return { id: venue.id, connected: false, reason: 'no pavement within reach', distance: null, node: door.id };
    }
    let connectors = 0;
    landings.forEach((candidate) => {
      // Recompute per route: splitting one pavement shifts the index of every edge
      // after it, so a landing found before the split can no longer be trusted.
      const fresh = nearestOnRoute(entrance, candidate.edge.route);
      const landing = fresh ? connectToPavement(fresh) : null;
      if (!landing || landing.node.id === door.id) return;
      edges.push({
        a: door.id,
        b: landing.node.id,
        length: Math.hypot(landing.node.x - door.x, landing.node.z - door.z),
        layer: 'venue',
        route: `${venue.id}:entrance`,
      });
      connectors += 1;
    });
    return {
      id: venue.id,
      connected: true,
      distance: Math.round(landings[0].distance * 100) / 100,
      pavements: landings.length,
      connectors,
      node: door.id,
    };
  });

  const list = nodeList;
  const adjacency = new Map(list.map((node) => [node.id, []]));
  edges.forEach((edge, index) => {
    if (edge.length <= SNAP) return;
    adjacency.get(edge.a).push({ to: edge.b, index });
    adjacency.get(edge.b).push({ to: edge.a, index });
  });

  return { nodes: list, edges, adjacency, venueEntrances };
}

/** Nearest node to a point, optionally restricted to nodes that touch a layer. */
export function nearestNode(graph, point, { layers = null } = {}) {
  if (!graph || !point) return null;
  let best = null;
  graph.nodes.forEach((node) => {
    const distance = Math.hypot(node.x - point.x, node.z - point.z);
    if (best && distance >= best.distance) return;
    if (layers) {
      const touches = (graph.adjacency.get(node.id) || []).some(({ index }) => layers.includes(graph.edges[index].layer));
      if (!touches) return;
    }
    best = { node, distance };
  });
  return best;
}

/**
 * Shortest walk between two nodes, over the layers the caller allows. Dijkstra
 * over an adjacency list: the district graph is a few hundred nodes, so a binary
 * heap would be more code than it saves.
 */
export function findPath(graph, from, to, { walkable = WALKABLE_LAYERS } = {}) {
  if (!graph || from == null || to == null) return null;
  if (from === to) return { nodes: [from], length: 0, layers: [], routes: [] };
  const distance = new Map([[from, 0]]);
  const previous = new Map();
  const visited = new Set();
  const queue = [from];
  while (queue.length) {
    let bestIndex = 0;
    for (let i = 1; i < queue.length; i += 1) {
      if ((distance.get(queue[i]) ?? Infinity) < (distance.get(queue[bestIndex]) ?? Infinity)) bestIndex = i;
    }
    const current = queue.splice(bestIndex, 1)[0];
    if (current === to) break;
    if (visited.has(current)) continue;
    visited.add(current);
    (graph.adjacency.get(current) || []).forEach(({ to: next, index }) => {
      const edge = graph.edges[index];
      if (!walkable.includes(edge.layer)) return;
      const candidate = (distance.get(current) ?? Infinity) + edge.length;
      if (candidate < (distance.get(next) ?? Infinity)) {
        distance.set(next, candidate);
        previous.set(next, { from: current, index });
        queue.push(next);
      }
    });
  }
  if (!distance.has(to)) return null;
  const nodes = [to];
  const layers = [];
  const routes = [];
  for (let cursor = to; previous.has(cursor);) {
    const step = previous.get(cursor);
    layers.unshift(graph.edges[step.index].layer);
    routes.unshift(graph.edges[step.index].route);
    cursor = step.from;
    nodes.unshift(cursor);
  }
  return { nodes, length: Math.round(distance.get(to) * 100) / 100, layers, routes };
}

/**
 * Connected components over the edges a predicate allows. Nodes with no allowed
 * edge are not a component of their own — they are counted separately as
 * isolated, so "68 components" cannot be mistaken for 68 walkable islands.
 */
function componentOf(graph, predicate = () => true) {
  const parent = new Map();
  const find = (id) => {
    let cursor = id;
    while (parent.get(cursor) !== cursor) cursor = parent.get(cursor);
    return cursor;
  };
  const add = (id) => {
    if (!parent.has(id)) parent.set(id, id);
  };
  graph.edges.filter(predicate).forEach((edge) => {
    add(edge.a);
    add(edge.b);
    const a = find(edge.a);
    const b = find(edge.b);
    if (a !== b) parent.set(a, b);
  });
  const groups = new Map();
  parent.forEach((value, id) => {
    const root = find(id);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(id);
  });
  return [...groups.values()];
}

/** What the graph is made of, and what it proves about the district. */
export function navStats(graph) {
  if (!graph) return null;
  const byLayer = {};
  NAV_LAYERS.forEach((layer) => { byLayer[layer] = 0; });
  let length = 0;
  graph.edges.forEach((edge) => {
    byLayer[edge.layer] = (byLayer[edge.layer] || 0) + 1;
    length += edge.length;
  });
  const components = componentOf(graph);
  const walkable = new Set(WALKABLE_LAYERS);
  const walkableComponents = componentOf(graph, (edge) => walkable.has(edge.layer));
  const routes = [...new Set(graph.edges.map((edge) => edge.route))].sort();
  return {
    nodes: graph.nodes.length,
    edges: graph.edges.length,
    length: Math.round(length * 10) / 10,
    layers: byLayer,
    components: components.length,
    largestComponent: Math.max(0, ...components.map((group) => group.length)),
    walkableComponents: walkableComponents.length,
    largestWalkableComponent: Math.max(0, ...walkableComponents.map((group) => group.length)),
    isolated: graph.nodes.length - new Set(components.flat()).size,
    routes: routes.length,
    venues: graph.venueEntrances.length,
    venueConnectors: byLayer.venue || 0,
    venuesConnected: graph.venueEntrances.filter((venue) => venue.connected).length,
    venuesUnconnected: graph.venueEntrances.filter((venue) => !venue.connected).map((venue) => venue.id),
  };
}
