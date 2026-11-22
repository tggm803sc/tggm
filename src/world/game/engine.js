/**
 * TGG World renderer and frame loop.
 *
 * PC and mobile are separate profiles rather than one setting with a lower
 * number: shadows, pixel ratio, draw distance and prop density differ.
 */
import * as THREE from 'three';
import { TIME_OF_DAY, lightingAtHour } from '../lighting.js';

export { TIME_OF_DAY };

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
  tv: {
    id: 'tv',
    label: 'TV / Big Screen',
    // A 4K panel at DPR 1.5 still renders a crisp large image without asking
    // the GPU for every native pixel. Adaptive quality can lower it further.
    pixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 2048,
    drawDistance: 260,
    antialias: true,
    propDensity: 1,
    dynamicLights: 8,
    frameRate: 60,
    toneMappingExposure: 1.08,
  },
  performance: {
    id: 'performance',
    label: 'Performance',
    pixelRatio: 1,
    shadows: false,
    shadowMapSize: 1024,
    drawDistance: 120,
    antialias: false,
    propDensity: 0.6,
    dynamicLights: 2,
    frameRate: 30,
    toneMappingExposure: 1.12,
  },
};

/**
 * Adaptive quality for slow devices. The profile is the ceiling; this lowers
 * render resolution and draw distance when the measured frame rate stays low.
 * Pure so the policy can be tested without a renderer or a GPU.
 */
export function adaptiveQuality({ fps, pixelRatio = 1, drawDistance = 100, minScale = 0.6 } = {}) {
  if (!Number.isFinite(fps) || fps <= 0) return { scale: 1, pixelRatio, drawDistance, reason: 'no sample' };
  if (fps >= 45) return { scale: 1, pixelRatio, drawDistance, reason: 'target met' };
  const scale = Math.max(minScale, Math.min(1, fps / 45));
  return {
    scale: Math.round(scale * 100) / 100,
    pixelRatio: Math.max(0.75, Math.round(pixelRatio * scale * 100) / 100),
    drawDistance: Math.max(70, Math.round(drawDistance * scale)),
    reason: 'low frame rate',
  };
}

/**
 * Lighting presets live in `world/lighting.js`, where the city clock blends
 * them. Night is the authored default; day and dusk are real lighting states,
 * not a CSS filter, so shadows and fog move with the sun.
 */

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
  let activePreset = TIME_OF_DAY[activeTimeOfDay];
  let weatherState = null;
  const weatherSky = new THREE.Color();
  const weatherTint = new THREE.Color();
  let running = true;
  let frame = null;
  let adaptiveScale = 1;
  let slowSamples = 0;
  let fastSamples = 0;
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

  function applyPreset(preset) {
    activePreset = preset;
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
    if (weatherState) applyWeather(weatherState);
  }

  /**
   * Layer weather over the clock lighting. Rain cools and greys the sky,
   * shortens visibility and drops exposure; wet asphalt is handled by the city
   * materials in the session.
   */
  function applyWeather(weather) {
    weatherState = weather || null;
    if (!weatherState || !activePreset) return weatherState;
    const fogFactor = weatherState.fog || 1;
    const far = settings.drawDistance * adaptiveScale * (activePreset.fogScale || 1) * fogFactor;
    scene.fog.far = far;
    scene.fog.near = far * 0.42;
    weatherTint.set(weatherState.skyTint || activePreset.fog);
    weatherSky.set(activePreset.sky).lerp(weatherTint, weatherState.skyMix || 0);
    scene.background.copy(weatherSky);
    weatherSky.set(activePreset.fog).lerp(weatherTint, Math.min(1, (weatherState.skyMix || 0) * 1.25));
    scene.fog.color.copy(weatherSky);
    renderer.toneMappingExposure = activePreset.exposure * (weatherState.exposure || 1);
    return weatherState;
  }

  function applyTimeOfDay(mode) {
    const id = TIME_OF_DAY[mode] ? mode : 'night';
    const preset = TIME_OF_DAY[id];
    activeTimeOfDay = id;
    applyPreset(preset);
    return { id, ...preset };
  }

  /**
   * Drive the whole lighting rig from the in-game clock. Called by the session
   * as `cityHour` advances, so the sky agrees with NPC schedules.
   */
  function applyHour(hour) {
    const lit = lightingAtHour(hour);
    activeTimeOfDay = lit.mode;
    applyPreset(lit);
    return lit;
  }

  function applyProfile(nextProfile) {
    const nextId = nextProfile === 'auto' ? detectProfile() : nextProfile;
    const next = PERFORMANCE_PROFILES[nextId] || PERFORMANCE_PROFILES.pc;
    Object.assign(settings, next);
    activeProfile = nextId;
    adaptiveScale = 1;
    slowSamples = 0;
    fastSamples = 0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio));
    renderer.shadowMap.enabled = settings.shadows;
    renderer.shadowMap.needsUpdate = true;
    applyTimeOfDay(activeTimeOfDay);
    camera.far = settings.drawDistance + 80;
    camera.updateProjectionMatrix();
    moon.castShadow = settings.shadows;
    resize();
    frameInterval = settings.frameRate >= 60 ? 0 : 1 / settings.frameRate;
    return { id: nextId, settings };
  }

  let frameAccumulator = 0;
  let frameInterval = settings.frameRate >= 60 ? 0 : 1 / settings.frameRate;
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
      // Two consecutive slow samples lower resolution and draw distance. A
      // profile change resets the floor, so this never compounds silently.
      const quality = adaptiveQuality({ fps: stats.fps, pixelRatio: settings.pixelRatio, drawDistance: settings.drawDistance });
      if (quality.scale < adaptiveScale) {
        slowSamples += 1;
        if (slowSamples >= 2) {
          adaptiveScale = quality.scale;
          slowSamples = 0;
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
          const far = quality.drawDistance * (TIME_OF_DAY[activeTimeOfDay]?.fogScale || 1) * (weatherState?.fog || 1);
          scene.fog.far = far;
          scene.fog.near = far * 0.42;
          camera.far = quality.drawDistance + 80;
          camera.updateProjectionMatrix();
          renderer.setSize(container.clientWidth, Math.max(container.clientHeight, 1), false);
        }
      } else if (quality.scale > adaptiveScale) {
        slowSamples = 0;
        fastSamples += 1;
        // Eight good half-second windows restore the profile ceiling.
        if (fastSamples >= 8) {
          adaptiveScale = 1;
          fastSamples = 0;
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio));
          const far = settings.drawDistance * (TIME_OF_DAY[activeTimeOfDay]?.fogScale || 1) * (weatherState?.fog || 1);
          scene.fog.far = far;
          scene.fog.near = far * 0.42;
          camera.far = settings.drawDistance + 80;
          camera.updateProjectionMatrix();
        }
      } else {
        slowSamples = 0;
        fastSamples = 0;
      }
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
    get weather() {
      return weatherState;
    },
    get adaptiveScale() {
      return adaptiveScale;
    },
    applyProfile,
    applyTimeOfDay,
    applyHour,
    applyWeather,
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
