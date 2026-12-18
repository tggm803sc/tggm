import * as THREE from 'three';
import { Car } from './car.js';
import { addContactShadow, addLampBloom } from './vehicle-detail.js';
import { addHeadlights } from './headlights.js';

// A distinct delivery vehicle that reuses the proven player-driving physics.
// It deliberately owns its geometry so the coupe and van can be swapped without
// changing collision, steering, braking or camera contracts.
export class CargoVan extends Car {
  build() {
    this.wheels = [];
    this.frontPivots = [];

    const body = new THREE.MeshStandardMaterial({
      color: 0x202a35,
      metalness: 0.58,
      roughness: 0.42,
    });
    const lower = new THREE.MeshStandardMaterial({
      color: 0x080d13,
      metalness: 0.45,
      roughness: 0.62,
    });
    const glass = new THREE.MeshStandardMaterial({
      color: 0x081725,
      metalness: 0.72,
      roughness: 0.16,
      transparent: true,
      opacity: 0.9,
    });
    const accent = new THREE.MeshStandardMaterial({
      color: 0xc7ff00,
      metalness: 0.48,
      roughness: 0.34,
      emissive: 0x263500,
      emissiveIntensity: 0.55,
    });
    const head = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffefc4,
      emissiveIntensity: 3,
    });
    this.tailMaterial = new THREE.MeshStandardMaterial({
      color: 0x4a1019,
      emissive: 0xff3048,
      emissiveIntensity: 1.5,
    });
    const tire = new THREE.MeshStandardMaterial({ color: 0x08090c, roughness: 0.94 });
    const hub = new THREE.MeshStandardMaterial({
      color: 0x9dbb28,
      metalness: 0.72,
      roughness: 0.28,
    });

    const add = (geometry, material, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      return mesh;
    };

    // Reinforced lower chassis and tall enclosed cargo body.
    add(new THREE.BoxGeometry(2.08, 0.48, 4.9), lower, 0, 0.55, -0.05);
    add(new THREE.BoxGeometry(2.02, 2.18, 3.15), body, 0, 1.78, -0.72);
    add(new THREE.BoxGeometry(1.98, 0.42, 1.55), body, 0, 1.42, 1.43);
    add(new THREE.BoxGeometry(1.94, 0.16, 0.16), lower, 0, 0.48, 2.38);
    add(new THREE.BoxGeometry(1.94, 0.16, 0.16), lower, 0, 0.48, -2.52);

    // Cab glazing and cargo-side windows.
    add(new THREE.BoxGeometry(1.76, 0.84, 0.07), glass, 0, 2.08, 2.18);
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.07, 0.72, 0.78), glass, side * 1.015, 2.04, 1.48);
      add(new THREE.BoxGeometry(0.035, 1.48, 2.2), accent, side * 1.03, 1.82, -0.68);
      // Cargo door seam and handle, visible in close follow-camera views.
      add(new THREE.BoxGeometry(0.025, 1.78, 0.035), lower, side * 1.025, 1.8, -2.18);
      add(new THREE.BoxGeometry(0.05, 0.06, 0.22), accent, side * 1.05, 1.74, -2.1);
      add(new THREE.BoxGeometry(0.05, 0.08, 0.34), lower, side * 1.05, 0.78, 0.3);
    }

    // Rear cargo doors, split line and roof marker strip.
    add(new THREE.BoxGeometry(0.035, 1.9, 0.035), lower, 0, 1.82, -2.31);
    add(new THREE.BoxGeometry(1.78, 0.045, 0.04), accent, 0, 2.82, -0.72);
    add(new THREE.BoxGeometry(1.62, 0.12, 0.08), lower, 0, 0.9, 2.2);

    this.brakePointLights = [];
    this.reversePointLights = [];
    this.turnSignalMaterials = {};
    for (const [name, side] of [['left', -1], ['right', 1]]) {
      const indicatorMaterial = new THREE.MeshStandardMaterial({
        color: 0x6b3108,
        emissive: 0xff9b24,
        emissiveIntensity: 0.08,
        roughness: 0.32,
        metalness: 0.08,
      });
      this.turnSignalMaterials[name] = indicatorMaterial;
      for (const [z, y] of [[2.48, 0.94], [-2.58, 0.94]]) {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.05), indicatorMaterial);
        lens.position.set(side * 0.91, y, z);
        this.group.add(lens);
      }
    }
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.42, 0.16, 0.06), head, side * 0.68, 0.83, 2.47);
      addLampBloom(this.group, { x: side * 0.68, y: 0.83, z: 2.53, size: 1.0, opacity: 0.4 });
      add(new THREE.BoxGeometry(0.42, 0.18, 0.06), this.tailMaterial, side * 0.68, 0.83, -2.54);
      add(new THREE.BoxGeometry(0.045, 0.09, 0.08), accent, side * 0.78, 1.04, 2.42);
      const reverseLens = add(new THREE.BoxGeometry(0.2, 0.1, 0.045), new THREE.MeshStandardMaterial({
        color: 0xddeeff, emissive: 0xc8e8ff, emissiveIntensity: 0.35, roughness: 0.28,
      }), side * 0.68, 0.62, -2.57);
      const reverseLight = new THREE.PointLight(0xc8e8ff, 0, 7, 2);
      reverseLight.position.set(side * 0.68, 0.62, -2.62);
      reverseLight.castShadow = false;
      this.group.add(reverseLight);
      this.reversePointLights.push(reverseLight);
    }

    const wheelGeometry = new THREE.CylinderGeometry(0.4, 0.4, 0.32, 16);
    wheelGeometry.rotateZ(Math.PI / 2);
    const hubGeometry = new THREE.CylinderGeometry(0.18, 0.18, 0.34, 12);
    hubGeometry.rotateZ(Math.PI / 2);
    const wheelPositions = [
      [-1.02, 0.4, 1.52],
      [1.02, 0.4, 1.52],
      [-1.02, 0.4, -1.62],
      [1.02, 0.4, -1.62],
    ];
    wheelPositions.forEach(([x, y, z], index) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      const wheel = new THREE.Mesh(wheelGeometry, tire);
      wheel.add(new THREE.Mesh(hubGeometry, hub));
      pivot.add(wheel);
      this.group.add(pivot);
      this.wheels.push(wheel);
      if (index < 2) this.frontPivots.push(pivot);
    });

    const spot = new THREE.SpotLight(0xfff1d2, 720, 100, 0.55, 0.62, 2);
    spot.position.set(0, 0.9, 2.35);
    spot.target.position.set(0, 0.1, 48);
    this.group.add(spot, spot.target);
    this.headlightVisuals = addHeadlights(this.group, { reach: 48 });
    this.contactShadow = addContactShadow(this.group, { width: 3.3, length: 6.4, opacity: 0.58 });
  }
}
