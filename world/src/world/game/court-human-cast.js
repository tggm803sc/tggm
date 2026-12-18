import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadAuthoredCharacter } from './characters.js';
import { disposeSkinnedFigure } from './skinned-figure.js';
import { householdSmoothGeometry, sculptHouseholdHead } from './household-visual-finish.js';

// Existing CC0 street outfits and shared anims. Differences include geometry,
// profile, skin, hair, height and build, not just a different team shirt.
const roster = [
  ['cedar', 'male-hoodie', '#754630', '#1e1517', 1.045, 1.05],
  ['ellis', 'female-punk', '#9c6343', '#241719', 1.025, 1.02],
  ['jamal', 'male-hoodie', '#4f2b20', '#181315', 1.095, 1.12],
  ['imani', 'female-punk', '#ae7c59', '#442820', 1.065, .99],
  ['quentin', 'male-hoodie', '#a46d4b', '#3d2922', 1.005, .94],
  ['sloane', 'female-punk', '#693e2b', '#211d24', 1.09, 1.08],
];
const palettes = {
  home: [['#467d8e','#29384e','#c4dbdd'],['#346771','#273b44','#b6d5cb'],['#556f88','#293346','#c8d6e8']],
  away: [['#a46d43','#473335','#ecb988'],['#844554','#463039','#e7ae95'],['#836c44','#3f362b','#e3c588']],
};
export const COURT_CAST_LIMIT = 5;

export function createCourtHumanCast(parent, { load = loadAuthoredCharacter, enabled = typeof document !== 'undefined' } = {}) {
  const root = new THREE.Group();
  root.name = 'tgg-court-authored-cast';
  parent.add(root);
  const slots = new Map(), requests = new Map();
  const turn = new THREE.Quaternion(), euler = new THREE.Euler();
  let disposed = false, detail = false, frame = 0;

  function request(outfit) {
    if (!requests.has(outfit)) {
      requests.set(outfit, Promise.resolve().then(() => load(outfit, { parallelClips: true, retryFailed: true })));
    }
    return requests.get(outfit);
  }
  function setDetail(entry) {
    for (const {mesh, geometry} of entry.heads) mesh.geometry = detail ? sculptHouseholdHead(geometry) : geometry;
  }
  function palette(entry, team) {
    if (entry.team === team) return;
    entry.team = team;
    const [top, bottom, shoe] = (palettes[team] || palettes.home)[entry.slot % 3];
    for (const {material, part, name} of entry.materials) {
      if (name === 'Skin') material.color.set(entry.skin);
      else if (part === 'head') {
        if (/hair|eyebrow|pink|black/i.test(name)) material.color.set(entry.hair);
      } else if (part === 'torso') material.color.set(name === 'Black' ? bottom : top);
      else if (part === 'legs') material.color.set(bottom);
      else if (part === 'shoes') material.color.set(name === 'Grey' || name === 'White' ? shoe : bottom);
    }
  }
  function create(slot) {
    if (!enabled || disposed || slots.has(slot) || slots.size >= COURT_CAST_LIMIT) return slots.get(slot);
    const fit = roster[slot];
    if (!fit) return null;
    const [id, outfit, skin, hair, height, width] = fit;
    const entry = {slot,id,outfit,skin,hair,status:'loading',holder:null,frame:-1,materials:[],heads:[],posed:[],team:null};
    slots.set(slot, entry);
    request(outfit).then(resource => {
      if (disposed) return;
      if (!resource?.scene) throw Error('Court asset unavailable');
      const model = cloneSkinned(resource.scene);
      const holder = new THREE.Group();
      holder.name = 'tgg-court-rig-' + id;
      holder.scale.set(width,height,width);
      holder.visible = false;
      model.scale.setScalar(resource.scale || 1);
      model.position.y = resource.groundOffset || 0;
      const mixer = new THREE.AnimationMixer(model);
      Object.assign(entry, {holder,model,mixer,resource,actions:new Map()});
      const bone = (name, side) => model.getObjectByName(name + side) || model.getObjectByName(name + '.' + side);
      let skinned = 0, triangles = 0;
      model.traverse(mesh => {
        if (!mesh.isSkinnedMesh) return;
        skinned++;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
        const name = mesh.parent?.name || mesh.name || '';
        const part = /_Head/i.test(name) ? 'head' : /_Legs/i.test(name) ? 'legs' : /_Feet/i.test(name) ? 'shoes' : 'torso';
        const cloneMaterial = original => {
          const material = original.clone();
          material.vertexColors = Boolean(mesh.geometry.getAttribute('color'));
          material.roughness = ['Eye','Brown'].includes(original.name) ? .45 : .83;
          material.metalness = 0;
          entry.materials.push({material,part,name:original.name});
          return material;
        };
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(cloneMaterial);
          return;
        }
        const surface = part === 'head' ? (mesh.material.name === 'Skin' ? 'head-skin' : 'head')
          : part === 'torso' && mesh.material.name !== 'Skin' ? 'tailoring' : null;
        if (surface) mesh.geometry = householdSmoothGeometry(mesh.geometry, surface);
        mesh.material = cloneMaterial(mesh.material);
        if (surface === 'head-skin') entry.heads.push({mesh,geometry:mesh.geometry});
      });
      if (!skinned) throw Error('Court model has no skinned mesh');
      entry.triangles = triangles;
      setDetail(entry);
      entry.arms = ['L','R'].map(side => [bone('UpperArm',side),bone('LowerArm',side)]);
      holder.add(model);
      root.add(holder);
      entry.status = 'authored';
    }).catch(() => {
      if (disposed) return;
      disposeEntry(entry);
      entry.status = 'fallback';
    });
    return entry;
  }
  function restore(entry) {
    for (const [joint, q] of entry.posed) joint.quaternion.copy(q);
    entry.posed.length = 0;
  }
  function nudge(entry, joint, x) {
    if (!joint) return;
    entry.posed.push([joint,joint.quaternion.clone()]);
    joint.quaternion.multiply(turn.setFromEuler(euler.set(x,0,0,'XYZ')));
  }
  function animate(entry, {delta=0,stride=0,firing=0,dribble=false,time=0}) {
    restore(entry);
    const role = stride > .66 ? 'jog' : stride > .22 ? 'walk' : 'idle';
    if (role !== entry.role) {
      const clip = entry.resource.roleClip?.(role) || entry.resource.roleClip?.('idle');
      if (clip) {
        if (!entry.actions.has(clip)) entry.actions.set(clip,entry.mixer.clipAction(clip));
        const next = entry.actions.get(clip);
        if (next !== entry.action) {
          next.reset().setEffectiveWeight(1).play();
          entry.action?.crossFadeTo(next,.16,false);
          entry.action = next;
        }
      }
      entry.role = role;
    }
    entry.mixer.update(Math.min(.08,Math.max(0,delta)));
    const reach = firing > 0 ? Math.sin(Math.PI * Math.min(1,firing * .82 + .08)) : 0;
    if (reach > .02) {
      for (const [upper,lower] of entry.arms) {
        nudge(entry,upper,-1.12*reach);
        nudge(entry,lower,-.57*reach);
      }
    } else if (dribble) {
      const [upper,lower] = entry.arms[1];
      nudge(entry,upper,-.28-.15*Math.sin(time*8));
      nudge(entry,lower,-.37);
    }
  }
  function disposeEntry(entry) {
    restore(entry);
    if (entry.holder) disposeSkinnedFigure({lod:entry.holder,model:entry.model,mixer:entry.mixer,proxyMeshes:[]});
    for (const {material} of entry.materials) material.dispose();
    entry.materials.length = 0;
    entry.heads.length = 0;
    entry.holder = null;
  }

  return {
    begin() { frame++; },
    show(slot, pose) {
      if (!pose.active || pose.controlled) return false;
      const entry = create(slot);
      if (entry?.status !== 'authored' || !entry.holder) return false;
      entry.frame = frame;
      palette(entry,pose.team);
      entry.holder.position.set(pose.x,pose.y,pose.z);
      entry.holder.rotation.y = pose.yaw;
      entry.holder.visible = true;
      animate(entry,pose);
      return true;
    },
    end() { for (const e of slots.values()) if (e.holder && e.frame !== frame) e.holder.visible = false; },
    hide() { for (const e of slots.values()) if (e.holder) e.holder.visible = false; },
    setQuality(profile) {
      const next = ['pc','ultra','realistic','high','pc-high','pc-ultra'].includes(profile);
      if (next === detail) return;
      detail = next;
      for (const e of slots.values()) setDetail(e);
    },
    snapshot() {
      return [...slots.values()].map(e => ({slot:e.slot,id:e.id,outfit:e.outfit,status:e.status,
        visible:e.holder?.visible === true,team:e.team,role:e.role,triangles:e.triangles || 0}));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const e of slots.values()) disposeEntry(e);
      slots.clear();
      root.removeFromParent();
    },
  };
}
