import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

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

/** The outside windshield face has a subtle lateral bow, with a wet-looking
 * edge highlight under the existing environment light; the interior can see
 * through the same surface. */
export function horizonWindshield(material, rear = false) {
  return panel(16, 5, (u, t) => {
    const rise = rear ? t : 1 - t;
    return [
      u * (0.89 - 0.025 * rise),
      0.957 + rise * 0.431,
      rear
        ? -1.16 + 0.25 * rise - 0.027 * (1 - u * u)
        : 1.12 - 0.52 * rise + 0.044 * (1 - u * u),
    ];
  }, material, rear ? 'horizon-backlight-glass' : 'horizon-windscreen-glass');
}

/** Single-surface automotive glass. A rounded box presents two transparent
 * faces per window and can double the tint from a diagonal angle; the bent
 * sheet gives a clear sightline to the cabin at street-eye height instead. */
export function horizonDoorGlass(material, side, spec) {
  const { id, hingeZ } = spec;
  const front = id.startsWith('front');
  // The glazing is a true trapezoid, not a floating rectangle. Its lower
  // line seats in the belt seal; upper edge follows the roof rail and A/C
  // pillar slope. It remains on the existing animated door hinge.
  return panel(10, 5, (u, t) => {
    const across = (side * u + 1) / 2;
    const rear = front ? 0.035 : THREE.MathUtils.lerp(-0.956, -0.91, t);
    const nose = front ? THREE.MathUtils.lerp(1.096, .606, t) : -.035;
    return [
      side * (-0.002 - 0.042 * t + 0.008 * (1 - u * u) * Math.sin(t * Math.PI)),
      THREE.MathUtils.lerp(.968, 1.348, t),
      THREE.MathUtils.lerp(rear, nose, across) - hingeZ,
    ];
  }, material, `horizon-side-glass-${id}`);
}

/** The fixed rear quarter is a tapered continuation of the rear-door
 * window to the C-pillar, rather than a thick rectangular glass block. */
export function horizonQuarterGlass(material, side) {
  return panel(3, 2, (u, t) => {
    const across = (side * u + 1) / 2;
    const rear = THREE.MathUtils.lerp(-1.145, -.912, t);
    const nose = THREE.MathUtils.lerp(-.956, -.91, t);
    return [side * THREE.MathUtils.lerp(.908,.867,t),
      THREE.MathUtils.lerp(.968,1.348,t),THREE.MathUtils.lerp(rear,nose,across)];
  },material,`horizon-quarter-glass-${side < 0 ? 'left' : 'right'}`);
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

// Draw the brushed rotor and enamel caliper behind the alloy face. Keep rotor
// on the spin carrier and caliper outside it, so the brake does not spin.
export function buildHorizonBrakeHardware(side, front, { rotor, caliper }) {
  const ring = new THREE.RingGeometry(0.077, front ? 0.177 : 0.159, 36, 3);
  const color = new Float32Array(ring.attributes.position.count * 3);
  const positions = ring.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    const angle = i % 37;
    const band = Math.floor(i / 37);
    const shade = band === 0 ? 0.46 : band === 2 && angle % 6 === 2 ? 0.28 : 0.86 + 0.07 * Math.sin(angle * Math.PI / 3);
    color.fill(shade, i * 3, i * 3 + 3);
  }
  ring.setAttribute('color', new THREE.BufferAttribute(color, 3));
  const disc = new THREE.Mesh(ring, rotor);
  disc.name = 'horizon-vented-brake-rotor';
  disc.rotation.y = side * Math.PI / 2;
  disc.position.x = side * 0.073;

  const shoe = new RoundedBoxGeometry(0.045, front ? 0.107 : 0.089, 0.068, 2, 0.013);
  const cast = new THREE.Mesh(shoe, caliper);
  cast.name = 'horizon-fixed-brake-caliper';
  cast.position.set(side * 0.088, front ? 0.105 : 0.090, -0.105);
  cast.rotation.x = -0.5;
  return { disc, cast };
}

/** Four sheet-metal quarters with rolled arch lips, merging into the
 * shoulder. Each panel winds outwards on both sides of the same car. */
export function horizonFender(material, side, front) {
  const wheelZ = front ? 1.55 : -1.50;
  return panel(26, 7, (u, t) => {
    const along = side * u;
    const z = wheelZ + along * (front ? 0.56 : 0.56);
    const arch = 0.34 + 0.407 * Math.sqrt(Math.max(0, 1 - ((z - wheelZ) / 0.425) ** 2));
    const upper = front ? 0.940 - 0.050 * (along + 1) * .5 : .957 - .012 * along * along;
    const flare = Math.exp(-((z - wheelZ) ** 2) / 0.14);
    return [side * (0.915 + 0.055 * flare * (1 - t * t) - 0.027 * t * t), THREE.MathUtils.lerp(arch, upper, t), z];
  }, material, `horizon-fender-${front ? 'front' : 'rear'}-${side > 0 ? 'right' : 'left'}`);
}

/** Swage a door's steel skin below transparent glass, leaving the independent
 * cockpit-side card and the original outer hinge as they are. */
export function horizonDoorSkin(material, side, depth, centerZ) {
  return panel(12, 7, (u, t) => {
    const shoulder = .013 * Math.exp(-((t - .80) ** 2) / .015);
    const lowerRoll = .026 * (1 - t) ** 5;
    const upperRoll = .013 * t ** 6;
    const shutLine = .004 * u ** 8;
    // Continuous stamped steel above the rocker: the recessed underlying
    // sill cannot intersect the door as it did in the rectangular body.
    return [side * (.027 + shoulder - lowerRoll - upperRoll - shutLine), .347 + .618 * t, centerZ + side * u * depth / 2];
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
