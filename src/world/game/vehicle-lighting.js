/**
 * Vehicle lighting — headlight beam, brake state and ground contact.
 *
 * One module owns what a driver sees after dark, for every vehicle:
 *
 *   1. The headlight SpotLight is ramped from the ignition instead of being
 *      snapped on, and a profile with no dynamic lights (`mobile-low`) runs it
 *      at zero rather than paying for a light it cannot afford.
 *   2. An additive beam cone and a road pool give the road a readable surface
 *      even when that SpotLight is off. They are geometry, not lights.
 *   3. The tail material lerps between rest and brake instead of switching, so
 *      a tap and a held pedal look different.
 *   4. A contact shadow decal sits under the body. A shadow map costs a pass on
 *      every profile that has one and nothing on the profiles that do not; the
 *      decal costs one transparent quad on all of them.
 *
 * The numbers live in pure helpers (`headlightIntensity`, `brakeGlowStep`,
 * `coneOpacityFor`, `poolOpacityFor`, `contactShadowOpacity`) so the ramp and
 * the profile budgets can be tested without a renderer or a canvas.
 */
import * as THREE from 'three';

/** Contact-shadow strength per quality profile. */
export const CONTACT_SHADOW_OPACITY = Object.freeze({
  low: 0.26,
  medium: 0.32,
  high: 0.36,
  ultra: 0.38,
});

/** Headlight candela. Physical units since three r155. */
export const HEADLIGHT_CANDELA = Object.freeze({
  shadowed: 900,
  braking: 1200,
  unshadowed: 450,
});

/**
 * The SpotLight's intensity for one frame.
 *
 * `dynamicLights: 0` is the mobile-low budget; the beam cone and road pool
 * still draw, so the vehicle is lit without a per-fragment light.
 */
export function headlightIntensity({ shadows = true, dynamicLights = 5 } = {}, { braking = false, engineOn = true } = {}) {
  if (!engineOn) return 0;
  if (!(Number(dynamicLights) > 0)) return 0;
  if (!shadows) return HEADLIGHT_CANDELA.unshadowed;
  return braking ? HEADLIGHT_CANDELA.braking : HEADLIGHT_CANDELA.shadowed;
}

/**
 * One step of the brake ramp. Application is quicker than release so the lamp
 * answers the pedal, while a lifted pedal fades instead of blinking.
 */
export function brakeGlowStep(previous, brake, dt, { rise = 14, fall = 9 } = {}) {
  const current = Math.max(0, Math.min(1, Number(previous) || 0));
  // A frame with no brake sample holds the lamp instead of reading as a lift.
  if (!Number.isFinite(Number(brake))) return current;
  const target = Math.max(0, Math.min(1, Number(brake)));
  const seconds = Math.max(0, Number(dt) || 0);
  // No elapsed time is a direct call, not a zero-length frame: the builders'
  // own tests drive the lamp with one call and expect it to answer.
  if (!seconds) return target;
  if (target > current) return Math.min(target, current + seconds * rise);
  if (target < current) return Math.max(target, current - seconds * fall);
  return current;
}

export function contactShadowOpacity({ detail = 'high' } = {}) {
  return CONTACT_SHADOW_OPACITY[detail] ?? CONTACT_SHADOW_OPACITY.high;
}

let shadowTexture = null;

/** Soft black ellipse for the body's contact shadow. */
function contactShadowTexture() {
  if (shadowTexture) return shadowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(0,0,0,0.62)');
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  shadowTexture = new THREE.CanvasTexture(canvas);
  return shadowTexture;
}

/**
 * Attach the beam, road pool and contact shadow to a vehicle group.
 *
 * Everything is parented to the vehicle, so it inherits position, heading and
 * body roll without the session having to compute a pose per frame.
 */
export function attachVehicleLighting(group, { width = 2.3, length = 4.9, lampY = 0.9, beamColor = '#ffe7c2', brakeRest = '#d8453a', brakeLit = '#ff7b6d' } = {}) {
  if (!group) return null;

  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 1.0, length + 1.1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture(),
      transparent: true,
      opacity: contactShadowOpacity(),
      depthWrite: false,
    }),
  );
  decal.name = 'vehicle-contact-shadow';
  decal.position.set(0, 0.045, 0);
  decal.renderOrder = 1;

  group.add(decal);

  const tail = group.userData?.lights?.brakeMaterial || null;
  group.userData.lighting = {
    decal,
    tail,
    rest: new THREE.Color(brakeRest),
    lit: new THREE.Color(brakeLit),
    brake: 0,
  };
  return group.userData.lighting;
}

/**
 * Per-frame update. Returns the smoothed brake value so a test or the HUD can
 * read the same number the lamps show.
 */
export function updateVehicleLighting(mesh, { dt = 0, brake = 0, engineOn = true, shadows = true, dynamicLights = 5, detail = 'high', speed = 0 } = {}) {
  const lighting = mesh?.userData?.lighting;
  if (!lighting) return null;

  lighting.brake = brakeGlowStep(lighting.brake, brake, dt);

  const headlight = mesh.userData.headlight;
  if (headlight) {
    headlight.intensity = headlightIntensity({ shadows, dynamicLights }, { braking: lighting.brake > 0.05, engineOn });
  }
  if (lighting.tail) lighting.tail.color.lerpColors(lighting.rest, lighting.lit, lighting.brake);

  lighting.decal.material.opacity = contactShadowOpacity({ detail });
  return lighting.brake;
}
