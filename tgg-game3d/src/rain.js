import * as THREE from 'three';
import { createSeededRandom } from './random.js';

/** Lightweight, deterministic rain streaks kept near the active player. */
export class Rain {
  constructor(scene, { count = 320, seed = 861309 } = {}) {
    this.count = Math.max(0, Math.floor(count));
    this.random = createSeededRandom(seed);
    this.positions = new Float32Array(this.count * 6);
    this.heights = new Float32Array(this.count);
    this.offsets = new Float32Array(this.count * 2);
    this.speeds = new Float32Array(this.count);
    this.elapsed = 0;
    this.intensity = 1;
    this.windX = 3.2;
    this.windZ = -1.1;

    for (let i = 0; i < this.count; i += 1) {
      this.offsets[i * 2] = (this.random() - 0.5) * 110;
      this.offsets[i * 2 + 1] = (this.random() - 0.5) * 110;
      this.heights[i] = 12 + this.random() * 72;
      this.speeds[i] = 58 + this.random() * 34;
      this.writeDrop(i, 0, 0);
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.material = new THREE.LineBasicMaterial({
      color: 0x9bbce0,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      toneMapped: false,
    });
    this.lines = new THREE.LineSegments(this.geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 2;
    scene.add(this.lines);
  }

  writeDrop(index, x, z) {
    const offset = index * 6;
    const height = this.heights[index];
    const gust = 1 + Math.sin(this.elapsed * 0.43 + index * 0.17) * 0.28;
    const driftX = (0.42 + this.windX * 0.025) * gust;
    const driftZ = this.windZ * 0.025 * gust;
    this.positions[offset] = x + this.offsets[index * 2];
    this.positions[offset + 1] = height;
    this.positions[offset + 2] = z + this.offsets[index * 2 + 1];
    this.positions[offset + 3] = x + this.offsets[index * 2] + driftX;
    this.positions[offset + 4] = height - 1.9;
    this.positions[offset + 5] = z + this.offsets[index * 2 + 1] + driftZ;
  }

  setIntensity(value = 1) {
    this.intensity = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
    this.material.opacity = 0.04 + this.intensity * 0.18;
    this.lines.visible = this.intensity > 0.01 && this.count > 0;
    return this.intensity;
  }

  update(dt, anchor) {
    if (dt <= 0 || this.count === 0 || this.intensity <= 0.01) return;
    this.elapsed += dt;
    this.windX = 3.2 + Math.sin(this.elapsed * 0.21) * 1.4;
    this.windZ = -1.1 + Math.cos(this.elapsed * 0.16) * 0.8;
    for (let i = 0; i < this.count; i += 1) {
      this.heights[i] -= this.speeds[i] * dt;
      if (this.heights[i] < 0) {
        this.heights[i] = 48 + this.random() * 38;
        this.offsets[i * 2] = (this.random() - 0.5) * 110;
        this.offsets[i * 2 + 1] = (this.random() - 0.5) * 110;
      }
      this.writeDrop(i, anchor.x, anchor.z);
    }
    this.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.lines.removeFromParent();
  }
}
