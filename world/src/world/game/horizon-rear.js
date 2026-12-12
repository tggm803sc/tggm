import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Meridian Horizon rear trim in the shared sedan's base-body space.
 * Its rear face sits inside the existing -2.48 m exhaust envelope.
 * Two physical lenses share the legacy material channels, not new lights.
 */
export function buildHorizonRear(group, { paint, dark, trim, tailMat, reverseMat }) {
  const flank = new THREE.Group();
  flank.name = 'horizon-rear-fascia';
  group.add(flank);

  const part = (name, mat, [w, h, d, r, x, y, z]) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), mat);
    mesh.name = name;
    mesh.position.set(x, y, z);
    flank.add(mesh);
    return mesh;
  };
  const staticRow = (name, mat, rows) => {
    const pieces = rows.map(([w, h, d, r, x, y, z]) =>
      new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z));
    const mesh = new THREE.Mesh(mergeGeometries(pieces), mat);
    pieces.forEach(g => g.dispose());
    mesh.name = name;
    flank.add(mesh);
  };
  // Rounded production bumper, with separate graphite lower valance, bezels
  // and plate backing; the visible horizontal band is no longer the slab.
  part('horizon-bumper', paint, [1.85, 0.22, 0.24, 0.073, 0, 0.443, -2.335]);
  staticRow('horizon-rear-insets', dark, [
    [1.52, 0.065, 0.073, 0.018, 0, 0.348, -2.421],
    [0.43, 0.162, 0.038, 0.019, 0, 0.655, -2.394],
    [0.51, 0.19, 0.056, 0.021, -0.625, 0.824, -2.387],
    [0.51, 0.19, 0.056, 0.021, 0.625, 0.824, -2.387],
  ]);
  staticRow('horizon-rear-brightwork', trim, [
    [0.344, 0.112, 0.01, 0.004, 0, 0.651, -2.418],
    [0.72, 0.017, 0.022, 0.005, 0, 0.775, -2.397],
  ]);
  const brakeLights = [];
  const reverseLamps = [];
  for (const side of [-1, 1]) {
    brakeLights.push(part('horizon-brake-' + side, tailMat,
      [0.424, 0.079, 0.04, 0.018, side * 0.628, 0.853, -2.422]));
    reverseLamps.push(part('horizon-reverse-' + side, reverseMat,
      [0.185, 0.045, 0.024, 0.01, side * 0.552, 0.782, -2.42]));
  }
  return { brakeLights, reverseLamps };
}
