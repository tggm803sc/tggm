import * as THREE from 'three';
import { buildChesterDiningChair } from '../../src/world/game/chester-dining-chair.js';
import { box } from '../../src/world/game/meshes.js';
import { editRoom, initialRoom, startRoom, moveRoom, spawn, roomActions } from './chester-quick-state.js';

export function mountChesterQuickRoom(root) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const status = root.querySelector('[role=status]');
  const open = root.querySelector('button');
  const panel = document.createElement('div');
  panel.innerHTML = `
    <div data-room-view style="height: min(46vh, 380px); min-height: 230px; background: #101722; border-radius: 12px; overflow:hidden"></div>
    <div class="form-grid">
      <label>Chair position <input type="range" min="-0.6" max="1" step="0.05" value="0" data-edit="chairX"><output data-value="chairX">0.00 m</output></label>
      <label>Lamp brightness <input type="range" min="0" max="100" step="5" value="25" data-edit="lamp"><output data-value="lamp">25%</output></label>
    </div>
    <div class="actions">
      <button type="button" class="button primary" data-mode>Play</button>
      <button type="button" class="button secondary" data-reset>Reset room</button>
      <button type="button" class="button secondary" data-close-room>Close room</button>
    </div>
    <fieldset hidden data-move><legend>Walk the test room</legend>
      <button type="button" class="button secondary" data-step="ArrowUp">Forward</button>
      <button type="button" class="button secondary" data-step="ArrowLeft">Left</button>
      <button type="button" class="button secondary" data-step="ArrowRight">Right</button>
      <button type="button" class="button secondary" data-step="ArrowDown">Back</button>
    </fieldset>`;
  open.after(panel);
  open.hidden = true;
  const view = panel.querySelector('[data-room-view]');
  view.append(renderer.domElement);
  Object.assign(renderer.domElement.style, { width: '100%', height: '100%', display: 'block' });
  renderer.domElement.setAttribute('aria-label', 'Three-dimensional Chester dining room');
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#101722');
  const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 45);
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  const wood = mat('#76533a');
  const walls = mat('#ceb89a');
  scene.add(box(4, 0.14, 3.6, mat('#715039'), [0, -0.07, 0]));
  scene.add(box(4, 2.65, 0.14, walls, [0, 1.325, -1.87]));
  scene.add(box(0.14, 2.65, 3.6, walls, [-2.07, 1.325, 0]));
  scene.add(box(1.5, 0.07, 1, wood, [0, 0.705, -0.55]));
  for (const x of [-0.62, 0.62]) for (const z of [-0.91, -0.19]) {
    scene.add(box(0.075, 0.67, 0.075, wood, [x, 0.335, z]));
  }
  const chair = buildChesterDiningChair(wood);
  scene.add(chair);
  const lamp = new THREE.PointLight('#ffb86c', 0, 5, 2);
  lamp.position.set(0, 1.84, -0.58);
  scene.add(lamp, new THREE.HemisphereLight('#b4d7ff', '#6c4431', 1.5));
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.21, 24), new THREE.MeshStandardMaterial({
    color: '#efd4a0', emissive: '#eb8c40', roughness: 0.8,
  }));
  lampShade.position.set(0, 1.99, -0.58);
  scene.add(lampShade, box(0.025, 0.63, 0.025, mat('#625448'), [0, 2.41, -0.58]));
  const walker = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.35, 4, 10), mat('#8dd7dc'));
  scene.add(walker);

  let draft = initialRoom;
  let run = null;
  const mode = panel.querySelector('[data-mode]');
  const inputs = [...panel.querySelectorAll('[data-edit]')];
  const movePad = panel.querySelector('[data-move]');
  const reset = panel.querySelector('[data-reset]');

  function paint() {
    const current = run?.scene ?? draft;
    chair.position.set(current.chairX, 0, 0.45);
    lamp.intensity = current.lamp * 0.22;
    lampShade.material.emissiveIntensity = current.lamp / 50;
    walker.visible = Boolean(run);
    const p = run?.walker ?? spawn;
    walker.position.set(p.x, 0.305, p.z);
    camera.position.set(run ? 3.6 : 3.9, run ? 2.8 : 3.4, 4.7);
    camera.lookAt(run ? (p.x * 0.45) : 0, 0.65, run ? (p.z * 0.2) : -0.15);
    renderer.render(scene, camera);
  }
  function resize() {
    if (!view.clientWidth || !view.clientHeight) return;
    camera.aspect = view.clientWidth / view.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(view.clientWidth, view.clientHeight, false);
    paint();
  }
  function redrawControls() {
    for (const input of inputs) {
      const field = input.dataset.edit;
      input.value = String(draft[field]);
      input.disabled = Boolean(run);
      panel.querySelector(`[data-value="${field}"]`).textContent = field === 'chairX' ? `${draft[field].toFixed(2)} m` : `${draft[field]}%`;
    }
    mode.textContent = run ? 'Stop and edit' : 'Play';
    reset.disabled = Boolean(run);
    movePad.hidden = !run;
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(view);
  function step(direction) {
    if (!run) return;
    run = moveRoom(run, direction);
    paint();
  }
  for (const input of inputs) input.addEventListener('input', () => {
    draft = editRoom(draft, input.dataset.edit, input.valueAsNumber);
    redrawControls();
    paint();
  });
  mode.addEventListener('click', () => {
    run = run ? null : startRoom(draft);
    redrawControls();
    paint();
    status.textContent = run
      ? `Playing the edited room. Chair ${run.scene.chairX.toFixed(2)} m. Lamp ${run.scene.lamp}%. Use the arrow keys or walk buttons.`
      : 'Back in Edit. Your room changes are still here.';
  });
  reset.addEventListener('click', () => {
    draft = initialRoom;
    redrawControls();
    paint();
    status.textContent = 'Room restored to its starting layout.';
  });
  panel.addEventListener('keydown', (event) => {
    if (!run || !Object.hasOwn(roomActions, event.key)) return;
    event.preventDefault();
    step(event.key);
  });
  for (const button of panel.querySelectorAll('[data-step]')) {
    button.addEventListener('click', () => step(button.dataset.step));
  }
  panel.querySelector('[data-close-room]').addEventListener('click', () => {
    resizeObserver.disconnect();
    const geometries = new Set(), materials = new Set();
    scene.traverse((node) => {
      if (node.geometry) geometries.add(node.geometry);
      if (node.material) materials.add(node.material);
    });
    geometries.forEach(g => g.dispose());
    materials.forEach(m => m.dispose());
    renderer.dispose();
    panel.remove();
    open.hidden = false;
    open.disabled = false;
    open.focus();
    status.textContent = 'Test room closed. Nothing was saved.';
  });
  resize();
  mode.focus();
  status.textContent = 'Edit mode. Try moving the chair and brightening the lamp.';
}
