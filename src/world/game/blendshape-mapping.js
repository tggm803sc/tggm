/**
 * TGG Humanoid Base — Blendshape Mapping
 *
 * Maps the 24 Studio 2026 face controls to ARKit 52 blendshapes and custom
 * blendshapes on the TGG Humanoid Base mesh.
 *
 * ARKit 52 blendshape reference:
 * https://developer.apple.com/documentation/arkit/arfaceanchor/blendshapelocation
 */

// ARKit 52 blendshape names (standard)
export const ARKIT_BLENDSHAPES = Object.freeze([
  // Eye
  'eyeBlinkLeft', 'eyeLookDownLeft', 'eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookUpLeft',
  'eyeBlinkRight', 'eyeLookDownRight', 'eyeLookInRight', 'eyeLookOutRight', 'eyeLookUpRight',
  // Brow
  'browDownLeft', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight',
  // Cheek / Nose
  'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
  'noseSneerLeft', 'noseSneerRight',
  // Jaw
  'jawOpen', 'jawForward', 'jawLeft', 'jawRight',
  // Mouth
  'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthLeft', 'mouthRight',
  'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight',
  'mouthDimpleLeft', 'mouthDimpleRight', 'mouthStretchLeft', 'mouthStretchRight',
  'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper',
  'mouthPressLeft', 'mouthPressRight',
  'mouthLowerDownLeft', 'mouthLowerDownRight',
  'mouthUpperUpLeft', 'mouthUpperUpRight',
  // Tongue
  'tongueOut',
]);

// Custom blendshapes for TGG Humanoid (beyond ARKit 52)
// Structural blendshapes (change base geometry, not expressions)
export const CUSTOM_BLENDSHAPES = Object.freeze([
  // Face structure
  'jawWidth',          // Structural jaw width (not jawOpen expression)
  'cheekWidth',        // Structural cheek width (not cheekPuff expression)
  'foreheadWidth',     // Forehead width
  'foreheadHeight',    // Forehead height
  'chinWidth',         // Chin width
  'chinHeight',        // Chin height
  // Eyes
  'eyeSpacing',        // Eye spacing (interpupillary distance)
  'eyeSize',           // Eye size (palpebral fissure height)
  'eyeAngle',          // Eye angle (canthal tilt)
  // Nose
  'noseLength',        // Nose length
  'noseWidth',         // Nose width
  'noseBridgeWidth',   // Nose bridge width
  'noseTipWidth',      // Nose tip width
  'noseTipHeight',     // Nose tip height
  'nostrilWidth',      // Nostril width
  // Mouth
  'mouthWidth',        // Mouth width (structural)
  'lipThickness',      // Lip thickness
  'upperLipHeight',    // Upper lip height
  'lowerLipHeight',    // Lower lip height
  'smileWidth',        // Smile width (resting)
  // Ears
  'earSize',           // Ear size
  'earAngle',          // Ear angle
  'earProtrusion',     // Ear protrusion
  // Hairline
  'hairline',          // Hairline recession
]);

/**
 * Complete blendshape map: 24 Studio 2026 controls → blendshape weights
 *
 * Each mapping defines:
 * - target: blendshape name(s) to drive
 * - scale: multiplier for the control value (0-1 range)
 * - offset: additive offset
 * - invert: whether to invert the control direction
 *
 * NOTE: Structural controls use structural blendshapes (jawWidth, cheekWidth, etc.)
 * Expression presets use ARKit expression blendshapes (jawOpen, cheekPuff, etc.)
 * This separation ensures face shape changes persist while expressions animate on top.
 */
export const FACE_CONTROL_TO_BLENDSHAPE = Object.freeze({
  // Face structure (6) — structural blendshapes
  jawWidth:       { targets: ['jawWidth'],                scale: 0.8, offset: 0, invert: false },
  cheek:          { targets: ['cheekWidth'],              scale: 0.8, offset: 0, invert: false },
  foreheadWidth:  { targets: ['foreheadWidth'],           scale: 0.8, offset: 0, invert: false },
  foreheadHeight: { targets: ['foreheadHeight'],          scale: 0.8, offset: 0, invert: false },
  chinWidth:      { targets: ['chinWidth'],               scale: 0.8, offset: 0, invert: false },
  chinHeight:     { targets: ['chinHeight'],              scale: 0.8, offset: 0, invert: false },

  // Eyes (3) — structural blendshapes
  eyeSpacing:     { targets: ['eyeSpacing'],              scale: 0.8, offset: 0, invert: false },
  eyeSize:        { targets: ['eyeSize'],                 scale: 0.8, offset: 0, invert: false },
  eyeAngle:       { targets: ['eyeAngle'],                scale: 0.8, offset: 0, invert: false },

  // Nose (6) — structural blendshapes
  noseLength:     { targets: ['noseLength'],              scale: 0.8, offset: 0, invert: false },
  noseWidth:      { targets: ['noseWidth'],               scale: 0.8, offset: 0, invert: false },
  noseBridgeWidth:{ targets: ['noseBridgeWidth'],         scale: 0.8, offset: 0, invert: false },
  noseTipWidth:   { targets: ['noseTipWidth'],            scale: 0.8, offset: 0, invert: false },
  noseTipHeight:  { targets: ['noseTipHeight'],           scale: 0.8, offset: 0, invert: false },
  nostrilWidth:   { targets: ['nostrilWidth'],            scale: 0.8, offset: 0, invert: false },

  // Mouth (5) — structural blendshapes
  mouthWidth:     { targets: ['mouthWidth'],              scale: 0.8, offset: 0, invert: false },
  lipThickness:   { targets: ['lipThickness'],            scale: 0.8, offset: 0, invert: false },
  upperLipHeight: { targets: ['upperLipHeight'],          scale: 0.8, offset: 0, invert: false },
  lowerLipHeight: { targets: ['lowerLipHeight'],          scale: 0.8, offset: 0, invert: false },
  smileWidth:     { targets: ['smileWidth'],              scale: 0.8, offset: 0, invert: false },

  // Ears (3) — structural blendshapes
  earSize:        { targets: ['earSize'],                 scale: 0.8, offset: 0, invert: false },
  earAngle:       { targets: ['earAngle'],                scale: 0.8, offset: 0, invert: false },
  earProtrusion:  { targets: ['earProtrusion'],           scale: 0.8, offset: 0, invert: false },

  // Hairline (1) — structural blendshape
  hairline:       { targets: ['hairline'],                scale: 1.0, offset: 0, invert: false },
});

/**
 * Expression presets mapped to blendshape weights
 */
export const EXPRESSION_PRESETS = Object.freeze({
  neutral: {},
  smile: {
    mouthSmileLeft: 0.8,
    mouthSmileRight: 0.8,
    cheekPuff: 0.3,
    eyeLookDownLeft: 0.1,
    eyeLookDownRight: 0.1,
  },
  frown: {
    mouthFrownLeft: 0.7,
    mouthFrownRight: 0.7,
    browDownLeft: 0.5,
    browInnerUp: -0.3,
  },
  surprised: {
    eyeBlinkLeft: -0.5,
    eyeBlinkRight: -0.5,
    browInnerUp: 1.0,
    browOuterUpLeft: 0.8,
    browOuterUpRight: 0.8,
    jawOpen: 0.4,
    mouthUpperUpLeft: 0.3,
    mouthUpperUpRight: 0.3,
  },
  thinking: {
    browInnerUp: 0.4,
    browOuterUpLeft: -0.2,
    browOuterUpRight: 0.3,
    mouthFunnel: 0.2,
    eyeLookUpLeft: 0.2,
    eyeLookUpRight: 0.2,
  },
  listen: {
    browInnerUp: 0.3,
    eyeLookInLeft: 0.2,
    eyeLookInRight: 0.2,
    mouthPressLeft: 0.2,
    mouthPressRight: 0.2,
  },
  angry: {
    browDownLeft: 0.8,
    browOuterUpLeft: -0.3,
    browOuterUpRight: -0.3,
    eyeLookDownLeft: 0.3,
    eyeLookDownRight: 0.3,
    mouthFrownLeft: 0.5,
    mouthFrownRight: 0.5,
    noseSneerLeft: 0.4,
    noseSneerRight: 0.4,
  },
  sad: {
    browInnerUp: 0.6,
    browDownLeft: 0.2,
    mouthFrownLeft: 0.6,
    mouthFrownRight: 0.6,
    mouthLowerDownLeft: 0.3,
    mouthLowerDownRight: 0.3,
    eyeLookDownLeft: 0.3,
    eyeLookDownRight: 0.3,
  },
  confident: {
    mouthSmileLeft: 0.4,
    mouthSmileRight: 0.4,
    browOuterUpLeft: 0.3,
    browOuterUpRight: 0.3,
    eyeLookOutLeft: 0.1,
    eyeLookOutRight: 0.1,
    cheekPuff: 0.1,
  },
  tired: {
    eyeBlinkLeft: 0.4,
    eyeBlinkRight: 0.4,
    browInnerUp: 0.2,
    mouthLowerDownLeft: 0.2,
    mouthLowerDownRight: 0.2,
    cheekPuff: 0.1,
  },
});

/**
 * Compute blendshape weights from 24 face rig controls.
 *
 * @param {Object} faceRig - The 24 control values (0-1 normalized from min/max)
 * @param {string} expression - Expression preset name
 * @returns {Object} Map of blendshapeName -> weight (0-1)
 */
export function computeBlendshapes(faceRig = {}, expression = 'neutral') {
  const weights = {};

  // Base from expression preset
  const preset = EXPRESSION_PRESETS[expression] || EXPRESSION_PRESETS.neutral;
  Object.entries(preset).forEach(([name, value]) => {
    weights[name] = value;
  });

  // Apply face rig controls
  Object.entries(FACE_CONTROL_TO_BLENDSHAPE).forEach(([control, mapping]) => {
    const value = faceRig[control];
    if (value === undefined) return;

    // Normalize control value from its min/max range to 0-1
    // This assumes faceRig values are already normalized to 0-1 by the studio
    const normalized = Math.max(0, Math.min(1, value));

    mapping.targets.forEach(target => {
      const existing = weights[target] || 0;
      const contribution = mapping.offset + mapping.scale * (mapping.invert ? (1 - normalized) : normalized);
      weights[target] = Math.max(0, Math.min(1, existing + contribution));
    });
  });

  return weights;
}

/**
 * Apply blendshape weights to a humanoid figure.
 *
 * @param {Object} figure - Figure returned by createAuthoredFigure
 * @param {Object} weights - Blendshape name -> weight map
 */
export function applyBlendshapes(figure, weights) {
  if (!figure?.isHumanoidBase || !figure.setBlendshapes) {
    console.warn('[blendshape] Figure does not support blendshapes');
    return;
  }
  figure.setBlendshapes(weights);
}

/**
 * Get the list of all supported blendshape names.
 */
export function getAllBlendshapeNames() {
  return [...ARKIT_BLENDSHAPES, ...CUSTOM_BLENDSHAPES];
}

/**
 * Validate that a GLB has the expected blendshapes.
 *
 * @param {Object} morphTargetDictionary - From skinnedMesh.morphTargetDictionary
 * @returns {Object} { hasArkit: number, hasCustom: number, missing: string[] }
 */
export function validateBlendshapes(morphTargetDictionary = {}) {
  const available = Object.keys(morphTargetDictionary);
  const hasArkit = ARKIT_BLENDSHAPES.filter(b => available.includes(b)).length;
  const hasCustom = CUSTOM_BLENDSHAPES.filter(b => available.includes(b)).length;
  const missing = [...ARKIT_BLENDSHAPES, ...CUSTOM_BLENDSHAPES].filter(b => !available.includes(b));
  return { hasArkit, hasCustom, missing, total: available.length };
}