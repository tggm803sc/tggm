/**
 * Terrain built from real elevation, not from a flat plane.
 *
 * The dataset carries a 96×96 grid sampled from the Terrarium DEM tiles, which
 * for a 2.3 km place is roughly 24 m per cell: enough to give Chester its ridge
 * and the Catawba valley its fall, not enough to be a survey. Two products come
 * out of it:
 *
 *  - a shaded mesh for the ground you see beyond the playable pavement, and
 *  - a set of `ground` rects with the existing foot solver's shape
 *    (`{minX,maxX,minZ,maxZ,top,y}`) so the player actually stands on the slope.
 */
import * as THREE from 'three';
import { heightAt, reliefAt, terrainExtent, terrainDatum } from './dataset.js';

const QUALITY = {
  high: { step: 2, grounds: 20, cast: true },
  balanced: { step: 3, grounds: 16, cast: false },
  low: { step: 4, grounds: 12, cast: false },
};

function grassPalette() {
  return [
    new THREE.Color('#4c5c3a'),
    new THREE.Color('#5a6742'),
    new THREE.Color('#6b6f47'),
    new THREE.Color('#7d7955'),
  ];
}

/**
 * @param data validated dataset
 * @param options.transform  {x,z,scale,rotation} scene placement
 * @param options.quality    'high' | 'balanced' | 'low'
 * @param options.exaggerate vertical exaggeration (real relief is subtle at 1x)
 * @param options.radius     fabric radius in dataset metres (defaults to grid span)
 */
export function buildTerrain(data, {
  transform = {},
  quality = 'balanced',
  exaggerate = 1.6,
  radius = null,
  apronMetres = 110,
  // Areas that must stay flat because authored playable geometry stands there.
  // Circles in dataset coordinates; relief fades to zero inside `r` and back to
  // real elevation by `1.8 r`, so a house lot never floats over its own floor.
  flatten = [],
  flattenWorld = [],
  cutoutsWorld = [],
  y = 0,
} = {}) {
  const preset = QUALITY[quality] || QUALITY.balanced;
  const { size, span } = terrainExtent(data);
  const datum = terrainDatum(data);
  const scale = transform.scale ?? 1;
  const reach = radius ?? span / 2;
  const group = new THREE.Group();
  group.name = 'geo-terrain';

  // --- mesh -------------------------------------------------------------
  const segments = Math.max(8, Math.floor((size - 1) / preset.step));
  const positions = [];
  const colors = [];
  const indices = [];
  const palette = grassPalette();
  const zones = Array.isArray(flatten) ? flatten : [flatten];
  // A coarse DEM triangle can overlap the playable deck even if all of its
  // vertices lie outside the actual lanes. Grade out to one full transformed
  // cell before the terrain starts climbing again, then blend over one cell.
  const cos = Math.cos(transform.rotation ?? 0);
  const sin = Math.sin(transform.rotation ?? 0);
  const cellPad = 2 * reach / segments * Math.abs(scale) * (Math.abs(cos) + Math.abs(sin));
  const mask = (x, z) => {
    let factor = 1;
    if (flattenWorld.length) {
      const wx = (transform.x ?? 0) + scale * (x * cos - z * sin);
      const wz = (transform.z ?? 0) + scale * (x * sin + z * cos);
      for (const zone of flattenWorld) {
        const dx = Math.max(zone.minX - wx, 0, wx - zone.maxX);
        const dz = Math.max(zone.minZ - wz, 0, wz - zone.maxZ);
        const outer = Math.max(dx, dz) - cellPad - 1e-5;
        if (outer <= 0) return 0;
        const fade = Math.min(1, outer / Math.max(1, cellPad));
        factor = Math.min(factor, fade * fade * (3 - 2 * fade));
      }
    }
    for (const zone of zones) {
      if (!zone) continue;
      const distance = Math.hypot(x - zone.x, z - zone.z) - zone.r;
      if (distance <= 0) return 0;
      const blend = Math.min(1, distance / (zone.r * 0.8));
      factor = Math.min(factor, blend * blend * (3 - 2 * blend));
    }
    return factor;
  };
  const heightOf = (x, z) => reliefAt(data, x, z, datum) * exaggerate * mask(x, z) + y;

  for (let row = 0; row <= segments; row++) {
    for (let col = 0; col <= segments; col++) {
      const tx = (col / segments) * 2 - 1;
      const tz = (row / segments) * 2 - 1;
      const localX = tx * reach;
      const localZ = tz * reach;
      const height = heightOf(localX, localZ);
      const p = (() => {
        const s = scale;
        const cos = Math.cos(transform.rotation ?? 0);
        const sin = Math.sin(transform.rotation ?? 0);
        return {
          x: (transform.x ?? 0) + localX * s * cos - localZ * s * sin,
          z: (transform.z ?? 0) + localX * s * sin + localZ * s * cos,
        };
      })();
      positions.push(p.x, height, p.z);
      // Slope picks between grass, dry grass and exposed clay.
      const hx = heightOf(localX + 12, localZ) - heightOf(localX - 12, localZ);
      const hz = heightOf(localX, localZ + 12) - heightOf(localX, localZ - 12);
      const slope = Math.min(1, Math.hypot(hx, hz) / 14);
      const tone = palette[Math.min(palette.length - 1, Math.floor(slope * palette.length))];
      const shade = 0.9 + ((row * 7 + col * 13) % 5) * 0.02;
      colors.push(tone.r * shade, tone.g * shade, tone.b * shade);
    }
  }
  for (let row = 0; row < segments; row++) {
    for (let col = 0; col < segments; col++) {
      const a = row * (segments + 1) + col;
      const b = a + 1;
      const c = a + segments + 1;
      const d = c + 1;
      if (!cutoutsWorld.length) {
        indices.push(a,c,b,b,c,d);
        continue;
      }
      for (const triangle of [[a,c,b],[b,c,d]]) {
        // Purpose-built in-scene riverbanks fill any part of this coarse cut
        // beyond the water. Don't let a giant DEM triangle cover the channel.
        if (cutoutsWorld.some(zone => {
          const xs=triangle.map(i=>positions[i*3]);
          const zs=triangle.map(i=>positions[i*3+2]);
          return Math.min(...xs)<zone.maxX&&Math.max(...xs)>zone.minX&&
            Math.min(...zs)<zone.maxZ&&Math.max(...zs)>zone.minZ;
        })) continue;
        indices.push(...triangle);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    flatShading: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'terrain-surface';
  mesh.receiveShadow = true;
  mesh.castShadow = preset.cast;
  group.add(mesh);

  // --- collision ---------------------------------------------------------
  // The foot solver climbs at most 0.32 m per step, so the whole DEM cannot be
  // walkable tiles: a 26 m cell can rise 5 m over a ridge. What is walkable is
  // the apron around the play area, cut fine and filtered by slope. Steep real
  // ground stays visible but is not standable, which is what a riverbank or a
  // railway cut should do.
  const apron = Math.min(apronMetres, reach);
  const cells = preset.grounds;
  const cellStep = (apron * 2) / cells;
  const grounds = [];
  for (let iz = 0; iz < cells; iz++) {
    for (let ix = 0; ix < cells; ix++) {
      const cx = -apron + (ix + 0.5) * cellStep;
      const cz = -apron + (iz + 0.5) * cellStep;
      const centre = (() => {
        const s = scale;
        const cos = Math.cos(transform.rotation ?? 0);
        const sin = Math.sin(transform.rotation ?? 0);
        return {
          x: (transform.x ?? 0) + cx * s * cos - cz * s * sin,
          z: (transform.z ?? 0) + cx * s * sin + cz * s * cos,
        };
      })();
      const top = heightOf(cx, cz);
      // Slope across the tile, from the same sampler the mesh uses.
      const rise = Math.hypot(
        heightOf(cx + cellStep / 2, cz) - heightOf(cx - cellStep / 2, cz),
        heightOf(cx, cz + cellStep / 2) - heightOf(cx, cz - cellStep / 2),
      ) / Math.max(0.001, cellStep);
      if (rise > 0.42) continue; // too steep to walk: visible, not standable
      const half = (cellStep * scale) / 2;
      if (cutoutsWorld.some(zone=>centre.x+half>zone.minX&&centre.x-half<zone.maxX&&
        centre.z+half>zone.minZ&&centre.z-half<zone.maxZ)) continue;
      grounds.push({
        minX: centre.x - half, maxX: centre.x + half,
        minZ: centre.z - half, maxZ: centre.z + half,
        top, y: top, tag: 'terrain', slope: rise,
      });
    }
  }

  const relief = { min: Infinity, max: -Infinity };
  for (let iz = 0; iz <= 8; iz++) {
    for (let ix = 0; ix <= 8; ix++) {
      const h = heightAt(data, -reach + (ix / 8) * reach * 2, -reach + (iz / 8) * reach * 2);
      relief.min = Math.min(relief.min, h);
      relief.max = Math.max(relief.max, h);
    }
  }

  return {
    group,
    grounds,
    mesh,
    exaggerate,
    datum,
    relief,
    /** Scene-space height of the ground at a scene x/z. */
    heightAt(x, z) {
      const s = scale || 1;
      const cos = Math.cos(-(transform.rotation ?? 0));
      const sin = Math.sin(-(transform.rotation ?? 0));
      const dx = x - (transform.x ?? 0);
      const dz = z - (transform.z ?? 0);
      const localX = (dx * cos - dz * sin) / s;
      const localZ = (dx * sin + dz * cos) / s;
      return heightOf(localX, localZ);
    },
    stats: {
      vertices: positions.length / 3,
      triangles: indices.length / 3,
      draws: 1,
      grounds: grounds.length,
      spanMetres: Math.round(reach * 2 * scale),
      reliefMetres: Number.isFinite(relief.max) ? Math.round((relief.max - relief.min) * 10) / 10 : 0,
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
