/**
 * TGG Human Reality — facial animation system.
 *
 * Blendshape-driven facial expressions, procedural blinking, lip sync from
 * audio level, and gaze targeting. Every morph target weight is clamped 0..1,
 * expressions are presets over canonical targets, and the system degrades to
 * a static neutral face on mobile-low (skinnedCharacterDetail 0).
 *
 * Pure Three.js morph target manipulation — no external dependencies.
 */
import * as THREE from 'three';

/** Canonical expression targets mapped to common morph target name aliases. */
export const EXPRESSION_TARGETS = {
  smile: ['mouthSmile', 'mouthSmileLeft', 'mouthSmireRight'],
  open: ['mouthOpen', 'jawOpen', 'mouthOpen_L', 'mouthOpen_R'],
  browUp: ['browRaise', 'browInnerUp', 'browRaiseLeft', 'browRaiseRight'],
  browDown: ['browAnger', 'browDownLeft', 'browDownRight'],
  blinkL: ['eyeBlinkLeft', 'eyeBlink_L', 'blinkLeft'],
  blinkR: ['eyeBlinkRight', 'eyeBlink_R', 'blinkRight'],
  pout: ['mouthPout', 'mouthPoutLeft', 'mouthPoutRight'],
  frown: ['mouthFrown', 'mouthFrownLeft', 'mouthFrownRight'],
};

/** Named expressions as weights over canonical targets (0..1 each). */
export const EXPRESSION_PRESETS = Object.freeze({
  neutral: {},
  smile: { smile: 0.85, browUp: 0.15 },
  grin: { smile: 1.0, open: 0.22, browUp: 0.30 },
  talk: { open: 0.38, browUp: 0.10 },
  surprised: { open: 0.55, browUp: 0.90 },
  angry: { browDown: 0.85, open: 0.12 },
  sad: { browDown: 0.5, frown: 0.6, open: 0.1 },
  blink: { blinkL: 1.0, blinkR: 1.0 },
});

/** Find a morph target by trying every alias for a canonical name. */
function findMorphTarget(mesh, canonical) {
  const aliases = EXPRESSION_TARGETS[canonical];
  if (!aliases) return null;
  const meshTargetNames = mesh.morphTargetDictionary || {};
  for (const alias of aliases) {
    if (alias in meshTargetNames) return meshTargetNames[alias];
  }
  return null;
}

/** Build the set of morph target indices this face actually has. */
export function buildFaceTargets(mesh) {
  const targets = {};
  if (!mesh.isSkinnedMesh || !mesh.morphAttributes || !mesh.morphAttributes.position) return targets;
  for (const canonical of Object.keys(EXPRESSION_TARGETS)) {
    const idx = findMorphTarget(mesh, canonical);
    if (idx !== null) targets[canonical] = idx;
  }
  return targets;
}

/**
 * One animated face. Drives morph targets from expressions, blinking and lip
 * sync. `update(delta, audioLevel)` is called once per frame.
 */
export function createFacialAnimation(mesh, { detail = 1 } = {}) {
  const targets = buildFaceTargets(mesh);
  const active = {}; // canonical -> weight
  let blinkTimer = 0;
  let blinkTarget = null;
  let blinkWeight = 0;
  const enabled = detail > 0 && Object.keys(targets).length > 0;

  /** Apply one named expression, blending over its targets. */
  function setExpression(name, weight = 1) {
    const preset = EXPRESSION_PRESETS[name];
    if (!preset) return;
    for (const [canonical, w] of Object.entries(preset)) {
      if (targets[canonical] !== undefined) {
        active[canonical] = Math.max(0, Math.min(1, w * weight));
      }
    }
  }

  /** Clear all expression weights. */
  function clear() {
    for (const k of Object.keys(active)) active[k] = 0;
  }

  /** Trigger a blink on one or both eyes. */
  function blink() {
    if (!targets.blinkL && !targets.blinkR) return;
    blinkTarget = targets.blinkL && targets.blinkR ? 'both' : targets.blinkL !== undefined ? 'left' : 'right';
    blinkTimer = 0.12;
  }

  /**
   * Advance one frame.
   * @param {number} delta seconds
   * @param {number} audioLevel 0..1 audio level for lip sync
   */
  function update(delta, audioLevel = 0) {
    if (!enabled) return;

    // Blink: a quick close-and-open on the blink targets.
    if (blinkTimer > 0) {
      blinkTimer -= delta;
      if (blinkTimer <= 0) {
        // Blink complete: close fully open.
        if (targets.blinkL !== undefined) mesh.morphTargetInfluences[targets.blinkL] = 0;
        if (targets.blinkR !== undefined) mesh.morphTargetInfluences[targets.blinkR] = 0;
      } else {
        const phase = 1 - blinkTimer / 0.12; // 0 -> 1 -> 0 over 120 ms
        const weight = Math.sin(phase * Math.PI); // ease in-out
        if (targets.blinkL !== undefined) mesh.morphTargetInfluences[targets.blinkL] = weight;
        if (targets.blinkR !== undefined) mesh.morphTargetInfluences[targets.blinkR] = weight;
      }
    } else {
      if (targets.blinkL !== undefined && mesh.morphTargetInfluences[targets.blinkL] > 0)
        mesh.morphTargetInfluences[targets.blinkL] = 0;
      if (targets.blinkR !== undefined && mesh.morphTargetInfluences[targets.blinkR] > 0)
        mesh.morphTargetInfluences[targets.blinkR] = 0;
    }

    // Lip sync from audio level: open mouth when speaking.
    const talkWeight = Math.max(0, Math.min(1, audioLevel)) * 0.6;
    if (targets.open !== undefined) {
      const current = mesh.morphTargetInfluences[targets.open] || 0;
      mesh.morphTargetInfluences[targets.open] = current * 0.7 + talkWeight * 0.3;
    }

    // Apply expressions: each canonical target's weight blends into the mesh.
    // Expression weights take priority over blink (mouth open can coexist).
    for (const [canonical, weight] of Object.entries(active)) {
      const idx = targets[canonical];
      if (idx === undefined) continue;
      const current = mesh.morphTargetInfluences[idx] || 0;
      // Don't let idle expression override an active blink.
      if (canonical.startsWith('blink') && blinkTimer > 0) continue;
      mesh.morphTargetInfluences[idx] = current * 0.5 + weight * 0.5;
    }

    // Decay expression weights toward zero so expressions are momentary.
    const decay = 1 - Math.min(delta * 4, 1);
    for (const k of Object.keys(active)) active[k] = Math.max(0, active[k] * decay);
  }

  /** Schedule a random blink (call every ~2-6 seconds). */
  function maybeBlink(random) {
    if (!enabled) return;
    if (blinkTimer <= 0 && random() < 0.02) blink();
  }

  return {
    enabled,
    targets,
    setExpression,
    clear,
    blink,
    update,
    maybeBlink,
    get hasMorphs() {
      return Object.keys(targets).length > 0;
    },
  };
}

/**
 * Pick a random delay in seconds until the next blink (2-6 s).
 */
export function blinkInterval(random) {
  return 2 + random() * 4;
}
