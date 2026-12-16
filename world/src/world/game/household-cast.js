import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadAuthoredCharacter } from './characters.js';
import { buildStudioCharacter } from './character-2026.js';
import { disposeSkinnedFigure } from './skinned-figure.js';
import { createNiaCoiledHair, householdSmoothGeometry } from './household-visual-finish.js';

// CC0 modular clothes already shipped with the district. Personalize each
// household member without recoloring any cached district assets.
export const HOUSEHOLD_CAST = Object.freeze({
  'denise-stackhouse': Object.freeze({ outfit: 'female-suit', scale: 0.96,
    fallback: Object.freeze({ bodyType: 'curvy', skin: 'umber', hair: 'bob', outfit: 'suit', accent: '#545363' }),
    colors: Object.freeze({ Skin: '#925e46', Hair_Brown: '#38241c', Hair_Blond: '#38241c', Black: '#545363', White: '#d6bf9e' }) }),
  'ray-stackhouse': Object.freeze({ outfit: 'male-hoodie', scale: 1.02,
    fallback: Object.freeze({ bodyType: 'broad', heightScale: 0.98, skin: 'umber', hair: 'crop', outfit: 'workwear', accent: '#526a57' }),
    colors: Object.freeze({ Skin: '#80513e', Hair: '#332b23', Eyebrows: '#332b23', Purple: '#526a57', LightBlue: '#3c5069' }) }),
  'nia-stackhouse': Object.freeze({ outfit: 'female-punk', scale: 0.95,
    fallback: Object.freeze({ bodyType: 'compact', heightScale: 1.03, skin: 'tan', hair: 'bun', outfit: 'stage', accent: '#367977' }),
    colors: Object.freeze({ Skin: '#a87151', Hair_Brown: '#2c1b17', Pink: '#367977', Grey: '#525572' }) }),
});

/** Keep each household member recognisable during asset load or offline. */
export function createHouseholdFallback(id, { detail = 'hero' } = {}) {
  const spec = HOUSEHOLD_CAST[id];
  if (!spec) return null;
  return buildStudioCharacter({
    ...spec.fallback, castOutfit: spec.outfit, hairColor: 'dark-brown', name: id,
  }, { scale: spec.scale, detail });
}

/** A persistent floor transform with a synchronous fallback during lazy load. */
export function createHouseholdVisual(id, {
  fallback, disposeFallback, load = loadAuthoredCharacter,
  retryDelay = () => new Promise(resolve => setTimeout(resolve, 750)),
} = {}) {
  const spec = HOUSEHOLD_CAST[id];
  if (!spec || !fallback) return null;
  const root = new THREE.Group();
  root.name = 'household-' + id;
  root.add(fallback);
  let status = 'loading';
  let model = null;
  let mixer = null;
  let action = null;
  let originalHair = null;
  let styledHair = null;
  let idleAction = null;
  let talkAction = null;
  const materials = new Map();
  let hasFallback = true;
  function releaseFallback() {
    if (!hasFallback) return;
    hasFallback = false;
    fallback.removeFromParent();
    disposeFallback?.(fallback);
  }
  function clearModel() {
    if(styledHair){
      styledHair.removeFromParent();
      styledHair.geometry.dispose();
      styledHair.material.dispose();
      styledHair=null;
    }
    originalHair=null;
    if (model) disposeSkinnedFigure({ lod: holder, model, mixer, proxyMeshes: [] });
    for (const material of materials.values()) material.dispose();
    materials.clear();
    model = mixer = action = idleAction = talkAction = null;
  }
  const holder = new THREE.Group();
  async function loadModel() {
    if (status === 'disposed') return null;
    try {
      // Also recover when a previous household visit or district cast hit the
      // same failed URL. Successful and pending cache entries are shared.
      return await load(spec.outfit, { retryFailed: true, parallelClips: true });
    } catch {
      await retryDelay();
      if (status === 'disposed') return null;
      return load(spec.outfit, { retryFailed: true, parallelClips: true });
    }
  }
  const ready = Promise.resolve().then(loadModel).then((resource) => {
    if (status === 'disposed') return false;
    if (!resource?.scene) throw new Error('Missing household cast scene');
    const idle = resource.roleClip?.('idle');
    if (!idle) throw new Error('Missing household idle clip');
    model = cloneSkinned(resource.scene);
    mixer = new THREE.AnimationMixer(model);
    let skinned = 0;
    const materialFor = (source, vertexColors=false) => {
      const key=source.uuid+':'+vertexColors;
      if (materials.has(key)) return materials.get(key);
      const material = source.clone();
      if (Object.hasOwn(spec.colors, source.name)) material.color.set(spec.colors[source.name]);
      if (material.isMeshStandardMaterial) {
        material.metalness = 0;
        material.roughness = Math.max(0.82, material.roughness);
      }
      if(vertexColors)material.vertexColors=true;
      materials.set(key, material);
      return material;
    };
    model.traverse(object => {
      if (!object.isSkinnedMesh) return;
      skinned++;
      const source=object.material;
      if(Array.isArray(source)){
        object.material=source.map(m=>materialFor(m));
        return;
      }
      const head=/_Head$/.test(object.parent?.name||'');
      if(head && source.name==='Pink')originalHair=object;
      const torso=/_Body$/.test(object.parent?.name||'');
      const tailoring=torso && /^(Black|Purple|White|Pink)$/.test(source.name);
      const style=head ? (source.name==='Skin'?'head-skin':'head')
        : tailoring ? 'tailoring' : torso && source.name==='Skin' ? 'hands' : '';
      if(style) object.geometry=householdSmoothGeometry(object.geometry,style);
      object.material=materialFor(source,!!object.geometry.getAttribute('color'));
    });
    if (!skinned) throw new Error('Missing household skinned meshes');
    if(id==='nia-stackhouse' && originalHair){
      const head=model.getObjectByName('Head');
      if(head?.isBone){
        styledHair=createNiaCoiledHair();
        head.add(styledHair);
        originalHair.visible=false;
      }
    }
    holder.scale.setScalar(spec.scale);
    holder.position.y = 0;
    model.scale.setScalar(resource.scale || 1);
    model.position.y = resource.groundOffset || 0;
    holder.add(model);
    idleAction = mixer.clipAction(idle);
    const talk = resource.roleClip?.('talk');
    talkAction = talk && talk !== idle ? mixer.clipAction(talk) : idleAction;
    action = idleAction.play();
    mixer.update(0);
    root.add(holder);
    releaseFallback();
    status = 'authored';
    return true;
  }).catch(() => {
    if (status !== 'disposed') {
      clearModel();
      status = 'fallback';
    }
    return false;
  });
  return {
    root, ready,
    get fallback() { return hasFallback ? fallback : null; },
    get status() { return status; },
    get outfit() { return spec.outfit; },
    update(delta, talking) {
      if (status !== 'authored') return false;
      const next = talking ? talkAction : idleAction;
      if (next !== action) {
        next.reset().setEffectiveWeight(1).play();
        action.crossFadeTo(next, 0.22, false);
        action = next;
      }
      mixer.update(delta);
      return true;
    },
    dispose() {
      if (status === 'disposed') return;
      status = 'disposed';
      clearModel();
      releaseFallback();
      root.removeFromParent();
    },
  };
}
