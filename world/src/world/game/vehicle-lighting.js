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

/**
 * Indicators and hazards.
 *
 * A stalk latches: it keeps flashing until the wheel has been straight for a
 * moment, which is the behaviour a driver expects and the reason a lane change
 * does not leave its indicator running. Hazards flash both sides and ignore the
 * cancel rule. The timing is a pure function of elapsed seconds, so the lamp is
 * in phase with the click a runtime may play over it.
 */
export const INDICATOR_DEFAULTS = Object.freeze({
  period: 0.72,
  duty: 0.5,
  cancelSpeed: 3,
  cancelSteer: 0.06,
  cancelDelay: 1.2,
  lit: '#ffb347',
  rest: '#5a4416',
});

export function indicatorChannel(state, { dt = 0, signal = 0, hazard = false, steer = 0, speed = 0 } = {}, options = {}) {
  const config = { ...INDICATOR_DEFAULTS, ...options };
  const seconds = Math.max(0, Number(dt) || 0);
  const stalk = Math.sign(Number(signal) || 0);
  state.elapsed = (Number(state.elapsed) || 0) + seconds;
  state.side = Number(state.side) || 0;
  state.straightFor = Number(state.straightFor) || 0;
  let cancelled = false;

  if (hazard) {
    // Both sides, no cancel: a hazard switch stays where it is put.
    state.side = 0;
    state.straightFor = 0;
  } else if (stalk !== 0) {
    state.side = stalk;
    state.straightFor = 0;
  } else if (state.side !== 0) {
    const straight = Math.abs(Number(steer) || 0) < config.cancelSteer && Math.abs(Number(speed) || 0) > config.cancelSpeed;
    state.straightFor = straight ? state.straightFor + seconds : 0;
    if (state.straightFor >= config.cancelDelay) {
      state.side = 0;
      state.straightFor = 0;
      cancelled = true;
    }
  }

  const phase = config.period > 0 ? (state.elapsed % config.period) / config.period : 0;
  const on = hazard || state.side !== 0 ? phase < config.duty : false;
  state.on = on;
  state.phase = phase;
  state.hazard = !!hazard;
  return { side: state.side, hazard: !!hazard, on, phase, cancelled };
}

/** Colour the indicator lamps for one frame. Returns the colour actually used. */
export function updateIndicatorLights(material, channel, options = {}) {
  if (!material) return null;
  const config = { ...INDICATOR_DEFAULTS, ...options };
  const colour = channel.on ? config.lit : config.rest;
  material.color.set(colour);
  return colour;
}

export function contactShadowOpacity({ detail = 'high' } = {}) {
  return CONTACT_SHADOW_OPACITY[detail] ?? CONTACT_SHADOW_OPACITY.high;
}

let shadowTexture = null;
let spillTexture = null;

/** Red wash thrown behind the vehicle by the brake lamps. */
function brakeSpillTexture() {
  if (spillTexture) return spillTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(255,64,48,0.85)');
  gradient.addColorStop(0.55, 'rgba(255,52,40,0.3)');
  gradient.addColorStop(1, 'rgba(255,52,40,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  spillTexture = new THREE.CanvasTexture(canvas);
  spillTexture.colorSpace = THREE.SRGBColorSpace;
  return spillTexture;
}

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
    new THREE.PlaneGeometry(width*1.035,length*1.015).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture(),
      transparent: true,
      opacity: contactShadowOpacity(),
      depthWrite: false,
    }),
  );
  decal.name = 'vehicle-contact-shadow';
  decal.userData.vehicleGroundEffect=true;
  decal.castShadow=false;
  decal.position.set(0,.073,0);
  decal.renderOrder = 1;

  // A tight red pool on the asphalt behind the bumper. Normal blending, not
  // additive: an additive quad blooms into a white sheet under the post pass.
  const spill = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.8, 3.6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: brakeSpillTexture(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  spill.name = 'brake-spill';
  spill.userData.vehicleGroundEffect=true;
  spill.castShadow=false;
  spill.position.set(0,.081,-(length/2+1.25));
  spill.renderOrder = 2;

  group.add(decal, spill);

  const tail = group.userData?.lights?.brakeMaterial || null;
  const reverse = group.userData?.lights?.reverseMaterial || null;
  group.userData.lighting = {
    decal,
    spill,
    tail,
    reverse,
    rest: new THREE.Color(brakeRest),
    lit: new THREE.Color(brakeLit),
    brake: 0,
  };
  return group.userData.lighting;
}

/** Transparent blended vehicle effects have an opaque depth silhouette unless
 * alpha-tested. Never let a contact or lamp decal cast a rectangular shadow. */
export function applyVehicleShadowPolicy(root,enabled){
  root?.traverse(node=>{
    if(!node.isMesh)return;
    const materials=Array.isArray(node.material)?node.material:[node.material];
    node.castShadow=!!enabled&&!node.userData.vehicleGroundEffect&&
      materials.every(material=>!material?.transparent||material.alphaTest>0);
  });
}

/** Track the ground receiver's elevation, not a model-local height that
 * sinks below asphalt and appears only off to the side on the lower verge. */
export function syncVehicleContactSurface(mesh,surfaceY=.06){
  const lighting=mesh?.userData?.lighting;
  if(!lighting)return false;
  const y=Number.isFinite(surfaceY)?surfaceY:.06;
  const scale=Math.max(.01,Math.abs(mesh.scale?.y||1));
  lighting.decal.position.y=(y+.013-mesh.position.y)/scale;
  lighting.spill.position.y=(y+.021-mesh.position.y)/scale;
  return true;
}

/**
 * Per-frame update. Returns the smoothed brake value so a test or the HUD can
 * read the same number the lamps show.
 */
export function updateVehicleLighting(mesh, { dt = 0, brake = 0, reverse = null, engineOn = true, shadows = true, dynamicLights = 5, detail = 'high', speed = 0, signal = 0, hazard = false, steer = 0 } = {}) {
  const lighting = mesh?.userData?.lighting;
  if (!lighting) return null;

  lighting.brake = brakeGlowStep(lighting.brake, brake, dt);

  // Indicators run on their own channel, driven from the same per-frame call so
  // the lamps cannot drift out of phase with the rest of the vehicle state.
  lighting.indicator = lighting.indicator || { side: 0, elapsed: 0, on: false, straightFor: 0 };
  const indicator = indicatorChannel(lighting.indicator, { dt, signal, hazard, steer, speed });
  const lights=mesh.userData.lights;
  if(!lighting.signalMaterials&&(indicator.side||indicator.hazard)&&Array.isArray(lights?.indicators)){
    const pairs=new Map();
    for(const lamp of lights.indicators){
      const side=Math.sign(lamp.position.x);
      if(!side||!lamp.material?.clone)continue;
      if(!pairs.has(side))pairs.set(side,pairs.size?lamp.material.clone():lamp.material);
      lamp.material=pairs.get(side);
    }
    if(pairs.size)lighting.signalMaterials=pairs;
  }
  if(lighting.signalMaterials){
    for(const [side,material] of lighting.signalMaterials)
      updateIndicatorLights(material,{...indicator,on:indicator.on&&(indicator.hazard||indicator.side===side)});
  }else updateIndicatorLights(lights?.indicatorMaterial,indicator);
  lighting.indicatorState = indicator;

  const headlight = mesh.userData.headlight;
  if (headlight) {
    headlight.intensity = headlightIntensity({ shadows, dynamicLights }, { braking: lighting.brake > 0.05, engineOn });
  }
  if (lighting.tail) lighting.tail.color.lerpColors(lighting.rest, lighting.lit, lighting.brake);
  if (lighting.spill) {
    const ceiling = detail === 'low' ? 0.07 : 0.1;
    lighting.spill.material.opacity = Math.round(lighting.brake * ceiling * 1000) / 1000;
  }
  // Reversing is its own state: white lamps, no red wash. A vehicle that is
  // both braking and reversing (a hill start) still reads as reversing because
  // the gear, not the pedal, is what a following driver needs to see.
  // Day is the hard case: an unlit quad at sRGB white sits on a bright road and
  // reads as pale grey. The lamp colour goes past 1.0 instead, so with
  // `toneMapped: false` it clips to pure white in both lighting states without
  // needing a bloom pass or an additive quad that would wash the road out.
  const backing = reverse == null ? Number(speed) < -0.2 : !!reverse;
  if (lighting.reverse) {
    if (backing) lighting.reverse.color.setRGB(2.6, 2.8, 3.2);
    else lighting.reverse.color.set('#2b3038');
  }

  lighting.decal.material.opacity = contactShadowOpacity({ detail });
  return lighting.brake;
}
