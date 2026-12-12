/**
 * Lofted vehicle hulls.
 *
 * The Phase 1–2 class bodies were assembled from separate boxes: a bonnet
 * plate, a roof plate, buttresses, haunches. On the real GPU they read as
 * exactly that — plates floating apart — and no bounding-box test can catch it,
 * because every plate is inside the box.
 *
 * This module builds the shell the other way round: a car is a *cross-section
 * lofted along its length*. Every station is one closed ring, consecutive rings
 * are stitched into quads, and the same surface function produces the body
 * panels, the glazing and the doors. That gives continuity by construction:
 *
 *   - no gaps, because neighbouring panels share station coordinates
 *   - flush glass, because glass quads are the body surface with another material
 *   - real shut lines, because a door is the same surface over a z-range, built
 *     as its own group and hinged at the front edge
 *   - real wheel arches, because lower-side quads inside an arch circle are cut
 *
 * Stations are authored in base-body space; `meshScale` maps them to the class,
 * so the hull, the cabin and the seat transform scale as one piece.
 */
import * as THREE from 'three';

const REGION = {
  bottom: [0, 1, 10, 11],
  lowerSide: [2, 9],
  upperSide: [3, 8],
  // 4 and 7 are the narrow band from the window top to the roof edge: the roof
  // rail. It is body structure, so it never takes glazing. Treating it as part
  // of the top surface glazed a flat glass wing around the crown, which is what
  // made the SUV and pickup look like they had a plate floating over the cab.
  rail: [4, 7],
  top: [5, 6],
};

function regionOf(segment) {
  if (REGION.bottom.includes(segment)) return 'bottom';
  if (REGION.lowerSide.includes(segment)) return 'lowerSide';
  if (REGION.upperSide.includes(segment)) return 'upperSide';
  if (REGION.rail.includes(segment)) return 'rail';
  return 'top';
}

function sideOf(segment) {
  if (segment === 2 || segment === 3 || segment === 4 || segment === 5) return 'right';
  if (segment === 9 || segment === 8 || segment === 7 || segment === 6) return 'left';
  return 'centre';
}

/**
 * One closed ring: bottom centre, up the right flank, over the roof, down the left.
 *
 * `windowTop` is where the side glass ends as a fraction of the belt-to-roof
 * height. The default (0.45) makes a low, thick-shouldered sports car; the tall
 * bodies raise it so the glass reaches the roof rail instead of leaving half a
 * metre of painted shoulder that reads as a slab roof floating over the cab.
 * `roofInset` narrows the flat crown, which is the tumblehome.
 */
function ringPoints(station, { windowTop = 0.45, roofInset = 0.8, windowInset = 0.99 } = {}) {
  const w = station.halfW;
  const bottom = station.bottom;
  const belt = station.belt;
  const roof = Math.max(station.roof, belt + 0.06);
  const lower = belt - bottom;
  const windowY = belt + (roof - belt) * Math.max(0, Math.min(1, windowTop));
  const right = [
    [0, bottom],
    [w * 0.62, bottom],
    [w, bottom + lower * 0.22],
    [w, belt],
    [w * windowInset, windowY],
    [w * roofInset, roof - 0.012],
    [0, roof],
  ];
  const left = right.slice(1, -1).reverse().map(([x, y]) => [-x, y]);
  return [...right, ...left];
}

class SurfaceBuilder {
  constructor(smoothPaint = false) {
    this.buckets = new Map();
    this.smoothPaint = smoothPaint;
    this.paintNormals = null;
  }

  // Share lighting normals at coincident painted vertices, including the
  // stationary door and hood seams. Keep sharp creases (over 42 degrees)
  // rather than smoothing the roof and underside into a featureless bubble.
  normalKey(x, y, z) {
    return [x, y, z].map(value => Math.round(value * 100000)).join(',');
  }

  preparePaintNormals() {
    this.paintNormals = new Map();
    for (const [key, data] of this.buckets) {
      if (key !== 'paint' && !key.endsWith(':paint')) continue;
      for (let i = 0; i < data.position.length; i += 3) {
        const id = this.normalKey(...data.position.slice(i, i + 3));
        const normal = new THREE.Vector3(...data.normal.slice(i, i + 3));
        if (normal.lengthSq() < 0.5) continue;
        let entries = this.paintNormals.get(id);
        if (!entries) this.paintNormals.set(id, entries = []);
        // Duplicate vertices along the triangle diagonal must not weight
        // one face more than another.
        if (!entries.some(n => n.dot(normal) > 0.99999)) entries.push(normal);
      }
    }
  }

  smoothNormals(data) {
    if (!this.paintNormals) this.preparePaintNormals();
    const result = [...data.normal];
    const threshold = Math.cos(42 * Math.PI / 180);
    for (let i = 0; i < data.position.length; i += 3) {
      const original = new THREE.Vector3(...data.normal.slice(i, i + 3));
      if (original.lengthSq() < 0.5) continue;
      const entries = this.paintNormals.get(this.normalKey(...data.position.slice(i, i + 3))) || [];
      const average = new THREE.Vector3();
      for (const normal of entries) {
        if (normal.dot(original) >= threshold) average.add(normal);
      }
      if (average.lengthSq() > 0.5) {
        average.normalize();
        result[i] = average.x;
        result[i + 1] = average.y;
        result[i + 2] = average.z;
      }
    }
    return result;
  }

  bucket(key) {
    if (!this.buckets.has(key)) this.buckets.set(key, { position: [], normal: [] });
    return this.buckets.get(key);
  }

  /** Push one quad, wound so its normal points away from the body centre line. */
  triangle(key, a, b, c) {
    const target = this.bucket(key);
    const e1 = new THREE.Vector3().subVectors(b, a);
    const e2 = new THREE.Vector3().subVectors(c, a);
    const normal = new THREE.Vector3().crossVectors(e1, e2).normalize();
    const centre = new THREE.Vector3().add(a).add(b).add(c).multiplyScalar(1 / 3);
    const outward = new THREE.Vector3(centre.x, centre.y - 0.45, 0);
    const n = normal.dot(outward) < 0 ? normal.clone().negate() : normal;
    const order = normal.dot(outward) < 0 ? [c, b, a] : [a, b, c];
    for (const point of order) {
      target.position.push(point.x, point.y, point.z);
      target.normal.push(n.x, n.y, n.z);
    }
  }

  quad(key, a, b, c, d) {
    const target = this.bucket(key);
    const e1 = new THREE.Vector3().subVectors(b, a);
    const e2 = new THREE.Vector3().subVectors(d, a);
    const normal = new THREE.Vector3().crossVectors(e1, e2).normalize();
    const centre = new THREE.Vector3()
      .add(a)
      .add(b)
      .add(c)
      .add(d)
      .multiplyScalar(0.25);
    const outward = new THREE.Vector3(centre.x, centre.y - 0.45, 0);
    const flip = normal.dot(outward) < 0;
    const push = (point, n) => {
      target.position.push(point.x, point.y, point.z);
      target.normal.push(n.x, n.y, n.z);
    };
    const n = flip ? normal.clone().negate() : normal;
    const [v0, v1, v2, v3] = flip ? [d, c, b, a] : [a, b, c, d];
    push(v0, n);
    push(v1, n);
    push(v2, n);
    push(v2, n);
    push(v3, n);
    push(v0, n);
  }

  geometry(key) {
    const data = this.buckets.get(key);
    if (!data || data.position.length === 0) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
    const normals = this.smoothPaint && (key === 'paint' || key.endsWith(':paint')) ? this.smoothNormals(data) : data.normal;
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return geometry;
  }
}

/**
 * Insert stations around each axle so a wheel arch is a curve, not a staircase.
 *
 * The arch is cut per quad, so the resolution of the cut is the station spacing:
 * with the authored stations alone a 0.34 m arch is four quads wide and reads
 * as a rectangle. Four extra stations per axle cost a few hundred triangles.
 */
/**
 * Insert stations at named z positions (door seams, pillar edges).
 *
 * A quad is the smallest surface unit, so a 1.2 m station gap cannot hold a
 * 16 cm B-pillar: the whole side becomes one quad and the pillar either
 * disappears or paints the entire window. Seam stations make the pillar and the
 * door/quarter split real geometry.
 */
export function refineAtZ(stations, zs = []) {
  if (!zs.length) return stations;
  const result = [...stations].sort((a, b) => b.z - a.z);
  const lerp = (a, b, t) => a + (b - a) * t;
  for (const z of zs) {
    if (result.some((station) => Math.abs(station.z - z) < 0.001)) continue;
    let hi = result[0];
    let lo = result[result.length - 1];
    for (let index = 0; index < result.length - 1; index += 1) {
      if (result[index].z >= z && result[index + 1].z <= z) {
        hi = result[index];
        lo = result[index + 1];
        break;
      }
    }
    const span = hi.z - lo.z || 1;
    const t = (z - lo.z) / span;
    result.push({
      z,
      halfW: lerp(lo.halfW, hi.halfW, t),
      bottom: lerp(lo.bottom, hi.bottom, t),
      belt: lerp(lo.belt, hi.belt, t),
      roof: lerp(lo.roof, hi.roof, t),
      phase: hi.phase,
    });
  }
  return result.sort((a, b) => b.z - a.z);
}

export function refineAtArches(stations, arches) {
  const sorted = [...stations].sort((a, b) => b.z - a.z);
  const result = [...sorted];
  const lerp = (a, b, t) => a + (b - a) * t;
  for (const arch of arches) {
    const step = arch.radius * 0.55;
    for (let k = -2; k <= 2; k += 1) {
      const z = arch.z + k * step;
      if (result.some((station) => Math.abs(station.z - z) < 0.02)) continue;
      let hi = result[0];
      let lo = result[result.length - 1];
      for (let index = 0; index < result.length - 1; index += 1) {
        if (result[index].z >= z && result[index + 1].z <= z) {
          hi = result[index];
          lo = result[index + 1];
          break;
        }
      }
      const span = hi.z - lo.z || 1;
      const t = (z - lo.z) / span;
      const from = hi.z >= z ? hi : lo;
      const to = hi.z >= z ? lo : hi;
      void from;
      void to;
      result.push({
        z,
        halfW: lerp(lo.halfW, hi.halfW, t),
        bottom: lerp(lo.bottom, hi.bottom, t),
        belt: lerp(lo.belt, hi.belt, t),
        roof: lerp(lo.roof, hi.roof, t),
        phase: hi.phase,
      });
    }
  }
  return result.sort((a, b) => b.z - a.z);
}

function inArch(centre, radius, z, y, clearance) {
  const dz = z - centre.z;
  const dy = y - centre.y;
  return dz * dz + dy * dy < (radius + clearance) * (radius + clearance);
}

function inRange(range, z) {
  const [z0, z1] = range;
  return z >= Math.min(z0, z1) && z <= Math.max(z0, z1);
}

/**
 * Build a shell.
 *
 * @param {object} spec
 * @param {Array}  spec.stations  cross-sections, nose first (descending z)
 * @param {object} spec.materials { paint, glass, dark, chrome }
 * @param {Array}  spec.doors     [{ id, side, range: [z0,z1], hingeZ, sign, openAngle }]
 * @param {Array}  spec.panels    [{ id, range, kind: 'top' | 'rear', hingeY, openAngle }]
 * @param {Array}  spec.arches    [{ z, y, radius, clearance }]
 * @param {object} spec.glassPhases phases whose top quads are glazed
 * @param {Array}  spec.glassTopRanges explicit [z0,z1] bands for top glazing; a
 *                 band keeps the rear window to the slope instead of glazing the
 *                 whole deck behind it (which made the SUV tail one window)
 */
export function buildLoftBody({
  id,
  stations,
  materials,
  doors = [],
  panels = [],
  arches = [],
  glassPhases = ['screen', 'backlight'],
  glassTopRanges = null,
  openTopPhases = [],
  greenhouse = null,
  pillarRanges = [],
  doorGlassRanges = {},
  sideGlassRanges = null,
  preciseArches = false,
  smoothPaint = false,
  groupName = `${id}-shell`,
}) {
  const builder = new SurfaceBuilder(smoothPaint);
  const doorGroups = new Map();
  for (const spec of doors) {
    const group = new THREE.Group();
    group.name = `${id}-door-${spec.id}`;
    group.userData.hingeZ = spec.hingeZ ?? Math.max(spec.range[0], spec.range[1]);
    group.userData.openAngle = spec.openAngle ?? 1.0;
    doorGroups.set(spec.id, group);
  }
  const panelGroups = new Map();
  for (const spec of panels) {
    const group = new THREE.Group();
    group.name = spec.name ?? `${id}-${spec.id}`;
    group.userData.openAngle = spec.openAngle ?? 0.8;
    panelGroups.set(spec.id, group);
  }

  const glazed = (a, b, midZ) => {
    if (Array.isArray(glassTopRanges) && glassTopRanges.length) {
      return glassTopRanges.some(([z0, z1]) => midZ >= Math.min(z0, z1) && midZ <= Math.max(z0, z1));
    }
    return glassPhases.includes(a.phase) || glassPhases.includes(b.phase);
  };
  const ring = stations.map((station) => ringPoints(station, greenhouse || undefined)
    .map(([x, y]) => new THREE.Vector3(x, y, station.z)));
  let quadCount = 0;

  // Cap the nose and the tail. An uncapped loft is an open tube: the front view
  // showed the interior through the grille.
  const cap = (ringIndex, key, forward) => {
    const points = ring[ringIndex];
    const centre = new THREE.Vector3(0, 0, stations[ringIndex].z);
    points.forEach((point) => {
      centre.y += point.y;
    });
    centre.y /= points.length;
    for (let index = 0; index < points.length; index += 1) {
      const next = (index + 1) % points.length;
      builder.triangle(key, forward ? centre : points[index], forward ? points[index] : centre, points[next]);
    }
  };
  cap(0, 'paint', true);
  cap(stations.length - 1, 'paint', false);

  for (let index = 0; index < stations.length - 1; index += 1) {
    const a = stations[index];
    const b = stations[index + 1];
    const ringA = ring[index];
    const ringB = ring[index + 1];

    for (let segment = 0; segment < ringA.length; segment += 1) {
      const next = (segment + 1) % ringA.length;
      const region = regionOf(segment);
      const midZ = (a.z + b.z) / 2;
      const midY = (ringA[segment].y + ringB[segment].y) / 2;

      // Wheel arches: cut the lower body away around each axle.
      if ((region === 'bottom' || (region === 'lowerSide' && !preciseArches)) && arches.some((arch) => inArch(arch, arch.radius, midZ, midY, arch.clearance ?? 0.02))) {
        continue;
      }

      // An open load bed is a hole in the top surface, not a lid over it.
      if (region === 'top' && openTopPhases.includes(a.phase) && openTopPhases.includes(b.phase)) continue;

      // A pillar is body structure, not glazing and not part of a door: it owns
      // the side quads across its band, which is what splits the front door
      // glass from the rear quarter glass.
      const inPillar = pillarRanges.some((range) => inRange(range, midZ));

      let materialKey = 'paint';
      if (region === 'bottom') materialKey = 'dark';
      if (region === 'top' && !inPillar && glazed(a, b, midZ)) materialKey = 'glass';
      if (region === 'upperSide' && !inPillar && (
        sideGlassRanges ? sideGlassRanges.some((range) => inRange(range, midZ))
          : a.phase === 'roof' && b.phase === 'roof'
      )) materialKey = 'glass';

      // Cut the lower flank at the actual circular arch, instead of dropping
      // a whole side quad from sill to belt. Adjacent stations share the same
      // cut point, so the curved fender remains connected to the body.
      const clipSide = (p, q) => {
        if (!preciseArches || region !== 'lowerSide') return [p, q];
        const low = p.y <= q.y ? p : q;
        const high = low === p ? q : p;
        let cutY = low.y;
        for (const arch of arches) {
          const dz = low.z - arch.z;
          const r = arch.radius + (arch.clearance ?? 0.02);
          if (Math.abs(dz) < r) cutY = Math.max(cutY, arch.y + Math.sqrt(r * r - dz * dz));
        }
        const t = THREE.MathUtils.clamp((cutY - low.y) / Math.max(high.y - low.y, 1e-6), 0, 1);
        const clipped = low.clone().lerp(high, t);
        return low === p ? [clipped, high] : [high, clipped];
      };
      const [p0, p1] = clipSide(ringA[segment], ringA[next]);
      const [p3, p2] = clipSide(ringB[segment], ringB[next]);

      // Panels: bonnet, boot, tailgate own their surfaces so they can open.
      const panel = panels.find((entry) => inRange(entry.range, midZ) && (
        entry.kind === 'top' ? region === 'top' : region === 'rear'
      ));
      if (panel) {
        builder.quad(`panel:${panel.id}:${materialKey}`, p0, p1, p2, p3);
        quadCount += 1;
        continue;
      }

      // Doors own the side and glass above them, so the shut line is the seam
      // between two surfaces built from the same ring coordinates.
      const side = sideOf(segment);
      const door = doors.find((entry) => entry.side === side && inRange(entry.range, midZ));
      // A door may carry its glass over a shorter run than its panel (the pickup
      // door ends at the B-pillar, the forward door of an SUV at its own pillar).
      const doorRange = door ? doorGlassRanges[door.id] : null;
      const doorOwnsGlass = door && (region !== 'upperSide' || !doorRange || inRange(doorRange, midZ));
      if (door && doorOwnsGlass && !inPillar && (region === 'lowerSide' || region === 'upperSide')) {
        builder.quad(`door:${door.id}:${materialKey}`, p0, p1, p2, p3);
      } else {
        builder.quad(materialKey, p0, p1, p2, p3);
      }
      quadCount += 1;
    }
  }

  const group = new THREE.Group();
  group.name = groupName;
  group.userData.stats = { stations: stations.length, quads: quadCount };

  const body = new THREE.Group();
  body.name = `${id}-body`;
  const paint = materials.paint.clone();
  paint.side = THREE.DoubleSide;
  const glass = materials.glass.clone();
  glass.side = THREE.DoubleSide;
  const dark = materials.dark.clone();
  dark.side = THREE.DoubleSide;

  const materialFor = { paint, glass, dark, chrome: materials.chrome };
  for (const key of ['paint', 'glass', 'dark']) {
    const geometry = builder.geometry(key);
    if (geometry) body.add(new THREE.Mesh(geometry, materialFor[key]));
  }
  group.add(body);

  // Door groups: geometry is authored around the hinge so the panel swings
  // without shearing away from the aperture it came out of.
  for (const spec of doors) {
    const parent = doorGroups.get(spec.id);
    const hingeZ = parent.userData.hingeZ;
    for (const key of ['paint', 'glass', 'dark']) {
      const geometry = builder.geometry(`door:${spec.id}:${key}`);
      if (!geometry) continue;
      geometry.translate(0, 0, -hingeZ);
      parent.add(new THREE.Mesh(geometry, materialFor[key]));
    }
    parent.position.z = hingeZ;
    group.add(parent);
  }

  for (const spec of panels) {
    const parent = panelGroups.get(spec.id);
    for (const key of ['paint', 'glass', 'dark']) {
      const geometry = builder.geometry(`panel:${spec.id}:${key}`);
      if (!geometry) continue;
      parent.add(new THREE.Mesh(geometry, materialFor[key]));
    }
    group.add(parent);
  }

  const doorRecords = {};
  for (const spec of doors) {
    const parent = doorGroups.get(spec.id);
    doorRecords[spec.id] = {
      group: parent,
      sign: spec.sign ?? (spec.side === 'right' ? -1 : 1),
      openAngle: parent.userData.openAngle,
    };
  }

  return {
    group,
    body,
    doors: doorRecords,
    panels: Object.fromEntries([...panelGroups.entries()].map(([key, parent]) => [key, parent])),
    materials: materialFor,
    stats: group.userData.stats,
  };
}

/** Arch descriptor from an axle position and the class wheel radius. */
export function archFor({ z, wheelRadius, belt }) {
  return { z, y: wheelRadius, radius: wheelRadius * 0.98, clearance: 0.03, belt };
}

/** A continuous strip used for bumpers, sills and arch lips. */
export function buildStrip({ stations, id, material, inset = 0.02, from = 'lowerSide', z0, z1 }) {
  const builder = new SurfaceBuilder();
  for (let index = 0; index < stations.length - 1; index += 1) {
    const a = stations[index];
    const b = stations[index + 1];
    if (a.z < Math.min(z0, z1) || b.z > Math.max(z0, z1)) continue;
    const ringA = ringPoints(a).map(([x, y]) => new THREE.Vector3(x * (1 + inset), y, a.z));
    const ringB = ringPoints(b).map(([x, y]) => new THREE.Vector3(x * (1 + inset), y, b.z));
    const segments = from === 'lowerSide' ? [2, 9] : from === 'upperSide' ? [3, 8] : [4, 5, 6, 7];
    for (const segment of segments) {
      const next = (segment + 1) % ringA.length;
      builder.quad('strip', ringA[segment], ringA[next], ringB[next], ringB[segment]);
    }
  }
  const geometry = builder.geometry('strip');
  if (!geometry) return null;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = id;
  mesh.material.side = THREE.DoubleSide;
  return mesh;
}
