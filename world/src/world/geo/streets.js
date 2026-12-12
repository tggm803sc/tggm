/**
 * Real streets: the road network OSM actually has, drawn as an asphalt ribbon
 * network with kerbs, sidewalks and lane markings.
 *
 * Widths come from the dataset's tags when present; otherwise from the road
 * class. Nothing here invents a street that is not in the data. Surfaces follow
 * the terrain sampler so a road that climbs a ridge does not float over it.
 */
import * as THREE from 'three';
import { roadWidth } from './dataset.js';

const SIDEWALK = new Set([
  'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary',
  'tertiary_link', 'residential', 'unclassified', 'living_street',
]);
const MARKED = new Set([
  'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link',
  'secondary', 'secondary_link', 'tertiary',
]);

const QUALITY = {
  high: { sidewalk: true, markings: true, kerb: true, curveStep: 6 },
  balanced: { sidewalk: true, markings: true, kerb: false, curveStep: 10 },
  low: { sidewalk: false, markings: false, kerb: false, curveStep: 16 },
};

function buildBuffers() {
  return {
    road: { pos: [], idx: [] },
    sidewalk: { pos: [], idx: [] },
    kerb: { pos: [], idx: [] },
    markings: { pos: [], idx: [] },
    deck: { pos: [], idx: [] },
    rail: { pos: [], idx: [] },
  };
}

function quad(bucket, a, b, c, d) {
  const base = bucket.pos.length / 3;
  bucket.pos.push(...a, ...b, ...c, ...d);
  bucket.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
}

function toGeometry(bucket) {
  if (!bucket.idx.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
  geometry.setIndex(bucket.idx);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function transformPoint(transform, x, z) {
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

/**
 * @param data validated dataset
 * @param options.transform {x,z,scale,rotation}
 * @param options.heightAt  scene-space ground height, so ribbons follow terrain
 * @param options.radius    dataset metres around the origin to include
 */
export function buildStreets(data, {
  transform = {},
  quality = 'balanced',
  radius = 700,
  heightAt = null,
  kinds = null,
  lift = 0.06,
  allowSegment = null,
} = {}) {
  const preset = QUALITY[quality] || QUALITY.balanced;
  const scale = transform.scale ?? 1;
  const buffers = buildBuffers();
  const used = [];
  let length = 0;

  for (const road of data.roads) {
    if (kinds && !kinds.includes(road.kind)) continue;
    const width = roadWidth(road) * scale;
    const points = road.points;
    if (!points || points.length < 2) continue;
    const inside = points.some(([x, z]) => Math.hypot(x, z) < radius);
    if (!inside) continue;
    let retained = false;

    const deckY = road.bridge ? 5.4 : 0;
    const target = road.bridge ? buffers.deck : buffers.road;
    const step = Math.max(1, Math.round(preset.curveStep * (road.kind === 'motorway' ? 0.6 : 1)));
    for (let i = step; i < points.length; i += step) {
      const [ax, az] = points[i - step];
      const [bx, bz] = points[i];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      if (allowSegment) {
        const a = transformPoint(transform, ax, az);
        const b = transformPoint(transform, bx, bz);
        // Include the full road width and sidewalk in the world-space test.
        // An imported ribbon whose centerline just misses a clearance can
        // still paint over authored lanes or leave a floating sidewalk.
        const margin = width / 2 + 1.7 * scale;
        if (!allowSegment({
          minX: Math.min(a.x, b.x) - margin, maxX: Math.max(a.x, b.x) + margin,
          minZ: Math.min(a.z, b.z) - margin, maxZ: Math.max(a.z, b.z) + margin,
        })) continue;
      }
      retained = true;
      length += len;
      const nx = (-dz / len) * (width / 2);
      const nz = (dx / len) * (width / 2);
      const yAt = (x, z) => {
        const p = transformPoint(transform, x, z);
        const base = heightAt ? heightAt(p.x, p.z) : 0;
        return Math.max(base, 0) + deckY + lift;
      };
      const p1 = transformPoint(transform, ax + nx / scale, az + nz / scale);
      const p2 = transformPoint(transform, ax - nx / scale, az - nz / scale);
      const p3 = transformPoint(transform, bx + nx / scale, bz + nz / scale);
      const p4 = transformPoint(transform, bx - nx / scale, bz - nz / scale);
      const ya = yAt(ax, az);
      const yb = yAt(bx, bz);
      quad(target,
        [p1.x, ya, p1.z], [p2.x, ya, p2.z], [p3.x, yb, p3.z], [p4.x, yb, p4.z]);

      if (road.bridge) {
        // Deck fascia and a rail on each side, so a real overpass reads as a bridge.
        for (const side of [1, -1]) {
          const ox = (nx / width) * side * (width / 2);
          const oz = (nz / width) * side * (width / 2);
          const r1 = transformPoint(transform, ax + ox, az + oz);
          const r2 = transformPoint(transform, bx + ox, bz + oz);
          const base1 = r1.y ?? 0;
          quad(buffers.rail,
            [r1.x, ya, r1.z], [r2.x, yb, r2.z],
            [r1.x, ya + 1.1, r1.z], [r2.x, yb + 1.1, r2.z]);
          void base1;
        }
      }

      if (preset.sidewalk && SIDEWALK.has(road.kind) && !road.bridge) {
        for (const side of [1, -1]) {
          const outer = width / 2 + 1.7 * scale;
          const ix = (-dz / len) * (width / 2 + 0.1) * side;
          const iz = (dx / len) * (width / 2 + 0.1) * side;
          const ox = (-dz / len) * outer * side;
          const oz = (dx / len) * outer * side;
          const a1 = transformPoint(transform, ax + ix / scale, az + iz / scale);
          const a2 = transformPoint(transform, ax + ox / scale, az + oz / scale);
          const b1 = transformPoint(transform, bx + ix / scale, bz + iz / scale);
          const b2 = transformPoint(transform, bx + ox / scale, bz + oz / scale);
          const sy = ya + 0.14;
          const sy2 = yb + 0.14;
          quad(buffers.sidewalk, [a1.x, sy, a1.z], [a2.x, sy, a2.z], [b1.x, sy2, b1.z], [b2.x, sy2, b2.z]);
          if (preset.kerb) {
            quad(buffers.kerb, [a1.x, ya + 0.02, a1.z], [b1.x, sy2 - 0.12, b1.z], [a1.x, sy, a1.z], [b2.x, sy2 - 0.12, b2.z]);
          }
        }
      }

      if (preset.markings && MARKED.has(road.kind) && width > 6.5) {
        const lanes = Math.max(1, Math.round(width / (3.5 * scale)));
        for (let lane = 1; lane < lanes; lane++) {
          const offset = (lane - lanes / 2) * 3.5 * scale;
          const mx = (dx / len) * offset;
          const mz = (dz / len) * offset;
          const a = transformPoint(transform, (ax + mx / scale), (az + mz / scale));
          const b = transformPoint(transform, (bx + mx / scale), (bz + mz / scale));
          const dashLength = road.kind.startsWith('motorway') ? 3.0 : 2.2;
          const gap = road.kind.startsWith('motorway') ? 6.0 : 5.0;
          const total = len / scale;
          const mw = 0.12 * scale;
          for (let d = 0; d + dashLength < total; d += dashLength + gap) {
            const t0 = d / total;
            const t1 = (d + dashLength) / total;
            const x0 = a.x + (b.x - a.x) * t0;
            const z0 = a.z + (b.z - a.z) * t0;
            const x1 = a.x + (b.x - a.x) * t1;
            const z1 = a.z + (b.z - a.z) * t1;
            quad(buffers.markings,
              [x0 - mw / 2, ya + 0.02, z0], [x0 + mw / 2, ya + 0.02, z0],
              [x1 - mw / 2, yb + 0.02, z1], [x1 + mw / 2, yb + 0.02, z1]);
          }
        }
      }
    }
    if (retained || !allowSegment) used.push(road);
  }

  const group = new THREE.Group();
  group.name = 'geo-streets';
  const materials = {
    road: new THREE.MeshStandardMaterial({ color: '#33373b', roughness: 0.93, metalness: 0.02 }),
    deck: new THREE.MeshStandardMaterial({ color: '#3a3e42', roughness: 0.9 }),
    sidewalk: new THREE.MeshStandardMaterial({ color: '#a5a29a', roughness: 0.95 }),
    kerb: new THREE.MeshStandardMaterial({ color: '#c6c2b8', roughness: 0.9 }),
    markings: new THREE.MeshStandardMaterial({ color: '#e6dfbf', roughness: 0.75 }),
    rail: new THREE.MeshStandardMaterial({ color: '#9fa5a8', roughness: 0.45, metalness: 0.6 }),
  };
  const geometries = [];
  let draws = 0;
  let triangles = 0;
  for (const [name, bucket] of Object.entries(buffers)) {
    const geometry = toGeometry(bucket);
    if (!geometry) continue;
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, materials[name]);
    mesh.name = `streets:${name}`;
    mesh.receiveShadow = name !== 'markings';
    group.add(mesh);
    draws += 1;
    triangles += bucket.idx.length / 3;
  }

  return {
    group,
    roads: used,
    stats: {
      draws,
      triangles,
      roads: used.length,
      lengthMetres: Math.round(length),
      sidewalks: preset.sidewalk,
      markings: preset.markings,
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of Object.values(materials)) material.dispose();
    },
  };
}
