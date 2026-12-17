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
