/**
 * The player's licensed identity asset.
 *
 * One rigged human, one identity, loaded from a file that ships with the app.
 * The procedural Studio 2026 body is kept as the fallback: if the asset is
 * missing, fails verification or cannot be parsed, the player is still built
 * rather than leaving an empty street.
 *
 * Asset: Grab3D "Casual Man" — clothed, 1.80 m, 54-joint Mixamo-style rig,
 * authored walk/run clips, 1K PBR textures, CC0 1.0. The base mesh is
 * AI-assisted (Meshy) and cleaned in Blender; that disclosure travels with the
 * asset. It is stylised, not a photogrammetry scan, and has no facial
 * blendshapes. Idle, talk and perform are generated here from the rig rather
 * than claimed as authored clips.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createCrowd } from './crowd-figures.js';
import { resolveCrowdPalette } from './crowd-palette.js';
import { CHARACTER_LOD } from './character-catalog.js';

export const PLAYER_IDENTITY = Object.freeze({
  id: 'casual-man-cc0',
  label: 'Casual Man',
  license: 'CC0-1.0',
  credit: 'Grab3D — Casual Man (CC0)',
  source: 'https://grab3d.com/models/characters/man/',
  upstream: 'https://grab3d.com',
  file: 'identity/casual-man-rigged.glb',
  sha256: 'c41f2bfc62b03a8dd8fbae37d201d4c73bba3806678984c6895f59a7cbf22c4f',
  bytes: 13051272,
  height: 1.8,
  nativeScale: true,
  rig: Object.freeze({ joints: 54, clips: 6, root: 'Armature' }),
  authoredClips: Object.freeze(['walk', 'run']),
  clipRoles: Object.freeze({
    idle: 'idle',
    talk: 'talk',
    walk: 'walk',
    jog: 'run',
    perform: 'perform',
    sit: 'sit',
    wake: 'wake',
  }),
  features: Object.freeze({
    skinned: true,
    textured: true,
    normalMaps: true,
    morphTargets: false,
    facialAnimation: false,
    authoredClothing: true,
  }),
  gaps: Object.freeze([
    'stylised AI-assisted base mesh — not a scan and not photoreal',
    'no facial blendshapes or lip sync',
    'only walk and run are authored; idle, talk, perform and sit are generated from the rig',
    'no authored high-resolution LOD mesh; the runtime supplies a lightweight crowd proxy beyond 16 m',
  ]),
});

// A static URL, not a string join: Vite can then emit the GLB into dist and
// rewrite the path for the built app. A dynamic URL would leave the file out.
const ASSET_URL = new URL('../assets/characters/identity/casual-man-rigged.glb', import.meta.url).href;

export function identityAssetUrl(entry = PLAYER_IDENTITY) {
  if (entry.file !== PLAYER_IDENTITY.file) {
    return new URL(`../assets/characters/${entry.file}`, import.meta.url).href;
  }
  return ASSET_URL;
}

let cached = null;

/**
 * Build the behavioural clips the asset does not ship.
 *
 * The asset ships walk and run only. The first frame of the walk is a natural
 * grounded stance (arms down, feet planted), so every generated clip starts
 * from that sampled pose and adds small local rotations. The result is a
 * generated idle/talk/perform/sit layer, not authored animation, and the root is
 * held constant so the player never drifts.
 */
export function buildGeneratedClips(scene, authored = new Map()) {
  const baseClip = authored.get('walk');
  if (!baseClip || !baseClip.tracks.length) return new Map();
  // The standing frame to build the still poses on. Frame 0 of the walk cycle
  // is a mid-stride contact pose — hips tipped and both knees bent 0.55 — and
  // basing idle, talk and the wake on it left the avatar standing in a crouch
  // for the whole game. The walk's most upright frame is used instead.
  const standingIndex = (() => {
    const knee = (name) => baseClip.tracks.find((t) => t.name === name);
    const left = knee('LeftLeg.quaternion');
    const right = knee('RightLeg.quaternion');
    const hips = knee('Hips.quaternion');
    if (!left || !right || !hips) return 0;
    const n = hips.times.length;
    const ang = (track, i) => 2 * Math.acos(Math.min(1, Math.abs(track.values[i * 4 + 3])));
    const roll = (track, i) => Math.abs(track.values[i * 4]);
    let best = 0;
    let bestScore = Infinity;
    for (let i = 0; i < n; i += 1) {
      const score = ang(left, i) + ang(right, i) + roll(hips, i);
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  })();
  const basePose = new Map();
  baseClip.tracks.forEach((track) => {
    const size = track.getValueSize();
    const at = standingIndex * size;
    basePose.set(track.name, Array.from(track.values.slice(at, at + size)));
  });

  const quatBase = (name) => {
    const values = basePose.get(name);
    if (!values || values.length !== 4) return null;
    return new THREE.Quaternion(values[0], values[1], values[2], values[3]);
  };

  const animatedQuat = (name, times, deltas) => {
    const base = quatBase(name);
    if (!base) return null;
    const values = [];
    deltas.forEach(([x, y, z]) => {
      const next = base.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'XYZ')));
      values.push(next.x, next.y, next.z, next.w);
    });
    return new THREE.QuaternionKeyframeTrack(name, times, values);
  };

  const pose = (name, duration, overrides) => {
    const tracks = [];
    baseClip.tracks.forEach((track) => {
      const replacement = overrides.get(track.name);
      if (replacement) {
        tracks.push(replacement);
        return;
      }
      // Hold the standing frame, not the track's own first key. The walk cycle's
      // frame 0 is a mid-stride contact pose — hips tipped, both knees bent
      // 0.55 rad — so an avatar built on it stood in a permanent crouch.
      const values = basePose.get(track.name);
      if (!values) return;
      tracks.push(new THREE.VectorKeyframeTrack(track.name, [0, duration], [...values, ...values]));
    });
    return new THREE.AnimationClip(name, duration, tracks);
  };

  const clips = new Map();

  const idleTimes = [0, 1.2, 2.4, 3.6, 4.8];
  const idleOverrides = new Map();
  const chest = animatedQuat('Spine01.quaternion', idleTimes, [
    [0, 0, 0], [0.012, 0, 0.004], [0, 0, 0], [0.01, 0, -0.004], [0, 0, 0],
  ]);
  if (chest) idleOverrides.set(chest.name, chest);
  const head = animatedQuat('Head.quaternion', idleTimes, [
    [0, 0, 0], [0.008, 0.02, 0.004], [0, 0.005, 0], [-0.006, -0.018, -0.004], [0, 0, 0],
  ]);
  if (head) idleOverrides.set(head.name, head);
  clips.set('idle', pose('idle', 4.8, idleOverrides));

  const talkTimes = [0, 0.45, 0.9, 1.35, 1.8];
  const talkOverrides = new Map();
  const talkHead = animatedQuat('Head.quaternion', talkTimes, [
    [0, 0, 0], [0.04, 0.05, 0.01], [-0.02, 0.03, -0.01], [0.03, -0.04, -0.01], [0, 0, 0],
  ]);
  if (talkHead) talkOverrides.set(talkHead.name, talkHead);
  const talkArm = animatedQuat('RightForeArm.quaternion', talkTimes, [
    [0, 0, 0], [-0.18, 0.08, 0], [-0.06, 0.12, 0], [-0.14, 0.04, 0], [0, 0, 0],
  ]);
  if (talkArm) talkOverrides.set(talkArm.name, talkArm);
  clips.set('talk', pose('talk', 1.8, talkOverrides));

  const performTimes = [0, 0.8, 1.6, 2.4, 3.2, 4.0];
  const performOverrides = new Map();
  const hips = animatedQuat('Hips.quaternion', performTimes, [
    [0, 0.03, 0], [0, 0.16, -0.02], [0, 0.03, 0.02], [0, -0.13, -0.02], [0, 0.03, 0.02], [0, 0.03, 0],
  ]);
  if (hips) performOverrides.set(hips.name, hips);
  const performChest = animatedQuat('Spine01.quaternion', performTimes, [
    [0, 0, 0], [0.03, 0.07, 0.04], [0, 0, -0.03], [0.04, -0.06, 0.03], [0, 0, -0.02], [0, 0, 0],
  ]);
  if (performChest) performOverrides.set(performChest.name, performChest);
  const performLeft = animatedQuat('LeftArm.quaternion', performTimes, [
    [0, 0, 0], [0.18, 0, -0.4], [0, 0, 0.08], [0.1, 0, -0.25], [0, 0, 0], [0, 0, 0],
  ]);
  if (performLeft) performOverrides.set(performLeft.name, performLeft);
  const performRight = animatedQuat('RightArm.quaternion', performTimes, [
    [0, 0, 0], [0.1, 0, 0.24], [0, 0, -0.06], [0.2, 0, 0.4], [0, 0, 0], [0, 0, 0],
  ]);
  if (performRight) performOverrides.set(performRight.name, performRight);
  clips.set('perform', pose('perform', 4, performOverrides));

  // Seated in the cargo van: thighs forward, knees down, hands resting at the
  // hips. This is a generated pose over the authored rig, not an authored clip.
  const sitTimes = [0, 1];
  const sitOverrides = new Map();
  const heldQuat = (name, delta) => {
    const track = animatedQuat(name, sitTimes, [delta, delta]);
    if (track) sitOverrides.set(track.name, track);
  };
  heldQuat('LeftUpLeg.quaternion', [-1.42, 0, 0]);
  heldQuat('RightUpLeg.quaternion', [-1.42, 0, 0]);
  heldQuat('LeftLeg.quaternion', [1.25, 0, 0]);
  heldQuat('RightLeg.quaternion', [1.25, 0, 0]);
  heldQuat('LeftFoot.quaternion', [0.45, 0, 0]);
  heldQuat('RightFoot.quaternion', [0.45, 0, 0]);
  heldQuat('Spine01.quaternion', [0.06, 0, 0]);
  clips.set('sit', pose('sit', 1, sitOverrides));

  // Lying down, sitting up, standing: the waking sequence. The shipped asset
  // has only idle/talk/walk/run/perform, so this is generated over the authored
  // rig exactly as the seated pose is. It runs from flat on the back to upright,
  // and the session holds it while the cinematic owns the body.
  const wakeTimes = Array.from({ length: 21 }, (_, i) => i / 20);
  const wakeOverrides = new Map();
  const smooth = (a, b, x) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  /** One quaternion track whose deltas vary across the wake. */
  const wakeQuat = (name, deltaAt) => {
    const base = quatBase(name);
    if (!base) return;
    const values = [];
    wakeTimes.forEach((t) => {
      const [x, y, z] = deltaAt(t);
      const next = base.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'XYZ')));
      values.push(next.x, next.y, next.z, next.w);
    });
    wakeOverrides.set(name, new THREE.QuaternionKeyframeTrack(name, wakeTimes, values));
  };
  // The torso leads the movement, the legs follow it off the bed.
  const curlAt = (t) => smooth(0.05, 0.55, t);
  const swingAt = (t) => smooth(0.5, 1, t);
  const tuckAt = (t) => 1.02 * smooth(0, 0.5, t) * (1 - smooth(0.5, 1, t));
  wakeQuat('Hips.quaternion', (t) => [-0.95 * curlAt(t), 0, 0]);
  wakeQuat('Spine.quaternion', (t) => [0.3 * curlAt(t), 0, 0]);
  wakeQuat('Spine01.quaternion', (t) => [0.16 * curlAt(t), 0, 0]);
  wakeQuat('Spine02.quaternion', (t) => [0.12 * curlAt(t), 0, 0]);
  wakeQuat('neck.quaternion', (t) => [0.1 * curlAt(t) * (1 - swingAt(t)), 0, 0]);
  wakeQuat('Head.quaternion', (t) => [0.16 * curlAt(t) * (1 - swingAt(t)), 0, 0]);
  wakeQuat('LeftUpLeg.quaternion', (t) => [-1.05 * swingAt(t), 0, 0]);
  wakeQuat('RightUpLeg.quaternion', (t) => [-1.05 * swingAt(t), 0, 0]);
  wakeQuat('LeftLeg.quaternion', (t) => [tuckAt(t), 0, 0]);
  wakeQuat('RightLeg.quaternion', (t) => [tuckAt(t), 0, 0]);
  wakeQuat('LeftFoot.quaternion', (t) => [-0.35 * tuckAt(t), 0, 0]);
  wakeQuat('RightFoot.quaternion', (t) => [-0.35 * tuckAt(t), 0, 0]);
  wakeQuat('LeftArm.quaternion', (t) => [-0.45 * curlAt(t) * (1 - swingAt(t)), 0, -0.18 * curlAt(t) * (1 - swingAt(t))]);
  wakeQuat('RightArm.quaternion', (t) => [-0.45 * curlAt(t) * (1 - swingAt(t)), 0, 0.18 * curlAt(t) * (1 - swingAt(t))]);
  wakeQuat('LeftForeArm.quaternion', (t) => [0.4 * curlAt(t) * (1 - swingAt(t)), 0, 0]);
  wakeQuat('RightForeArm.quaternion', (t) => [0.4 * curlAt(t) * (1 - swingAt(t)), 0, 0]);
  // `pose` already holds every unanimated joint at the walk's upright frame, so
  // the wake finishes standing without a second pass over the clip.
  clips.set('wake', pose('wake', 1, wakeOverrides));
  return clips;
}

function prepareScene(scene) {
  scene.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    node.frustumCulled = false;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => {
      if (!material) return;
      if (material.map) material.map.anisotropy = 4;
      if (typeof material.roughness === 'number') material.roughness = Math.max(material.roughness, 0.55);
      if (typeof material.metalness === 'number') material.metalness = Math.min(material.metalness, 0.12);
    });
  });
  scene.updateMatrixWorld(true);
  return scene;
}

/**
 * Load the identity once. Callers can inject `loadImpl` in tests, which is how
 * the fallback path is exercised without a WebGL context or a network.
 */
export function loadPlayerIdentity({ loadImpl } = {}) {
  if (cached) return cached;
  const load = loadImpl || ((url) => new GLTFLoader().loadAsync(url));
  cached = Promise.resolve()
    .then(() => load(identityAssetUrl(), PLAYER_IDENTITY))
    .then((gltf) => {
      if (!gltf?.scene) throw new Error('identity asset carried no scene');
      const scene = prepareScene(gltf.scene);
      const clips = new Map((gltf.animations || []).map((clip) => [clip.name, clip]));
      if (!clips.size) throw new Error('identity asset carried no animation clips');
      const generated = buildGeneratedClips(scene, clips);
      generated.forEach((clip, name) => {
        if (!clips.has(name)) clips.set(name, clip);
      });
      return {
        id: PLAYER_IDENTITY.id,
        entry: PLAYER_IDENTITY,
        scene,
        clips,
        scale: identityScale(scene),
        clip: (name) => clips.get(name) || null,
        roleClip: (role) => clips.get(PLAYER_IDENTITY.clipRoles[role]) || null,
        clipNames: () => [...clips.keys()],
      };
    })
    .catch((error) => {
      cached = null;
      throw error;
    });
  return cached;
}

/** The file is authored at human scale; only a clearly off-scale asset is corrected. */
export function identityScale(scene) {
  const box = new THREE.Box3().setFromObject(scene);
  const height = box.getSize(new THREE.Vector3()).y;
  if (!Number.isFinite(height) || height <= 0.001) return 1;
  if (height > 1.35 && height < 2.35) return 1;
  return PLAYER_IDENTITY.height / height;
}

/**
 * Clone the cached identity for one scene. The clone shares geometry and
 * materials, so removing the figure must never dispose them.
 */
export function createPlayerIdentityFigure({ resource, role = 'idle', avatar = {}, proxySeed = 3 } = {}) {
  if (!resource) throw new Error('identity resource is required');
  const model = cloneSkinned(resource.scene);
  model.scale.setScalar(resource.scale || 1);
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map();
  const actionFor = (nextRole) => {
    const clip = resource.roleClip?.(nextRole);
    if (!clip) return null;
    if (!actions.has(clip)) actions.set(clip, mixer.clipAction(clip));
    return actions.get(clip);
  };
  const action = actionFor(role);
  action?.setEffectiveWeight(1).play();

  // Keep the authored identity at full quality near the player, then switch to
  // the same low-cost instanced figure used by the district crowd. The proxy
  // inherits the saved avatar palette so the player does not change clothing
  // colours when the camera pulls back. The 42 m level is intentionally empty.
  const palette = resolveCrowdPalette(avatar);
  const proxy = createCrowd({
    count: 1,
    seed: proxySeed,
    coats: [palette.outfit.top],
    trousers: [palette.outfit.bottom],
    skins: [palette.skin.color],
    hairs: [palette.hairColor.color],
    shoes: [palette.outfit.shoes],
  });
  const proxyGroup = new THREE.Group();
  proxyGroup.name = 'player-identity-proxy';
  proxy.place(0, { x: 0, z: 0, scale: resource.scale || 1 });
  proxy.setVisible(1);
  proxy.flush();
  proxy.addTo(proxyGroup);

  const lod = new THREE.LOD();
  // Keep the figure-root name the rest of the world (and the seat fit suites)
  // looks up; the LOD itself is the player identity, not a separate object.
  lod.name = 'player-identity';
  lod.addLevel(model, CHARACTER_LOD[0].distance);
  lod.addLevel(proxyGroup, CHARACTER_LOD[1].distance);
  const hidden = new THREE.Object3D();
  hidden.name = 'player-identity-hidden';
  lod.addLevel(hidden, CHARACTER_LOD[2].distance);

  const figure = {
    clipNames: () => (resource.clipNames ? resource.clipNames() : []),
    lod,
    model,
    proxy: proxyGroup,
    mixer,
    identity: resource.id,
    source: 'licensed-asset',
    role,
    action,
    setRole(nextRole, { fade = 0.28 } = {}) {
      const next = actionFor(nextRole);
      if (!next || next === figure.action) return false;
      next.reset().setEffectiveWeight(1).play();
      figure.action?.crossFadeTo(next, fade, false);
      figure.action = next;
      figure.role = nextRole;
      return true;
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      for (const mesh of proxy.meshes) {
        mesh.geometry?.dispose?.();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((material) => material?.dispose?.());
      }
    },
  };
  return figure;
}

/** Reset the module cache; used by tests that exercise load failures. */
export function resetPlayerIdentityCache() {
  cached = null;
}
