import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadAuthoredCharacter } from './characters.js';
import { buildSeatedCastClip } from './identity-library.js';
import { disposeSkinnedFigure } from './skinned-figure.js';
import { bindOpeningSurface } from './opening-character-pbr.js';
import { createNiaCoiledHair, householdSmoothGeometry, sculptHouseholdHead } from './household-visual-finish.js';

// CC0 modular clothes already shipped with the district. Personalize each
// household member without recoloring any cached district assets.
export const HOUSEHOLD_CAST = Object.freeze({
  'denise-stackhouse': Object.freeze({ outfit: 'female-suit', scale: 0.96,
    colors: Object.freeze({ Skin: '#925e46', Hair_Brown: '#38241c', Hair_Blond: '#38241c', Black: '#545363', White: '#d6bf9e' }) }),
  'ray-stackhouse': Object.freeze({ outfit: 'male-hoodie', scale: 1.02,
    colors: Object.freeze({ Skin: '#80513e', Hair: '#332b23', Eyebrows: '#332b23', Purple: '#526a57', LightBlue: '#3c5069' }) }),
  'nia-stackhouse': Object.freeze({ outfit: 'female-punk', scale: 0.95,
    colors: Object.freeze({ Skin: '#a87151', Hair_Brown: '#2c1b17', Pink: '#367977', Grey: '#525572' }) }),
});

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
  let walkAction = null;
  let headJoint=null,headNod=0;
  let sitAction = null;
  let motionTime = 0;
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
    delete holder.userData.makeRideSit;
    headJoint=null;headNod=0;
    if (model) disposeSkinnedFigure({ lod: holder, model, mixer, proxyMeshes: [] });
    for (const material of materials.values()) material.dispose();
    materials.clear();
    model = mixer = action = idleAction = talkAction = walkAction = sitAction = null;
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
    model = cloneSkinned(resource.scene);
    mixer = new THREE.AnimationMixer(model);
    headJoint=model.getObjectByName('Head')||model.getObjectByName('head')||null;
    let skinned = 0;
    const materialFor = (source, vertexColors=false, finish='') => {
      const key=source.uuid+':'+vertexColors+':'+finish;
      if (materials.has(key)) return materials.get(key);
      const material = source.clone();
      if (Object.hasOwn(spec.colors, source.name)) material.color.set(spec.colors[source.name]);
      if (material.isMeshStandardMaterial) {
        material.metalness = 0;
        material.roughness = Math.max(0.82, material.roughness);
      }
      if(vertexColors)material.vertexColors=true;
      if(finish) bindOpeningSurface(material, finish);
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
      const shoe=/_Feet$/.test(object.parent?.name||'');
      const eye=head && /^(Eye|Brown)$/i.test(source.name);
      const brow=head && /^(Eyebrows|Hair_Brown)$/.test(source.name);
      const tailoring=torso && /^(Black|Purple|White|Pink)$/.test(source.name);
      const style=head ? (source.name==='Skin'?'head-skin':'head')
        : tailoring ? 'tailoring' : torso && source.name==='Skin' ? 'hands' : '';
      if(style) object.geometry=householdSmoothGeometry(object.geometry,style);
      if(style==='head-skin' || eye || brow) object.geometry=sculptHouseholdHead(object.geometry);
      const finish = source.name === 'Skin' ? 'skin' : eye ? 'eye'
        : head ? 'hair' : shoe ? 'footwear' : 'fabric';
      object.material=materialFor(source,!!object.geometry.getAttribute('color'),finish);
    });
    if (!skinned) throw new Error('Missing household skinned meshes');
    if(id==='nia-stackhouse' && originalHair){
      const head=model.getObjectByName('Head');
      if(head?.isBone){
        styledHair=createNiaCoiledHair();
        bindOpeningSurface(styledHair.material, 'hair');
        head.add(styledHair);
        originalHair.visible=false;
      }
    }
    holder.scale.setScalar(spec.scale);
    holder.position.y = 0;
    model.scale.setScalar(resource.scale || 1);
    model.position.y = resource.groundOffset || 0;
    holder.add(model);
    idleAction = idle ? mixer.clipAction(idle) : null;
    const talk = resource.roleClip?.('talk');
    talkAction = talk && talk !== idle ? mixer.clipAction(talk) : null;
    const walk=resource.roleClip?.('walk');
    walkAction=walk&&walk!==idle ? mixer.clipAction(walk) : null;
    action = idleAction?.play() || null;
    // Generate the seated native cast pose only if this household member is
    // actually invited. The ordinary scene remains idle/talk only.
    holder.userData.makeRideSit = () => {
      const clip=buildSeatedCastClip(resource);
      return clip?.tracks?.length ? mixer.clipAction(clip) : null;
    };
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
    update(delta, talking, { stride = false, seated = false, radioNod = 0 } = {}) {
      if (status !== 'authored') return false;
      if(seated&&sitAction===null)sitAction=holder.userData.makeRideSit?.()||false;
      const next = (seated && sitAction) || (stride && walkAction) || (talking && talkAction) || idleAction;
      if (next !== action) {
        next?.reset().setEffectiveWeight(1).play();
        if (next && action) action.crossFadeTo(next, 0.22, false);
        else action?.fadeOut(0.22);
        action = next;
      }
      if(headJoint&&headNod)headJoint.rotateX(-headNod);
      mixer.update(delta);
      headNod=Number.isFinite(radioNod)?radioNod:0;
      if(headJoint&&headNod)headJoint.rotateX(headNod);
      // A valid household rig is still preferable to a proxy when an idle
      // or talk clip is absent. Shift its stance without moving its anchor.
      motionTime += Math.max(0, Math.min(delta, 0.1));
      const needsMotion = !next || (talking && !talkAction);
      const targetYaw = needsMotion ? Math.sin(motionTime * (talking ? 3.2 : 1.4)) * (talking ? 0.07 : 0.035) : 0;
      holder.rotation.y += (targetYaw - holder.rotation.y) * Math.min(1, delta * 8);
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
