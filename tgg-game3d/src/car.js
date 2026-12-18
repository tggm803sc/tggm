import * as THREE from 'three';
import { makeGlassMaterial, makePaintMaterial } from './graphics/materials.js';
import { addContactShadow, addLampBloom } from './vehicle-detail.js';
import { addHeadlights } from './headlights.js';
import { sampleTurnSignal } from './turn-signal.js';

export class Car {
  constructor(canOccupy) {
    this.canOccupy = canOccupy;
    this.group = new THREE.Group();
    this.pos = new THREE.Vector3(0, 0, 0);
    this.heading = Math.PI;
    this.speed = 0;
    this.steer = 0;
    this.spin = 0;
    this.impact = 0;
    this.wheels = [];
    this.frontPivots = [];
    this.brakePointLights = [];
    this.reversePointLights = [];
    this.signalClock = 0;
    this.turnSignalMaterials = {};
    this.build();
  }

  get forward() {
    return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
  }

  build() {
    const bodyMaterial = makePaintMaterial(0xb0122a, { clearcoat: 0.85 });
    const trimMaterial = new THREE.MeshStandardMaterial({
      color: 0x0a0d12,
      metalness: 0.55,
      roughness: 0.45,
    });
    const glassMaterial = makeGlassMaterial({ tint: 0x0a1620, opacity: 0.88 });
    const headMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff0c4,
      emissiveIntensity: 3.4,
    });
    this.tailMaterial = new THREE.MeshStandardMaterial({
      color: 0x3a0a12,
      emissive: 0xff3048,
      emissiveIntensity: 1.6,
    });
    const wheelMaterial = new THREE.MeshStandardMaterial({
      color: 0x090a0d,
      roughness: 0.92,
    });
    const rimMaterial = new THREE.MeshStandardMaterial({
      color: 0xc7ff00,
      emissive: 0xc7ff00,
      emissiveIntensity: 0.7,
      metalness: 0.6,
      roughness: 0.3,
    });

    const add = (geometry, material, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      return mesh;
    };

    add(new THREE.BoxGeometry(1.96, 0.5, 4.3), bodyMaterial, 0, 0.6, 0);
    add(new THREE.BoxGeometry(1.82, 0.22, 1.5), bodyMaterial, 0, 0.9, 1.3);
    add(new THREE.BoxGeometry(1.62, 0.5, 1.72), glassMaterial, 0, 1.06, -0.24);
    add(new THREE.BoxGeometry(1.52, 0.1, 1.42), bodyMaterial, 0, 1.33, -0.3);
    add(new THREE.BoxGeometry(1.9, 0.32, 0.42), trimMaterial, 0, 0.44, 2.1);
    add(new THREE.BoxGeometry(1.9, 0.34, 0.34), trimMaterial, 0, 0.46, -2.1);
    add(new THREE.BoxGeometry(1.72, 0.14, 0.5), trimMaterial, 0, 1.12, -1.9);

    // Lime side blades and spoiler.
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.06, 0.08, 3.1), rimMaterial, side * 0.99, 0.42, 0);
    }
    add(new THREE.BoxGeometry(1.6, 0.07, 0.34), trimMaterial, 0, 1.3, -2.02);

    // Lights.
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.44, 0.13, 0.06), headMaterial, side * 0.6, 0.72, 2.16);
      addLampBloom(this.group, { x: side * 0.6, y: 0.72, z: 2.22, size: 0.9, opacity: 0.42 });
    }
    add(new THREE.BoxGeometry(1.62, 0.1, 0.06), this.tailMaterial, 0, 0.74, -2.16);

    // Amber front/rear indicator lenses share one material per side.
    for (const [name, side] of [['left', -1], ['right', 1]]) {
      const indicatorMaterial = new THREE.MeshStandardMaterial({
        color: 0x6b3108,
        emissive: 0xff9b24,
        emissiveIntensity: 0.08,
        roughness: 0.32,
        metalness: 0.08,
      });
      this.turnSignalMaterials[name] = indicatorMaterial;
      for (const [z, y] of [[2.2, 0.72], [-2.2, 0.77]]) {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.095, 0.045), indicatorMaterial);
        lens.position.set(side * 0.88, y, z);
        this.group.add(lens);
      }
    }

    // Separate rear brake lamps add depth and cast a restrained red glow.
    this.brakePointLights = [];
    this.reversePointLights = [];
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.12, 0.055),
        new THREE.MeshStandardMaterial({
          color: 0x7a1020,
          emissive: 0xff243c,
          emissiveIntensity: 1.2,
          roughness: 0.3,
        }),
      );
      lens.position.set(side * 0.58, 0.76, -2.19);
      this.group.add(lens);

      const brakeLight = new THREE.PointLight(0xff243c, 0.15, 10, 2);
      brakeLight.position.set(side * 0.58, 0.78, -2.28);
      brakeLight.castShadow = false;
      this.group.add(brakeLight);
      this.brakePointLights.push(brakeLight);

      const reverseLens = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.09, 0.045),
        new THREE.MeshStandardMaterial({
          color: 0xddeeff,
          emissive: 0xc8e8ff,
          emissiveIntensity: 0.35,
          roughness: 0.28,
        }),
      );
      reverseLens.position.set(side * 0.58, 0.61, -2.2);
      this.group.add(reverseLens);
      const reverseLight = new THREE.PointLight(0xc8e8ff, 0, 7, 2);
      reverseLight.position.set(side * 0.58, 0.62, -2.28);
      reverseLight.castShadow = false;
      this.group.add(reverseLight);
      this.reversePointLights.push(reverseLight);
    }

    // Front fascia: recessed grille, lower intake and separate lamp lenses.
    const grilleMaterial = new THREE.MeshStandardMaterial({ color: 0x080b10, roughness: 0.72, metalness: 0.25 });
    const grille = add(new THREE.BoxGeometry(0.92, 0.18, 0.045), grilleMaterial, 0, 0.53, 2.19);
    grille.renderOrder = 1;
    add(new THREE.BoxGeometry(1.42, 0.08, 0.06), trimMaterial, 0, 0.32, 2.17);
    for (const side of [-1, 1]) {
      // Side mirrors and door handles create a more legible vehicle silhouette.
      add(new THREE.BoxGeometry(0.22, 0.12, 0.22), trimMaterial, side * 1.02, 1.13, 0.62);
      add(new THREE.BoxGeometry(0.055, 0.035, 0.42), rimMaterial, side * 0.99, 0.68, -0.05);
      // Hood heat extractors catch the key light as the car turns.
      add(new THREE.BoxGeometry(0.16, 0.025, 0.62), trimMaterial, side * 0.48, 0.87, 1.18);
    }
    // Rear diffuser and paired exhaust outlets.
    add(new THREE.BoxGeometry(1.5, 0.16, 0.12), trimMaterial, 0, 0.29, -2.13);
    for (const side of [-1, 1]) {
      const exhaust = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.18, 12),
        new THREE.MeshStandardMaterial({ color: 0x7c8793, metalness: 0.88, roughness: 0.24 }),
      );
      exhaust.rotation.x = Math.PI / 2;
      exhaust.position.set(side * 0.58, 0.34, -2.2);
      this.group.add(exhaust);
    }

    // Grounding and night visibility: one soft shadow, two low-cost beam decals,
    // and a single unshadowed spot for actual road illumination.
    this.contactShadow = addContactShadow(this.group, { width: 3.1, length: 5.9, opacity: 0.6 });
    this.headlightVisuals = addHeadlights(this.group, { reach: 48 });
    const headlightSpot = new THREE.SpotLight(0xfff2d6, 640, 92, 0.52, 0.65, 2);
    headlightSpot.position.set(0, 0.85, 2.1);
    headlightSpot.target.position.set(0, 0.1, 48);
    headlightSpot.castShadow = false;
    this.group.add(headlightSpot, headlightSpot.target);

    // Wheels: axis baked along X, so rotation.x spins the tread.
    const wheelGeometry = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 24);
    wheelGeometry.rotateZ(Math.PI / 2);
    const hubGeometry = new THREE.CylinderGeometry(0.17, 0.17, 0.32, 16);
    hubGeometry.rotateZ(Math.PI / 2);
    const rotorGeometry = new THREE.CylinderGeometry(0.255, 0.255, 0.035, 24);
    rotorGeometry.rotateZ(Math.PI / 2);
    const rotorMaterial = new THREE.MeshStandardMaterial({ color: 0x68717c, metalness: 0.82, roughness: 0.34 });
    const caliperMaterial = new THREE.MeshStandardMaterial({ color: 0xb51e32, metalness: 0.35, roughness: 0.48 });

    const wheelPositions = [
      [-0.94, 0.38, 1.38],
      [0.94, 0.38, 1.38],
      [-0.94, 0.38, -1.4],
      [0.94, 0.38, -1.4],
    ];

    wheelPositions.forEach(([x, y, z], index) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
      const hub = new THREE.Mesh(hubGeometry, rimMaterial);
      const rotor = new THREE.Mesh(rotorGeometry, rotorMaterial);
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.12), caliperMaterial);
      rotor.position.x = x < 0 ? 0.17 : -0.17;
      caliper.position.set(x < 0 ? 0.2 : -0.2, 0.08, 0.12);
      wheel.add(hub, rotor, caliper);
      pivot.add(wheel);
      this.group.add(pivot);
      this.wheels.push(wheel);
      if (index < 2) this.frontPivots.push(pivot);
    });

    // Twin forward headlight beams. Each lamp has its own target so the
    // road is lit as a pair instead of one unrealistic central cone.
    this.headlightSpots = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff2d6, 470, 105, 0.34, 0.58, 2);
      spot.position.set(side * 0.58, 0.78, 2.12);
      const target = new THREE.Object3D();
      target.position.set(side * 1.8, 0.08, 52);
      this.group.add(spot, target);
      spot.target = target;
      this.headlightSpots.push(spot);
    }

    // Lime underglow, soft radial falloff instead of a flat quad.
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 128;
    glowCanvas.height = 128;
    const glowCtx = glowCanvas.getContext('2d');
    const gradient = glowCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
    gradient.addColorStop(0, 'rgba(199,255,0,0.85)');
    gradient.addColorStop(0.45, 'rgba(199,255,0,0.22)');
    gradient.addColorStop(1, 'rgba(199,255,0,0)');
    glowCtx.fillStyle = gradient;
    glowCtx.fillRect(0, 0, 128, 128);
    const glowTexture = new THREE.CanvasTexture(glowCanvas);
    glowTexture.colorSpace = THREE.SRGBColorSpace;

    const glowGeometry = new THREE.PlaneGeometry(4.6, 7);
    glowGeometry.rotateX(-Math.PI / 2);
    const glow = new THREE.Mesh(
      glowGeometry,
      new THREE.MeshBasicMaterial({
        map: glowTexture,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    glow.position.y = 0.04;
    this.group.add(glow);
  }

  setNightFactor(value = 1) {
    const night = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
    for (const light of this.headlightSpots) {
      light.intensity = 470 * night;
    }
    return night;
  }

  reset(x, z, heading) {
    this.pos.set(x, 0, z);
    this.heading = heading;
    this.speed = 0;
    this.steer = 0;
    this.spin = 0;
    this.group.position.set(x, 0, z);
    this.group.rotation.y = heading;
  }

  update(dt, input) {
    const maxSpeed = 34;
    const handbrake = Boolean(input.handbrake);

    if (input.throttle && !handbrake) {
      const accel = 13 * (1 - (Math.min(this.speed, maxSpeed) / maxSpeed) * 0.75);
      this.speed += accel * dt;
    }
    if (input.brake) {
      this.speed -= (this.speed > 0.6 ? 26 : 7) * dt;
    }
    if (handbrake) {
      // Handbrake scrubs speed hard but keeps some roll, so corners can be cut.
      this.speed -= this.speed * 3.2 * dt;
    }
    if (!input.throttle && !input.brake && !handbrake) {
      this.speed -= this.speed * 0.85 * dt;
    }
    this.speed -= this.speed * 0.16 * dt;
    this.speed = THREE.MathUtils.clamp(this.speed, -9, maxSpeed);
    if (Math.abs(this.speed) < 0.06) this.speed = 0;

    const steerTarget = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    this.steer += (steerTarget - this.steer) * Math.min(1, dt * 7);
    const grip = Math.min(1, Math.abs(this.speed) / 7);
    // Less lock at speed so the coupe stops twitching on the long straights,
    // and extra bite while the handbrake is pulled.
    const speedRatio = Math.min(1, Math.abs(this.speed) / maxSpeed);
    const authority = 1.55 * (1 - speedRatio * 0.4) * (handbrake ? 1.5 : 1);
    this.heading += this.steer * authority * grip * dt * Math.sign(this.speed || 1);

    const forward = this.forward;
    const dx = forward.x * this.speed * dt;
    const dz = forward.z * this.speed * dt;

    const approach = Math.abs(this.speed);
    let blocked = false;

    if (this.canOccupy(this.pos.x + dx, this.pos.z)) {
      this.pos.x += dx;
    } else {
      this.speed *= 0.28;
      blocked = true;
    }
    if (this.canOccupy(this.pos.x, this.pos.z + dz)) {
      this.pos.z += dz;
    } else {
      this.speed *= 0.28;
      blocked = true;
    }

    // Reported to the HUD so a hard kerb/wall hit gets feedback.
    this.impact = blocked ? approach : 0;

    this.group.position.set(this.pos.x, 0, this.pos.z);
    this.group.rotation.y = this.heading;

    this.spin += (this.speed * dt) / 0.38;
    for (const wheel of this.wheels) wheel.rotation.x = this.spin;
    for (const pivot of this.frontPivots) pivot.rotation.y = this.steer * 0.42;

    const braking = Boolean(input.brake || handbrake);
    this.tailMaterial.emissiveIntensity = braking ? 4.6 : 1.5;
    for (const light of this.brakePointLights) {
      light.intensity = braking ? 2.2 : 0.15;
    }
    this.signalClock += Math.max(0, dt);
    const leftSignal = sampleTurnSignal(this.signalClock, Boolean(input.signalLeft ?? input.left));
    const rightSignal = sampleTurnSignal(this.signalClock, Boolean(input.signalRight ?? input.right));
    if (this.turnSignalMaterials.left) {
      this.turnSignalMaterials.left.emissiveIntensity = leftSignal ? 3.2 : 0.08;
    }
    if (this.turnSignalMaterials.right) {
      this.turnSignalMaterials.right.emissiveIntensity = rightSignal ? 3.2 : 0.08;
    }

    const reversing = this.speed < -0.4;
    for (const light of this.reversePointLights) {
      light.intensity = reversing ? 1.35 : 0;
    }
  }
}
