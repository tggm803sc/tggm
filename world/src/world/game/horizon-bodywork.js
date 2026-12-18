import * as THREE from 'three';

// Wound for outward normals with lateral u and forward v; duplicated reverse
// surfaces aren't needed on opaque panels.
function panel(widthSegments, lengthSegments, sample, material, name) {
  const vertices = [];
  const indices = [];
  for (let j = 0; j <= lengthSegments; j += 1) {
    for (let i = 0; i <= widthSegments; i += 1) {
      vertices.push(...sample(2 * i / widthSegments - 1, j / lengthSegments));
      if (j && i) {
        const e = vertices.length / 3 - 1;
        const a = e - widthSegments - 2;
        indices.push(a, e, a + 1, a, e - 1, e);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  return mesh;
}

/** Stamped character lines and a rolled front edge; no ridge meshes hovering
 * over the bonnet. This stays within the original sedan's envelope. */
export function horizonBonnet(material) {
  return panel(24, 12, (u, t) => {
    const fender = Math.exp(-((Math.abs(u) - (0.64 + 0.07 * t)) ** 2) / 0.008);
    return [
      u * (0.915 - 0.085 * t ** 3),
      0.926 - 0.048 * t - 0.046 * t ** 8 - 0.036 * u ** 4 + 0.024 * fender,
      1.04 + 1.30 * t - 0.055 * u ** 6 * t,
    ];
  }, material, 'horizon-sculpted-bonnet');
}

// Sections are shared by the stamped roof, glass and painted side frames.
const cowl = [1.12, 0.957, 0.89];
const roofFront = [0.49, 1.399, 0.795];
const roofRear = [-0.79, 1.404, 0.775];
const trunkBase = [-1.76, 0.993, 0.895];
const lerp = THREE.MathUtils.lerp;

function greenhouse(u, t, from, to, crown, sweep) {
  const bow = 1 - u * u;
  return [
    u * lerp(from[2], to[2], t),
    lerp(from[1], to[1], t) + crown * bow + 0.027 * Math.sin(Math.PI * t) * bow,
    lerp(from[0], to[0], t) + sweep * Math.sin(Math.PI * t) * bow,
  ];
}

/** A long, shallow backlight meets the short trunk, not a vertical rear
 * window followed by a pickup-length slab. Positive Z points toward the nose. */
export function horizonWindshield(material, rear = false) {
  if (rear) return panel(20, 10, (u, t) =>
    greenhouse(u, t, trunkBase, roofRear, 0.021, -0.037), material, 'horizon-backlight-glass');
  return panel(20, 10, (u, t) =>
    greenhouse(u, t, roofFront, cowl, 0.021, 0.047), material, 'horizon-windscreen-glass');
}

export function horizonRoof(material) {
  return panel(22, 14, (u, t) =>
    greenhouse(u, t, roofRear, roofFront, 0.021, 0), material, 'horizon-crowned-roof');
}

export const HORIZON_TRUNK_HINGE_Z = trunkBase[0];

export function horizonTrunkLid(material, tailZ) {
  return panel(22, 10, (u, t) => {
    const y = lerp(0.926, trunkBase[1], t) + 0.021 * (1 - u * u);
    const lip = 0.022 * Math.exp(-((t - 0.12) ** 2) / 0.013) * (1 - 0.25 * u ** 4);
    return [u * lerp(0.854, trunkBase[2], t), y + lip, lerp(tailZ, trunkBase[0], t)];
  }, material, 'sedan-boot-lid');
}

// Paint around the rear windscreen rolls into the shoulder and covers the
// shortened rear side window. A broad C-pillar is part of the silhouette.
export function horizonSail(material, side) {
  return panel(14, 9, (u, t) => {
    const along = (1 + side * u) * 0.5;
    const z = lerp(trunkBase[0], roofRear[0], along);
    const roofLine = lerp(trunkBase[1], roofRear[1], along);
    return [
      side * lerp(0.911, lerp(trunkBase[2], roofRear[2], along), t),
      lerp(0.977, roofLine, t),
      lerp(z, z + 0.227 * along, 1 - t),
    ];
  }, material, 'horizon-fastback-sail-' + side);
}

export function horizonRoofRail(material, side) {
  const points = [cowl, roofFront, [-0.17, 1.424, 0.787], roofRear, trunkBase]
    .map(([z, y, x]) => new THREE.Vector3(side * x, y - 0.005, z));
  // Piecewise linear cross sections share the exact glass edges; no gaps
  // caused by overshooting Catmull-Rom control points at the joints.
  const path = new THREE.CurvePath();
  for (let i = 1; i < points.length; ++i) path.add(new THREE.LineCurve3(points[i - 1], points[i]));
  return new THREE.Mesh(new THREE.TubeGeometry(path, 36, 0.021, 5, false), material);
}

/** Single-surface automotive glass. A rounded box presents two transparent
 * faces per window and can double the tint from a diagonal angle; the bent
 * sheet gives a clear sightline to the cabin at street-eye height instead. */
export function horizonDoorGlass(material, side, spec) {
  const { id, glassDepth, glassHeight, glassY, glassZ, hingeZ } = spec;
  return panel(10, 5, (u, t) => {
    const edge = side * u;
    const taper = id.startsWith('front') ? 0.053 : 0.033;
    return [
      side * (-0.001 - 0.119 * t + 0.012 * (1 - u * u) * Math.sin(t * Math.PI)),
      lerp(glassY - glassHeight * 0.5, 1.405, t),
      glassZ - hingeZ + edge * glassDepth * 0.5
        + (id.startsWith('front') ? -0.34 : taper * -0.55) * t * (edge + 1) * 0.5
        + (id.startsWith('front') ? 0 : 0.22 * t * (1 - edge) * 0.5),
    ];
  }, material, `horizon-side-glass-${id}`);
}

/** Teardrop shell, widened at the outboard lens and tucked at the hinge.
 * Deform the existing rounded box instead of adding parked-car draw calls. */
export function horizonMirrorCap(geometry, side) {
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i += 1) {
    const across = side * pos.getX(i) / 0.114;
    const along = pos.getZ(i) / 0.077;
    const nose = Math.max(0, along);
    pos.setXYZ(i,
      pos.getX(i) * (1 - 0.16 * nose),
      pos.getY(i) * (0.92 + 0.08 * across - 0.21 * nose) + across * 0.009,
      pos.getZ(i) - 0.026 * across * across);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function horizonTyre() {
  // Round shoulder, recessed inner bead, and raised outer shoulder channels.
  // The lathe's two end circles aren't capped, so the separate alloy can be
  // seen through a genuinely recessed barrel.
  return new THREE.LatheGeometry([
    [0.20, -0.110], [0.27, -0.119], [0.315, -0.111], [0.335, -0.087],
    [0.34, -0.055], [0.339, -0.047], [0.34, -0.033], [0.34, 0.033],
    [0.339, 0.047], [0.34, 0.055], [0.335, 0.087], [0.315, 0.111],
    [0.27, 0.119], [0.20, 0.110],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 36);
}

// Each side uses one batched alloy submission, independent of the dark tire.
// Orient all of it to the outward face rather than hiding flat spokes inside
// a solid cylinder. Negative X is the other side of the very same wheel.
export function fillHorizonAlloy(spin, side, material) {
  const ring = new THREE.Mesh(new THREE.LatheGeometry([
    [0.188, 0.04], [0.191, 0.10], [0.205, 0.125], [0.22, 0.125],
    [0.224, 0.111], [0.219, 0.035],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 36), material);
  ring.rotation.z = -side * Math.PI / 2;
  spin.add(ring);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.071, 0.043, 24), material);
  hub.rotation.z = -side * Math.PI / 2;
  hub.position.x = side * 0.108;
  spin.add(hub);

  for (let i = 0; i < 5; i += 1) {
    const rootAngle = Math.PI * 2 * i / 5;
    for (const split of [-0.095, 0.095]) {
      const angle = rootAngle + split;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.143, 0.018), material);
      spoke.rotation.x = angle;
      spoke.position.set(side * 0.107, Math.cos(angle) * 0.132, Math.sin(angle) * 0.132);
      spin.add(spoke);
    }
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.011, 6), material);
    lug.rotation.z = -side * Math.PI / 2;
    lug.position.set(side * 0.133, Math.cos(rootAngle) * 0.041, Math.sin(rootAngle) * 0.041);
    spin.add(lug);
  }
}

/** Four sheet-metal quarters with rolled arch lips, merging into the
 * shoulder. Each panel winds outwards on both sides of the same car. */
export function horizonFender(material, side, front) {
  const wheelZ = front ? 1.55 : -1.50;
  return panel(26, 7, (u, t) => {
    const along = side * u;
    const z = wheelZ + along * (front ? 0.51 : 0.56);
    const arch = 0.34 + 0.407 * Math.sqrt(Math.max(0, 1 - ((z - wheelZ) / 0.425) ** 2));
    const upper = (front ? 0.885 : 0.957) - (front ? 0.025 * (along + 1) : 0.012 * along * along);
    const flare = Math.exp(-((z - wheelZ) ** 2) / 0.14);
    return [side * (0.915 + 0.055 * flare * (1 - t * t) - 0.027 * t * t), THREE.MathUtils.lerp(arch, upper, t), z];
  }, material, `horizon-fender-${front ? 'front' : 'rear'}-${side > 0 ? 'right' : 'left'}`);
}

/** Swage a door's steel skin below transparent glass, leaving the independent
 * cockpit-side card and the original outer hinge as they are. */
export function horizonDoorSkin(material, side, depth, centerZ) {
  return panel(12, 7, (u, t) => {
    const shoulder = (0.022 + 0.007 * side * u) * Math.exp(-((t - 0.81) ** 2) / 0.014);
    const lowerRoll = 0.065 * (1 - t) ** 3;
    const shutLine = 0.010 * u ** 8;
    return [side * (0.027 + shoulder - lowerRoll - shutLine), 0.469 + 0.501 * t, centerZ + side * u * depth / 2];
  }, material, 'horizon-sculpted-door-skin');
}

// Bend a rounded panel along two axes without replacing its smoothed normals.
// For y'=y+f(x,z), the inverse transpose gives (nx-fx*ny, ny, nz-fz*ny).
export function horizonCrown(geometry, halfWidth, halfDepth, crown, fall) {
  const p = geometry.getAttribute('position');
  const n = geometry.getAttribute('normal');
  const unit = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i) / halfWidth;
    const z = p.getZ(i) / halfDepth;
    p.setY(i, p.getY(i) + crown * (1 - x * x) - fall * z ** 4);
    const ny = n.getY(i);
    unit.set(n.getX(i) + 2 * crown * x / halfWidth * ny, ny, n.getZ(i) + 4 * fall * z ** 3 / halfDepth * ny).normalize();
    n.setXYZ(i, unit.x, unit.y, unit.z);
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
