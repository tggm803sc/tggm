/**
 * Cinematic showroom preview.
 *
 * A small, disposable three.js scene: one vehicle on a lit turntable under
 * automotive key/rim lighting, orbiting under pointer drag and zooming on wheel
 * or pinch. It is deliberately not the driving engine: no physics, no input
 * map, no save. The picker owns purchase logic, this owns the shot.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildVehicle } from '../game/vehicle-factory.js';
import { applyVehicleWrap } from '../game/vehicle-finish.js';
import { vehicleConfig } from '../game/vehicle-config.js';

const OBSIDIAN = '#05070c';
const GOLD = '#d8a850';
const BLUE = '#5f8bff';

function disposeModel(model) {
  if (!model) return;
  const materials = new Set();
  model.traverse((node) => {
    node.geometry?.dispose?.();
    const material = node.material;
    if (Array.isArray(material)) material.forEach((entry) => materials.add(entry));
    else if (material) materials.add(material);
  });
  materials.forEach((material) => {
    Object.values(material).forEach((value) => {
      if (value && value.isTexture) value.dispose();
    });
    material.dispose?.();
  });
}

export function createShowroomPreview(host, { reducedMotion = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    host.classList.add('is-flat');
    return { show() {}, setPaint() {}, setWrap() {}, setInspection() {}, orbit() {}, dispose() {} };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.domElement.classList.add('sr-canvas');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(OBSIDIAN, 16, 44);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
      const environment = pmrem.fromScene(room, 0.02);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.55;
  room.dispose();
  pmrem.dispose();

  // Floor and turntable. The disc is a touch lighter than the floor so the car
  // reads as standing on something, with a gold edge and one restrained blue
  // ring instead of a light show.
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(48, 64),
    new THREE.MeshStandardMaterial({ color: OBSIDIAN, roughness: 0.5, metalness: 0.55 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  scene.add(floor);

  const stage = new THREE.Group();
  scene.add(stage);

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 3.9, 0.08, 96),
    new THREE.MeshStandardMaterial({ color: '#0b1019', roughness: 0.3, metalness: 0.72 }),
  );
  disc.position.y = 0.015;
  disc.receiveShadow = true;
  stage.add(disc);

  const goldRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.76, 0.014, 6, 160),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.85 }),
  );
  goldRing.rotation.x = -Math.PI / 2;
  goldRing.position.y = 0.06;
  stage.add(goldRing);

  const blueRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.34, 0.006, 6, 160),
    new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.55 }),
  );
  blueRing.rotation.x = -Math.PI / 2;
  blueRing.position.y = 0.052;
  stage.add(blueRing);

  const turntable = new THREE.Group();
  stage.add(turntable);

  // Lighting: warm key from the front quarter, cold rim from the rear quarter,
  // a low platinum fill and enough ambient to keep the paint from going black.
  const ambient = new THREE.HemisphereLight('#e1e8f5', '#686c74', 1.8);
  scene.add(ambient);

  const key = new THREE.SpotLight(GOLD, 210, 26, 0.62, 0.85, 1.5);
  key.position.set(4.2, 7.4, 5.4);
  key.target.position.set(0, 0.6, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);

  const rim = new THREE.SpotLight(BLUE, 170, 30, 0.7, 1, 1.4);
  rim.position.set(-5.4, 4.2, -6.2);
  rim.target.position.set(0, 0.7, 0);
  scene.add(rim, rim.target);

  const fill = new THREE.DirectionalLight('#ece8dd', 0.7);
  fill.position.set(-4, 2.4, 5);
  scene.add(fill);

  // Neutral photographic fill: the original gold/blue lights alone crushed
  // tyre detail and red paint into near-black. The inspection mode is only
  // in this isolated showroom; it does not add any lights to gameplay.
  const sideFill = new THREE.DirectionalLight('#f0f4ff', 1.65);
  sideFill.position.set(5, 2.2, -2);
  scene.add(sideFill);
  let inspection = true;
  function setInspection(enabled) {
    inspection = Boolean(enabled);
    ambient.color.set(inspection ? '#e1e8f5' : '#26314a');
    ambient.groundColor.set(inspection ? '#686c74' : '#05070c');
    ambient.intensity = inspection ? 1.8 : 0.85;
    key.color.set(inspection ? '#fff1e1' : GOLD);
    rim.color.set(inspection ? '#dce8ff' : BLUE);
    fill.intensity = inspection ? 2.1 : 0.7;
    sideFill.visible = inspection;
    disc.material.color.set(inspection ? '#39414c' : '#0b1019');
    disc.material.roughness = inspection ? 0.55 : 0.3;
    renderer.toneMappingExposure = inspection ? 1.2 : 1.05;
    current?.traverse(node => {
      if (!node.isMesh) return;
      for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
        if (mat && 'envMapIntensity' in mat) mat.envMapIntensity = inspection ? 1.1 : 0.55;
      }
    });
  }

  const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 80);
  let yaw = -0.72;
  let pitch = 0.24;
  let distance = 11;
  let targetY = 0.75;
  let fitRadius = 2.5;
  let minDistance = 6;
  let maxDistance = 18;
  // A user zoom wins until the next car is shown; before that, a resize (a
  // phone turning portrait, the panel opening) reframes the car.
  let userFramed = false;
  let spin = 0;
  let current = null;
  let disposed = false;
  let frame = 0;
  let drag = null;
  const pointers = new Map();

  function applyFitDistance() {
    // Fit to the narrower of the vertical and horizontal fields of view, or a
    // portrait phone crops both ends off a long car.
    const vFov = (camera.fov * Math.PI) / 180;
    const aspect = Math.max(0.3, camera.aspect || 1);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const fitFov = Math.min(vFov, hFov);
    distance = Math.max(6.2, fitRadius / Math.tan(fitFov / 2) * 0.82);
    minDistance = Math.max(4.2, distance * 0.5);
    maxDistance = distance * 1.8;
  }

  function placeCamera() {
    const horizontal = Math.cos(pitch) * distance;
    camera.position.set(Math.sin(yaw) * horizontal, targetY + Math.sin(pitch) * distance, Math.cos(yaw) * horizontal);
    camera.lookAt(0, targetY, 0);
    camera.updateProjectionMatrix();
  }

  function resize() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height || disposed) return;
    camera.aspect = width / height;
    renderer.setSize(width, height, false);
    if (!userFramed) applyFitDistance();
    placeCamera();
    renderer.render(scene, camera);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(host);

  function fit(model) {
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    // Sit the tyres on the disc, not on whatever the body builder's origin is.
    if (Number.isFinite(box.min.y)) model.position.y -= box.min.y;
    targetY = Math.max(0.45, size.y * 0.46);
    fitRadius = Math.max(size.x, size.z) * 0.5;
    userFramed = false;
    applyFitDistance();
    yaw = -0.72;
    pitch = 0.27;
    spin = 0;
    turntable.rotation.y = 0;
    placeCamera();
  }

  function show(id) {
    if (disposed) return;
    const model = buildVehicle(id);
    model.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      // three r160 has no scene.environmentIntensity, so each paint/glass
      // material takes a restrained share of the studio reflection instead.
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        if (material && 'envMapIntensity' in material) material.envMapIntensity = inspection ? 1.1 : 0.55;
      }
    });
    turntable.clear();
    disposeModel(current);
    turntable.add(model);
    current = model;
    fit(model);
    renderer.render(scene, camera);
  }

  function setWrap(hex, finish) {
    const paint = current?.userData?.paint;
    if (paint?.color && hex) paint.color.set(hex);
    applyVehicleWrap(paint, finish);
    renderer.render(scene, camera);
  }

  function setPaint(hex) {
    const paint = current?.userData?.paint;
    if (paint?.color && hex) {
      paint.color.set(hex);
      if (paint.metalness != null) paint.metalness = Math.max(0.45, paint.metalness);
      paint.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }

  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const gap = Math.hypot(a.x - b.x, a.y - b.y);
      if (drag?.pinch) {
        userFramed = true;
        distance = THREE.MathUtils.clamp(distance * (drag.pinch / Math.max(1, gap)), minDistance, maxDistance);
        placeCamera();
      }
      drag = { ...drag, pinch: gap };
      return;
    }
    if (drag?.pointer !== event.pointerId) return;
    yaw -= (event.clientX - drag.x) * 0.009;
    pitch = THREE.MathUtils.clamp(pitch + (event.clientY - drag.y) * 0.006, 0.04, 0.85);
    drag.x = event.clientX;
    drag.y = event.clientY;
    placeCamera();
  });
  function endPointer(event) {
    pointers.delete(event.pointerId);
    if (drag?.pointer === event.pointerId) drag = null;
    if (!pointers.size) drag = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    userFramed = true;
    distance = THREE.MathUtils.clamp(distance + event.deltaY * 0.006, minDistance, maxDistance);
    placeCamera();
  }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    yaw += event.key === 'ArrowLeft' ? -0.12 : 0.12;
    placeCamera();
  });

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    disposeModel(current);
    current = null;
    floor.geometry.dispose();
    floor.material.dispose();
    disc.geometry.dispose();
    disc.material.dispose();
    goldRing.geometry.dispose();
    goldRing.material.dispose();
    blueRing.geometry.dispose();
    blueRing.material.dispose();
    environment.dispose();
    key.shadow.map?.dispose();
    renderer.dispose();
    renderer.forceContextLoss?.();
  }

  function loop() {
    if (disposed) return;
    // The picker unmounts by clearing #world-root; nothing calls a cleanup hook,
    // so the canvas leaving the document is the disposal signal.
    if (!canvas.isConnected) {
      dispose();
      return;
    }
    if (!reducedMotion && !drag) {
      spin += 0.0022;
      turntable.rotation.y = spin;
    }
    renderer.render(scene, camera);
    frame = requestAnimationFrame(loop);
  }

  setInspection(true);
  resize();
  frame = requestAnimationFrame(loop);

  return {
    show,
    setPaint,
    setWrap,
    setInspection,
    dispose,
    resize,
    get id() { return current?.userData?.vehicleId || null; },
  };
}
