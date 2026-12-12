/**
 * Rain streaks for the city scene.
 *
 * One recycled LineSegments buffer, sized for the desktop budget and draw-capped
 * by the active render profile. Drops fall around the player and respawn near
 * them, so the rain follows the camera without spawning a particle system per
 * scene. The object lives on the engine scene and survives door transitions.
 */
import * as THREE from 'three';
import { rainParticleCount, weatherSeed } from '../weather.js';
import { rainIntersectsRoof } from './weather-exclusion.js';

const MAX_DROPS = 1100;
const DROP_RADIUS = 28;
const DROP_HEIGHT = 17;

function seeded(index, salt) {
  return (weatherSeed(`rain:${salt}:${index}`) % 1000) / 1000;
}

export function createWeatherFx({ scene, profile = 'pc' } = {}) {
  const positions = new Float32Array(MAX_DROPS * 6);
  const speed = new Float32Array(MAX_DROPS);
  for (let i = 0; i < MAX_DROPS; i += 1) {
    const x = (seeded(i, 'x') - 0.5) * DROP_RADIUS * 2;
    const y = seeded(i, 'y') * DROP_HEIGHT;
    const z = (seeded(i, 'z') - 0.5) * DROP_RADIUS * 2;
    speed[i] = 15 + seeded(i, 's') * 12;
    const base = i * 6;
    positions[base] = x;
    positions[base + 1] = y;
    positions[base + 2] = z;
    positions[base + 3] = x;
    positions[base + 4] = y - 0.9;
    positions[base + 5] = z;
  }

  const drawn = new Float32Array(MAX_DROPS * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(drawn, 3));
  geometry.setDrawRange(0, 0);
  const material = new THREE.LineBasicMaterial({
    color: '#b9cde2',
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const mesh = new THREE.LineSegments(geometry, material);
  mesh.name = 'weather-rain';
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  let count = 0;
  let visible = false;
  let accumulated = 0;

  function respawn(i, cx, cz, heading = 0) {
    const base = i * 6;
    const angle = seeded(i, `a${Math.floor(accumulated)}`) * Math.PI * 2;
    const radius = 4 + seeded(i, `r${Math.floor(accumulated)}`) * DROP_RADIUS;
    const x = cx + Math.cos(angle + heading) * radius;
    const z = cz + Math.sin(angle + heading) * radius;
    const y = 7 + seeded(i, `h${Math.floor(accumulated)}`) * (DROP_HEIGHT - 7);
    positions[base] = x;
    positions[base + 1] = y;
    positions[base + 2] = z;
    positions[base + 3] = x;
    positions[base + 4] = y - 0.9;
    positions[base + 5] = z;
  }

  /**
   * @param {{rain?: number, wind?: number, center?: {x:number,z:number}, delta?: number, enabled?: boolean, profile?: string}} frame
   */
  function update({ rain = 0, wind = 0, center = { x: 0, z: 0 }, delta = 0, enabled = true, profile: active = profile, exclusions = [] } = {}) {
    accumulated += Math.min(Math.max(Number(delta) || 0, 0), 0.05);
    const nextCount = rainParticleCount(active, rain, enabled);
    const nextVisible = nextCount > 0;
    if (nextVisible !== visible) {
      visible = nextVisible;
      mesh.visible = nextVisible;
    }
    if (!nextVisible) {
      count = 0;
      geometry.setDrawRange(0, 0);
      return { count: 0, visible: false };
    }
    let drawnCount = 0;
    material.opacity = 0.28 + Math.min(0.22, rain * 0.22);
    const windX = (Number(wind) || 0) * 3.6;
    const windZ = (Number(wind) || 0) * 0.9;
    const step = Math.min(Math.max(Number(delta) || 0, 0), 0.05);
    for (let i = 0; i < nextCount; i += 1) {
      const base = i * 6;
      positions[base] += windX * step;
      positions[base + 2] += windZ * step;
      positions[base + 1] -= speed[i] * step;
      if (positions[base + 1] <= 0.15 || Math.abs(positions[base] - center.x) > DROP_RADIUS + 5 || Math.abs(positions[base + 2] - center.z) > DROP_RADIUS + 5) respawn(i, center.x, center.z);
      positions[base + 3] = positions[base] + windX * 0.08;
      positions[base + 4] = positions[base + 1] - 0.9;
      positions[base + 5] = positions[base + 2] + windZ * 0.08;
      if (rainIntersectsRoof(positions[base], positions[base+1], positions[base+2],
        positions[base+3], positions[base+4], positions[base+5], exclusions)) {
        // A streak that enters a roof volume is sent back to the sky. Hiding it
        // only while it was inside the box made it reappear under the roof on
        // the far side, which is rain falling indoors through the ceiling.
        respawn(i, center.x, center.z);
        continue;
      }
      const dest = drawnCount++ * 6;
      for (let k = 0; k < 6; k += 1) drawn[dest+k] = positions[base+k];
    }
    count = drawnCount;
    geometry.setDrawRange(0, count * 2);
    geometry.attributes.position.needsUpdate = true;
    visible = count > 0;
    mesh.visible = visible;
    return { count, visible };
  }

  function dispose() {
    scene.remove(mesh);
    geometry.dispose();
    material.dispose();
    count = 0;
    visible = false;
  }

  return {
    mesh,
    update,
    dispose,
    get count() {
      return count;
    },
    get visible() {
      return visible;
    },
  };
}
