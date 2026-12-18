import * as THREE from 'three';
import { readableSignMaterial } from './world/game/meshes.js';

/** Lightweight signage: no collisions or navigation changes. */
export function buildAct2CypherMarker(root, spot) {
  const mark = new THREE.Group();
  mark.name = 'act2-cypher-' + (spot.markerId || spot.id);
  mark.position.set(spot.x, 0.27, spot.z);
  const color = spot.flash ? 0xffce76 : spot.id === 'charlotte' ? 0xaabbff : 0xb9ed86;
  const paint = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset:true, polygonOffsetFactor:-3, polygonOffsetUnits:-3 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.79, 0.85, 28), paint);
  ring.rotation.x = -Math.PI / 2;
  // Don't float the Chester marker over the 8cm court apron.
  ring.position.y = Number.isFinite(spot.groundY) ? spot.groundY - mark.position.y : spot.id === 'charlotte' ? -0.015 : -0.176;
  mark.add(ring);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.55, 0.055), new THREE.MeshStandardMaterial({ color: 0x232426 }));
  post.position.set(1.25, 0.72, 0.1);
  mark.add(post);
  const text = spot.signText || (spot.id === 'charlotte' ? '104.5 FM\nWEST END CYPHER' : '91.7 FM\nPARK CYPHER');
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.37, 0.59),
    readableSignMaterial(text, { width: 512, height: 256, fg: spot.flash ? '#ffce76' : spot.id === 'charlotte' ? '#aabbff' : '#b9ed86' }));
  face.position.set(1.25, 1.39, 0.13);
  face.rotation.y = spot.flash ? 1.78 : spot.id === 'charlotte' ? -Math.PI / 2 : Math.PI;
  face.name = 'act2-cypher-sign';
  face.userData.tggSignText = text;
  mark.add(face);
  root.add(mark);
  return mark;
}
