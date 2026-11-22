/**
 * TGG World renderer and frame loop.
 *
 * PC and mobile are separate profiles rather than one setting with a lower
 * number: shadows, pixel ratio, draw distance and prop density differ.
 */
import * as THREE from 'three';

export const PERFORMANCE_PROFILES = {
  pc: {
    id: 'pc',
    label: 'PC · Cinematic',
    pixelRatio: 2,
    shadows: true,
    shadowMapSize: 2048,
    drawDistance: 220,
    antialias: true,
    propDensity: 1,
    dynamicLights: 8,
    frameRate: 60,
    toneMappingExposure: 1.1,
  },
  mobile: {
    id: 'mobile',
    label: 'Mobile · Performance',
    pixelRatio: 1,
    shadows: false,
    shadowMapSize: 1024,
    drawDistance: 95,
    antialias: false,
    propDensity: 0.5,
    dynamicLights: 0,
    frameRate: 30,
    toneMappingExposure: 1.15,
  },
};

/**
 * Time-of-day presets. Night is the authored default; day and dusk are real
 * lighting states, not a CSS filter, so shadows and fog move with the sun.
 */
export const TIME_OF_DAY = {
  night: {
    label: 'Night',
    sky: '#0e1622',
    fog: '#141c27',
    hemiSky: '#9db4d4',
    hemiGround: '#2c241e',
    hemiIntensity: 1.7,
    ambient: '#5d6d84',
    ambientIntensity: 0.6,
    moon: '#c9d6ff',
    moonIntensity: 1.9,
    moonPosition: [-40, 60, 30],
    exposure: 1.25,
    fogScale: 1,
  },
  dusk: {
    label: 'Dusk',
    sky: '#2a2436',
    fog: '#3a3242',
    hemiSky: '#c79a86',
    hemiGround: '#3a2b2a',
    hemiIntensity: 1.55,
    ambient: '#6b5566',
    ambientIntensity: 0.4,
    moon: '#ffb589',
    moonIntensity: 2.2,
    moonPosition: [-80, 26, 12],
    exposure: 1.05,
    fogScale: 1.1,
  },
  day: {
    label: 'Day',
    sky: '#8fb4d6',
    fog: '#a8bfd4',
    hemiSky: '#d6e6f7',
    hemiGround: '#8a7c66',
    hemiIntensity: 3.1,
    ambient: '#b9cde0',
    ambientIntensity: 0.95,
    moon: '#fff6e2',
    moonIntensity: 4.2,
    moonPosition: [-60, 110, 40],
    exposure: 1.05,
    fogScale: 1.4,
  },
};

export function detectProfile() {
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const small = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 720;
  return coarse || small ? 'mobile' : 'pc';
}

export function createEngine({ container, profile = 'auto', onFrame, timeOfDay = 'night' }) {
  const profileId = profile === 'auto' ? detectProfile() : profile;
  const settings = PERFORMANCE_PROFILES[profileId] || PERFORMANCE_PROFILES.pc;
  let activeTimeOfDay = TIME_OF_DAY[timeOfDay] ? timeOfDay : 'night';

  const renderer = new THREE.WebGLRenderer({
    antialias: settings.antialias,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio));
  renderer.setSize(container.clientWidth, container.clientHeight);
  // Three r155+ uses physical light units; these intensities are candela.
  const hemi = new THREE.HemisphereLight('#8ea4c6', '#241d18', 1.15);
  const ambient = new THREE.AmbientLight('#4b5a70', 0.3);
  const moon = new THREE.DirectionalLight('#c3d2ff', 1.35);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = settings.toneMappingExposure;
  renderer.shadowMap.enabled = settings.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-label', 'TGG World play area');
  renderer.domElement.tabIndex = 0;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0a0f18');
  scene.fog = new THREE.Fog('#0d131c', settings.drawDistance * 0.55, settings.drawDistance);

  const camera = new THREE.PerspectiveCamera(58, container.clientWidth / Math.max(container.clientHeight, 1), 0.1, settings.drawDistance + 80);
  camera.position.set(0, 3.2, 8);

  scene.add(hemi, ambient);
  moon.position.set(-40, 60, 30);
  if (settings.shadows) {
    moon.castShadow = true;
    moon.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
    moon.shadow.camera.left = -70;
    moon.shadow.camera.right = 70;
    moon.shadow.camera.top = 70;
    moon.shadow.camera.bottom = -70;
    moon.shadow.camera.far = 180;
    moon.shadow.bias = -0.0007;
  }
  scene.add(moon);

  let elapsed = 0;
  let activeProfile = profileId;
  let running = true;
  let frame = null;
  const clock = new THREE.Clock();

  function resize() {
    const width = container.clientWidth;
    const height = Math.max(container.clientHeight, 1);
    const aspect = width / height;
    camera.aspect = aspect;
    // Portrait phones would otherwise get a ~30° horizontal view and read as a
    // tunnel. Hold a usable horizontal field of view by widening vertically.
    if (aspect < 1) {
      const targetHorizontal = (78 * Math.PI) / 180;
      const vertical = (2 * Math.atan(Math.tan(targetHorizontal / 2) / aspect) * 180) / Math.PI;
      camera.fov = Math.min(92, Math.max(58, vertical));
    } else {
      camera.fov = 58;
    }
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio));
    renderer.setSize(width, height);
  }
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(container);
  window.addEventListener('orientationchange', resize);
  resize();

  function applyTimeOfDay(mode) {
    const id = TIME_OF_DAY[mode] ? mode : 'night';
    const preset = TIME_OF_DAY[id];
    activeTimeOfDay = id;
    const lift = settings.id === 'mobile' ? 1.55 : 1;
    hemi.color.set(preset.hemiSky);
    hemi.groundColor.set(preset.hemiGround);
    hemi.intensity = preset.hemiIntensity * lift;
    ambient.color.set(preset.ambient);
    ambient.intensity = preset.ambientIntensity * lift;
    moon.color.set(preset.moon);
    moon.intensity = preset.moonIntensity;
    moon.position.set(...preset.moonPosition);
    scene.background.set(preset.sky);
    scene.fog.color.set(preset.fog);
    const far = settings.drawDistance * preset.fogScale;
    scene.fog.far = far;
    scene.fog.near = far * 0.42;
    renderer.toneMappingExposure = preset.exposure;
    return { id, ...preset };
  }

  function applyProfile(nextProfile) {
    const nextId = nextProfile === 'auto' ? detectProfile() : nextProfile;
    const next = PERFORMANCE_PROFILES[nextId] || PERFORMANCE_PROFILES.pc;
    Object.assign(settings, next);
    activeProfile = nextId;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio));
    renderer.shadowMap.enabled = settings.shadows;
    renderer.shadowMap.needsUpdate = true;
    applyTimeOfDay(activeTimeOfDay);
    scene.fog.far = settings.drawDistance * (TIME_OF_DAY[activeTimeOfDay]?.fogScale || 1);
    camera.far = settings.drawDistance + 80;
    camera.updateProjectionMatrix();
    moon.castShadow = settings.shadows;
    resize();
    return { id: nextId, settings };
  }

  let frameAccumulator = 0;
  const frameInterval = settings.frameRate >= 60 ? 0 : 1 / settings.frameRate;
  const stats = { fps: 0, frameMs: 0, drawCalls: 0, triangles: 0 };
  let sampleFrames = 0;
  let sampleStart = 0;

  function loop(now) {
    if (!running) return;
    frame = requestAnimationFrame(loop);
    const delta = Math.min(clock.getDelta(), 0.05);
    elapsed += delta;
    // Mobile profile renders at a stable 30 Hz while simulation stays smooth.
    if (frameInterval) {
      frameAccumulator += delta;
      if (frameAccumulator < frameInterval) return;
      frameAccumulator = 0;
    }
    onFrame?.({ delta, elapsed, camera, renderer, scene, settings });
    renderer.render(scene, camera);
    // Rolling half-second sample on wall-clock timestamps. Using the clamped
    // simulation delta here would hide any frame slower than 50 ms.
    if (!sampleStart) sampleStart = now;
    sampleFrames += 1;
    const sampleSpan = now - sampleStart;
    if (sampleSpan >= 500) {
      stats.fps = Math.round((sampleFrames * 1000) / sampleSpan);
      stats.frameMs = Math.round((sampleSpan / sampleFrames) * 10) / 10;
      stats.drawCalls = renderer.info.render.calls;
      stats.triangles = renderer.info.render.triangles;
      sampleFrames = 0;
      sampleStart = now;
    }
  }
  frame = requestAnimationFrame(loop);

  return {
    renderer,
    scene,
    camera,
    settings,
    profileId,
    get elapsed() {
      return elapsed;
    },
    get profile() {
      return activeProfile;
    },
    /** Measured render performance from the last half-second window. */
    get stats() {
      return { ...stats };
    },
    get timeOfDay() {
      return activeTimeOfDay;
    },
    applyProfile,
    applyTimeOfDay,
    resize,
    stop() {
      running = false;
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('orientationchange', resize);
      renderer.dispose();
      renderer.domElement.remove();
    },
    disposeScene(root) {
      root.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          const list = Array.isArray(node.material) ? node.material : [node.material];
          list.forEach((mat) => {
            Object.values(mat).forEach((value) => {
              if (value && value.isTexture) value.dispose();
            });
            mat.dispose();
          });
        }
      });
    },
  };
}

export function webglSupported() {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
