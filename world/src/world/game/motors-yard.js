import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';

// East End / Ninth Street, in fictional Midtown Meridian. The Undertow hatch
// shares this stretch of pavement, nine metres west at (107, 74.2).
export const MOTORS_YARD = Object.freeze({
  id: 'tgg-motors-yard', label: 'TGG Motors Yard',
  x: 116, z: 74.2, radius: 1.55, heading: 0,
});

export function addMotorsYard(info) {
  const { x, z } = MOTORS_YARD;
  if (!info?.root) return null;
  if (info.root.getObjectByName(MOTORS_YARD.id)) return MOTORS_YARD;
  const onGround = (a, b) => Math.max(.02, ...(info.grounds ?? []).filter(g =>
    a >= g.minX && a <= g.maxX && b >= g.minZ && b <= g.maxZ &&
    Number.isFinite(g.top) && g.top <= .4).map(g => g.top));
  const root = new THREE.Group();
  root.name = MOTORS_YARD.id;
  info.root.add(root);
  const slate = material('#24323b');
  const rubber = material('#302c29');
  const brushed = material('#a8b9ba', { metalness: .73, roughness: .33 });
  const trim = material('#e9a43d', { emissive: '#704317', emissiveIntensity: .55 });
  const deck = onGround(x, 79.1);
  const colliders = [];
  function piece(name, w, h, d, mat, a, y, b, solid = false) {
    const mesh = box(w, h, d, mat, [a, y, b]);
    mesh.name = `${MOTORS_YARD.id}-${name}`;
    root.add(mesh);
    if (solid) colliders.push({ tag: mesh.name,
      minX: a-w/2, maxX: a+w/2, minY: y-h/2, maxY: y+h/2, minZ: b-d/2, maxZ: b+d/2 });
    return mesh;
  }
  piece('pad', 5.8, .064, 2.5, slate, x, deck+.032, 79.15);
  piece('service-counter', 3.55, 1.17, 1.25, slate, x, deck+.66, 79.12, true);
  piece('countertop', 3.72, .09, 1.40, brushed, x, deck+1.28, 79.12);
  piece('canopy', 4.86, .17, 2.32, slate, x, deck+2.74, 79.12);
  piece('amber-lintel', 4.9, .075, .10, trim, x, deck+2.68, 77.95);
  for (const dx of [-2,2]) {
    piece(dx<0?'post-west':'post-east', .14, 2.7, .14, slate, x+dx, deck+1.35, 79.98, true);
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.52,.94),
    readableSignMaterial('TGG MOTORS YARD\nREPAIRS  •  ALLOY RIMS',{bg:'#20323e',fg:'#f7cd7a',width:512,height:130}));
  sign.name = `${MOTORS_YARD.id}-sign`;
  sign.position.set(x,deck+2.21,77.932);
  sign.rotation.y = Math.PI;
  root.add(sign);
  const display = new THREE.Mesh(new THREE.TorusGeometry(.36,.065,7,18), brushed);
  display.name = `${MOTORS_YARD.id}-alloy-display`;
  display.position.set(x-1.08,deck+1.69,79.02);
  root.add(display);
  piece('display-foot', .63, .12, .33, rubber, x-1.08, deck+1.36, 79.05);
  const marker = new THREE.Mesh(new THREE.RingGeometry(.53,.69,24),
    new THREE.MeshBasicMaterial({ color:'#eeb763', transparent:true, opacity:.75, depthWrite:false }));
  marker.name = `${MOTORS_YARD.id}-walk-up`;
  marker.rotation.x = -Math.PI/2;
  marker.position.set(x,onGround(x,z)+.012,z);
  root.add(marker);
  info.colliders = [...(info.colliders ?? []), ...colliders];
  info.landmarks = [...(info.landmarks ?? []), { id:MOTORS_YARD.id, name:MOTORS_YARD.label,
    entrance:{x,z}, opportunity:'Walk up for vehicle repairs and alloy rims.' }];
  return MOTORS_YARD;
}
