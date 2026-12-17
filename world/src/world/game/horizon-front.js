import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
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
  for (let i = 0; i < 4; i += 1) {
    const y = 0.426 + i * 0.029;
    const w = 0.49 + i * 0.025;
    const slat = new THREE.Mesh(new THREE.BoxGeometry(2 * w, 0.007, 0.016), trim);
    slat.position.set(0, y, 2.432);
    slat.rotation.x = -0.23;
    parent.add(slat);
  }
  fasciaSheet(parent, trim, [
    [[-0.36,0.727],[0.36,0.727],[0.344,0.711],[-0.344,0.711]],
    [[-0.46,0.464],[0.46,0.464],[0.424,0.448],[-0.424,0.448]],
    [[-0.04,0.79],[0,0.807],[0.04,0.79],[0,0.774]],
  ], 2.435);

  const lamps = pair([[0.42,0.754],[0.47,0.782],[0.76,0.805],[0.82,0.833],[0.856,0.824],[0.805,0.784],[0.48,0.757]]);
  return lamps.map((outline, i) => {
    const side = i === 0 ? 1 : -1;
    const lens = fasciaSheet(parent, headMat, [outline], 2.439, 'horizon-daylight-' + side);
    // Lens cut line and recessed projector use the fascia's shared
    // materials; no new lights or shader effects.
    const projector = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.025, 0.027, 10), trim);
    projector.rotation.x = Math.PI / 2;
    projector.position.set(0.758 * side, 0.784, 2.437);
    parent.add(projector);
    parent.add(lampHalo({color:'#eaf7ff',width:0.84,height:0.36,opacity:0.36,x:0.64*side,y:0.82,z:2.44}));
    return lens;
  });
}
