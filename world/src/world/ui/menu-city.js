/**
 * TGG World 2027 — live city backdrop for the main menu.
 *
 * A real three.js scene, not a video: an obsidian downtown at night, one avenue
 * of lit windows, gold street lamps and a slow camera drift with pointer
 * parallax. It renders only while its canvas is in the document, so leaving the
 * menu releases the context.
 */
import * as THREE from 'three';
import { advanceRenderCadence, createRenderCadence } from '../game/render-cadence.js';

function windowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#070a11';
  ctx.fillRect(0, 0, 64, 128);
  const warm = ['#f4d391', '#d8a850', '#ffe9bd'];
  const cool = ['#7fa2ff', '#4f6fd8'];
  for (let y = 6; y < 124; y += 8) {
    for (let x = 5; x < 60; x += 9) {
      if (Math.random() < 0.42) continue;
      ctx.fillStyle = Math.random() < 0.72
        ? warm[Math.floor(Math.random() * warm.length)]
        : cool[Math.floor(Math.random() * cool.length)];
      ctx.globalAlpha = 0.45 + Math.random() * 0.55;
      ctx.fillRect(x, y, 3.4, 4.2);
    }
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function glowSprite(color, size = 18) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.32, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(size, size, 1);
  return sprite;
}

export function mountCityBackdrop(host) {
  if (!host) return () => {};
  const canvas = document.createElement('canvas');
  canvas.className = 'tgg-city-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const mobile = window.matchMedia?.('(pointer: coarse)').matches || /Android/i.test(window.navigator.userAgent);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !mobile,
      alpha: true,
      powerPreference: mobile ? 'low-power' : 'high-performance',
    });
  } catch {
    host.classList.add('is-flat');
    return () => {};
  }

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  renderer.setPixelRatio(Math.min(mobile ? 1 : 2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#05070c', 0.0062);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 700);
  camera.position.set(0, 13, 44);

  scene.add(new THREE.HemisphereLight('#26324f', '#02030a', 0.95));
  const moon = new THREE.DirectionalLight('#9db4ff', 1.15);
  moon.position.set(-46, 90, -40);
  scene.add(moon);
  const warmFill = new THREE.PointLight('#d8a850', 60, 140, 2);
  warmFill.position.set(10, 8, 6);
  scene.add(warmFill);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 700),
    new THREE.MeshStandardMaterial({ color: '#04060b', roughness: 0.92, metalness: 0.08 }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const avenue = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 460),
    new THREE.MeshStandardMaterial({ color: '#0a0e16', roughness: 0.58, metalness: 0.32 }),
  );
  avenue.rotation.x = -Math.PI / 2;
  avenue.position.set(0, 0.03, -110);
  scene.add(avenue);

  // Lane dashes: one instanced strip down the avenue, fading into fog.
  const dashGeo = new THREE.PlaneGeometry(0.28, 3.2);
  const dashMat = new THREE.MeshBasicMaterial({ color: '#c9b27a', transparent: true, opacity: 0.5 });
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, 44);
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  for (let i = 0; i < 44; i += 1) {
    matrix.compose(new THREE.Vector3(0, 0.05, 28 - i * 9), quat, new THREE.Vector3(1, 1, 1));
    dashes.setMatrixAt(i, matrix);
  }
  scene.add(dashes);

  // City blocks either side of the avenue, densest near the camera.
  const windows = windowTexture();
  const facade = new THREE.MeshStandardMaterial({
    color: '#0d1119',
    roughness: 0.74,
    metalness: 0.42,
    emissive: '#ffffff',
    emissiveMap: windows,
    emissiveIntensity: 0.85,
  });
  const sideFacade = new THREE.MeshStandardMaterial({ color: '#0a0d15', roughness: 0.9, metalness: 0.2 });
  const blockGeo = new THREE.BoxGeometry(1, 1, 1);
  const count = 150;
  const city = new THREE.InstancedMesh(blockGeo, facade, count);
  const backs = new THREE.InstancedMesh(blockGeo, sideFacade, Math.floor(count * 0.6));
  let backIndex = 0;
  for (let i = 0; i < count; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const depth = Math.floor(i / 2);
    const width = 7 + Math.random() * 13;
    const height = 9 + Math.pow(Math.random(), 1.6) * 62;
    const deep = 7 + Math.random() * 14;
    const x = side * (24 + Math.random() * 46 + (depth % 3) * 8);
    const z = 30 - depth * 8.2 - Math.random() * 3;
    const scale = new THREE.Vector3(width, height, deep);
    matrix.compose(new THREE.Vector3(x, height / 2, z), new THREE.Quaternion(), scale);
    city.setMatrixAt(i, matrix);
    if (backIndex < backs.count && i % 2 === 0 && depth % 2 === 1) {
      const backHeight = height * (0.6 + Math.random() * 0.5);
      matrix.compose(new THREE.Vector3(x + side * (width + 8), backHeight / 2, z - 8), new THREE.Quaternion(), new THREE.Vector3(width * 0.8, backHeight, deep));
      backs.setMatrixAt(backIndex, matrix);
      backIndex += 1;
    }
  }
  backs.count = backIndex;
  city.instanceMatrix.needsUpdate = true;
  backs.instanceMatrix.needsUpdate = true;
  scene.add(backs, city);

  // Downtown crowns: two gold beacons and one electric-blue tower.
  const crownGold = glowSprite('rgba(244, 211, 145, 0.95)', 26);
  crownGold.position.set(-16, 64, -52);
  const crownBlue = glowSprite('rgba(95, 139, 255, 0.8)', 20);
  crownBlue.position.set(26, 52, -96);
  const horizon = glowSprite('rgba(216, 168, 80, 0.3)', 130);
  horizon.position.set(0, 10, -230);
  scene.add(crownGold, crownBlue, horizon);

  const lampPositions = [];
  for (let i = 0; i < 18; i += 1) {
    lampPositions.push(-15, 4.4, 26 - i * 16, 15, 4.4, 18 - i * 16);
  }
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPositions, 3));
  const lamps = new THREE.Points(lampGeo, new THREE.PointsMaterial({
    color: '#f4d391',
    size: 1.5,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  }));
  scene.add(lamps);

  const pointer = { x: 0, y: 0 };
  const onPointer = (event) => {
    pointer.x = (event.clientX / window.innerWidth - 0.5) * 2;
    pointer.y = (event.clientY / window.innerHeight - 0.5) * 2;
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  const resize = () => {
    const width = host.clientWidth || window.innerWidth;
    const height = host.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  const clock = new THREE.Clock();
  const cadence = createRenderCadence();
  let elapsed = 0;
  let raf = 0;
  let disposed = false;
  const street = new THREE.Vector3(0, 13, 44);
  const skyline = new THREE.Vector3(-1, 70, 109);
  const streetFocus = new THREE.Vector3(0, 10, -70);
  const skylineFocus = new THREE.Vector3(12, 24, -170);
  const base = street.clone();
  const focus = streetFocus.clone();
  const frame = () => {
    if (disposed) return;
    if (!canvas.isConnected) {
      dispose();
      return;
    }
    raf = requestAnimationFrame(frame);
    const tick = clock.getDelta();
    elapsed += tick;
    const interval = reduced ? 1 / 10 : mobile ? 1 / 30 : 0;
    if (!advanceRenderCadence(cadence, tick, interval).render) return;
    const motion = reduced ? 0 : elapsed;
    const elevated = host.dataset.view === 'skyline';
    const ease = reduced ? 1 : 1 - Math.exp(-Math.min(.1, tick) * 4);
    base.lerp(elevated ? skyline : street, ease);
    focus.lerp(elevated ? skylineFocus : streetFocus, ease);
    camera.position.set(
      base.x + Math.sin(motion * .07) * 4.4 + (reduced ? 0 : pointer.x * 2.6),
      base.y + Math.sin(motion * .11) * .9 - (reduced ? 0 : pointer.y * .8),
      base.z - Math.sin(motion * .045) * 14,
    );
    camera.lookAt(focus.x, focus.y + Math.sin(motion * .05) * 1.2, focus.z);
    lamps.material.opacity = 0.72 + Math.sin(motion * 1.4) * 0.12;
    renderer.render(scene, camera);
  };

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    observer.disconnect();
    window.removeEventListener('pointermove', onPointer);
    scene.traverse((node) => {
      node.geometry?.dispose?.();
      if (Array.isArray(node.material)) node.material.forEach((entry) => entry.dispose?.());
      else node.material?.dispose?.();
    });
    windows.dispose();
    for (const sprite of [crownGold, crownBlue, horizon]) sprite.material.map.dispose();
    for (const instances of [dashes, city, backs]) instances.dispose();
    renderer.dispose();
    host.classList.add('is-flat');
  }

  raf = requestAnimationFrame(frame);
  return dispose;
}
