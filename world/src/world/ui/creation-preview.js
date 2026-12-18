import { createAvatarOrbit } from './avatar-viewport.js';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SCENE_PMREM_SIGMA } from '../../core/environment-lighting.js';
import { buildStudioCharacter } from '../game/character-2026.js';
import { animateAvatar } from '../game/meshes.js';
import { loadPlayableFigure } from '../game/identity-library.js';
import { applyCreationLighting, CREATION_LIGHTING_OPTIONS, paintCreationLightingBackdrop } from './creation-lighting.js';

export function createCreationPreview(host, announce) {
  const defaultLight = CREATION_LIGHTING_OPTIONS[0].id;
  paintCreationLightingBackdrop(host, defaultLight);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    announce('3D preview requires WebGL. You can still save your character.');
    let active = true;
    return {
      update() {}, frame() {}, turn() {}, orbit() {}, zoom() {},
      setLighting: (id) => active && paintCreationLightingBackdrop(host, id),
      dispose() { active = false; },
    };
  }

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-label', '3D avatar preview');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, SCENE_PMREM_SIGMA);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();
  const turntable = new THREE.Group();
  const fill = new THREE.HemisphereLight();
  const key = new THREE.DirectionalLight();
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.015;
  const rim = new THREE.DirectionalLight();
  scene.add(turntable, fill, key, rim);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.ShadowMaterial(),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.position.y = -0.005;
  scene.add(floor);
  const lightRig = { renderer, fill, key, rim, floor: floor.material };
  applyCreationLighting(lightRig, defaultLight);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  const orbit = createAvatarOrbit();
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let idle = null, idleFrame = 0, previousFrame = 0;
  let heightMeters = 1.8;
  let drag = null;
  let revision = 0;
  let disposed = false;
  let releaseFigure = () => {};
  let renderedWidth = 0;
  let renderedHeight = 0;
  let lighting = defaultLight;

  function draw() {
    const { clientWidth: width, clientHeight: height } = host;
    if (disposed || !width || !height) return;
    camera.aspect = width / height;
    const view = orbit.view(heightMeters,camera.aspect,camera.fov);
    const horizontal = view.distance * Math.cos(view.pitch);
    camera.position.set(horizontal * Math.sin(view.yaw),view.target + view.distance * Math.sin(view.pitch),horizontal * Math.cos(view.yaw));
    camera.lookAt(0,view.target,0);
    camera.updateProjectionMatrix();
    if (width !== renderedWidth || height !== renderedHeight) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1_600_000 / (width * height))));
      renderer.setSize(width, height, false);
      renderedWidth = width;
      renderedHeight = height;
    }
    renderer.render(scene, camera);
    canvas.dataset.frame = view.id;
    canvas.dataset.orbit = view.yaw.toFixed(4);
    canvas.dataset.zoom = view.zoom.toFixed(4);
  }

  const observer = new ResizeObserver(draw);
  observer.observe(host);

  function animate(now) {
    if (disposed) return;
    idleFrame = requestAnimationFrame(animate);
    if (!idle || still?.matches || document.hidden || !host.clientWidth || !host.clientHeight) {
      previousFrame = 0; return;
    }
    if (!previousFrame) { previousFrame = now; return; }
    if (now - previousFrame < 50) return;
    idle.update(Math.min(.10,(now - previousFrame) / 1000) * .72);
    previousFrame = now;
    draw();
  }
  idleFrame = requestAnimationFrame(animate);

  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (event) => {
    if (drag || (event.pointerType === 'mouse' && event.button !== 0)) return;
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag?.pointer !== event.pointerId) return;
    orbit.move((event.clientX - drag.x) * .012,(drag.y - event.clientY) * .008);
    drag.x = event.clientX; drag.y = event.clientY;
    draw();
  });
  canvas.addEventListener('wheel',event => {
    if (!event.cancelable) return;
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
    if (orbit.move(0,0,THREE.MathUtils.clamp(event.deltaY * scale * .0015,-.23,.23))) draw();
  },{passive:false});
  const endDrag = (event) => { if (drag?.pointer === event.pointerId) drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', endDrag);

  return {
    async update(avatar, { sculptedFace = false } = {}) {
      const request = ++revision;
      announce('Loading 3D avatar…');
      let figure;
      try {
        const mobile = !!window.matchMedia?.('(pointer: coarse)').matches;
        if (sculptedFace) {
          const model = buildStudioCharacter(avatar,{ detail:mobile ? 'mobile' : 'hero' });
          let time=0;
          figure = { model,mixer:{update(delta){time+=delta;animateAvatar(model,{speed:0,time});}}, dispose() {
            const geometries = new Set(), materials = new Set();
            model.traverse(node => {
              if (node.geometry) geometries.add(node.geometry);
              if (node.material) [node.material].flat().forEach(material => materials.add(material));
            });
            geometries.forEach(geometry => geometry.dispose());
            materials.forEach(material => material.dispose());
          } };
        } else figure = await loadPlayableFigure({ avatar, mobile });
      } catch {
        if (request === revision && !disposed) {
          announce('The approved 3D model could not load. You can still finish your profile.');
        }
        return;
      }
      if (request !== revision || disposed) {
        figure.dispose();
        return;
      }
      releaseFigure();
      turntable.clear();
      // The authored player's body scale lives on the LOD parent. Detaching
      // its mesh would silently discard Height and Build in the preview.
      turntable.add(figure.lod || figure.model);
      idle = figure.mixer;
      idle?.update(0.1);
      figure.model.traverse((node) => { if (node.isMesh) node.castShadow = true; });
      turntable.updateMatrixWorld(true);
      const measuredHeight = new THREE.Box3().setFromObject(figure.model).getSize(new THREE.Vector3()).y;
      heightMeters = THREE.MathUtils.clamp(measuredHeight || 1.8, 1.35, 2.25);
      host.dataset.avatarHeight = (measuredHeight || 0).toFixed(3);
      releaseFigure = () => figure.dispose();
      announce(sculptedFace ? 'Sculpted face preview · the licensed gameplay body is unchanged.' : '');
      host.dataset.facePreview = sculptedFace ? 'sculpted' : 'playable';
      draw();
    },
    frame(value) { if (orbit.frame(value)) draw(); },
    turn(radians) { if (orbit.move(radians)) draw(); },
    orbit(dx,dy) { if (orbit.move(dx,dy)) draw(); },
    zoom(delta) { if (orbit.move(0,0,delta)) draw(); },
    setLighting(id) {
      if (disposed) return false;
      if (id === lighting) return true;
      if (!applyCreationLighting(lightRig, id)) return false;
      lighting = id;
      paintCreationLightingBackdrop(host, id);
      draw();
      return true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(idleFrame);
      releaseFigure();
      floor.geometry.dispose();
      floor.material.dispose();
      environment.dispose();
      key.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
