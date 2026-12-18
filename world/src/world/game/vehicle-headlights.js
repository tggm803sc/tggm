/**
 * TGG Vehicle Reality — enhanced headlights and exterior lighting.
 *
 * Headlight SpotLights ramp from ignition instead of snapping on. An additive
 * beam cone and road pool give the road a readable surface even when the
 * SpotLight is off (mobile-low). Brake/taillights lerp between rest and brake
 * instead of switching, so a tap and a held pedal look different. Indicators
 * flash with a cancel-on-straight-wheel rule.
 *
 * Pure helpers, testable without a renderer.
 */
import * as THREE from 'three';
import { headlightIntensity, brakeGlowStep, indicatorChannel, INDICATOR_DEFAULTS, CONTACT_SHADOW_OPACITY, HEADLIGHT_CANDELA } from './vehicle-lighting.js';

/** Build the light group for one vehicle: headlights, taillights, indicators, reverse lights. */
export function createVehicleLights({ config, dynamicLights = 5, shadows = true } = {}) {
  const group = new THREE.Group();
  group.name = 'vehicle-lights';

  const dims = config.dimensions || { width: 2.0, height: 1.5, length: 4.5 };
  const hw = dims.width / 2;
  const hh = dims.height / 2;
  const hl = dims.length / 2;

  // Headlights: SpotLights mounted at front corners, aimed down the road.
  const headlights = [];
  for (const side of [-1, 1]) {
    const light = new THREE.SpotLight(0xffffff, headlightIntensity({ shadows, dynamicLights }), 40, Math.PI / 6, 0.5, 1);
    light.position.set(side * (hw - 0.25), hh - 0.15, hl - 0.1);
    light.target.position.set(side * (hw - 0.25) * 2, hh - 0.15, hl + 30);
    light.castShadow = shadows;
    light.shadow.mapSize.width = 512;
    light.shadow.mapSize.height = 512;
    light.userData = { kind: 'headlight', side, engineOn: true, braking: false };
    group.add(light);
    group.add(light.target);
    headlights.push(light);

    // Beam cone: additive geometry that reads even when the SpotLight is off.
    const coneGeo = new THREE.ConeGeometry(0.05, 25, 16, 1, true);
    const cone = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: 0xfff5e1, transparent: true, opacity: 0.12 }));
    cone.position.set(side * (hw - 0.25), hh - 0.15, hl - 0.1);
    cone.lookAt(side * (hw - 0.25) * 2, hh - 0.15, hl + 30);
    cone.rotation.x -= Math.PI / 2;
    cone.userData = { kind: 'headlight-cone', side };
    group.add(cone);
  }

  // Taillights: rest (dim red) to brake (bright red) lerp.
  const taillights = [];
  for (const side of [-1, 1]) {
    const light = new THREE.PointLight(0xff4b3a, 4, 12, 2);
    light.position.set(side * (hw - 0.2), hh - 0.1, -hl + 0.1);
    light.userData = { kind: 'taillight', side, brake: 0 };
    group.add(light);
    taillights.push(light);
  }

  // Indicators: left and right.
  const indicators = [];
  for (const side of [-1, 1]) {
    const light = new THREE.PointLight(0xffb347, 6, 10, 2);
    light.position.set(side * (hw - 0.15), hh - 0.05, side < 0 ? hl - 0.05 : hl - 0.05);
    light.userData = { kind: 'indicator', side, state: { elapsed: 0, side: 0, straightFor: 0 } };
    group.add(light);
    indicators.push(light);
  }

  // Reverse lights.
  const reverseLights = [];
  for (const side of [-1, 1]) {
    const light = new THREE.PointLight(0xffffe0, 5, 10, 2);
    light.position.set(side * (hw - 0.2), hh - 0.1, -hl + 0.35);
    light.userData = { kind: 'reverse', side, on: false };
    group.add(light);
    reverseLights.push(light);
  }

  return {
    group,
    headlights,
    taillights,
    indicators,
    reverseLights,
    /** Update all lights for one frame. */
    update({ dt = 0, engineOn = true, braking = false, steer = 0, speed = 0, signal = 0, hazard = false, reverse = false } = {}) {
      // Headlights ramp from intensity helper.
      for (const light of headlights) {
        light.userData.engineOn = engineOn;
        light.userData.braking = braking;
        light.intensity = headlightIntensity({ shadows, dynamicLights }, { braking, engineOn });
        const cone = group.children.find((c) => c.userData?.kind === 'headlight-cone' && c.userData.side === light.userData.side);
        if (cone) cone.material.opacity = engineOn ? 0.12 : 0.04;
      }
      // Taillights: brake glow step.
      for (const light of taillights) {
        light.userData.brake = brakeGlowStep(light.userData.brake || 0, braking, dt);
        const glow = 4 + light.userData.brake * 8;
        light.intensity = glow;
        light.color.setHex(0xff4b3a);
        light.color.offsetHSL?.(0, 0, light.userData.brake * 0.3);
      }
      // Indicators: flash with cancel rule.
      for (const light of indicators) {
        const st = light.userData.state;
        const ch = indicatorChannel(st, { dt, signal, hazard, steer, speed });
        const lit = ch.lit > 0;
        light.intensity = lit ? 6 : 0;
        light.color.setHex(lit ? 0xffb347 : 0x5a4416);
      }
      // Reverse lights.
      for (const light of reverseLights) {
        light.userData.on = reverse;
        light.intensity = reverse ? 5 : 0;
      }
    },
    /** Dispose lights. */
    dispose() {
      for (const light of [...headlights, ...taillights, ...indicators, ...reverseLights]) {
        light.dispose?.();
      }
    },
  };
}

export { headlightIntensity, brakeGlowStep, indicatorChannel, CONTACT_SHADOW_OPACITY, HEADLIGHT_CANDELA };
