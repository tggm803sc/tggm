import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addChapterOneShelf } from '../src/world/game/chapter-one-props.js';
import { createLivePickup } from '../src/world/game/live-pickup.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';

function mount({ authored = true } = {}) {
  const scene = new THREE.Group();
  const shelf = addChapterOneShelf(scene, false);
  const actor = new THREE.Group();
  actor.position.set(1.56, 0, 6.19);
  actor.rotation.y = -.38;
  scene.add(actor);
  const Bone = authored ? THREE.Bone : THREE.Group;
  const torso = new Bone(), upper = new Bone(), lower = new Bone(), hand = new Bone();
  torso.name = 'Spine1';
  torso.position.y = .94;
  upper.name = 'UpperArm.R';
  upper.position.set(.165, .45, 0);
  lower.name = 'LowerArm.R';
  lower.position.y = -.34;
  hand.name = 'Hand.R';
  hand.position.y = -.29;
  actor.add(torso);
  torso.add(upper); upper.add(lower); lower.add(hand);
  if (!authored) actor.userData.rig = { arms: [null, upper], elbows: [null, lower], palms: [null, hand] };
  return { scene, actor, figure: authored ? actor : null, shelf, torso, upper, lower, hand };
}

test('kit keeps separate physical props on its wall shelf and loads collected props hidden', () => {
  const scene = new THREE.Group();
  const kit = addChapterOneShelf(scene, false);
  assert.deepEqual(kit.children.map(node => node.name), ['chapter-one-notebook', 'chapter-one-keys']);
  assert.ok(kit.children[0].position.x < kit.children[1].position.x);
  assert.ok(kit.children.every(node => node.children.length > 1 && node.children.every(mesh => mesh.isMesh)));
  assert.equal(addChapterOneShelf(scene, true).visible, false);
});

test('authored Jordan hand reaches, lifts the actual notebook then keys, tucks both, and returns to idle', () => {
  const { scene, actor, figure, shelf, torso, upper, lower, hand } = mount();
  const take = createLivePickup();
  const initial = actor.position.clone();
  const rest = [actor, torso, upper, lower].map(joint => joint.quaternion.clone());
  const restHand = hand.getWorldPosition(new THREE.Vector3());
  assert.equal(take.start({ actor, figure, items: shelf.children }), true);
  assert.equal(take.start({ actor, figure, items: shelf.children }), false);
  const original = take.snapshot().items;
  assert.equal(take.update(.82 * .42, actor), true);
  const gripping = take.snapshot();
  assert.ok(gripping.hand && new THREE.Vector3(...gripping.hand).distanceTo(restHand) > .30);
  assert.ok(gripping.gripGap < .18, `grip miss ${gripping.gripGap}`);
  assert.deepEqual(gripping.items, original, 'no movement before contact');
  take.update(.82 * .25, actor);
  const carrying = take.snapshot();
  assert.equal(carrying.items[0].visible, true);
  assert.ok(carrying.items[0].position[1] > original[0].position[1] + .02);
  assert.ok(new THREE.Vector3(...carrying.hand).distanceTo(new THREE.Vector3(...carrying.items[0].position)) < .08);
  assert.deepEqual(carrying.items[1], original[1], 'keys wait until the notebook is pocketed');
  take.update(.82 * .95, actor);
  const keys = take.snapshot();
  assert.equal(keys.items[0].visible, false);
  assert.equal(keys.items[1].visible, true);
  assert.notDeepEqual(keys.items[1].position, original[1].position);
  assert.equal(take.update(.82, actor), false);
  assert.equal(take.active, false);
  assert.ok(take.snapshot().items.every(item => !item.visible));
  assert.deepEqual(scene.getObjectByName('chapter-one-notebook'), shelf.children[0], 'reuses the actual scene prop');
  assert.ok(actor.position.equals(initial), 'feet, body origin and collision capsule do not move');
  assert.ok([actor, torso, upper, lower].every((joint, i) => joint.quaternion.equals(rest[i])));
});

test('procedural fallback has the same reversible lift for a single studio object', () => {
  const { actor, upper, shelf } = mount({ authored: false });
  const take = createLivePickup();
  const item = shelf.children[0];
  item.name = 'studio-audio-interface';
  const initial = item.position.clone();
  const rest = upper.quaternion.clone();
  take.start({ actor, items: [item] });
  take.update(.52, actor);
  assert.equal(take.snapshot().items[0].id, 'studio-audio-interface');
  assert.ok(!upper.quaternion.equals(rest));
  assert.ok(!item.position.equals(initial));
  take.restorePose();
  assert.ok(upper.quaternion.equals(rest));
  take.cancel();
  assert.equal(item.visible, false);
  assert.ok(item.position.equals(initial));
  assert.equal(shelf.children[1].visible, true, 'unrelated prop untouched');
});

test('reduced motion, unavailable joints, and a replaced actor never block the persisted pickup', () => {
  for (const unavailable of [false, true]) {
    const { actor, figure, shelf, upper } = mount();
    const take = createLivePickup();
    const original = upper.quaternion.clone(), position = shelf.children[0].position.clone();
    assert.equal(take.start({ actor, figure: unavailable ? null : figure, items: shelf.children, reducedMotion: !unavailable }), false);
    assert.equal(take.update(.35, actor), false);
    assert.ok(shelf.children.every(node => !node.visible));
    assert.ok(shelf.children[0].position.equals(position) && upper.quaternion.equals(original));
  }
  const { actor, figure, shelf } = mount();
  const take = createLivePickup();
  take.start({ actor, figure, items: shelf.children });
  take.update(.5, actor);
  assert.equal(take.update(.016, new THREE.Group()), false);
  assert.ok(shelf.children.every(node => !node.visible));
});

test('Chester gear is one portable, non-colliding prop; the desk and monitor stay intact', () => {
  const { actor, figure } = mount();
  const { root, openingStudioGear, colliders } = buildFamilyHome({ settings: { dynamicLights: 0, mobile: true } });
  actor.position.set(-3.35, 0, -5.03);
  actor.rotation.y = Math.PI;
  root.add(actor);
  assert.equal(root.getObjectByName('chester-portable-studio-drive'), openingStudioGear);
  assert.equal(openingStudioGear.children.length, 1, 'portable drive stays a single draw');
  assert.ok(openingStudioGear.children.every(mesh => mesh.isMesh && mesh.userData.dynamic));
  assert.ok(colliders.some(collider => collider.tag === 'desk'));
  assert.ok(colliders.some(collider => collider.tag === 'desk-rear-storage'));
  assert.ok(!colliders.some(collider => collider.tag?.includes('portable')));
  const monitor = root.getObjectByName('studio-monitor-frame');
  assert.ok(monitor, 'the large screens stay at the desk');
  const position = monitor.getWorldPosition(new THREE.Vector3());
  const take = createLivePickup();
  assert.equal(take.start({ actor, figure, items: [openingStudioGear] }), true);
  assert.equal(take.owns(openingStudioGear), true);
  assert.equal(take.owns(monitor), false);
  take.update(.55, actor);
  assert.ok(!openingStudioGear.position.equals(new THREE.Vector3(-3.29,.835,-5.7)));
  take.update(.4, actor);
  assert.equal(openingStudioGear.visible, false);
  assert.equal(take.owns(openingStudioGear), false);
  assert.ok(monitor.visible && monitor.getWorldPosition(new THREE.Vector3()).equals(position));
});

test('entry shelf leaves are out of the hand path from normal standing space', () => {
  const { root, colliders } = buildFamilyHome({ settings: { dynamicLights: 0, mobile: true } });
  const kit = addChapterOneShelf(root, false);
  const plant = root.getObjectByName('family-living-plant');
  const canopy = new THREE.Box3().setFromObject(plant);
  const pickupLane = new THREE.Box3(
    new THREE.Vector3(1.38,.92,5.88),
    new THREE.Vector3(2.04,1.33,6.9),
  );
  assert.ok(!canopy.intersectsBox(pickupLane));
  const pot = colliders.find(box => box.tag === 'living-potted-plant');
  assert.ok(pot.minX > pickupLane.max.x && kit.children[1].getWorldPosition(new THREE.Vector3()).x < pot.minX);
});
