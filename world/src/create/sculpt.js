/**
 * Sculpt brush. Works directly on the selected mesh's vertices with a live
 * radius cursor. No external sculpting library; the geometry stays serializable.
 */
import * as THREE from 'three';
import { commit, emit, getSelectedObject, touch } from '../core/state.js';
import { setOrbitLock, view } from '../core/scene.js';

export const brush = {
  active: false,
  mode: 'inflate',
  size: 0.22,
  strength: 0.55,
  symmetry: false,
};

let initialized = false;
let cursor = null;
let ring = null;
let sculpting = false;
let target = null;
let strokeChanged = false;
let lastTime = 0;
const normalMatrix = new THREE.Matrix3();

export function initSculpt() {
  if (initialized) return;
  initialized = true;
  const geo = new THREE.RingGeometry(0.94, 1, 56);
  geo.rotateX(-Math.PI / 2);
  ring = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      color: '#f5b544',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthTest: false,
    }),
  );
  ring.renderOrder = 999;
  ring.visible = false;
  ring.userData.helper = true;
  view.helpers.add(ring);
  cursor = ring;

  const dom = view.renderer.domElement;
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  emit('sculpt:ready');
}

export function setSculptActive(active) {
  brush.active = !!active;
  if (cursor) cursor.visible = false;
  if (!brush.active) {
    target = null;
    sculpting = false;
    setOrbitLock('sculpt', false);
  }
  emit('sculpt:toggled', { active: brush.active });
}

export function setBrush(patch) {
  Object.assign(brush, patch);
  emit('sculpt:brush', { ...brush });
}

function updateCursor(event) {
  if (!cursor || !brush.active) return;
  const hit = pickSelected(event);
  if (!hit) {
    cursor.visible = false;
    return;
  }
  cursor.visible = true;
  const normal = hit.face?.normal
    ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
    : new THREE.Vector3(0, 1, 0);
  cursor.position.copy(hit.point).addScaledVector(normal, 0.002);
  cursor.lookAt(hit.point.clone().add(normal));
  cursor.scale.setScalar(brush.size);
}

function pickSelected(event) {
  const selected = getSelectedObject();
  if (!selected || !selected.isMesh || selected.isSkinnedMesh || selected.isPoints) return null;
  const rect = view.renderer.domElement.getBoundingClientRect();
  view.raycaster.setFromCamera(
    new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    ),
    view.camera,
  );
  const hits = view.raycaster.intersectObject(selected, false);
  return hits[0] || null;
}

function onPointerDown(event) {
  if (!brush.active || event.button !== 0) return;
  const hit = pickSelected(event);
  if (!hit) return;
  target = hit.object;
  sculpting = true;
  strokeChanged = false;
  setOrbitLock('sculpt', true);
  view.renderer.domElement.setPointerCapture?.(event.pointerId);
  applyBrush(hit);
  view.renderer.domElement.style.cursor = 'crosshair';
}

function onPointerMove(event) {
  if (!brush.active) return;
  updateCursor(event);
  if (!sculpting || !target) return;
  const now = performance.now();
  if (now - lastTime < 16) return;
  lastTime = now;
  const hit = pickSelected(event);
  if (hit) applyBrush(hit);
}

function onPointerUp() {
  if (!sculpting) return;
  sculpting = false;
  setOrbitLock('sculpt', false);
  view.renderer.domElement.style.cursor = '';
  if (target && strokeChanged) {
    target.geometry.computeVertexNormals();
    target.geometry.computeBoundingBox();
    target.geometry.computeBoundingSphere();
    target.userData.geo = { kind: 'raw' };
    commit('Sculpt');
  }
  target = null;
  strokeChanged = false;
}

function applyBrush(hit) {
  const mesh = hit.object;
  if (!mesh?.geometry || mesh.isSkinnedMesh) return;
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const normal = geo.attributes.normal;
  if (!normal) geo.computeVertexNormals();
  const normals = geo.attributes.normal;
  const localPoint = mesh.worldToLocal(hit.point.clone());
  const localNormal = hit.face?.normal ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
  const radius = brush.size;
  const strength = brush.strength;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  normalMatrix.getNormalMatrix(mesh.matrixWorld);

  const applyAt = (center, mirror = false) => {
    for (let i = 0; i < pos.count; i += 1) {
      p.set(pos.getX(i), pos.getY(i), pos.getZ(i));
      const dist = p.distanceTo(center);
      if (dist > radius) continue;
      const falloff = THREE.MathUtils.smoothstep(1 - dist / radius, 0, 1);
      n.set(normals.getX(i), normals.getY(i), normals.getZ(i));
      if (n.lengthSq() < 1e-8) continue;
      const amount = falloff * strength * radius * 0.28;
      switch (brush.mode) {
        case 'inflate':
          p.addScaledVector(n, amount);
          break;
        case 'deflate':
          p.addScaledVector(n, -amount);
          break;
        case 'flatten': {
          const depth = p.clone().sub(center).dot(localNormal);
          p.addScaledVector(localNormal, -depth * falloff * strength * 0.5);
          break;
        }
        case 'pinch': {
          const dir = center.clone().sub(p);
          dir.y = 0;
          p.addScaledVector(dir, falloff * strength * 0.14);
          break;
        }
        case 'noise': {
          const jitter = (Math.random() - 0.5) * amount;
          p.addScaledVector(n, jitter);
          break;
        }
        default:
          break;
      }
      pos.setXYZ(i, p.x, p.y, p.z);
    }
  };

  applyAt(localPoint);
  if (brush.symmetry) applyAt(new THREE.Vector3(-localPoint.x, localPoint.y, localPoint.z), true);
  pos.needsUpdate = true;
  strokeChanged = true;
  touch('sculpt');
}
