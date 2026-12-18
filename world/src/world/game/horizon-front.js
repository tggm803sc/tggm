import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lampHalo } from './vehicle-finish.js';

const pair = (outline) => [outline, outline.map(([x, y]) => [-x, y])];

function fasciaSheet(parent, material, outlines, z, name = '') {
  const shapes = outlines.map((points) => {
    const shape = new THREE.Shape();
    points.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
    shape.closePath();
    return shape;
  });
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shapes), material);
  mesh.position.z = z;
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

/** A molded body-color bumper and layered, low-poly fascia in sedan base space.
 * The blank names on the opaque styling parts let the fixed-sibling batching
 * reuse the existing paint/trim/graphite submissions. The two live lenses stay
 * independently addressable, and use the existing light and halo channels.
 */
export function buildHorizonFront(parent, { paint, dark, trim, headMat }) {
  const shoulder = new THREE.Mesh(new RoundedBoxGeometry(1.85, 0.48, 0.22, 2, 0.085), paint);
  shoulder.position.set(0, 0.525, 2.317);
  parent.add(shoulder);

  fasciaSheet(parent, dark, [
    [[-0.42,0.752],[0.42,0.752],[0.35,0.675],[-0.35,0.675]],
    [[-0.65,0.55],[0.65,0.55],[0.52,0.414],[-0.52,0.414]],
    ...pair([[0.365,0.742],[0.455,0.815],[0.84,0.858],[0.9,0.813],[0.82,0.745],[0.49,0.732]]),
    ...pair([[0.675,0.54],[0.805,0.595],[0.863,0.563],[0.833,0.46],[0.69,0.444]]),
  ], 2.429);
  // Canted grille slats follow the lower intake taper. Dark mouth, graphite
  // blade faces, and bright lip are separate lighting surfaces.
  const slats = [];
  for (let i = 0; i < 4; i += 1) {
    const y = 0.426 + i * 0.029;
    const w = 0.49 + i * 0.025;
    const indexed = new THREE.BoxGeometry(2 * w, 0.007, 0.016);
    const slat = indexed.toNonIndexed();
    indexed.dispose();
    slats.push(slat.rotateX(-0.23).translate(0, y, 2.432));
  }
  const brightwork = fasciaSheet(parent, trim, [
    [[-0.36,0.727],[0.36,0.727],[0.344,0.711],[-0.344,0.711]],
    [[-0.46,0.464],[0.46,0.464],[0.424,0.448],[-0.424,0.448]],
    [[-0.04,0.79],[0,0.807],[0.04,0.79],[0,0.774]],
  ], 2.435);
  const brightGeometry = brightwork.geometry.toNonIndexed().translate(0, 0, 2.435);
  brightwork.geometry.dispose();
  const combined = mergeGeometries([brightGeometry, ...slats]);
  brightwork.geometry = mergeVertices(combined);
  combined.dispose();
  brightGeometry.dispose();
  for (const slat of slats) slat.dispose();
  brightwork.position.z = 0;

  const brow = [[0.42,0.785],[0.48,0.811],[0.76,0.830],[0.84,0.844],
    [0.824,0.832],[0.76,0.818],[0.48,0.799]];
  return [1, -1].map(side => {
    const optics = Array.from({ length: 3 }, (_, j) =>
      Array.from({ length: 12 }, (_, i) => {
        const angle = i * Math.PI / 6;
        return [0.541 + j * 0.085 + 0.015 * Math.cos(angle),
          0.773 + j * 0.008 + 0.014 * Math.sin(angle)];
      }));
    const outlines = [brow, ...optics].map(points => points.map(([x, y]) => [side * x, y]));
    // Reuse the dark bezel and one switched LED mesh per side. The eyebrow
    // and three separate projector discs cost no extra submissions.
    const lens = fasciaSheet(parent, headMat, outlines, 2.439, 'horizon-daylight-' + side);
    parent.add(lampHalo({color:'#eaf7ff',width:0.84,height:0.36,opacity:0.36,x:0.64*side,y:0.82,z:2.44}));
    return lens;
  });
}
