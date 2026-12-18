/**
 * Viewport, renderer, camera, selection and transform controls.
 * The single Three.js scene is shared by every mode (Create, Character,
 * Animate, VFX, Film, Game) so work always stays in one universe.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { AfterimagePass } from 'three/examples/jsm/postprocessing/AfterimagePass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { recordDiagnostic } from './diagnostics.js';
import { shouldRenderFrame } from './render-budget.js';
import { createGpuTimer } from './gpu-timer.js';
import { createDrawCallMeter } from './draw-budget.js';
import { motionBlurConfig, needsComposer } from './post-fx-settings.js';
import { normalizeGrade } from '../vfx/lut.js';

const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uLift: { value: new THREE.Vector3() },
    uGamma: { value: new THREE.Vector3(1, 1, 1) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uSaturation: { value: 1 },
    uContrast: { value: 1 },
    uTemperature: { value: 0 },
    uLut: { value: null },
    uLutSize: { value: 2 },
    uUseLut: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D uLut;
    uniform vec3 uLift; uniform vec3 uGamma; uniform vec3 uGain;
    uniform float uSaturation; uniform float uContrast; uniform float uTemperature;
    uniform float uLutSize; uniform float uUseLut;
    varying vec2 vUv;
    vec3 sampleLut(vec3 colour) {
      float size = uLutSize;
      float b = clamp(colour.b, 0.0, 1.0) * (size - 1.0);
      float b0 = floor(b);
      float b1 = min(b0 + 1.0, size - 1.0);
      float r = clamp(colour.r, 0.0, 1.0) * (size - 1.0);
      float g = clamp(colour.g, 0.0, 1.0) * (size - 1.0);
      vec2 uv0 = vec2((b0 * size + r + 0.5) / (size * size), (g + 0.5) / size);
      vec2 uv1 = vec2((b1 * size + r + 0.5) / (size * size), (g + 0.5) / size);
      return mix(texture2D(uLut, uv0).rgb, texture2D(uLut, uv1).rgb, b - b0);
    }
    void main() {
      vec3 colour = texture2D(tDiffuse, vUv).rgb;
      colour = pow(max(colour + uLift, 0.0), 1.0 / max(uGamma, vec3(0.001))) * uGain;
      float luma = dot(colour, vec3(0.2126, 0.7152, 0.0722));
      colour = mix(vec3(luma), colour, uSaturation);
      colour = (colour - 0.5) * uContrast + 0.5;
      colour += vec3(uTemperature * 0.08, 0.0, -uTemperature * 0.08);
      colour = clamp(colour, 0.0, 1.0);
      if (uUseLut > 0.5 && uLutSize > 1.0) colour = sampleLut(colour);
      gl_FragColor = vec4(colour, 1.0);
    }
  `,
};
import {
  contextRecoveryReport,
  createContextRecovery,
  noteContextLost,
  noteContextRestored,
} from './context-loss.js';
import {
  app,
  base64ToBytes,
  emit,
  isMobile,
  lookup,
  on,
  setSelection,
  touch,
} from './state.js';

export const view = {
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  transform: null,
  composer: null,
  renderPass: null,
  bloom: null,
  dof: null,
  grade: null,
  afterimage: null,
  output: null,
  world: null,
  envGroup: null,
  helpers: null,
  grid: null,
  ground: null,
  selectionBox: null,
  raycaster: new THREE.Raycaster(),
  pointer: new THREE.Vector2(),
  clock: new THREE.Clock(),
  host: null,
  frameCallbacks: new Set(),
  enabled: true,
  contextLost: false,
  tool: 'translate',
  snap: false,
  tween: null,
  fps: 0,
  renderMs: 0,
  pointerDown: null,
  hoverClass: null,
  lastPick: null,
  boundingBox: new THREE.Box3(),
  gpuTimer: null,
  drawMeter: null,
};

let looping = false;
let fpsAccum = 0;
let fpsFrames = 0;
let lastRenderAt = 0;
const contextRecovery = createContextRecovery();

/* ------------------------------------------------------------------ *
 * Orbit input locks
 * ------------------------------------------------------------------ */

const orbitLocks = new Set();

/**
 * Tools that capture the pointer register a named lock instead of writing
 * `controls.enabled` directly. Locks are independent, so overlapping tools
 * cannot re-enable orbit mid-gesture, and the render loop can re-assert the
 * correct state every frame without overriding a tool that still holds one.
 */
export function setOrbitLock(name, locked) {
  if (!name) return;
  if (locked) orbitLocks.add(name);
  else orbitLocks.delete(name);
  syncOrbit();
}

export function orbitLocked() {
  return orbitLocks.size > 0 || !!app.game.active || !!view.transform?.dragging;
}

export function syncOrbit() {
  if (view.controls) view.controls.enabled = !orbitLocked();
}

/** Drop every tool lock, e.g. when entering play mode or restoring a project. */
export function releaseOrbitLocks() {
  orbitLocks.clear();
  syncOrbit();
}

export function initViewport(host) {
  view.host = host;
  const width = host.clientWidth || 800;
  const height = host.clientHeight || 600;

  const renderer = new THREE.WebGLRenderer({
    antialias: !isMobile(),
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.className = 'viewport-canvas';
  renderer.domElement.setAttribute('aria-label', '3D viewport');
  host.appendChild(renderer.domElement);
  view.renderer = renderer;
  view.gpuTimer = createGpuTimer(renderer);
  view.drawMeter = createDrawCallMeter();
  app.abilities.webgl2 = renderer.capabilities.isWebGL2;
  bindContextLoss(renderer);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#080a0e');
  scene.fog = new THREE.FogExp2('#080a0e', 0.012);
  view.scene = scene;

  const camera = new THREE.PerspectiveCamera(48, width / height, 0.02, 500);
  camera.position.set(3.4, 2.4, 4.6);
  view.camera = camera;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 1.05, 0);
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 0.35;
  controls.maxDistance = 90;
  controls.zoomSpeed = 0.85;
  view.controls = controls;

  const world = new THREE.Group();
  world.name = 'TGG World';
  scene.add(world);
  view.world = world;

  const envGroup = new THREE.Group();
  envGroup.name = 'Environment';
  envGroup.userData.helper = true;
  scene.add(envGroup);
  view.envGroup = envGroup;

  const helpers = new THREE.Group();
  helpers.name = 'Helpers';
  helpers.userData.helper = true;
  scene.add(helpers);
  view.helpers = helpers;

  const grid = new THREE.GridHelper(40, 80, '#3a4356', '#1a2030');
  grid.material.transparent = true;
  grid.material.opacity = 0.55;
  grid.position.y = 0.001;
  helpers.add(grid);
  view.grid = grid;

  const selectionBox = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#f5b544'));
  selectionBox.userData.helper = true;
  selectionBox.visible = false;
  helpers.add(selectionBox);
  view.selectionBox = selectionBox;

  const sun = new THREE.DirectionalLight('#fff3e0', 2.4);
  sun.position.set(4.5, 8, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(isMobile() ? 1024 : 2048, isMobile() ? 1024 : 2048);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 40;
  sun.shadow.camera.left = -9;
  sun.shadow.camera.right = 9;
  sun.shadow.camera.top = 9;
  sun.shadow.camera.bottom = -9;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  const hemi = new THREE.HemisphereLight('#bcd4ff', '#1a1410', 1.1);
  scene.add(hemi);
  const rim = new THREE.DirectionalLight('#4fd1c5', 0.9);
  rim.position.set(-5, 3, -6);
  scene.add(rim);
  view.sun = sun;
  view.hemi = hemi;
  view.rim = rim;

  const transform = new TransformControls(camera, renderer.domElement);
  transform.setSize(0.85);
  let transformMoved = false;
  transform.addEventListener('dragging-changed', (event) => {
    setOrbitLock('transform', event.value);
    if (event.value) transformMoved = false;
    else if (transformMoved) {
      transformMoved = false;
      touch('transform');
      app.hooks.snapshot?.('Transform');
    }
  });
  transform.addEventListener('objectChange', () => {
    transformMoved = true;
    updateSelectionBox();
    emit('transform:changed', { objects: app.selection });
  });
  scene.add(transform);
  view.transform = transform;
  transform.setMode('translate');

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.38, 0.55, 0.9);
  composer.addPass(bloom);
  const dof = new BokehPass(scene, camera, {
    focus: app.settings.dofFocus ?? 4,
    aperture: app.settings.dofAperture ?? 0.015,
    maxblur: app.settings.dofMaxBlur ?? 0.01,
  });
  dof.enabled = Boolean(app.settings.dof);
  composer.addPass(dof);
  const grade = new ShaderPass(GRADE_SHADER);
  grade.enabled = Boolean(app.settings.colorGrade);
  grade.uniforms.uLift.value.fromArray(app.settings.grade?.lift || [0, 0, 0]);
  grade.uniforms.uGamma.value.fromArray(app.settings.grade?.gamma || [1, 1, 1]);
  grade.uniforms.uGain.value.fromArray(app.settings.grade?.gain || [1, 1, 1]);
  grade.uniforms.uSaturation.value = app.settings.grade?.saturation ?? 1;
  grade.uniforms.uContrast.value = app.settings.grade?.contrast ?? 1;
  grade.uniforms.uTemperature.value = app.settings.grade?.temperature ?? 0;
  composer.addPass(grade);
  const afterimage = new AfterimagePass(motionBlurConfig(app.settings.motionBlur).damp);
  afterimage.enabled = Boolean(app.settings.motionBlur);
  composer.addPass(afterimage);
  composer.addPass(new OutputPass());
  view.composer = composer;
  view.renderPass = renderPass;
  view.bloom = bloom;
  view.dof = dof;
  view.grade = grade;
  view.afterimage = afterimage;

  bindPointer(renderer.domElement);
  bindResize(host);

  on('selection:changed', ({ objects }) => attachTransform(objects));
  on('mode:changed', ({ mode }) => {
    if (mode === 'film' || mode === 'game') transform.visible = false;
    else transform.visible = app.selection.length > 0;
  });

  setPostFX(app.settings.bloom);
  if (app.settings.dof) setDepthOfField({ enabled: true });
  if (app.settings.colorGrade) setColorGrade({ enabled: true });
  attachTransform([]);
  startLoop();
  emit('viewport:ready', { renderer });
  return view;
}

/**
 * Fit a camera's projection to an aspect ratio. Orthographic frusta are rebuilt
 * from the stored frame height (user zoom is preserved) while perspective
 * cameras only need their aspect. Resize, stills and camera activation share
 * this, so a 16:9 still and the viewport agree in both projections.
 */
export function applyCameraProjection(camera, aspect = 1) {
  if (!camera) return;
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  if (camera.isOrthographicCamera) {
    const size = Math.max(0.1, camera.userData.orthoSize || 6);
    camera.left = (-size * ratio) / 2;
    camera.right = (size * ratio) / 2;
    camera.top = size / 2;
    camera.bottom = -size / 2;
  } else if ('aspect' in camera) {
    camera.aspect = ratio;
  }
  camera.updateProjectionMatrix();
}

/** CSS-pixel aspect of the live canvas, 1 before it has been laid out. */
export function viewportAspect() {
  const el = view.renderer?.domElement;
  const w = Number(el?.clientWidth) || 0;
  const h = Number(el?.clientHeight) || 0;
  return w > 0 && h > 0 ? w / h : 1;
}

/**
 * The browser restores a lost context itself when the default is prevented. We
 * pause the loop, record the event, and re-apply the drawing state on restore.
 */
function bindContextLoss(renderer) {
  const canvas = renderer.domElement;
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    const update = noteContextLost(contextRecovery);
    view.contextLost = true;
    recordDiagnostic('webgl-context-lost', update.message);
    emit('viewport:context-lost', update);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    const update = noteContextRestored(contextRecovery);
    view.contextLost = false;
    sizeRendererToHost(renderer);
    renderer.shadowMap.needsUpdate = true;
    recordDiagnostic('webgl-context-restored', update.message);
    emit('viewport:context-restored', update);
  });
}

/** Diagnostics-friendly snapshot of the context recovery state. */
export function getContextRecoveryReport() {
  return contextRecoveryReport(contextRecovery);
}

/** Give the renderer, camera and post chain the host's current CSS size. */
function sizeRendererToHost(renderer = view.renderer) {
  if (!renderer) return;
  const width = view.host?.clientWidth || 1;
  const height = view.host?.clientHeight || 1;
  applyCameraProjection(view.camera, width / height);
  renderer.setSize(width, height, false);
  view.composer?.setSize(width, height);
  view.bloom?.resolution.set(width, height);
}

function bindResize(host) {
  const resize = () => sizeRendererToHost();
  new ResizeObserver(resize).observe(host);
  window.addEventListener('orientationchange', () => setTimeout(resize, 120));
}

function bindPointer(canvas) {
  canvas.addEventListener('pointerdown', (event) => {
    if (!view.enabled) return;
    view.pointerDown = { x: event.clientX, y: event.clientY, t: performance.now() };
    app.hooks.pointer?.('down', event);
  });
  canvas.addEventListener('pointermove', (event) => {
    app.hooks.pointer?.('move', event);
  });
  canvas.addEventListener('pointerup', (event) => {
    const down = view.pointerDown;
    view.pointerDown = null;
    app.hooks.pointer?.('up', event);
    if (!down || !view.enabled) return;
    const dist = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    if (dist > 6) return;
    if (view.transform?.dragging) return;
    if (app.hooks.capturePointer?.(event)) return;
    if (app.mode === 'game' || app.game.active) return;
    const hit = pick(event);
    if (hit) {
      const additive = event.shiftKey || event.metaKey || event.ctrlKey;
      if (additive) {
        const exists = app.selection.includes(hit);
        setSelection(exists ? app.selection.filter((o) => o !== hit) : [...app.selection, hit]);
      } else {
        setSelection([hit]);
      }
    } else if (!event.shiftKey) {
      setSelection([]);
    }
  });
  canvas.addEventListener('dblclick', () => {
    if (app.selection.length) frameSelection();
  });
  canvas.addEventListener('pointerleave', () => app.hooks.pointer?.('up', null));
}

export function pick(event) {
  if (!view.renderer) return null;
  const rect = view.renderer.domElement.getBoundingClientRect();
  view.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  view.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  view.raycaster.setFromCamera(view.pointer, view.camera);
  const targets = [];
  view.world.traverse((o) => {
    if (!o.visible || o.userData.helper) return;
    if (o.isMesh || o.isPoints || o.isSkinnedMesh || o.isLine) targets.push(o);
  });
  const hits = view.raycaster.intersectObjects(targets, false);
  for (const hit of hits) {
    let node = hit.object;
    while (node && !node.userData?.id) node = node.parent;
    if (node) {
      view.lastPick = { point: hit.point.clone(), object: node, faceNormal: hit.face?.normal };
      return node;
    }
  }
  return null;
}

export function raycastPoint(event) {
  if (!view.renderer) return null;
  const rect = view.renderer.domElement.getBoundingClientRect();
  const pointer = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  view.raycaster.setFromCamera(pointer, view.camera);
  const targets = [];
  view.world.traverse((o) => {
    if (o.isMesh && o.visible && !o.userData.helper) targets.push(o);
  });
  if (view.ground) targets.push(view.ground);
  const hits = view.raycaster.intersectObjects(targets, false);
  return hits[0] || null;
}

export function attachTransform(objects) {
  if (!view.transform) return;
  view.transform.detach();
  const target = objects?.find((o) => o && !o.userData?.noTransform);
  // A locked gizmo (terrain brush armed) stays detached rather than inert-visible.
  if (target && view.transform.enabled !== false && !app.game.active) {
    view.transform.attach(target);
    view.transform.visible = true;
  } else {
    view.transform.visible = false;
  }
  updateSelectionBox();
  emit('selection:attached', { target });
}

export function setTool(tool) {
  view.tool = tool;
  view.transform?.setMode(tool);
  emit('tool:changed', { tool });
}

export function setSnap(enabled) {
  view.snap = enabled;
  if (!view.transform) return;
  view.transform.setTranslationSnap(enabled ? 0.25 : null);
  view.transform.setRotationSnap(enabled ? THREE.MathUtils.degToRad(15) : null);
  view.transform.setScaleSnap(enabled ? 0.1 : null);
}

export function updateSelectionBox() {
  if (!view.selectionBox) return;
  if (!app.selection.length) {
    view.selectionBox.visible = false;
    return;
  }
  const box = new THREE.Box3();
  let has = false;
  app.selection.forEach((obj) => {
    if (!obj) return;
    const b = new THREE.Box3().setFromObject(obj);
    if (Number.isFinite(b.min.x)) {
      box.union(b);
      has = true;
    }
  });
  if (!has) {
    view.selectionBox.visible = false;
    return;
  }
  view.selectionBox.box.copy(box);
  view.selectionBox.visible = !app.game.active;
}

export function onFrame(fn) {
  view.frameCallbacks.add(fn);
  return () => view.frameCallbacks.delete(fn);
}

function startLoop() {
  if (looping) return;
  looping = true;
  const clock = view.clock;
  clock.start();
  const animate = () => {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.1);
    const start = performance.now();
    const elapsed = clock.elapsedTime;
    if (view.contextLost) {
      // The canvas has no GPU context; drawing would only throw. Keep the frame
      // loop alive so the restored handler resumes without a reload.
      view.renderMs = 0;
      return;
    }
    if (!app.game.active) {
      // Re-assert orbit from the lock registry: tools hold named locks instead
      // of writing controls.enabled, so no path can leave orbit stuck off (or
      // force it back on mid-stroke).
      syncOrbit();
      view.controls.update();
    }
    updateTween();
    view.frameCallbacks.forEach((fn) => {
      try {
        fn(delta, elapsed);
      } catch (err) {
        console.error('[TGG] frame callback failed', err);
      }
    });
    // Profiles can cap the render rate (battery saver); controls and tweens
    // still update every animation frame, only drawing is skipped.
    const cap = Number(app.settings.frameCap) || 0;
    const stamp = performance.now();
    if (cap && !shouldRenderFrame(stamp, lastRenderAt, cap)) return;
    lastRenderAt = stamp;
    view.gpuTimer?.begin();
    if (needsComposer(app.settings) && view.composer) view.composer.render();
    else view.renderer.render(view.scene, view.camera);
    view.gpuTimer?.end();
    view.drawMeter?.sample(view.renderer.info);
    view.gpuTimer?.poll();
    view.renderMs = performance.now() - start;
    fpsAccum += delta;
    fpsFrames += 1;
    if (fpsAccum > 0.5) {
      view.fps = Math.round(fpsFrames / fpsAccum);
      fpsAccum = 0;
      fpsFrames = 0;
      emit('viewport:stats', {
        fps: view.fps,
        ms: view.renderMs,
        gpu: view.gpuTimer?.report() || null,
        draws: view.drawMeter?.report() || null,
      });
    }
  };
  animate();
}

function updateTween() {
  const tw = view.tween;
  if (!tw) return;
  const t = Math.min(1, (performance.now() - tw.start) / tw.duration);
  const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  view.camera.position.lerpVectors(tw.from, tw.to, e);
  view.controls.target.lerpVectors(tw.targetFrom, tw.targetTo, e);
  if (t >= 1) view.tween = null;
}

export function frameObject(object, offset = new THREE.Vector3(1.2, 0.8, 1.6)) {
  if (!object) return;
  const box = new THREE.Box3().setFromObject(object);
  if (!Number.isFinite(box.min.x)) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.length() * 0.5, 0.25);
  const camera = view.camera;
  const dir = offset.clone().normalize();
  let to;
  if (camera.isOrthographicCamera) {
    // Orthographic framing is a zoom problem: fit the box inside the current
    // frame, then dolly only far enough to clear the geometry.
    const frustumAspect =
      camera.top - camera.bottom > 0
        ? (camera.right - camera.left) / (camera.top - camera.bottom)
        : viewportAspect();
    const span = Math.max(size.y, size.x / Math.max(0.01, frustumAspect), 0.4);
    const orthoSize = Math.max(0.1, camera.userData.orthoSize || camera.top - camera.bottom || 6);
    camera.zoom = THREE.MathUtils.clamp(orthoSize / (span * 1.24), 0.02, 60);
    camera.updateProjectionMatrix();
    to = center.clone().add(dir.multiplyScalar(Math.max(radius * 2, 2)));
  } else {
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const dist = (radius / Math.sin(fov / 2)) * 1.08;
    to = center.clone().add(dir.multiplyScalar(dist));
  }
  view.tween = {
    from: camera.position.clone(),
    to,
    targetFrom: view.controls.target.clone(),
    targetTo: center,
    start: performance.now(),
    duration: 620,
  };
  app.hooks.onCameraMoved?.();
}

export function frameSelection() {
  if (app.selection.length) frameObject(app.selection[0]);
  else frameObject(view.world);
}

export function setCameraPreset(name) {
  if (!name) return;
  const target = app.selection.length
    ? new THREE.Box3().setFromObject(app.selection[0]).getCenter(new THREE.Vector3())
    : new THREE.Vector3(0, 1, 0);
  const size = app.selection.length
    ? new THREE.Box3().setFromObject(app.selection[0]).getSize(new THREE.Vector3()).length()
    : 3;
  const d = Math.max(size * 1.4, 3);
  const presets = {
    perspective: [d * 0.9, d * 0.55, d * 0.95],
    front: [0, d * 0.35, d],
    back: [0, d * 0.35, -d],
    left: [-d, d * 0.35, 0.001],
    right: [d, d * 0.35, 0.001],
    top: [0.001, d, 0.001],
  };
  const p = presets[name] || presets.perspective;
  view.tween = {
    from: view.camera.position.clone(),
    to: new THREE.Vector3(p[0], p[1], p[2]).add(target),
    targetFrom: view.controls.target.clone(),
    targetTo: target,
    start: performance.now(),
    duration: 520,
  };
}

export function setPostFX(enabled) {
  app.settings.bloom = enabled;
  if (view.bloom) view.bloom.enabled = enabled;
  emit('postfx:changed', { enabled });
}

export function setMotionBlur(enabled, damp) {
  const config = motionBlurConfig(enabled, damp);
  app.settings.motionBlur = config.enabled;
  if (view.afterimage) {
    view.afterimage.enabled = config.enabled;
    const damp = view.afterimage.uniforms?.damp;
    if (damp) damp.value = config.damp;
  }
  emit('postfx:changed', { motionBlur: config.enabled });
  return config;
}

export function setBloom({ strength, radius, threshold }) {
  if (!view.bloom) return;
  if (strength != null) view.bloom.strength = strength;
  if (radius != null) view.bloom.radius = radius;
  if (threshold != null) view.bloom.threshold = threshold;
}

/** Depth-of-field controls (W3-39). */
export function setDepthOfField({ enabled, focus, aperture, maxblur } = {}) {
  const next = Boolean(enabled ?? app.settings.dof);
  app.settings.dof = next;
  if (view.dof) {
    view.dof.enabled = next;
    const uniforms = view.dof.uniforms || {};
    if (focus != null && uniforms.focus) uniforms.focus.value = Math.min(100, Math.max(0.1, Number(focus) || 4));
    if (aperture != null && uniforms.aperture) uniforms.aperture.value = Math.min(0.2, Math.max(0.0001, Number(aperture) || 0.015));
    if (maxblur != null && uniforms.maxblur) uniforms.maxblur.value = Math.min(0.05, Math.max(0, Number(maxblur) || 0.01));
  }
  app.settings.dofFocus = view.dof?.uniforms?.focus?.value ?? app.settings.dofFocus;
  app.settings.dofAperture = view.dof?.uniforms?.aperture?.value ?? app.settings.dofAperture;
  app.settings.dofMaxBlur = view.dof?.uniforms?.maxblur?.value ?? app.settings.dofMaxBlur;
  emit('postfx:changed', { dof: next });
  return { enabled: next, focus: app.settings.dofFocus, aperture: app.settings.dofAperture, maxblur: app.settings.dofMaxBlur };
}

/** Lift/gamma/gain, saturation, contrast and temperature grading (W3-43). */
export function setColorGrade(patch = {}) {
  const grade = normalizeGrade({ ...(app.settings.grade || {}), ...patch });
  app.settings.grade = grade;
  app.settings.colorGrade = Boolean(patch.enabled ?? app.settings.colorGrade ?? true);
  if (view.grade) {
    view.grade.enabled = app.settings.colorGrade;
    view.grade.uniforms.uLift.value.fromArray(grade.lift);
    view.grade.uniforms.uGamma.value.fromArray(grade.gamma);
    view.grade.uniforms.uGain.value.fromArray(grade.gain);
    view.grade.uniforms.uSaturation.value = grade.saturation;
    view.grade.uniforms.uContrast.value = grade.contrast;
    view.grade.uniforms.uTemperature.value = grade.temperature;
  }
  emit('postfx:changed', { colorGrade: app.settings.colorGrade });
  return { ...grade, enabled: app.settings.colorGrade };
}

/** Upload a parsed 3D LUT as a tiled 2D texture (W3-44). */
export function applyLUT(lut, { enabled = true } = {}) {
  if (!lut?.ok || !lut.size || !lut.data) return { ok: false, message: lut?.message || 'The LUT is invalid.' };
  const size = lut.size;
  const pixels = new Uint8Array(size * size * size * 4);
  for (let index = 0; index < size ** 3; index += 1) {
    pixels[index * 4] = Math.round(lut.data[index * 3] * 255);
    pixels[index * 4 + 1] = Math.round(lut.data[index * 3 + 1] * 255);
    pixels[index * 4 + 2] = Math.round(lut.data[index * 3 + 2] * 255);
    pixels[index * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size * size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.needsUpdate = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  if (view.grade) {
    view.grade.uniforms.uLut.value?.dispose?.();
    view.grade.uniforms.uLut.value = texture;
    view.grade.uniforms.uLutSize.value = size;
    view.grade.uniforms.uUseLut.value = enabled ? 1 : 0;
    view.grade.enabled = enabled || app.settings.colorGrade;
  }
  app.settings.colorGrade = enabled || app.settings.colorGrade;
  app.settings.lutName = lut.title || 'Imported LUT';
  emit('postfx:changed', { lut: app.settings.lutName });
  return { ok: true, size, title: app.settings.lutName, message: `Applied LUT “${app.settings.lutName}”.` };
}

export function clearLUT() {
  if (view.grade) {
    view.grade.uniforms.uUseLut.value = 0;
    view.grade.uniforms.uLutSize.value = 2;
  }
  delete app.settings.lutName;
  emit('postfx:changed', { lut: null });
  return { ok: true };
}

export function screenshot({ transparent = false, width, height } = {}) {
  const renderer = view.renderer;
  const prevSize = renderer.getSize(new THREE.Vector2());
  const prevRatio = renderer.getPixelRatio();
  if (width && height) {
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    applyCameraProjection(view.camera, width / height);
  }
  const prevClear = renderer.getClearAlpha();
  if (transparent) renderer.setClearAlpha(0);
  // Editor helpers are not part of a render: hide the grid, transform gizmo
  // and selection/light helpers for the capture, then restore what was shown.
  const hidden = [];
  [view.grid, view.transform, view.helpers].forEach((object) => {
    if (object?.visible) {
      hidden.push(object);
      object.visible = false;
    }
  });
  let data;
  try {
    if (!transparent && needsComposer(app.settings) && view.composer) view.composer.render();
    else renderer.render(view.scene, view.camera);
    data = renderer.domElement.toDataURL('image/png');
  } finally {
    hidden.forEach((object) => {
      object.visible = true;
    });
    if (transparent) renderer.setClearAlpha(prevClear);
    if (width && height) {
      renderer.setPixelRatio(prevRatio);
      renderer.setSize(prevSize.x, prevSize.y, false);
      applyCameraProjection(view.camera, prevSize.x / Math.max(1, prevSize.y));
    }
  }
  return data;
}

/** GPU timer state for the diagnostics panel and diagnostics export. */
export function gpuTimerReport() {
  return view.gpuTimer?.report() || {
    supported: false,
    api: null,
    reason: 'The viewport is not ready.',
    lastMs: 0,
    averageMs: 0,
    peakMs: 0,
    samples: 0,
    pending: 0,
    dropped: 0,
  };
}

export function getCameraState() {
  return {
    position: view.camera.position.toArray(),
    target: view.controls.target.toArray(),
  };
}

export function setCameraState(state, instant = false) {
  if (!state) return;
  const pos = new THREE.Vector3().fromArray(state.position || [3, 2, 4]);
  const target = new THREE.Vector3().fromArray(state.target || [0, 1, 0]);
  if (instant) {
    view.camera.position.copy(pos);
    view.controls.target.copy(target);
    return;
  }
  view.tween = {
    from: view.camera.position.clone(),
    to: pos,
    targetFrom: view.controls.target.clone(),
    targetTo: target,
    start: performance.now(),
    duration: 480,
  };
}

export function screenshotSize() {
  const size = view.renderer?.getSize(new THREE.Vector2());
  return size || new THREE.Vector2(800, 600);
}

export function decodeRawGeometry(data) {
  const geometry = new THREE.BufferGeometry();
  const pos = base64ToBytes(data.pos);
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos.buffer), 3));
  if (data.nor) {
    const nor = base64ToBytes(data.nor);
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor.buffer), 3));
  }
  if (data.uv) {
    const uv = base64ToBytes(data.uv);
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv.buffer), 2));
  }
  if (data.col) {
    const col = base64ToBytes(data.col);
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col.buffer), 3));
  }
  if (data.idx) {
    const idx = base64ToBytes(data.idx);
    const Ctor = data.idxType === 'u16' ? Uint16Array : Uint32Array;
    geometry.setIndex(new THREE.BufferAttribute(new Ctor(idx.buffer), 1));
  }
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Kept here so save/restore can rebuild point clouds without importing VFX UI. */
export function resolveById(id) {
  return lookup(id);
}
