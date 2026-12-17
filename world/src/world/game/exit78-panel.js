import * as THREE from 'three';
import { EXIT78_TRIAL, exit78Receipt } from '../exit78-race.js';
import { speedKmh } from '../driving.js';
import { buildVehicle } from './vehicle-factory.js';
import { startTrial, driveTrial } from './exit78-drive.js';
import './exit78-panel.css';

const bindings = {
  arrowup: 'accelerate', w: 'accelerate', arrowdown: 'brake', s: 'brake',
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', h: 'flash', n: 'boost',
};

export function openExit78Trial({ onClose } = {}) {
  if (document.querySelector('.w-exit78')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'w-exit78';
  dialog.setAttribute('aria-labelledby', 'w-exit78-name');
  dialog.innerHTML = `
    <header><div><small>TGG MOTOR CLUB · CLOSED COURSE</small><h2 id="w-exit78-name">I-77 / Exit 78</h2></div>
      <button type="button" data-exit autofocus>Back to Garage</button></header>
    <div data-stage></div>
    <div class="w-exit78-readout"><strong data-phase role="status"></strong><span data-stats></span></div>
    <div class="w-exit78-options"><label>Loaner setup <select data-setup><option value="stock">Stock</option><option value="sport">Sport ECU + neon kit</option></select></label>
      <label><input type="checkbox" data-nos> Enable nitrous</label><button type="button" data-retry>Reset trial</button></div>
    <div class="w-exit78-controls"><button type="button" data-input="left" aria-label="Steer left">◀</button>
      <button type="button" data-input="right" aria-label="Steer right">▶</button><button type="button" data-input="brake">Brake</button>
      <button type="button" data-input="accelerate">Gas</button><button type="button" data-input="flash">Flash lights</button>
      <button type="button" data-input="boost">Nitrous</button></div>
    <small>Keyboard: arrows or WASD, H to start, N for nitrous. Same loaner and starting line for every run. No cash, fuel or career vehicle at stake.</small>`;
  const $ = (selector) => dialog.querySelector(selector);
  const stage = $('[data-stage]');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x121a35);
  scene.fog = new THREE.Fog(0x121a35, 36, 104);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 130);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(1.4, window.devicePixelRatio || 1));
  stage.append(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xaacbff, 0x363141, 2.7));
  const sun = new THREE.DirectionalLight(0xffdaa6, 2.2);
  sun.position.set(13, 21, 10);
  scene.add(sun);
  const roadX = EXIT78_TRIAL.laneX;
  const box = (w, h, d, x, y, z, color, emissive = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, emissive }));
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };
  box(140, 0.3, 180, roadX, -0.38, 150, 0x243047);
  box(15, 0.16, 130, roadX, -0.09, 151, 0x242833);
  for (const side of [-1, 1]) {
    box(0.22, 0.68, 122, roadX + side * 7.7, 0.31, 151, 0x5a6d8a);
    box(0.11, 0.02, 122, roadX + side * 6.45, 0.01, 151, 0xeae0c3);
    for (let i = 100; i <= 200; i += 20) {
      box(0.2, 5.8, 0.2, roadX + side * 8.2, 2.9, i, 0x506885);
      box(1.2, 0.13, 0.38, roadX + side * 7.8, 5.8, i, 0xf7b449, 0xd48b22);
    }
  }
  for (let i = 100; i < 209; i += 7) box(0.12, 0.018, 2.9, roadX, 0.012, i, 0xa49d8b);
  const gates = EXIT78_TRIAL.gates.map((z) => {
    const rails = [-1, 1].map((s) => box(0.22, 3.3, 0.28, roadX + s * EXIT78_TRIAL.halfWidth, 1.65, z, 0x469df5, 0x2266bd));
    rails.push(box(EXIT78_TRIAL.halfWidth * 2, 0.25, 0.36, roadX, 3.3, z, 0x469df5, 0x2266bd));
    return rails;
  });
  const loaner = buildVehicle('performance-sedan', { paint: '#467af5' });
  scene.add(loaner);
  const kit = new THREE.Group();
  const kitMaterial = new THREE.MeshStandardMaterial({ color: 0x171b28, metalness: 0.5, roughness: 0.33 });
  const neonMaterial = new THREE.MeshStandardMaterial({ color: 0x80eafa, emissive: 0x1ccbef, emissiveIntensity: 2.3 });
  const trim = (w, h, d, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    kit.add(mesh);
  };
  for (const side of [-1, 1]) {
    trim(0.23, 0.11, 2.08, side * 0.99, 0.32, 0, kitMaterial);
    trim(0.07, 0.04, 1.8, side * 1.07, 0.27, 0, neonMaterial);
  }
  trim(1.96, 0.12, 0.25, 0, 0.34, -1.88, kitMaterial);
  trim(1.62, 0.045, 0.045, 0, 0.26, -1.96, neonMaterial);
  loaner.add(kit);
  const beams = new THREE.SpotLight(0xe0f1ff, 0, 28, 0.48, 0.45);
  beams.position.set(0, 0.64, 1.3);
  beams.target.position.set(0, 0, 17);
  loaner.add(beams, beams.target);

  const scope = new AbortController();
  const listen = (target, name, callback, options = {}) => target.addEventListener(name, callback, { ...options, signal: scope.signal });
  const keys = new Set(), pointers = new Map();
  const setup = $('[data-setup]'), opt = $('[data-nos]'), phase = $('[data-phase]'), stats = $('[data-stats]');
  let attempt, frame = 0, previous = 0, accumulator = 0, flashAt = -Infinity, pendingFlash = false, closed = false;
  const clear = () => { keys.clear(); pointers.clear(); previous = 0; accumulator = 0; };
  const reset = () => {
    clear();
    attempt = startTrial({ tuned: setup.value === 'sport', nitrous: opt.checked });
    flashAt = -Infinity;
    pendingFlash = false;
    kit.visible = attempt.tuned;
  };
  const observe = new ResizeObserver(() => {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  });
  function cleanup() {
    if (closed) return;
    closed = true;
    scope.abort();
    observe.disconnect();
    cancelAnimationFrame(frame);
    const assets = new Set();
    scene.traverse((entry) => {
      if (entry.geometry) assets.add(entry.geometry);
      for (const mat of [].concat(entry.material || [])) {
        for (const field of Object.values(mat)) if (field?.isTexture) assets.add(field);
        assets.add(mat);
      }
      if (entry.isLight) entry.dispose?.();
    });
    for (const asset of assets) asset.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    dialog.remove();
    onClose?.();
  }
  for (const b of dialog.querySelectorAll('[data-input]')) {
    listen(b, 'pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      if (b.dataset.input === 'flash') pendingFlash = true;
      b.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, b.dataset.input);
    });
    for (const name of ['pointerup','pointercancel','lostpointercapture']) listen(b, name, (e) => pointers.delete(e.pointerId));
  }
  listen(window, 'blur', clear);
  listen(document, 'visibilitychange', clear);
  listen(renderer.domElement, 'webglcontextlost', (e) => { e.preventDefault(); dialog.close(); });
  listen(window, 'keydown', (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.target?.matches('input,select')) return;
    const key = event.key.toLowerCase();
    if (!bindings[key] && key !== 'escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (key === 'escape') dialog.close(); else keys.add(key);
    if (key === 'h') pendingFlash = true;
  }, { capture: true });
  listen(window, 'keyup', (e) => { keys.delete(e.key.toLowerCase()); }, { capture: true });
  listen($('[data-exit]'), 'click', () => dialog.close());
  listen($('[data-input=flash]'), 'click', () => { pendingFlash = true; });
  listen($('[data-retry]'), 'click', reset);
  listen(setup, 'change', reset);
  listen(opt, 'change', reset);
  listen(dialog, 'close', cleanup);
  const timestep = 1/60;
  function render(now) {
    if (closed) return;
    const held = new Set([...keys].map((key) => bindings[key]).concat([...pointers.values()]));
    const inputs = Object.fromEntries([...held].map((name) => [name, true]));
    if (previous && !document.hidden) accumulator += Math.min(0.1, (now - previous) / 1000);
    previous = now;
    while (accumulator >= timestep) {
      const old = attempt.race.phase;
      attempt = driveTrial(attempt, { ...inputs, flash: inputs.flash || pendingFlash }, timestep);
      pendingFlash = false;
      if (old === 'armed' && attempt.race.phase === 'running') flashAt = now;
      accumulator -= timestep;
    }
    const { car, race } = attempt;
    loaner.position.set(car.x, 0, car.z);
    loaner.rotation.y = car.heading;
    beams.intensity = now - flashAt < 240 ? 180 : 13;
    camera.position.set(car.x, 3.9, car.z + 7.2);
    camera.lookAt(car.x, 1.15, car.z - 8);
    for (let i = 0; i < gates.length; i++) for (const rail of gates[i])
      rail.material.emissive.setHex(i < race.gate ? 0x157950 : i === race.gate ? 0x2f7fff : 0x10274c);
    renderer.render(scene, camera);
    const receipt = exit78Receipt(race);
    const line = receipt ? `Finished · ${(receipt.milliseconds / 1000).toFixed(2)} s`
      : ({ armed: 'Flash headlights to start', running: 'Run all three checkpoints', aborted: 'Off course · Reset to retry', 'timed-out': 'Time expired · Reset to retry' })[race.phase];
    if (phase.textContent !== line) phase.textContent = line;
    stats.textContent = `${race.gate}/3 gates · ${speedKmh(car)} km/h · ${race.seconds.toFixed(1)} s · NOS ${attempt.nitrous ? race.remaining.toFixed(1)+' s' : 'off'}`;
    setup.disabled = opt.disabled = race.phase === 'running';
    $('[data-input="boost"]').disabled = !attempt.nitrous || race.remaining < timestep;
    frame = requestAnimationFrame(render);
  }
  try {
    document.body.append(dialog);
    dialog.showModal();
    reset();
    observe.observe(stage);
    frame = requestAnimationFrame(render);
  } catch (error) {
    cleanup();
    throw error;
  }
}
