import * as THREE from 'three';
import { buildStudioCharacter } from '../game/character-2026.js';
import { loadIdentityFigure, resolvePlayerIdentity } from '../game/identity-library.js';

export function createCreationPreview(host, announce) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    announce('3D preview requires WebGL. You can still save your character.');
    return { update() {}, turn() {}, dispose() {} };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.setAttribute('aria-label', '3D avatar preview');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#111921');
  const turntable = new THREE.Group();
  scene.add(turntable, new THREE.HemisphereLight('#fff3e5', '#546a80', 1.85));
  const key = new THREE.DirectionalLight('#fff0db', 2.5);
  key.position.set(2, 4, 3);
  const rim = new THREE.DirectionalLight('#b6d9fc', 1.65);
  rim.position.set(-2, 3, -2);
  scene.add(key, rim);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 48),
    new THREE.MeshStandardMaterial({ color: '#263740', roughness: 0.92 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.005;
  scene.add(floor);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  camera.position.set(0, 1.08, 3.9);
  camera.lookAt(0, 0.91, 0);
  let revision = 0;
  let disposed = false;
  let releaseFigure = () => {};

  function draw() {
    const { clientWidth: width, clientHeight: height } = host;
    if (disposed || !width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
  }

  const observer = new ResizeObserver(draw);
  observer.observe(host);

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
      try {
        figure = identity.kind === 'procedural'
          ? procedural(avatar)
          : await loadIdentityFigure(identity, { avatar });
      } catch {
        if (request === revision && !disposed) announce('This 3D model could not load. Choose another starting look or continue.');
        return;
      }
      if (request !== revision || disposed) {
        figure.dispose();
        return;
      }
      releaseFigure();
      turntable.clear();
      turntable.add(figure.model);
      figure.mixer?.update(0.1);
      releaseFigure = () => figure.dispose();
      announce('');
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
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
