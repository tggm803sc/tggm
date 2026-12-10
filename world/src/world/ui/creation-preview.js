import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildStudioCharacter } from '../game/character-2026.js';
import { loadIdentityFigure, resolvePlayerIdentity } from '../game/identity-library.js';

export function createCreationPreview(host, announce) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    announce('3D preview requires WebGL. You can still save your character.');
    return { update() {}, frame() {}, turn() {}, dispose() {} };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-label', '3D avatar preview');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, 0.06);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();
  const turntable = new THREE.Group();
  scene.add(turntable, new THREE.HemisphereLight('#e7f0df', '#88908b', 1.5));
  const key = new THREE.DirectionalLight('#fff1de', 2.1);
  key.position.set(2, 4, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.015;
  const rim = new THREE.DirectionalLight('#b6d9fc', 1.65);
  rim.position.set(-2, 3, -2);
  scene.add(key, rim);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.ShadowMaterial({ opacity: 0.43 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.position.y = -0.005;
  scene.add(floor);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  let close = false;
  let heightMeters = 1.8;
  let drag = null;
  let revision = 0;
  let disposed = false;
  let releaseFigure = () => {};

  function draw() {
    const { clientWidth: width, clientHeight: height } = host;
    if (disposed || !width || !height) return;
    camera.aspect = width / height;
    const target = heightMeters * (close ? 0.85 : 0.49);
    const distance = close ? 1.28 : Math.max(3.7, 2.25 / camera.aspect);
    camera.position.set(0, target + (close ? 0.02 : 0.11), distance);
    camera.lookAt(0, target, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
  }

  const observer = new ResizeObserver(draw);
  observer.observe(host);

  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (event) => {
    if (drag || (event.pointerType === 'mouse' && event.button !== 0)) return;
    drag = { pointer: event.pointerId, x: event.clientX };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag?.pointer !== event.pointerId) return;
    turntable.rotation.y += (event.clientX - drag.x) * 0.012;
    drag.x = event.clientX;
    draw();
  });
  const endDrag = (event) => { if (drag?.pointer === event.pointerId) drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', endDrag);

  function procedural(avatar) {
    const model = buildStudioCharacter(avatar);
    return {
      model,
      dispose() {
        const materials = new Set();
        model.traverse((node) => {
          node.geometry?.dispose();
          if (node.material) materials.add(node.material);
        });
        materials.forEach((material) => material.dispose());
      },
    };
  }

  return {
    async update(avatar) {
      const request = ++revision;
      const identity = resolvePlayerIdentity(avatar);
      announce('Loading 3D avatar…');
      let figure;
      let fellBack = false;
      try {
        figure = identity.kind === 'procedural'
          ? procedural(avatar)
          : await loadIdentityFigure(identity, { avatar });
      } catch {
        if (request !== revision || disposed) return;
        // A failed authored model must never leave a blank stage: show the
        // editable procedural figure of the same look, and say so plainly.
        try {
          figure = procedural(avatar);
          fellBack = true;
        } catch {
          announce('This 3D model could not load. Choose another starting look or continue.');
          return;
        }
      }
      if (request !== revision || disposed) {
        figure.dispose();
        return;
      }
      releaseFigure();
      turntable.clear();
      turntable.add(figure.model);
      figure.mixer?.update(0.1);
      figure.model.traverse((node) => { if (node.isMesh) node.castShadow = true; });
      const measuredHeight = new THREE.Box3().setFromObject(figure.model).getSize(new THREE.Vector3()).y;
      heightMeters = THREE.MathUtils.clamp(measuredHeight || 1.8, 1.35, 2.25);
      releaseFigure = () => figure.dispose();
      if (fellBack) announce('This 3D model could not load — showing your editable look instead.');
      else announce('');
      draw();
    },
    frame(value) {
      close = value;
      draw();
    },
    turn(radians) {
      turntable.rotation.y += radians;
      draw();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      releaseFigure();
      floor.geometry.dispose();
      floor.material.dispose();
      environment.dispose();
      key.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
