/**
 * Real Three.js preview viewport shared by 3D Forge and Gameplay Forge.
 *
 * It owns its own renderer and animation loop, keeps a loaded asset's clips on
 * an AnimationMixer, and can render route markers and a test actor. It is not a
 * static decorative canvas.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const GRID = 0x26313b;
const FLOOR = 0x0d1218;

export class ForgeViewport {
  constructor(container, { onTick = null } = {}) {
    this.container = container;
    this.onTick = onTick;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0d12);
    this.scene.fog = new THREE.FogExp2(0x0a0d12, 0.028);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.05, 120);
    this.camera.position.set(3.4, 2.6, 4.2);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = false;
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.target.set(0, 0.8, 0);
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 14;
    this.controls.maxPolarAngle = Math.PI * 0.49;

    this.hemisphere = new THREE.HemisphereLight(0x91c9ff, 0x1a1209, 1.6);
    this.scene.add(this.hemisphere);
    this.key = new THREE.DirectionalLight(0xffd6a0, 2.7);
    this.key.position.set(4, 7, 5);
    this.scene.add(this.key);
    this.rim = new THREE.DirectionalLight(0x62d7ff, 1.1);
    this.rim.position.set(-5, 3, -4);
    this.scene.add(this.rim);
    this.fill = new THREE.PointLight(0xe8b45a, 9, 9, 2);
    this.fill.position.set(-2, 1.4, 2);
    this.scene.add(this.fill);

    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: FLOOR, roughness: 0.9, metalness: 0.08 }),
    );
    this.floor.name = 'forge-floor';
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = false;
    this.scene.add(this.floor);
    this.grid = new THREE.GridHelper(24, 48, GRID, 0x161d24);
    this.grid.position.y = 0.002;
    this.scene.add(this.grid);

    this.assetRoot = null;
    this.mixer = null;
    this.clips = [];
    this.action = null;
    this.markers = new THREE.Group();
    this.markers.name = 'gameplay-markers';
    this.scene.add(this.markers);
    this.player = null;
    this.route = null;
    this.clock = new THREE.Clock();
    this.running = true;
    this.raf = 0;

    this.resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => this.resize())
      : null;
    this.resizeObserver?.observe(this.container);
    window.addEventListener('resize', this.resize);
    this.resize();
    this.animate();
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  setAsset(root, clips = [], { fit = true, showFloor = true } = {}) {
    if (this.assetRoot) {
      this.scene.remove(this.assetRoot);
      this.assetRoot.traverse((node) => {
        if (node.geometry) node.geometry.dispose?.();
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) {
          material?.dispose?.();
        }
      });
    }
    this.assetRoot = root || null;
    this.clips = Array.isArray(clips) ? clips : [];
    this.floor.visible = showFloor;
    this.grid.visible = showFloor;
    if (this.assetRoot) {
      this.scene.add(this.assetRoot);
      this.mixer = new THREE.AnimationMixer(this.assetRoot);
      if (this.clips.length) {
        const preferred = this.clips.find((clip) => /walk/i.test(clip.name))
          || this.clips.find((clip) => /idle/i.test(clip.name))
          || this.clips[0];
        this.playClip(preferred.name);
      }
      if (fit) this.frame(this.assetRoot);
    } else {
      this.mixer = null;
      this.action = null;
    }
  }

  frame(root = this.assetRoot) {
    if (!root) return;
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) return;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const radius = Math.max(size.x, size.y, size.z) * 1.35 + 0.4;
    this.controls.target.set(center.x, Math.max(0.5, center.y), center.z);
    this.camera.position.set(center.x + radius * 0.9, center.y + radius * 0.55, center.z + radius * 1.25);
    this.camera.near = Math.max(0.02, radius / 80);
    this.camera.far = Math.max(40, radius * 30);
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  playClip(name = '', { timeScale = 1 } = {}) {
    if (!this.mixer) return null;
    const clip = this.clips.find((item) => item.name === name)
      || this.clips.find((item) => new RegExp(String(name), 'i').test(item.name))
      || this.clips[0];
    if (!clip) return null;
    const next = this.mixer.clipAction(clip);
    if (this.action && this.action !== next) this.action.stop();
    next.reset();
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.setEffectiveTimeScale(timeScale);
    next.play();
    this.action = next;
    return clip;
  }

  stopClip() {
    if (this.action) this.action.stop();
    this.action = null;
  }

  setMarkers(points = [], { route = true } = {}) {
    this.clearMarkers();
    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0x6fe7c2, transparent: true, opacity: 0.86 });
    const routeMaterial = new THREE.LineBasicMaterial({ color: 0x3c8f81, transparent: true, opacity: 0.65 });
    const routePoints = [];
    points.forEach((point, index) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.018, 8, 32), ringMaterial);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(point.x, 0.012, point.z);
      this.markers.add(ring);
      const marker = new THREE.Mesh(
        new THREE.ConeGeometry(0.07, 0.22, 3),
        new THREE.MeshBasicMaterial({ color: index === 0 ? 0xe8b45a : 0x6fe7c2 }),
      );
      marker.position.set(point.x, 0.15, point.z);
      this.markers.add(marker);
      routePoints.push(new THREE.Vector3(point.x, 0.01, point.z));
    });
    if (route && routePoints.length > 1) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(routePoints), routeMaterial);
      this.markers.add(line);
    }
  }

  clearMarkers() {
    for (const child of [...this.markers.children]) {
      this.markers.remove(child);
      child.geometry?.dispose?.();
      if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose?.());
      else child.material?.dispose?.();
    }
  }

  setPlayer(position = null) {
    if (!position) {
      if (this.player) {
        this.scene.remove(this.player);
        this.player = null;
      }
      return null;
    }
    if (!this.player) {
      this.player = new THREE.Group();
      this.player.name = 'playtest-player';
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.18, 0.45, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0xe8b45a, roughness: 0.4, metalness: 0.2 }),
      );
      body.position.y = 0.45;
      this.player.add(body);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.012, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xe8b45a }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.02;
      this.player.add(ring);
      this.scene.add(this.player);
    }
    this.player.position.set(position.x || 0, 0, position.z || 0);
    return this.player;
  }

  captureThumbnail() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/jpeg', 0.76);
  }

  animate = () => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.animate);
    const delta = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    this.mixer?.update(delta);
    this.onTick?.(delta, elapsed);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.resize);
    this.controls.dispose();
    this.setAsset(null);
    this.setPlayer(null);
    this.clearMarkers();
    this.scene.traverse((node) => {
      if (node.geometry) node.geometry.dispose?.();
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) material?.dispose?.();
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.container.innerHTML = '';
  }
}
