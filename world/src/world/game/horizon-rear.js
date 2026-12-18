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
  // Round off both bumper corners and tuck the lower center under the tail.
  const bumper = part('horizon-bumper', paint, [1.85, 0.22, 0.24, 0.073, 0, 0.443, -2.335]);
  const vertices = bumper.geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const edge = vertices.getX(i) / 0.925;
    const low = (0.11 - vertices.getY(i)) / 0.22;
    vertices.setZ(i, Math.min(-2.204 - bumper.position.z, vertices.getZ(i) + 0.086 * edge ** 4 + 0.025 * low ** 2));
  }
  bumper.geometry.computeVertexNormals();
  staticRow('horizon-rear-insets', dark, [
    [1.52, 0.065, 0.073, 0.018, 0, 0.348, -2.421],
    [0.43, 0.162, 0.038, 0.019, 0, 0.655, -2.394],
  ]);
  staticRow('horizon-rear-brightwork', trim, [
    [0.344, 0.112, 0.01, 0.004, 0, 0.651, -2.418],
    [0.72, 0.017, 0.022, 0.005, 0, 0.775, -2.397],
  ]);
  const brakeLights = [];
  const reverseLamps = [];
  function rearLens(name, mat, side, z, outlines) {
    const shapes = outlines.map(outline => {
      const shape = new THREE.Shape();
      for (const [i, [x, y]] of outline.entries()) {
        if (i === 0) shape.moveTo(-x * side, y);
        else shape.lineTo(-x * side, y);
      }
      shape.closePath();
      return shape;
    });
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shapes), mat);
    mesh.name = name;
    mesh.position.set(side * 0.625, 0.82, z);
    mesh.rotation.y = Math.PI + side * 0.10;
    flank.add(mesh);
    return mesh;
  }
  for (const side of [-1, 1]) {
    const housing = [[-.27,-.03],[-.24,.026],[.15,.062],[.259,.08],[.239,-.032],[.102,-.06],[-.226,-.052]];
    const beam = [[-.239,-.009],[-.217,.016],[.16,.052],[.232,.062],[.212,.023],[-.175,-.02]];
    const reverse = [[-.18,-.036],[.087,-.025],[.11,-.037],[-.15,-.048]];
    const brake = rearLens('horizon-brake-' + side, tailMat, side, -2.427, [beam]);
    const base = rearLens('horizon-tail-pocket-' + side, dark, side, -2.425, [housing]);
    brake.attach(base);
    brakeLights.push(brake);
    reverseLamps.push(rearLens('horizon-reverse-' + side, reverseMat, side, -2.429, [reverse]));
  }
  return { brakeLights, reverseLamps };
}
