/**
 * Character pipeline: authored GLB first, sculpted procedural fallback.
 *
 * The world ships without authored character art and without a network for it,
 * so this module is deliberately built around the case where the GLB is absent,
 * unreadable or broken. Every entry point either returns a structured result or
 * resolves with the procedural character — nothing here rejects, because a
 * character that fails to load must never leave an empty node in a cutscene.
 *
 * What this pipeline does NOT do: it does not make procedural geometry into
 * authored art. `isAuthored` is the single source of truth for that, and the
 * HUD/reporting should read it rather than describing the fallback as a
 * production-quality character.
 */
import * as THREE from 'three';
import { inspectSkinWeights } from '../../character/rig.js';
import {
  buildStudioCharacter,
  isStudioCharacter,
  setStudioExpression,
  updateStudioFace,
} from './character-2026.js';

/** Canonical humanoid slots and the names real exporters actually use. */
export const HUMANOID_SLOTS = {
  hips: ['hips', 'pelvis', 'root'],
  spine: ['spine', 'spine1', 'spine01'],
  chest: ['chest', 'spine2', 'upperchest', 'spine02'],
  neck: ['neck'],
  head: ['head'],
  shoulderL: ['leftshoulder', 'shoulderl', 'lclavicle', 'claviclel', 'leftclavicle'],
  shoulderR: ['rightshoulder', 'shoulderr', 'rclavicle', 'clavicler', 'rightclavicle'],
  upperArmL: ['leftupperarm', 'upperarml', 'lupperarm', 'larm', 'leftarm'],
  upperArmR: ['rightupperarm', 'upperarmr', 'rupperarm', 'rarm', 'rightarm'],
  lowerArmL: ['leftlowerarm', 'lowerarml', 'llowerarm', 'lforearm', 'leftforearm'],
  lowerArmR: ['rightlowerarm', 'lowerarmr', 'rlowerarm', 'rforearm', 'rightforearm'],
  handL: ['lefthand', 'handl', 'lhand'],
  handR: ['righthand', 'handr', 'rhand'],
  upperLegL: ['leftupperleg', 'upperlegl', 'lupperleg', 'lthigh', 'leftthigh', 'leftupleg'],
  upperLegR: ['rightupperleg', 'upperlegr', 'rupperleg', 'rthigh', 'rightthigh', 'rightupleg'],
  // Mixamo names the shin "LeftLeg"/"RightLeg" under "LeftUpLeg", so these
  // aliases only ever match a rig that also has the upper-leg bone above.
  lowerLegL: ['leftlowerleg', 'lowerlegl', 'llowerleg', 'lcalf', 'lshin', 'leftshin', 'leftleg'],
  lowerLegR: ['rightlowerleg', 'lowerlegr', 'rlowerleg', 'rcalf', 'rshin', 'rightshin', 'rightleg'],
  footL: ['leftfoot', 'footl', 'lfoot'],
  footR: ['rightfoot', 'footr', 'rfoot'],
};

/** Slots without which a clip will visibly tear a character apart. */
export const REQUIRED_SLOTS = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'upperArmL', 'upperArmR', 'lowerArmL', 'lowerArmR', 'handL', 'handR',
  'upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR', 'footL', 'footR',
];

/** Every clip the game state machine may ask for. */
export const CHARACTER_CLIPS = [
  'idle', 'walk', 'run', 'talk', 'sit', 'wave', 'enter_vehicle', 'exit_vehicle',
];

/** Morph target names used for facial expression, per common exporter. */
export const EXPRESSION_TARGETS = {
  smile: ['mouthSmile', 'mouthSmileLeft', 'mouthSmileRight'],
  open: ['mouthOpen', 'jawOpen'],
  browUp: ['browRaise', 'browInnerUp', 'browRaiseLeft', 'browRaiseRight'],
  browDown: ['browAnger', 'browDownLeft', 'browDownRight'],
  blinkL: ['eyeBlinkLeft', 'eyeBlink_L', 'blinkLeft'],
  blinkR: ['eyeBlinkRight', 'eyeBlink_R', 'blinkRight'],
};

/** Named expressions as weights over the canonical targets. */
export const EXPRESSION_PRESETS = {
  neutral: {},
  smile: { smile: 0.85, browUp: 0.15 },
  grin: { smile: 1, open: 0.22, browUp: 0.3 },
  talk: { open: 0.38, browUp: 0.1 },
  surprised: { open: 0.55, browUp: 0.9 },
  angry: { browDown: 0.85, open: 0.12 },
  blink: { blinkL: 1, blinkR: 1 },
};

function normalizeBoneName(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function collectBones(root) {
  const bones = [];
  root?.traverse?.((node) => {
    if (node?.isBone) bones.push(node);
  });
  return bones;
}

function collectSkinnedMeshes(root) {
  const meshes = [];
  root?.traverse?.((node) => {
    if (node?.isSkinnedMesh) meshes.push(node);
  });
  return meshes;
}

/**
 * Map a rig's bones onto the canonical humanoid slots.
 * Missing slots are reported, never guessed from hierarchy position.
 */
export function inferHumanoidBones(root) {
  const bones = collectBones(root);
  const byName = new Map();
  for (const bone of bones) byName.set(normalizeBoneName(bone.name), bone);

  const slots = {};
  const missing = [];
  for (const [slot, aliases] of Object.entries(HUMANOID_SLOTS)) {
    const hit = aliases.map((alias) => byName.get(alias)).find(Boolean);
    if (hit) slots[slot] = hit;
    else missing.push(slot);
  }
  return { bones, slots, missing, byName };
}

/**
 * Validate a loaded character before it is allowed on screen.
 *
 * Returns a structured verdict instead of throwing: `ok` gates the authored
 * path, `errors` explain a rejection, `warnings` are quality problems that do
 * not stop the model from rendering.
 */
export function validateCharacter(root, { animations = [] } = {}) {
  const errors = [];
  const warnings = [];
  const meshes = collectSkinnedMeshes(root);
  const { bones, slots, missing } = inferHumanoidBones(root);

  if (!root) {
    return {
      ok: false,
      errors: ['no character root'],
      warnings,
      skeleton: null,
      bones: [],
      meshes: [],
      slots: {},
      missing: [...REQUIRED_SLOTS],
      clips: [],
      stats: null,
    };
  }

  if (!meshes.length) {
    errors.push('the root contains no SkinnedMesh, so nothing will deform');
  }
  if (!bones.length) {
    errors.push('the rig contains no bones');
  }

  const missingRequired = REQUIRED_SLOTS.filter((slot) => !slots[slot]);
  if (missingRequired.length) {
    errors.push(`missing required humanoid bones: ${missingRequired.join(', ')}`);
  }
  const extraMissing = missing.filter((slot) => !REQUIRED_SLOTS.includes(slot));
  if (extraMissing.length) warnings.push(`optional bones not found: ${extraMissing.join(', ')}`);

  if (bones.length && bones.length < 18) {
    warnings.push(`only ${bones.length} bones: the face and hands will not deform`);
  }

  let skeleton = null;
  const totals = {
    vertices: 0,
    weightedVertices: 0,
    unweightedVertices: 0,
    nonNormalizedVertices: 0,
    maxInfluences: 0,
    bonesUsed: 0,
  };

  for (const mesh of meshes) {
    const label = mesh.name || 'unnamed skinned mesh';
    if (!mesh.skeleton || !mesh.skeleton.bones?.length) {
      errors.push(`${label}: SkinnedMesh has no skeleton`);
      continue;
    }
    if (mesh.skeleton.boneInverses?.length !== mesh.skeleton.bones.length) {
      errors.push(`${label}: inverse bind matrices do not match the bone count`);
    }
    if (!skeleton || skeleton.bones.length < mesh.skeleton.bones.length) skeleton = mesh.skeleton;

    const verdict = inspectSkinWeights(mesh, mesh.skeleton.bones.length);
    errors.push(...verdict.errors.map((error) => `${label}: ${error}`));
    warnings.push(...verdict.warnings.map((warning) => `${label}: ${warning}`));
    totals.vertices += verdict.stats.vertices;
    totals.weightedVertices += verdict.stats.weightedVertices;
    totals.unweightedVertices += verdict.stats.unweightedVertices;
    totals.nonNormalizedVertices += verdict.stats.nonNormalizedVertices;
    totals.maxInfluences = Math.max(totals.maxInfluences, verdict.stats.maxInfluences);
    totals.bonesUsed = Math.max(totals.bonesUsed, verdict.stats.bonesUsed);
  }

  if (totals.maxInfluences > 4) {
    warnings.push(`${totals.maxInfluences} bone influences per vertex: mobile GPUs pay for all of them`);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    skeleton,
    bones,
    meshes,
    slots,
    missing: missingRequired,
    clips: validateClips(animations).names,
    stats: meshes.length ? { ...totals, boneCount: bones.length, meshCount: meshes.length } : null,
  };
}

/** Which known clips a set of glTF animations covers. */
export function validateClips(animations = []) {
  const names = [];
  const missing = [];
  const aliases = {
    idle: ['idle', 'breath', 'stand'],
    walk: ['walk', 'walking'],
    run: ['run', 'jog', 'sprint'],
    talk: ['talk', 'speak', 'conversation'],
    sit: ['sit', 'seated'],
    wave: ['wave', 'greet'],
    enter_vehicle: ['enter_vehicle', 'enter', 'getin'],
    exit_vehicle: ['exit_vehicle', 'exit', 'getout'],
  };
  const present = new Map();
  for (const clip of animations) {
    const key = normalizeBoneName(clip?.name);
    if (key && !present.has(key)) present.set(key, clip);
  }
  for (const [slot, options] of Object.entries(aliases)) {
    const hit = options.map((option) => present.get(normalizeBoneName(option))).find(Boolean);
    if (hit) names.push(slot);
    else missing.push(slot);
  }
  return { names, missing, count: animations.length };
}

/**
 * Crossfading clip player.
 *
 * `update(dt)` is the only clock; the game passes its frame delta. Actions are
 * created lazily so a clip the model does not have costs nothing.
 */
export function createClipPlayer({ mixer, animations = [], clockSource } = {}) {
  const byName = new Map();
  for (const clip of animations) byName.set(normalizeBoneName(clip?.name), clip);

  const actions = new Map();
  const state = { name: null, action: null, timeScale: 1, playing: false };

  function actionFor(name) {
    const key = normalizeBoneName(name);
    if (actions.has(key)) return actions.get(key);
    const clip = byName.get(key);
    if (!clip || !mixer) return null;
    const action = mixer.clipAction(clip);
    action.clampWhenFinished = false;
    actions.set(key, action);
    return action;
  }

  function play(name, { fade = 0.25, loop = THREE.LoopRepeat, timeScale = 1, restart = false } = {}) {
    const next = actionFor(name);
    if (!next) return { ok: false, reason: `no clip named ${name}` };
    const previous = state.action;
    next.reset();
    next.setLoop(loop, loop === THREE.LoopOnce ? 1 : Infinity);
    next.timeScale = timeScale;
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (previous && previous !== next && fade > 0) {
      previous.crossFadeTo(next, fade, false);
    } else if (previous && previous !== next) {
      previous.stop();
    }
    if (restart) next.time = 0;
    state.name = name;
    state.action = next;
    state.timeScale = timeScale;
    state.playing = true;
    return { ok: true, action: next };
  }

  function update(dt) {
    if (!mixer) return 0;
    const delta = Number.isFinite(dt) ? dt * state.timeScale : 0;
    mixer.update(delta);
    return delta;
  }

  function stopAll() {
    for (const action of actions.values()) action.stop();
    state.name = null;
    state.action = null;
    state.playing = false;
  }

  return {
    play,
    update,
    stopAll,
    actionFor,
    get current() { return state.name; },
    get playing() { return state.playing; },
    get actions() { return actions; },
    get clipNames() { return [...new Set(animations.map((clip) => clip?.name).filter(Boolean))]; },
    has(name) { return byName.has(normalizeBoneName(name)); },
    stats() {
      return { clips: byName.size, actions: actions.size, current: state.name };
    },
    clockSource,
  };
}

/**
 * Expression driver: morph targets when the model has them, the sculpted
 * brow/lip handles when it does not. Both paths clamp to [0, 1].
 */
export function createExpressionDriver({ root, fallback = null } = {}) {
  const meshes = [];
  root?.traverse?.((node) => {
    if (node?.isMesh && node.morphTargetDictionary) meshes.push(node);
  });

  const targetFor = (key) => {
    const aliases = EXPRESSION_TARGETS[key] || [];
    for (const mesh of meshes) {
      for (const alias of aliases) {
        const index = mesh.morphTargetDictionary[alias];
        if (Number.isInteger(index)) return { mesh, index };
      }
    }
    return null;
  };

  const weights = new Map();
  let blinkPhase = 0;
  let blinkTime = 0;

  const clamp01 = (value) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

  function applyWeights() {
    for (const [target, weight] of weights) {
      const found = targetFor(target);
      if (found) found.mesh.morphTargetInfluences[found.index] = weight;
    }
  }

  function setExpression(name, weight = 1) {
    const preset = EXPRESSION_PRESETS[name];
    if (!preset) return { ok: false, reason: `unknown expression ${name}`, applied: false };
    const amount = clamp01(weight);
    weights.clear();
    for (const [key, value] of Object.entries(preset)) weights.set(key, clamp01(value * amount));
    applyWeights();
    const applied = meshes.length > 0;
    if (!applied && fallback && isStudioCharacter(fallback)) {
      try {
        setStudioExpression(fallback, name);
      } catch (error) {
        return { ok: false, reason: String(error), applied: false };
      }
    }
    return { ok: true, applied, morphs: applied, expression: name };
  }

  /** Blink at a human frequency without a per-frame random call. */
  function update(dt) {
    if (!meshes.length) {
      if (fallback && isStudioCharacter(fallback)) updateStudioFace(fallback, { dt, blink: true });
      return false;
    }
    blinkTime += Number.isFinite(dt) ? dt : 0;
    blinkPhase = blinkTime % 4.2;
    const closed = blinkPhase > 4.05 ? 1 - Math.min(1, (blinkPhase - 4.05) / 0.07) : 0;
    const open = blinkPhase > 4.12 ? Math.min(1, (blinkPhase - 4.12) / 0.08) : 0;
    const weight = Math.max(0, Math.min(1, closed || open));
    for (const key of ['blinkL', 'blinkR']) {
      const found = targetFor(key);
      if (found) found.mesh.morphTargetInfluences[found.index] = weight;
    }
    return weight > 0;
  }

  return {
    setExpression,
    update,
    get available() { return meshes.length > 0; },
    get meshes() { return meshes; },
    reset() {
      // Zero every expression target, not just the ones the last preset touched:
      // switching from a smile to a blink must not leave the smile behind.
      for (const key of Object.keys(EXPRESSION_TARGETS)) {
        const found = targetFor(key);
        if (found) found.mesh.morphTargetInfluences[found.index] = 0;
      }
      weights.clear();
    },
    stats() {
      return { morphMeshes: meshes.length, fallback: Boolean(fallback), morphs: meshes.length > 0 };
    },
  };
}

/**
 * Distance LOD with hysteresis.
 *
 * A single threshold makes a character pop back and forth when the camera
 * hovers on it; the band below stops that. A single level is legal and simply
 * never swaps, which is what a character with only one authored mesh gets.
 */
export function createLodController({ levels = [], distances = [9, 22], hysteresis = 1.5 } = {}) {
  if (!levels.length) throw new Error('LOD needs at least one level');
  let index = 0;

  function apply(next) {
    index = Math.max(0, Math.min(levels.length - 1, next));
    levels.forEach((level, i) => {
      const node = level?.node || level;
      if (node) node.visible = i === index;
    });
    return index;
  }

  function update(distance) {
    const d = Number.isFinite(distance) ? distance : 0;
    let next = index;
    // Move up only once past threshold + band, down only below threshold - band.
    while (next < levels.length - 1 && d > distances[Math.min(next, distances.length - 1)] + hysteresis) next += 1;
    while (next > 0 && d < distances[Math.min(next - 1, distances.length - 1)] - hysteresis) next -= 1;
    if (next !== index) apply(next);
    return index;
  }

  apply(0);
  return {
    update,
    apply,
    get index() { return index; },
    get level() { return levels[index]; },
    get count() { return levels.length; },
    stats() { return { level: index, of: levels.length, distances: [...distances], hysteresis }; },
  };
}

/**
 * Default loader: dynamic import keeps GLTFLoader out of the test path and out
 * of the bundle for builds that never load an authored character.
 */
async function defaultLoad(url) {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  return loader.loadAsync(url);
}

/**
 * Load a character, or build the sculpted one.
 *
 * Never rejects. `isAuthored` is true only when a real skinned model passed
 * validation, and `errors` always records why it did not.
 */
export async function loadCharacter({
  url = null,
  avatar = {},
  scale = 1,
  detail = 'hero',
  seed,
  load = defaultLoad,
  distances = [9, 22],
  lodDetail = 'hero',
} = {}) {
  const errors = [];
  let authored = null;
  let validated = null;

  if (url) {
    try {
      const gltf = await load(url);
      const root = gltf?.scene || gltf?.scenes?.[0] || null;
      const animations = gltf?.animations || [];
      validated = validateCharacter(root, { animations });
      if (validated.ok) {
        authored = { root, animations, verdict: validated };
      } else {
        errors.push(...validated.errors);
      }
    } catch (error) {
      errors.push(`load failed: ${error?.message || error}`);
    }
  } else {
    errors.push('no authored character supplied');
  }

  if (authored) {
    const root = authored.root;
    const mixer = new THREE.AnimationMixer(root);
    const clips = createClipPlayer({ mixer, animations: authored.animations });
    const expressions = createExpressionDriver({ root });
    const lod = createLodController({ levels: [root], distances, hysteresis: 1.5 });

    return {
      node: root,
      root,
      mixer,
      clips,
      expressions,
      lod,
      isAuthored: true,
      probe: detail,
      errors,
      verdict: validated,
      update(dt = 0, cameraDistance = 0) {
        clips.update(dt);
        expressions.update(dt);
        lod.update(cameraDistance);
      },
      setExpression: expressions.setExpression,
      play: clips.play,
      stats() {
        return {
          authored: true,
          isAuthored: true,
          triangles: validated?.stats?.vertices ?? 0,
          bones: validated?.stats?.boneCount ?? 0,
          clips: clips.stats(),
          lod: lod.stats(),
          errors: [...errors],
          warnings: [...(validated?.warnings || [])],
        };
      },
    };
  }

  // Fallback: the sculpted procedural character. Not authored art, and the
  // flag says so.
  const procedural = buildStudioCharacter(avatar, { scale, detail: lodDetail, seed });
  const node = procedural?.root || procedural?.group || procedural;
  const expressions = createExpressionDriver({ root: null, fallback: procedural });
  const lod = createLodController({ levels: [node], distances, hysteresis: 1.5 });

  return {
    node,
    root: node,
    mixer: null,
    clips: createClipPlayer({ mixer: null, animations: [] }),
    expressions,
    lod,
    procedural,
    isAuthored: false,
    probe: detail,
    errors,
    verdict: validated,
    update(dt = 0, cameraDistance = 0) {
      expressions.update(dt);
      lod.update(cameraDistance);
    },
    setExpression: expressions.setExpression,
    play: () => ({ ok: false, reason: 'procedural fallback has no skinned clips' }),
    stats() {
      return {
        authored: false,
        isAuthored: false,
        clips: { clips: 0, actions: 0, current: null },
        lod: lod.stats(),
        errors: [...errors],
        warnings: [],
      };
    },
  };
}

/** Report exactly which path is live, for the HUD and the release notes. */
export function describeCharacterPath(character) {
  if (!character) return 'none';
  return character.isAuthored ? 'authored (skinned GLB)' : 'procedural fallback';
}
