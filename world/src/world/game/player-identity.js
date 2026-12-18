import { avatarBodyFit } from '../avatar/body-sculpt.js';
import { retargetAuthoredArmClip, sculptCasualMuscleDefinition } from './avatar-body-fit.js';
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
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createCrowd } from './crowd-figures.js';
import { resolveCrowdPalette } from './crowd-palette.js';
import { CHARACTER_LOD } from './character-catalog.js';
import { disposeSkinnedFigure } from './skinned-figure.js';
import { applyStarterWardrobe } from './player-wardrobe.js';
import { mountPlayerDrip } from './player-drip-mesh.js';
import { resolveDrip } from '../avatar/drip.js';
import { bindOpeningSurface } from './opening-character-pbr.js';
import { sculptOpeningPlayer } from './opening-player-sculpt.js';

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
    'the runtime supplies a lightweight crowd proxy beyond 16 m',
  ]),
});

// A static URL, not a string join: Vite can then emit the GLB into dist and
// rewrite the path for the built app. A dynamic URL would leave the file out.
const ASSET_URL = new URL('../assets/characters/identity/casual-man-rigged.glb', import.meta.url).href;

export function identityAssetUrl(entry = PLAYER_IDENTITY) {
  if (entry.file === PLAYER_IDENTITY_MOBILE.file) return MOBILE_ASSET_URL;
  if (entry.file !== PLAYER_IDENTITY.file) {
    return new URL(`../assets/characters/${entry.file}`, import.meta.url).href;
  }
  return ASSET_URL;
}

export const PLAYER_IDENTITY_MOBILE = Object.freeze({
  ...PLAYER_IDENTITY,
  file: 'identity/casual-man-mobile.glb',
  sha256: '9a8fe24549c8d9f0e94db632587485db5003c2054a780010585ea389e2c5fe53',
  bytes: 2782656,
  triangles: 39080,
  textureSize: 512,
});

const MOBILE_ASSET_URL = new URL('../assets/characters/identity/casual-man-mobile.glb', import.meta.url).href;
const cached = new Map();

/**
 * Build the behavioural clips the asset does not ship.
 *
 * The asset ships walk and run only. The first walk frame has relaxed arms,
 * but the legs are mid-stride. Idle and talk keep those upper-body keys while
 * using the authored standing lower body. The generated sit/perform layers
 * keep their own existing reference; the root is held to avoid drift.
 */
export function buildGeneratedClips(scene, authored = new Map()) {
  const baseClip = authored.get('walk');
  if (!baseClip || !baseClip.tracks.length) return new Map();
  const basePose = new Map();
  baseClip.tracks.forEach((track) => {
    const size = track.getValueSize();
    basePose.set(track.name, Array.from(track.values.slice(0, size)));
  });

  const standingLower = new Map();
  const stanceJoints = ['Hips','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase'];
  const lookup = new Map();
  scene.traverse(node=>{ if (node.isBone) lookup.set(node.name,node); });
  if (['Hips','LeftLeg','RightLeg','LeftFoot','RightFoot'].every(name=>lookup.has(name))) {
    for (const name of stanceJoints) {
      const bone=lookup.get(name);
      if (bone) standingLower.set(name+'.quaternion',bone.quaternion.toArray());
    }
    standingLower.set('Hips.position',lookup.get('Hips').position.toArray());
  }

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

  const pose = (name, duration, overrides, standing = false) => {
    const tracks = [];
    baseClip.tracks.forEach((track) => {
      const replacement = overrides.get(track.name);
      if (replacement) {
        tracks.push(replacement);
        return;
      }
      const size = track.getValueSize();
      const values = (standing ? standingLower.get(track.name) : null) || Array.from(track.values.slice(0, size));
      // The mixer reuses the first action's binding type. A Vector track
      // on a quaternion property would linearly blend unnormalised rotations
      // at the idle/walk crossfade, distorting the skinned legs.
      tracks.push(new track.constructor(track.name, [0, duration], [...values, ...values]));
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
  clips.set('idle', pose('idle', 4.8, idleOverrides, true));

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
  clips.set('talk', pose('talk', 1.8, talkOverrides, true));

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
  return clips;
}

function prepareScene(scene) {
  const prepared = new Set();
  scene.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    node.frustumCulled = false;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => {
      if (!material || prepared.has(material)) return;
      prepared.add(material);
      if (material.map) material.map.anisotropy = 4;
      // Tone down scan-atlas creases that pop between mip levels in motion.
      if (material.normalMap) material.normalScale?.multiplyScalar(0.58);
      if (typeof material.roughness === 'number') material.roughness = Math.max(material.roughness, 0.78);
      if (typeof material.metalness === 'number') material.metalness = Math.min(material.metalness, 0.045);
    });
  });
  scene.updateMatrixWorld(true);
  return scene;
}

/**
 * Load the identity once. Callers can inject `loadImpl` in tests, which is how
 * the fallback path is exercised without a WebGL context or a network.
 */
export function loadPlayerIdentity({ loadImpl, mobile = false } = {}) {
  const entry = mobile ? PLAYER_IDENTITY_MOBILE : PLAYER_IDENTITY;
  if (cached.has(entry.file)) return cached.get(entry.file);
  const load = loadImpl || ((url) => new GLTFLoader().loadAsync(url));
  const request = Promise.resolve()
    .then(() => load(identityAssetUrl(entry), entry))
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
        entry,
        scene,
        clips,
        scale: identityScale(scene),
        clip: (name) => clips.get(name) || null,
        roleClip: (role) => clips.get(PLAYER_IDENTITY.clipRoles[role]) || null,
        clipNames: () => [...clips.keys()],
      };
    })
    .catch((error) => {
      if (cached.get(entry.file) === request) cached.delete(entry.file);
      throw error;
    });
  cached.set(entry.file, request);
  return request;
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
 * Clone the cached identity for one scene. It shares geometry and textures.
 * Only private wardrobe materials belong to the figure.
 */
export function createPlayerIdentityFigure({ resource, role = 'idle', avatar = {}, proxySeed = 3 } = {}) {
  if (!resource) throw new Error('identity resource is required');
  const model = cloneSkinned(resource.scene);
  model.scale.setScalar(resource.scale || 1);
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map();
  let fit=avatarBodyFit(avatar);
  let detailSculpt=false;
  const ownGeometry=new Map();
  const actionFor = (nextRole) => {
    const clip = resource.roleClip?.(nextRole);
    if (!clip) return null;
    const span=nextRole==='sit'?1:fit.wingspanScale;
    const shaped=retargetAuthoredArmClip(clip,span);
    const key=nextRole+':'+span;
    if (!actions.has(key)) actions.set(key, mixer.clipAction(shaped));
    return actions.get(key);
  };
  const action = actionFor(role);
  action?.setEffectiveWeight(1).play();

  // Keep the authored identity at full quality near the player, then switch to
  // the same low-cost instanced figure used by the district crowd. The proxy
  // inherits the saved avatar palette so the player does not change clothing
  // colours when the camera pulls back. The 42 m level is intentionally empty.
  const palette = resolveCrowdPalette(avatar);
  const gear = avatar.streetballGear || {};
  const drip = resolveDrip(avatar.drip);
  const wearables = mountPlayerDrip(model, drip, {avatar, fit:resource.id, low:resource.entry?.file===PLAYER_IDENTITY_MOBILE.file});
  const wardrobeMaterials = applyStarterWardrobe(model, palette.outfit, gear, drip, palette.skin.color,resource.id);
  const openingMaterials = resource.entry?.file === PLAYER_IDENTITY_MOBILE.file ? []
    : wardrobeMaterials.map(material => bindOpeningSurface(material, 'bespoke', false));
  const openingMeshes = [];
  model.traverse(mesh => {
    if (mesh.isSkinnedMesh && resource.id === PLAYER_IDENTITY.id) openingMeshes.push([mesh, mesh.geometry]);
  });
  const proxy = createCrowd({
    count: 1,
    seed: proxySeed,
    coats: [drip.top.color || gear.jacketColor || palette.outfit.top],
    trousers: [drip.bottom.color || palette.outfit.bottom],
    skins: [palette.skin.color],
    hairs: [drip.hairColor.color || palette.hairColor.color],
    shoes: [drip.sneakers.color || gear.sneakerColor || palette.outfit.shoes],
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

  function applyShape(){
    lod.scale.set(fit.buildScale,fit.heightScale,fit.buildScale);
    for(const [mesh,source] of openingMeshes){
      const base=detailSculpt?sculptOpeningPlayer(source):source;
      const key=base.uuid+':'+fit.muscleDefinition;
      if(fit.muscleDefinition===.5)mesh.geometry=base;
      else{
        if(!ownGeometry.has(key)){
          const shaped=sculptCasualMuscleDefinition(base,fit.muscleDefinition);
          if(shaped!==base)ownGeometry.set(key,shaped);
        }
        mesh.geometry=ownGeometry.get(key)||base;
      }
    }
    if(ownGeometry.size>12)for(const [key,value] of ownGeometry){
      if(ownGeometry.size<=12)break;
      if(openingMeshes.some(([mesh])=>mesh.geometry===value))continue;
      ownGeometry.delete(key);value.dispose();
    }
  }

  let disposed = false;
  const figure = {
    lod,
    model,
    proxy: proxyGroup,
    mixer,
    identity: resource.id,
    source: 'licensed-asset',
    wearables: wearables.meshes.map(mesh => mesh.name),
    role,
    action,
    get bodySculpt(){
      return {...fit,wingRetarget:figure.action?.getClip?.().name.includes('wingspan ')===true,
        muscleGeometry:openingMeshes.some(([mesh])=>[...ownGeometry.values()].includes(mesh.geometry))};
    },
    setBodySculpt(config,options={}){
      const previous=fit;
      fit=avatarBodyFit(config,options);
      applyShape();
      if(previous.wingspanScale!==fit.wingspanScale){
        const next=actionFor(figure.role);
        if(next&&next!==figure.action){
          const time=figure.action?.time||0;
          figure.action?.stop();
          next.reset().setEffectiveWeight(1).play();
          next.time=time;
          figure.action=next;
          mixer.update(0);
        }
      }
      return figure.bodySculpt;
    },
    setOpeningDetail(enabled, sculpt = enabled) {
      if (resource.entry?.file === PLAYER_IDENTITY_MOBILE.file) return;
      openingMaterials.forEach(look => look?.setEnabled(enabled));
      detailSculpt=!!sculpt;
      applyShape();
    },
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
      if (disposed) return;
      disposed = true;
      wearables.dispose();
      disposeSkinnedFigure({ lod, model, mixer, proxyMeshes: proxy.meshes });
      wardrobeMaterials.forEach(material => material.dispose());
      ownGeometry.forEach(geometry=>geometry.dispose());
      ownGeometry.clear();
    },
  };
  applyShape();
  return figure;
}

/** Reset the module cache; used by tests that exercise load failures. */
export function resetPlayerIdentityCache() {
  cached.clear();
}
