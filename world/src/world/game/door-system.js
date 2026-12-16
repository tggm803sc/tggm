/**
 * TGG Reality Engine — realistic door system.
 *
 * Builds hinged doors with frames, handles and hinges, and connects them to the
 * existing door-collision.js footprint so a shut door is solid and an open door
 * is passable. Doors open around their actual hinge edge, not the centre.
 */

import * as THREE from 'three';
import { doorLeafFootprint, doorPanels, normaliseDoorOpen } from './door-collision.js';
import { buildDoor, buildHandle, setDoorOpen, validateDoors, snapHeading } from './placement-utils.js';

/** Normalise a door argument to { group, id }. Accepts { group, id } or a bare group. */
function normaliseDoor(door) {
  if (door && door.group) return { group: door.group, id: door.id };
  return { group: door, id: door.userData?.id || 'door' };
}

/** Build one door with hinge, frame, handle and collision footprint. */
export function buildRealisticDoor({
  id = 'door',
  x = 0, z = 0, y = 0,
  width = 0.82, height = 2.1, thickness = 0.04,
  heading = 0, open = 0, hingeSide = 1,
} = {}) {
  const { group, leaf } = buildDoor({ id, width, height, thickness, heading, open, hingeSide });
  group.position.set(x, y, z);
  const snapped = snapHeading(heading);
  group.rotation.y = snapped;
  group.userData.heading = snapped;
  setDoorOpen(group, open);
  return { group, leaf, id };
}

/** Convert a realistic door into a door-collision.js footprint descriptor. */
export function doorToFootprint(door) {
  const { group, id } = normaliseDoor(door);
  return {
    id,
    hingeX: group.position.x,
    hingeZ: group.position.z,
    width: group.userData.width,
    thickness: group.userData.thickness,
    heading: group.rotation.y,
    swing: Math.PI * 0.55,
    open: group.userData.open,
    hingeSide: group.userData.hingeSide,
  };
}

/** Solid door panels from a list of realistic doors (for the solver). */
export function solidDoorPanels(doors = [], { solidBelow = 0.35 } = {}) {
  const footprints = doors.map((door) => doorToFootprint(door));
  return doorPanels(footprints, { solidBelow });
}

/** Check whether a door currently blocks a world point (foot radius included). */
export function doorBlocksPoint(door, x, z, options = {}) {
  const footprint = doorToFootprint(door);
  return __doorBlocksPoint(footprint, x, z, options);
}

function __doorBlocksPoint(footprint, x, z, { radius = 0.42, solidBelow = 0.35 } = {}) {
  const open = normaliseDoorOpen(footprint.open);
  if (open >= solidBelow) return false;
  const box = doorLeafFootprint(footprint);
  return x + radius > box.minX && x - radius < box.maxX &&
    z + radius > box.minZ && z - radius < box.maxZ;
}

/** Validate a list of realistic doors. */
export function validateRealisticDoors(doors = []) {
  return validateDoors(doors.map((d) => normaliseDoor(d).group.userData));
}

/** Animate a door opening over time: returns the new open value clamped 0..1. */
export function animateDoor(door, delta, open = true, speed = 1.0) {
  const { group } = normaliseDoor(door);
  const current = group.userData.open || 0;
  const target = open ? 1 : 0;
  const step = delta * speed;
  const next = open ? Math.min(current + step, target) : Math.max(current - step, target);
  setDoorOpen(group, next);
  return next;
}

/** A passage leaf whose hinge, closed heading and sweep are shared by rendering and physics. */
export function buildPassageDoor({
  id, x, z, heading = 0, width, height = 2.1, thickness = 0.08,
  open = 1, hingeSide = 1, color = '#6b4a30', interiorHandle = false,
}) {
  const group = new THREE.Group();
  group.name = `door-${id}`;
  group.position.set(x, 0, z);
  group.userData = { id, width, height, thickness, heading, open, hingeSide };
  const leaf = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, thickness),
    new THREE.MeshStandardMaterial({ color, roughness: 0.72 }),
  );
  leaf.name = `door-leaf-${id}`;
  leaf.position.set(width / 2, height / 2, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  group.add(leaf);
  if (interiorHandle) {
    // Passage leaves extend along local X. Mount the shared hardware on the
    // latch edge of the moving leaf, not the frame or an interaction radius.
    const { rosette, lever } = buildHandle({});
    const latchX = width / 2 - 0.11;
    const latchY = 1.02 - height / 2;
    const face = thickness / 2;
    rosette.name = `door-handle-rosette-${id}`;
    rosette.position.set(latchX, latchY, face + 0.01);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.045, 8), lever.material);
    spindle.name = `door-handle-spindle-${id}`;
    spindle.rotation.x = Math.PI / 2;
    spindle.position.set(latchX, latchY, face + 0.04);
    lever.name = `door-handle-lever-${id}`;
    lever.rotation.z = Math.PI / 2;
    lever.position.set(latchX - 0.06, latchY, face + 0.06);
    const contact = new THREE.Object3D();
    contact.name = `door-handle-contact-${id}`;
    contact.userData.tggContactRole = 'door';
    contact.position.y = 0.035; // Inside the grip, not at the rosette or hinge.
    lever.add(contact);
    leaf.add(rosette, spindle, lever);
  }
  const swing = Math.PI * 0.55;
  const setOpen = (amount) => {
    group.rotation.y = -(heading + amount * swing * hingeSide);
    group.userData.open = amount;
  };
  setOpen(open);
  return { id, hingeX: x, hingeZ: z, heading, width, thickness, swing, open, hingeSide, group, setOpen };
}
