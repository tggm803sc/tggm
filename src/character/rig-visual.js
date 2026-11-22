/**
 * Lightweight, disposable skeleton overlay for the Character and Animate
 * studios. It draws real bone positions in character-local space and never
 * participates in project serialization or GLB export.
 */
import * as THREE from 'three';
import { view } from '../core/scene.js';

const overlays = new Map();
let hooked = false;

function update(char) {
  const entry = overlays.get(char.id);
  if (!entry) return;
  char.group.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(char.group.matrixWorld).invert();
  const bones = char.boneList || [];
  const positions = [];
  const jointWorld = new Map();
  bones.forEach((bone) => {
    const world = bone.getWorldPosition(new THREE.Vector3());
    jointWorld.set(bone.name, world.clone());
    positions.push(world.clone().applyMatrix4(inverse));
  });
  const linePoints = [];
  bones.forEach((bone) => {
    const start = jointWorld.get(bone.name);
    const parent = bone.parent;
    if (!start || !parent?.isBone) return;
    const end = jointWorld.get(parent.name);
    if (!end) return;
    linePoints.push(end.clone().applyMatrix4(inverse), start.clone().applyMatrix4(inverse));
  });
  entry.lines.geometry.setFromPoints(linePoints);
  entry.joints.geometry.setFromPoints(positions);
  entry.group.visible = true;
}

function updateAll() {
  overlays.forEach((entry) => {
    if (entry.char?.group?.parent) update(entry.char);
  });
}

function ensureFrameHook() {
  if (hooked) return;
  hooked = true;
  view.frameCallbacks?.add?.(() => updateAll());
}

function removeOverlay(id) {
  const entry = overlays.get(id);
  if (!entry) return false;
  entry.group.removeFromParent();
  entry.lines.geometry.dispose();
  entry.joints.geometry.dispose();
  entry.lines.material.dispose();
  entry.joints.material.dispose();
  overlays.delete(id);
  return true;
}

export function rigOverlayVisible(char) {
  const entry = overlays.get(char?.id);
  return !!entry?.group?.visible && entry.char === char && entry.group.parent === char.group;
}

export function showRigOverlay(char, visible = true) {
  if (!char?.group) return false;
  ensureFrameHook();
  const existing = overlays.get(char.id);
  if (existing && (existing.char !== char || existing.group.parent !== char.group)) {
    removeOverlay(char.id);
  }
  if (!visible) {
    removeOverlay(char.id);
    return false;
  }
  let entry = overlays.get(char.id);
  if (!entry) {
    const group = new THREE.Group();
    group.name = 'Rig overlay';
    group.userData.helper = true;
    group.renderOrder = 10;
    const lineMaterial = new THREE.LineBasicMaterial({
      color: '#f5b544',
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    const jointMaterial = new THREE.PointsMaterial({
      color: '#7cf6c9',
      size: 0.022,
      sizeAttenuation: true,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    });
    const lines = new THREE.LineSegments(new THREE.BufferGeometry(), lineMaterial);
    lines.frustumCulled = false;
    lines.userData.helper = true;
    const joints = new THREE.Points(new THREE.BufferGeometry(), jointMaterial);
    joints.frustumCulled = false;
    joints.userData.helper = true;
    group.add(lines, joints);
    char.group.add(group);
    entry = { char, group, lines, joints };
    overlays.set(char.id, entry);
  }
  entry.group.visible = true;
  update(char);
  return true;
}

export function toggleRigOverlay(char) {
  return showRigOverlay(char, !rigOverlayVisible(char));
}

export function clearRigOverlays() {
  [...overlays.keys()].forEach(removeOverlay);
}
