/**
 * A real interstate, built from the OSM extract of I-77.
 *
 * Everything horizontal here comes from the data: the alignment of the
 * carriageway, the ramps in the interchange, the 44 ways OSM flags as bridges,
 * the names of the roads those bridges carry, and the elevation under all of it.
 * Everything that is a game decision is marked as one in the comments below —
 * chiefly the fuel station and the rest area, which OSM's node extract did not
 * carry, so they are placed beside real ramps instead of pretending to be
 * surveyed addresses.
 *
 * Cost discipline: geometry is merged into six vertex-coloured buckets, so the
 * whole corridor (carriageways, ramps, decks, piers, parapets, guardrails,
 * lights, signs, trees, buildings) is a handful of draw calls.
 */
import * as THREE from 'three';
import { placeAt, reliefAt } from './dataset.js';

const QUALITY = {
  high: { curve: 5, trees: 260, lightSpacing: 110, guardPosts: true, chevrons: true, parapet: true },
  balanced: { curve: 8, trees: 150, lightSpacing: 160, guardPosts: false, chevrons: true, parapet: true },
  low: { curve: 14, trees: 70, lightSpacing: 260, guardPosts: false, chevrons: false, parapet: false },
};

const COLOURS = {
  asphalt: [0.113, 0.121, 0.129],
  shoulder: [0.153, 0.157, 0.163],
  ramp: [0.129, 0.137, 0.145],
  concrete: [0.576, 0.573, 0.549],
  pier: [0.5, 0.498, 0.478],
  metal: [0.53, 0.55, 0.56],
  darkMetal: [0.24, 0.26, 0.27],
  line: [0.86, 0.84, 0.72],
  chevron: [0.9, 0.88, 0.12],
  grass: [0.235, 0.31, 0.19],
  earth: [0.36, 0.31, 0.22],
  trunk: [0.24, 0.18, 0.13],
  crown: [0.16, 0.27, 0.15],
  crownLight: [0.2, 0.32, 0.17],
  lamp: [0.92, 0.86, 0.66],
  store: [0.82, 0.79, 0.71],
  glass: [0.13, 0.2, 0.24],
  canopy: [0.85, 0.86, 0.85],
  fuelRed: [0.55, 0.2, 0.16],
};

/* ── buckets ───────────────────────────────────────────────────────────── */

function bucket() {
  return { pos: [], col: [], idx: [], uv: [] };
}

function vertex(target, x, y, z, colour, u = 0, v = 0) {
  target.pos.push(x, y, z);
  target.col.push(colour[0], colour[1], colour[2]);
  target.uv.push(u, v);
  return target.pos.length / 3 - 1;
}

/** Add a quad from four {x,y,z} points, wound so the normal faces up/out. */
function quad(target, a, b, c, d, colour) {
  const i = vertex(target, a.x, a.y, a.z, colour);
  const j = vertex(target, b.x, b.y, b.z, colour);
  const k = vertex(target, c.x, c.y, c.z, colour);
  const l = vertex(target, d.x, d.y, d.z, colour);
  target.idx.push(i, j, k, j, l, k);
}

function tri(target, a, b, c, colour) {
  const i = vertex(target, a.x, a.y, a.z, colour);
  const j = vertex(target, b.x, b.y, b.z, colour);
  const k = vertex(target, c.x, c.y, c.z, colour);
  target.idx.push(i, j, k);
}

/** Axis-aligned box in scene space, as six quads. */
function addBox(target, { x, y, z, w, h, d, colour, yaw = 0 }) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const corner = (ox, oy, oz) => ({
    x: x + ox * cos - oz * sin,
    y: y + oy,
    z: z + ox * sin + oz * cos,
  });
  const hw = w / 2;
  const hd = d / 2;
  const top = [[-hw, h, -hd], [hw, h, -hd], [hw, h, hd], [-hw, h, hd]].map(([a, b, c]) => corner(a, b, c));
  const bottom = [[-hw, 0, -hd], [-hw, 0, hd], [hw, 0, hd], [hw, 0, -hd]].map(([a, b, c]) => corner(a, b, c));
  quad(target, top[0], top[1], top[2], top[3], colour);
  quad(target, bottom[0], bottom[1], bottom[2], bottom[3], colour);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(target, bottom[i], bottom[j], top[j], top[i], colour);
  }
}

function geometryFrom(target, { uvs = false } = {}) {
  if (!target.idx.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(target.pos, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(target.col, 3));
  if (uvs) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(target.uv, 2));
  geometry.setIndex(target.idx);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/* ── deterministic random ──────────────────────────────────────────────── */

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── signage atlas ─────────────────────────────────────────────────────── */

const SIGN_CELLS = 8;

function signAtlas(labels, quality) {
  if (typeof document === 'undefined' || !labels.length) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024 / 4;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const cellW = canvas.width / SIGN_CELLS;
  const cellH = canvas.height;
  labels.slice(0, SIGN_CELLS).forEach((label, index) => {
    const x = index * cellW;
    ctx.fillStyle = label.kind === 'fuel' ? '#7c2f24' : label.kind === 'rest' ? '#1d5a38' : '#173d27';
    ctx.fillRect(x, 0, cellW, cellH);
    ctx.strokeStyle = '#f2f1e8';
    ctx.lineWidth = 6;
    ctx.strokeRect(x + 8, 8, cellW - 16, cellH - 16);
    ctx.fillStyle = '#f2f1e8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = String(label.text).split('\n').slice(0, 2);
    const size = quality === 'low' ? 34 : 40;
    ctx.font = `700 ${size}px "Arial Narrow", Arial, sans-serif`;
    lines.forEach((line, lineIndex) => {
      ctx.fillText(line, x + cellW / 2, cellH / 2 + (lineIndex - (lines.length - 1) / 2) * (size + 4), cellW - 24);
    });
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function atlasQuad(target, { x, y, z, w, h, index, facing = 0 }) {
  const cellW = 1 / SIGN_CELLS;
  const u0 = index * cellW + 0.002;
  const u1 = (index + 1) * cellW - 0.002;
  const cos = Math.cos(facing);
  const sin = Math.sin(facing);
  const corner = (ox, oy) => ({ x: x + ox * cos, y: y + oy, z: z - ox * sin });
  const a = corner(-w / 2, h);
  const b = corner(w / 2, h);
  const c = corner(w / 2, 0);
  const d = corner(-w / 2, 0);
  const i = vertex(target, a.x, a.y, a.z, [1, 1, 1], u0, 1);
  const j = vertex(target, b.x, b.y, b.z, [1, 1, 1], u1, 1);
  const k = vertex(target, c.x, c.y, c.z, [1, 1, 1], u1, 0);
  const l = vertex(target, d.x, d.y, d.z, [1, 1, 1], u0, 0);
  target.idx.push(i, j, k, i, k, l);
}

/* ── path helpers ──────────────────────────────────────────────────────── */

function pathLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return total;
}

function resample(points, step) {
  if (points.length < 2) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const length = Math.hypot(bx - ax, bz - az);
    const count = Math.max(1, Math.ceil(length / step));
    for (let s = 1; s <= count; s++) {
      const t = s / count;
      out.push([ax + (bx - ax) * t, az + (bz - az) * t]);
    }
  }
  return out;
}

/* ── main ──────────────────────────────────────────────────────────────── */

/**
 * @param data     validated schema-2 dataset (public/geo/i77.json)
 * @param options.transform     {x,z,scale,rotation} — where the corridor lands in the scene
 * @param options.quality       'high' | 'balanced' | 'low'
 * @param options.radius        metres of real corridor to include, around `focus`
 * @param options.focus         dataset-space centre; defaults to the motorway centroid
 * @param options.heightAt      scene-space ground sampler (x,z) → y
 * @param options.corridorWidth unused fallback width for untagged motorway
 */
export function buildInterstate(data, {
  transform = {},
  quality = 'balanced',
  radius = 1800,
  focus = null,
  heightAt = null,
  corridorWidth = 20,
} = {}) {
  const preset = QUALITY[quality] || QUALITY.balanced;
  if (!data?.roads?.length) throw new Error('Interstate needs a road dataset');

  const motorways = data.roads.filter(r => r.kind === 'motorway');
  if (!motorways.length) throw new Error('No motorway ways in the dataset');

  const focusPoint = focus || (() => {
    const nodes = motorways.flatMap(r => r.points);
    return [
      nodes.reduce((s, p) => s + p[0], 0) / nodes.length,
      nodes.reduce((s, p) => s + p[1], 0) / nodes.length,
    ];
  })();

  const focusRelief = reliefAt(data, focusPoint[0], focusPoint[1]);
  const toScene = (x, z) => placeAt(transform, x - focusPoint[0], z - focusPoint[1]);
  const ground = (x, z) => {
    const p = toScene(x, z);
    return heightAt ? heightAt(p.x, p.z) : reliefAt(data, x, z) - focusRelief;
  };
  const nearFocus = road => road.points.some(([x, z]) => Math.hypot(x - focusPoint[0], z - focusPoint[1]) < radius);

  const buckets = {
    asphalt: bucket(),
    concrete: bucket(),
    metal: bucket(),
    markings: bucket(),
    foliage: bucket(),
    signs: bucket(),
  };
  const colliders = [];
  const bridgeInfo = [];
  const signInfo = [];
  const usedPaths = [];

  const motorwayWays = motorways.filter(nearFocus);
  const rampWays = data.roads.filter(r => r.kind === 'motorway_link' && nearFocus(r));
  const bridgeWays = data.roads.filter(r => r.bridge && nearFocus(r));

  let motorwayMetres = 0;
  let rampMetres = 0;

  /* ── carriageway ribbons ─────────────────────────────────────────────── */

  const widthFor = road => {
    if (road.kind === 'motorway') {
      const lanes = road.lanes || 3;
      return Math.max(11, lanes * 3.6 + 4.2); // lanes plus full shoulders
    }
    if (road.kind === 'motorway_link') {
      const lanes = road.lanes || 1;
      return Math.max(6.2, lanes * 3.6 + 1.4);
    }
    return corridorWidth * 0.6;
  };

  function ribbon(road, width, { lift = 0.05, colour = COLOURS.asphalt, deckY = null } = {}) {
    const step = preset.curve;
    const points = resample(road.points, step);
    let previous = null;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1];
      const [bx, bz] = points[i];
      const dx = bx - ax;
      const dz = bz - az;
      const length = Math.hypot(dx, dz);
      if (length < 0.05) continue;
      const nx = (-dz / length) * (width / 2);
      const nz = (dx / length) * (width / 2);
      const ya = (deckY ?? ground(ax, az)) + lift;
      const yb = (deckY ?? ground(bx, bz)) + lift;
      const a1 = toScene(ax + nx, az + nz);
      const a2 = toScene(ax - nx, az - nz);
      const b1 = toScene(bx + nx, bz + nz);
      const b2 = toScene(bx - nx, bz - nz);
      quad(buckets.asphalt,
        { x: a1.x, y: ya, z: a1.z }, { x: a2.x, y: ya, z: a2.z },
        { x: b1.x, y: yb, z: b1.z }, { x: b2.x, y: yb, z: b2.z }, colour);
      previous = { a1, a2, b1, b2, ya, yb, dx, dz, length };
    }
    return previous;
  }

  for (const road of motorwayWays) {
    const width = widthFor(road);
    ribbon(road, width);
    motorwayMetres += pathLength(road.points);
    usedPaths.push({ points: road.points, width });

    // Shoulders read as a lighter strip on each edge.
    const step = preset.curve;
    const points = resample(road.points, step);
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1];
      const [bx, bz] = points[i];
      const dx = bx - ax;
      const dz = bz - az;
      const length = Math.hypot(dx, dz);
      if (length < 0.05) continue;
      const ux = dx / length;
      const uz = dz / length;
      for (const side of [-1, 1]) {
        const inner = (width / 2 - 3.4) * side;
        const outer = (width / 2) * side;
        const a1 = toScene(ax + -uz * inner, az + ux * inner);
        const a2 = toScene(ax + -uz * outer, az + ux * outer);
        const b1 = toScene(bx + -uz * inner, bz + ux * inner);
        const b2 = toScene(bx + -uz * outer, bz + ux * outer);
        const ya = ground(ax, az) + 0.052;
        const yb = ground(bx, bz) + 0.052;
        quad(buckets.asphalt,
          { x: a1.x, y: ya, z: a1.z }, { x: a2.x, y: ya, z: a2.z },
          { x: b1.x, y: yb, z: b1.z }, { x: b2.x, y: yb, z: b2.z }, COLOURS.shoulder);
      }
    }

    // Lane markings: solid white edges, dashed lane dividers.
    const lanes = road.lanes || 3;
    for (let lane = 1; lane < lanes; lane++) {
      const offset = (lane - lanes / 2) * 3.6;
      let along = 0;
      for (let i = 1; i < points.length; i++) {
        const [ax, az] = points[i - 1];
        const [bx, bz] = points[i];
        const length = Math.hypot(bx - ax, bz - az);
        const ux = (bx - ax) / length;
        const uz = (bz - az) / length;
        const nx = -uz;
        const nz = ux;
        for (let d = 0; d + 3 < length; d += 9) {
          const t0 = d / length;
          const t1 = (d + 3) / length;
          const x0 = ax + (bx - ax) * t0 + nx * offset;
          const z0 = az + (bz - az) * t0 + nz * offset;
          const x1 = ax + (bx - ax) * t1 + nx * offset;
          const z1 = az + (bz - az) * t1 + nz * offset;
          const y0 = ground(x0, z0) + 0.07;
          const y1 = ground(x1, z1) + 0.07;
          const half = 0.07;
          const p0 = toScene(x0 - nx * half, z0 - nz * half);
          const p1 = toScene(x0 + nx * half, z0 + nz * half);
          const p2 = toScene(x1 - nx * half, z1 - nz * half);
          const p3 = toScene(x1 + nx * half, z1 + nz * half);
          quad(buckets.markings,
            { x: p0.x, y: y0, z: p0.z }, { x: p1.x, y: y0, z: p1.z },
            { x: p3.x, y: y1, z: p3.z }, { x: p2.x, y: y1, z: p2.z }, COLOURS.line);
        }
        along += length;
      }
      void along;
    }
    for (const side of [-1, 1]) {
      const offset = side * (width / 2 - 0.45);
      for (let i = 1; i < points.length; i++) {
        const [ax, az] = points[i - 1];
        const [bx, bz] = points[i];
        const length = Math.hypot(bx - ax, bz - az);
        const ux = (bx - ax) / length;
        const uz = (bz - az) / length;
        const a0 = toScene(ax + -uz * (offset - 0.09), az + ux * (offset - 0.09));
        const a1 = toScene(ax + -uz * (offset + 0.09), az + ux * (offset + 0.09));
        const b0 = toScene(bx + -uz * (offset - 0.09), bz + ux * (offset - 0.09));
        const b1 = toScene(bx + -uz * (offset + 0.09), bz + ux * (offset + 0.09));
        const ya = ground(ax, az) + 0.07;
        const yb = ground(bx, bz) + 0.07;
        quad(buckets.markings,
          { x: a0.x, y: ya, z: a0.z }, { x: a1.x, y: ya, z: a1.z },
          { x: b1.x, y: yb, z: b1.z }, { x: b0.x, y: yb, z: b0.z }, COLOURS.line);
      }
    }
  }

  /* ── ramps ───────────────────────────────────────────────────────────── */

  for (const road of rampWays) {
    const width = widthFor(road);
    ribbon(road, width, { colour: COLOURS.ramp });
    rampMetres += pathLength(road.points);
    usedPaths.push({ points: road.points, width });

    const points = resample(road.points, preset.curve);
    if (preset.chevrons && points.length > 3) {
      // Chevrons along the outer edge of the ramp: the gore and the diverge.
      const [ax, az] = points[0];
      const [bx, bz] = points[1];
      const length = Math.hypot(bx - ax, bz - az) || 1;
      const ux = (bx - ax) / length;
      const uz = (bz - az) / length;
      for (let d = 4; d < Math.min(60, pathLength(road.points)); d += 7) {
        const x = ax + ux * d + uz * (width / 2 - 1.1);
        const z = az + uz * d - ux * (width / 2 - 1.1);
        const y = ground(x, z) + 0.075;
        const p = toScene(x, z);
        const wing = 1.1;
        const forward = 1.5;
        const tip = toScene(x + ux * forward, z + uz * forward);
        const left = toScene(x - uz * wing, z + ux * wing);
        const right = toScene(x + uz * wing, z - ux * wing);
        tri(buckets.markings,
          { x: p.x, y, z: p.z },
          { x: left.x, y, z: left.z },
          { x: tip.x, y, z: tip.z }, COLOURS.chevron);
        tri(buckets.markings,
          { x: p.x, y, z: p.z },
          { x: tip.x, y, z: tip.z },
          { x: right.x, y, z: right.z }, COLOURS.chevron);
      }
    }

    // Gore area where the ramp meets the carriageway.
    if (points.length > 2) {
      const [gx, gz] = points[points.length - 1];
      const [px, pz] = points[points.length - 2];
      const length = Math.hypot(gx - px, gz - pz) || 1;
      const ux = (gx - px) / length;
      const uz = (gz - pz) / length;
      const y = ground(gx, gz) + 0.055;
      const a = toScene(gx, gz);
      const b = toScene(gx - ux * 16 + uz * (width / 2 + 2.5), gz - uz * 16 - ux * (width / 2 + 2.5));
      const c = toScene(gx - ux * 16 - uz * (width / 2 + 2.5), gz - uz * 16 + ux * (width / 2 + 2.5));
      tri(buckets.asphalt,
        { x: a.x, y, z: a.z }, { x: b.x, y, z: b.z }, { x: c.x, y, z: c.z }, COLOURS.ramp);
    }
  }

  /* ── bridges ─────────────────────────────────────────────────────────── */

  for (const road of bridgeWays) {
    const width = widthFor(road);
    const length = pathLength(road.points);
    const crossing = road.kind !== 'motorway';
    // A road crossing the interstate is a real overpass: 5.5 m of clearance.
    // I-77's own water crossings only need a low deck.
    const deckHeight = crossing ? 5.5 : 2.8;
    const start = road.points[0];
    const baseY = ground(start[0], start[1]);
    const deckY = baseY + deckHeight;
    bridgeInfo.push({
      id: road.id,
      name: road.name || road.ref || '',
      kind: road.kind,
      length: Math.round(length),
      deckY: Math.round(deckY * 10) / 10,
    });

    ribbon(road, width, { deckY, lift: 0, colour: COLOURS.concrete });

    // Deck slab underside and fascia, so the bridge is solid from beneath.
    const points = resample(road.points, preset.curve);
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1];
      const [bx, bz] = points[i];
      const dx = bx - ax;
      const dz = bz - az;
      const segLength = Math.hypot(dx, dz);
      if (segLength < 0.05) continue;
      const ux = dx / segLength;
      const uz = dz / segLength;
      const nx = -uz;
      const nz = ux;
      for (const side of [-1, 1]) {
        const ox = nx * (width / 2) * side;
        const oz = nz * (width / 2) * side;
        const a = toScene(ax + ox, az + oz);
        const b = toScene(bx + ox, bz + oz);
        // Fascia beam.
        quad(buckets.concrete,
          { x: a.x, y: deckY, z: a.z }, { x: b.x, y: deckY, z: b.z },
          { x: b.x, y: deckY - 0.95, z: b.z }, { x: a.x, y: deckY - 0.95, z: a.z }, COLOURS.concrete);
        if (preset.parapet) {
          // Parapet wall and steel rail above it.
          quad(buckets.concrete,
            { x: a.x, y: deckY, z: a.z }, { x: b.x, y: deckY, z: b.z },
            { x: b.x, y: deckY + 0.85, z: b.z }, { x: a.x, y: deckY + 0.85, z: a.z }, COLOURS.concrete);
          quad(buckets.metal,
            { x: a.x, y: deckY + 0.9, z: a.z }, { x: b.x, y: deckY + 0.9, z: b.z },
            { x: b.x, y: deckY + 1.25, z: b.z }, { x: a.x, y: deckY + 1.25, z: a.z }, COLOURS.metal);
          quad(buckets.concrete,
            { x: a.x, y: deckY - 0.95, z: a.z }, { x: b.x, y: deckY - 0.95, z: b.z },
            { x: b.x, y: deckY - 0.05, z: b.z }, { x: a.x, y: deckY - 0.05, z: a.z }, COLOURS.concrete);
        }
      }
    }

    // Piers, standing under the deck edges on the real ground.
    if (length > 18) {
      const spacing = 26;
      const count = Math.max(1, Math.floor(length / spacing));
      for (let i = 1; i <= count; i++) {
        const t = i / (count + 1);
        const index = Math.min(points.length - 1, Math.round(t * (points.length - 1)));
        const [px, pz] = points[index];
        const [qx, qz] = points[Math.max(0, index - 1)];
        const dx = px - qx;
        const dz = pz - qz;
        const segLength = Math.hypot(dx, dz) || 1;
        const nx = -dz / segLength;
        const nz = dx / segLength;
        for (const side of [-1, 1]) {
          const ox = nx * (width / 2 - 1.4) * side;
          const oz = nz * (width / 2 - 1.4) * side;
          const p = toScene(px + ox, pz + oz);
          const floor = ground(px + ox, pz + oz);
          const top = deckY - 0.9;
          const height = Math.max(0.4, top - floor);
          addBox(buckets.concrete, {
            x: p.x, y: floor, z: p.z,
            w: 1.5, h: height, d: 1.5,
            colour: COLOURS.pier,
          });
          colliders.push({
            minX: p.x - 0.75, maxX: p.x + 0.75,
            minZ: p.z - 0.75, maxZ: p.z + 0.75,
            tag: 'bridge-pier', maxY: top,
          });
        }
      }
    }

    // Embankments at each end of a crossing: the deck has to meet the ground.
    if (crossing) {
      for (const end of [0, 1]) {
        const [ex, ez] = end === 0 ? road.points[0] : road.points[road.points.length - 1];
        const [nx2, nz2] = end === 0 ? road.points[1] : road.points[road.points.length - 2];
        const dx = ex - nx2;
        const dz = ez - nz2;
        const segLength = Math.hypot(dx, dz) || 1;
        const ux = dx / segLength;
        const uz = dz / segLength;
        const nx = -uz;
        const nz = ux;
        const run = 18;
        const floor = ground(ex, ez);
        for (const side of [-1, 1]) {
          const ox = nx * (width / 2) * side;
          const oz = nz * (width / 2) * side;
          const inner = toScene(ex + ox, ez + oz);
          const far = toScene(ex + ux * run + ox, ez + uz * run + oz);
          quad(buckets.concrete,
            { x: inner.x, y: deckY, z: inner.z },
            { x: far.x, y: floor + 0.15, z: far.z },
            { x: far.x, y: floor + 0.15, z: far.z },
            { x: inner.x, y: deckY - 0.9, z: inner.z }, COLOURS.earth);
        }
      }
    }
  }

  /* ── guardrails and lighting ─────────────────────────────────────────── */

  for (const road of motorwayWays) {
    const width = widthFor(road);
    const points = resample(road.points, preset.curve * 2);
    for (const side of [-1, 1]) {
      for (let i = 1; i < points.length; i++) {
        const [ax, az] = points[i - 1];
        const [bx, bz] = points[i];
        const dx = bx - ax;
        const dz = bz - az;
        const segLength = Math.hypot(dx, dz);
        if (segLength < 0.2) continue;
        const ux = dx / segLength;
        const uz = dz / segLength;
        const nx = -uz * (width / 2 + 1.3) * side;
        const nz = ux * (width / 2 + 1.3) * side;
        const a = toScene(ax + nx, az + nz);
        const b = toScene(bx + nx, bz + nz);
        const ya = ground(ax, az);
        const yb = ground(bx, bz);
        quad(buckets.metal,
          { x: a.x, y: ya + 0.55, z: a.z }, { x: b.x, y: yb + 0.55, z: b.z },
          { x: b.x, y: yb + 0.82, z: b.z }, { x: a.x, y: ya + 0.82, z: a.z }, COLOURS.darkMetal);
        if (preset.guardPosts) {
          addBox(buckets.metal, { x: a.x, y: ya, z: a.z, w: 0.12, h: 0.62, d: 0.12, colour: COLOURS.darkMetal });
        }
      }
    }
  }

  // Light poles alternate sides down the corridor.
  let distanceAlong = 0;
  let side = 1;
  for (const road of motorwayWays) {
    const width = widthFor(road);
    const points = resample(road.points, preset.lightSpacing / 2);
    for (let i = 1; i < points.length; i++) {
      distanceAlong += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      if (distanceAlong < preset.lightSpacing) continue;
      distanceAlong = 0;
      side *= -1;
      const [px, pz] = points[i];
      const [qx, qz] = points[i - 1];
      const dx = px - qx;
      const dz = pz - qz;
      const segLength = Math.hypot(dx, dz) || 1;
      const nx = (-dz / segLength) * (width / 2 + 2.2) * side;
      const nz = (dx / segLength) * (width / 2 + 2.2) * side;
      const p = toScene(px + nx, pz + nz);
      const y = ground(px + nx, pz + nz);
      addBox(buckets.metal, { x: p.x, y, z: p.z, w: 0.22, h: 9.2, d: 0.22, colour: COLOURS.metal });
      addBox(buckets.metal, {
        x: p.x - (nx / (width / 2 + 2.2)) * 1.4, y: y + 9.0, z: p.z - (nz / (width / 2 + 2.2)) * 1.4,
        w: 2.8, h: 0.14, d: 0.14, colour: COLOURS.metal,
      });
      addBox(buckets.metal, { x: p.x, y: y + 8.85, z: p.z, w: 0.7, h: 0.16, d: 0.34, colour: COLOURS.lamp });
    }
  }

  // Kilometre-style marker posts. Deliberately unnumbered: the extract has no
  // milepost numbers, and inventing them would be inventing geography.
  let markerRun = 0;
  for (const road of motorwayWays) {
    const points = resample(road.points, 40);
    for (let i = 1; i < points.length; i++) {
      markerRun += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      if (markerRun < 200) continue;
      markerRun = 0;
      const [px, pz] = points[i];
      const p = toScene(px, pz);
      const y = ground(px, pz);
      addBox(buckets.metal, { x: p.x, y, z: p.z, w: 0.16, h: 1.1, d: 0.24, colour: COLOURS.concrete });
    }
  }

  /* ── signage ─────────────────────────────────────────────────────────── */

  const signLabels = [];
  const crossingNames = [...new Set(
    bridgeWays.filter(r => r.kind !== 'motorway').map(r => r.name || r.ref).filter(Boolean),
  )];
  for (const name of crossingNames.slice(0, 4)) {
    signLabels.push({ text: name, kind: 'road' });
  }
  if (motorwayWays[0]?.ref) signLabels.push({ text: String(motorwayWays[0].ref).replace(/\s+/g, '-'), kind: 'shield' });
  signLabels.push({ text: 'FUEL', kind: 'fuel' });
  signLabels.push({ text: 'REST\nAREA', kind: 'rest' });

  const atlas = signAtlas(signLabels, quality);

  function placeSign(label, { x, y, z, w = 5.4, h = 2.0, facing = 0, index }) {
    if (index == null || !label) return;
    signInfo.push({ label: label.text, x, z });
    // The backing panel sits just behind the printed face along its own normal.
    const backX = x + Math.sin(facing) * 0.09;
    const backZ = z - Math.cos(facing) * 0.09;
    if (atlas) {
      atlasQuad(buckets.signs, { x, y: y + 2.5, z, w, h, index, facing });
    }
    addBox(buckets.metal, {
      x: backX, y: y + 2.5, z: backZ, w, h, d: 0.12, colour: COLOURS.darkMetal, yaw: facing,
    });
    addBox(buckets.metal, { x, y, z, w: 0.14, h: 2.6, d: 0.14, colour: COLOURS.metal });
  }

  // Overhead sign at the midpoint of the corridor, plus one per crossing bridge.
  const mid = motorwayWays[Math.floor(motorwayWays.length / 2)];
  if (mid) {
    const points = resample(mid.points, preset.curve);
    const index = Math.floor(points.length / 2);
    const [mx, mz] = points[index];
    const [qx, qz] = points[Math.max(0, index - 1)];
    const width = widthFor(mid);
    const dx = mx - qx;
    const dz = mz - qz;
    const segLength = Math.hypot(dx, dz) || 1;
    const nx = -dz / segLength;
    const nz = dx / segLength;
    const groundY = ground(mx, mz);
    for (const sideSign of [-1, 1]) {
      const ox = nx * (width / 2 + 2.6) * sideSign;
      const oz = nz * (width / 2 + 2.6) * sideSign;
      const p = toScene(mx + ox, mz + oz);
      addBox(buckets.metal, { x: p.x, y: groundY, z: p.z, w: 0.3, h: 7.6, d: 0.3, colour: COLOURS.metal });
    }
    const centre = toScene(mx, mz);
    addBox(buckets.metal, {
      x: centre.x, y: groundY + 7.3, z: centre.z,
      w: width + 5.2, h: 0.34, d: 0.34, colour: COLOURS.metal,
    });
    const shieldIndex = signLabels.findIndex(l => l.kind === 'shield');
    if (shieldIndex >= 0) {
      placeSign(signLabels[shieldIndex], {
        x: centre.x, y: groundY + 7.0, z: centre.z,
        w: 6.4, h: 2.2, index: shieldIndex,
      });
    }
  }

  crossingNames.slice(0, 4).forEach(name => {
    const road = bridgeWays.find(r => (r.name || r.ref) === name && r.kind !== 'motorway');
    if (!road) return;
    const [px, pz] = road.points[0];
    const p = toScene(px, pz);
    const y = ground(px, pz);
    const labelIndex = signLabels.findIndex(l => l.text === name);
    placeSign(signLabels[labelIndex], { x: p.x, y, z: p.z, w: 4.8, h: 1.8, index: labelIndex });
  });

  /* ── rest area and fuel station ──────────────────────────────────────── */
  // Game-space placement beside a real ramp. The extract did not include the
  // service nodes, so these are marked as game amenities, not surveyed sites.

  function serviceFace(kind) {
    const candidates = kind === 'fuel' ? rampWays : motorwayWays;
    if (!candidates.length) return null;
    let best = null;
    let bestDistance = Infinity;
    for (const road of candidates) {
      const points = resample(road.points, preset.curve);
      for (let i = 1; i < points.length; i++) {
        const [px, pz] = points[i];
        const distance = Math.hypot(px - focusPoint[0], pz - focusPoint[1]);
        if (distance < bestDistance && distance > 40) {
          bestDistance = distance;
          const [qx, qz] = points[i - 1];
          const dx = px - qx;
          const dz = pz - qz;
          const length = Math.hypot(dx, dz) || 1;
          best = {
            x: px, z: pz,
            ux: dx / length, uz: dz / length,
            nx: -dz / length, nz: dx / length,
            distance: bestDistance,
          };
        }
      }
    }
    return best;
  }

  function buildFuelStation() {
    const spot = serviceFace('fuel');
    if (!spot) return null;
    const offset = 34;
    const x = spot.x + spot.nx * offset;
    const z = spot.z + spot.nz * offset;
    const y = ground(x, z);
    const centre = toScene(x, z);
    const yaw = Math.atan2(spot.ux, spot.uz);

    // Forecourt.
    addBox(buckets.concrete, { x: centre.x, y: y - 0.04, z: centre.z, w: 34, h: 0.12, d: 24, colour: COLOURS.concrete, yaw });
    // Canopy on four columns.
    addBox(buckets.concrete, { x: centre.x, y: y + 4.4, z: centre.z, w: 18, h: 0.55, d: 11, colour: COLOURS.canopy, yaw });
    for (const ox of [-7.5, 7.5]) {
      for (const oz of [-4.2, 4.2]) {
        const px = centre.x + ox * Math.cos(yaw) - oz * Math.sin(yaw);
        const pz = centre.z + ox * Math.sin(yaw) + oz * Math.cos(yaw);
        addBox(buckets.metal, { x: px, y, z: pz, w: 0.4, h: 4.4, d: 0.4, colour: COLOURS.metal });
        colliders.push({ minX: px - 0.3, maxX: px + 0.3, minZ: pz - 0.3, maxZ: pz + 0.3, tag: 'fuel-column', maxY: y + 4.4 });
      }
    }
    // Three pump islands.
    for (const ox of [-5.2, 0, 5.2]) {
      const px = centre.x + ox * Math.cos(yaw);
      const pz = centre.z + ox * Math.sin(yaw);
      addBox(buckets.concrete, { x: px, y: y + 0.08, z: pz, w: 1.1, h: 0.22, d: 5.4, colour: COLOURS.pier, yaw });
      addBox(buckets.metal, { x: px, y: y + 0.3, z: pz, w: 0.7, h: 1.5, d: 1.1, colour: COLOURS.fuelRed, yaw });
      colliders.push({ minX: px - 0.7, maxX: px + 0.7, minZ: pz - 0.7, maxZ: pz + 0.7, tag: 'fuel-pump', maxY: y + 1.9 });
    }
    // Store with a glazed front.
    const storeOffset = 17;
    const sx = centre.x + storeOffset * Math.cos(yaw);
    const sz = centre.z + storeOffset * Math.sin(yaw);
    addBox(buckets.concrete, { x: sx, y, z: sz, w: 12, h: 4.1, d: 8, colour: COLOURS.store, yaw });
    addBox(buckets.concrete, { x: sx, y: y + 2.0, z: sz, w: 10.6, h: 1.4, d: 8.1, colour: COLOURS.glass, yaw });
    colliders.push({ minX: sx - 6, maxX: sx + 6, minZ: sz - 4, maxZ: sz + 4, tag: 'fuel-store', maxY: y + 4.1 });
    const fuelIndex = signLabels.findIndex(l => l.kind === 'fuel');
    if (fuelIndex >= 0) {
      placeSign(signLabels[fuelIndex], {
        x: centre.x + 12 * Math.cos(yaw), y: y + 3.4, z: centre.z + 12 * Math.sin(yaw),
        w: 6.4, h: 1.9, index: fuelIndex,
      });
    }
    return { x: centre.x, z: centre.z };
  }

  function buildRestArea() {
    const spot = serviceFace('rest');
    if (!spot) return null;
    const offset = 46;
    const x = spot.x - spot.nx * offset;
    const z = spot.z - spot.nz * offset;
    const y = ground(x, z);
    const centre = toScene(x, z);
    const yaw = Math.atan2(spot.ux, spot.uz);

    addBox(buckets.concrete, { x: centre.x, y: y - 0.04, z: centre.z, w: 46, h: 0.12, d: 30, colour: COLOURS.asphalt, yaw });
    // Restroom block.
    const rx = centre.x + 12 * Math.cos(yaw);
    const rz = centre.z + 12 * Math.sin(yaw);
    addBox(buckets.concrete, { x: rx, y, z: rz, w: 9, h: 3.4, d: 6.4, colour: COLOURS.store, yaw });
    addBox(buckets.concrete, { x: rx, y: y + 3.4, z: rz, w: 9.6, h: 0.4, d: 7, colour: COLOURS.pier, yaw });
    colliders.push({ minX: rx - 4.5, maxX: rx + 4.5, minZ: rz - 3.2, maxZ: rz + 3.2, tag: 'restroom', maxY: y + 3.4 });
    // Picnic tables and shelter posts.
    for (let i = 0; i < 4; i++) {
      const ox = -14 + i * 5.4;
      const oz = -6 - (i % 2) * 6;
      const px = centre.x + ox * Math.cos(yaw) - oz * Math.sin(yaw);
      const pz = centre.z + ox * Math.sin(yaw) + oz * Math.cos(yaw);
      addBox(buckets.metal, { x: px, y: y + 0.72, z: pz, w: 2.2, h: 0.1, d: 0.9, colour: COLOURS.earth, yaw });
      addBox(buckets.metal, { x: px, y: y + 0.34, z: pz, w: 1.8, h: 0.1, d: 0.4, colour: COLOURS.earth, yaw });
      colliders.push({ minX: px - 1.1, maxX: px + 1.1, minZ: pz - 0.6, maxZ: pz + 0.6, tag: 'picnic-table', maxY: y + 0.9 });
    }
    // Truck parking bays.
    for (let i = 0; i < 5; i++) {
      const ox = -16 + i * 4;
      const oz = 11;
      const px = centre.x + ox * Math.cos(yaw) - oz * Math.sin(yaw);
      const pz = centre.z + ox * Math.sin(yaw) + oz * Math.cos(yaw);
      addBox(buckets.markings, { x: px, y: y + 0.16, z: pz, w: 0.12, h: 0.02, d: 5.4, colour: COLOURS.line, yaw });
    }
    const restIndex = signLabels.findIndex(l => l.kind === 'rest');
    if (restIndex >= 0) {
      placeSign(signLabels[restIndex], {
        x: centre.x - 14 * Math.cos(yaw), y: y + 2.6, z: centre.z - 14 * Math.sin(yaw),
        w: 5.6, h: 2.0, index: restIndex,
      });
    }
    return { x: centre.x, z: centre.z };
  }

  const fuel = buildFuelStation();
  const rest = buildRestArea();

  /* ── roadside scenery ────────────────────────────────────────────────── */

  const random = mulberry32(0x77c0ffee);
  const isNearRoad = (x, z) => usedPaths.some(({ points, width }) => {
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1];
      const [bx, bz] = points[i];
      const dx = bx - ax;
      const dz = bz - az;
      const lengthSq = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / lengthSq;
      t = Math.max(0, Math.min(1, t));
      const px = ax + dx * t;
      const pz = az + dz * t;
      if (Math.hypot(x - px, z - pz) < width / 2 + 6) return true;
    }
    return false;
  });

  let trees = 0;
  const targetTrees = preset.trees;
  for (const road of motorwayWays) {
    if (trees >= targetTrees) break;
    const points = resample(road.points, 14);
    for (let i = 0; i < points.length && trees < targetTrees; i++) {
      const [px, pz] = points[i];
      const [qx, qz] = points[Math.max(0, i - 1)];
      const dx = px - qx;
      const dz = pz - qz;
      const length = Math.hypot(dx, dz) || 1;
      const nx = -dz / length;
      const nz = dx / length;
      for (const side of [-1, 1]) {
        if (trees >= targetTrees) break;
        if (random() > 0.34) continue;
        const distance = 22 + random() * 38;
        const along = (random() - 0.5) * 8;
        const tx = px + nx * distance * side + (dx / length) * along;
        const tz = pz + nz * distance * side + (dz / length) * along;
        if (isNearRoad(tx, tz)) continue;
        const scale = 0.75 + random() * 0.7;
        const p = toScene(tx, tz);
        const y = ground(tx, tz);
        addBox(buckets.foliage, { x: p.x, y, z: p.z, w: 0.34 * scale, h: 2.4 * scale, d: 0.34 * scale, colour: COLOURS.trunk });
        const crown = random() > 0.5 ? COLOURS.crown : COLOURS.crownLight;
        addBox(buckets.foliage, { x: p.x, y: y + 2.2 * scale, z: p.z, w: 3.0 * scale, h: 2.8 * scale, d: 3.0 * scale, colour: crown, yaw: random() * Math.PI });
        addBox(buckets.foliage, {
          x: p.x, y: y + 4.6 * scale, z: p.z,
          w: 2.0 * scale, h: 1.6 * scale, d: 2.0 * scale, colour: crown, yaw: random() * Math.PI,
        });
        trees += 1;
      }
    }
  }

  /* ── assemble ────────────────────────────────────────────────────────── */

  const group = new THREE.Group();
  group.name = 'geo-interstate';

  const materials = {
    asphalt: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.02 }),
    concrete: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.6 }),
    markings: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
    foliage: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true }),
    signs: new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide }),
  };

  const geometries = [];
  let draws = 0;
  let triangles = 0;
  for (const [name, target] of Object.entries(buckets)) {
    if (!target.idx.length) continue;
    if (name === 'signs' && !atlas) continue;
    const geometry = geometryFrom(target, { uvs: name === 'signs' });
    if (!geometry) continue;
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, materials[name]);
    mesh.name = `interstate:${name}`;
    mesh.castShadow = name === 'concrete' && quality === 'high';
    mesh.receiveShadow = name !== 'markings';
    group.add(mesh);
    draws += 1;
    triangles += target.idx.length / 3;
  }

  return {
    group,
    colliders,
    bridges: bridgeInfo,
    signs: signInfo,
    focus: { x: focusPoint[0], z: focusPoint[1] },
    amenities: { fuel, rest },
    stats: {
      draws,
      triangles: Math.round(triangles),
      bridgeCount: bridgeInfo.length,
      motorwayMetres: Math.round(motorwayMetres),
      rampMetres: Math.round(rampMetres),
      ramps: rampWays.length,
      signs: signInfo.length,
      trees,
      colliders: colliders.length,
      motorwayWays: motorwayWays.length,
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of Object.values(materials)) material.dispose();
      atlas?.dispose();
    },
  };
}
