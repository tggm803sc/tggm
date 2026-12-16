import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildPassageDoor } from '../src/world/game/door-system.js';
import { doorPanels } from '../src/world/game/door-collision.js';
import { HOME_ANCHORS, buildFamilyHome } from '../src/world/game/family-home.js';

test('Chester front lever has a named contact point in its moving grip', () => {
  const home = buildFamilyHome({ settings: { dynamicLights: 0 } });
  const front = home.doors.find(({ id }) => id === 'chester-front');
  const leaf = front.group.getObjectByName('door-leaf-chester-front');
  const lever = front.group.getObjectByName('door-handle-lever-chester-front');
  const contact = front.group.getObjectByName('door-handle-contact-chester-front');

  assert.ok(lever.isMesh && lever.parent === leaf);
  assert.equal(contact.parent, lever);
  assert.equal(contact.userData.tggContactRole, 'door');
  lever.geometry.computeBoundingBox();
  assert.ok(lever.geometry.boundingBox.containsPoint(contact.position));
  assert.equal(home.doors.filter(door => door.group.getObjectByName(`door-handle-contact-${door.id}`)).length, 1);
  assert.equal(HOME_ANCHORS.find(({ id }) => id === 'door').prompt, 'Open the front door');
  assert.equal(home.doorExit.to, 'scene-neighborhood');

  front.setOpen(0);
  const closed = contact.getWorldPosition(new THREE.Vector3());
  assert.ok(closed.z < front.hingeZ, 'closed handle faces the room, not the porch');
  assert.ok(Math.abs(closed.y - 1.02) < 1e-6);
  assert.ok(Math.abs(closed.x - front.hingeX) > front.width - 0.25, 'grip belongs near the latch, not the hinge');
  front.setOpen(1);
  const opened = contact.getWorldPosition(new THREE.Vector3());
  assert.ok(opened.distanceTo(closed) > 1, 'contact point follows the actual swinging leaf');
  assert.ok(Math.abs(opened.y - closed.y) < 1e-6);
});

test('opt-in lever hardware does not alter the passage collision descriptor', () => {
  const args = { id: 'chester-front', x: 0.85, z: 7.15, heading: Math.PI, width: 1.7, hingeSide: -1 };
  const plain = buildPassageDoor(args);
  const lever = buildPassageDoor({ ...args, interiorHandle: true });
  assert.equal(plain.group.getObjectByName('door-handle-contact-chester-front'), undefined);
  for (const open of [0, 0.3, 1]) {
    assert.deepEqual(doorPanels([{ ...lever, open }]), doorPanels([{ ...plain, open }]));
  }
});
