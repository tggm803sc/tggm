import * as THREE from 'three';
import { box, material } from './meshes.js';
import { CHAPTER_ONE_KIT } from '../entry.js';

/** Wall-mounted; the shelf is shallower than the wall's existing capsule clearance. */
export function addChapterOneShelf(root, kitCollected) {
  const x = CHAPTER_ONE_KIT.x;
  const shelf = new THREE.Group();
  shelf.name = 'chapter-one-entry-shelf';
  shelf.position.set(x, 1.06, 6.91);
  const oak = material('#7d5538', { roughness: 0.64 });
  const iron = material('#27292b', { metalness: 0.68 });
  shelf.add(box(.72, .042, .19, oak, [0, 0, 0]));
  for (const side of [-1, 1]) shelf.add(box(.035, .135, .12, iron, [side * .255, -.081, .027]));
  const kit = new THREE.Group();
  kit.name = 'chapter-one-physical-kit';
  kit.visible = !kitCollected;
  shelf.add(kit);
  const paper = material('#e9dcc1');
  const cover = material('#406777', { roughness: 0.9 });
  kit.add(box(.237, .023, .148, paper, [-.135, .037, .004]));
  for (const y of [.024, .052]) kit.add(box(.246, .006, .158, cover, [-.135, y, .004]));
  kit.add(box(.155, .002, .026, paper, [-.135, .056, .023]));
  kit.add(box(.041, .018, .072, iron, [.16, .033, 0]));
  const brass = material('#bd9f60', { metalness: .83, roughness: .28 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.016, .0022, 6, 12), brass);
  ring.position.set(.193, .035, .029);
  ring.rotation.x = -Math.PI / 2;
  kit.add(ring, box(.012, .004, .042, brass, [.218, .032, .018]),
    box(.014, .004, .011, brass, [.227, .032, .007]));
  root.add(shelf);
  return kit;
}
