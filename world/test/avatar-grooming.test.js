import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { buildAvatarHair,buildAvatarHeadwear } from '../src/world/game/avatar-grooming-mesh.js';
import { buildStudioCharacter } from '../src/world/game/character-2026.js';
import { APPEARANCE, defaultAvatarConfig, applyAvatarToSave } from '../src/world/avatar-config.js';
import { normalizeDrip,resolveDrip } from '../src/world/avatar/drip.js';
import { saveLook,loadLook } from '../src/world/avatar/wardrobe.js';
import { mountPlayerDrip } from '../src/world/game/player-drip-mesh.js';

const dispose=m=>{m.geometry.dispose();m.material.dispose();};
const styles=['taper-fade','temp-fade','high-top-locs','shoulder-twists','cornrows','box-braids','sponge-curls','waves','afro'];
const styled={hair:'high-top-locs',hairTrim:'honey-tips',hairColor:'mahogany',beard:'goatee',inkFit:'ink-tank',
  inkLeft:'signal-band',inkRight:'laurel-line',inkChest:'uptown-crown',inkNeck:'north-star'};
const fitted={...defaultAvatarConfig(),bodySource:'procedural',identityId:'studio-2026',drip:styled};

test('nine original hair silhouettes create distinct single opaque mesh geometries within a mobile budget',()=>{
  const forms=new Map();
  for(const style of styles){
    for(const low of [false,true]){
      const mesh=buildAvatarHair({style,low,trim:'#e3b372'});
      assert(mesh.isMesh&&!mesh.material.transparent);
      const {position,color}=mesh.geometry.attributes;
      mesh.geometry.computeBoundingBox();
      const bb=mesh.geometry.boundingBox;
      assert(position.array.every(Number.isFinite));
      assert.equal(position.count,color.count);
      assert(position.count/3 <= (low ? 2700 : 7600),style + ' exceeded geometry budget');
      assert(bb.min.y>=-.27&&bb.max.y<.32&&bb.max.x<.20,style+' is bounded');
      if(low)forms.set(style,Array.from(position.array).slice(0,150).join(',')+'|'+position.count+'|'+bb.min.y+'|'+bb.max.x);
      dispose(mesh);
    }
  }
  assert.equal(new Set(forms.values()).size,styles.length);
  for(const id of ['chester-cap','808-beanie']){
    const m=buildAvatarHeadwear({id,color:'#204829',low:true});
    assert(m.isMesh&&m.geometry.attributes.position.count/3<600);dispose(m);
  }
});

test('wardrobe preserves independent approved ink placements and tint across save and saved looks only',()=>{
  assert.deepEqual(normalizeDrip(styled),{...normalizeDrip(),...styled});
  assert.equal(normalizeDrip({inkNeck:'<svg onload=x>',hair:'bad'}).inkNeck,'none');
  const original={revision:1,profile:{cash:80,avatar:defaultAvatarConfig()},world:{missions:['old']}};
  const change=applyAvatarToSave(original,fitted);
  assert.equal(change.ok,true);
  assert.equal(change.save.world,original.world);
  assert.equal(change.save.profile.cash,80);
  const restored=loadLook(saveLook(null,'look-1',change.save.profile.avatar),'look-1').appearance;
  assert.deepEqual(restored.drip,normalizeDrip(styled));
});

test('creator grafts appear on the intended pose joints, covered ink is hidden, headwear never clips removable hair',()=>{
  const model=buildStudioCharacter(fitted,{detail:'mobile'});
  const labels=[];
  model.traverse(n=>labels.push(n.name));
  for(const id of ['avatar-groom-hair-high-top-locs','studio-facial-hair-goatee','avatar-ink-neck-north-star',
    'avatar-ink-chest-uptown-crown','avatar-ink-left-arm-signal-band','avatar-ink-right-arm-laurel-line','garment-ink-tank'])
    assert(labels.includes(id),id);
  const arm=model.getObjectByName('avatar-ink-left-arm-signal-band');
  assert.equal(arm.parent.type,'Group');
  const hatted=buildStudioCharacter({...fitted,drip:{...styled,inkFit:'covered',hat:'808-beanie'}},{detail:'mobile'});
  assert(hatted.getObjectByName('avatar-groom-headwear-808-beanie'));
  assert(!hatted.getObjectByName('avatar-groom-hair-high-top-locs'));
  assert(!hatted.getObjectByName('avatar-ink-chest-uptown-crown'));
  assert(hatted.getObjectByName('avatar-ink-neck-north-star'));
  for(const style of ['temp-fade','taper-fade','high-top-locs','shoulder-twists','sponge-curls','afro']){
    assert(APPEARANCE.hairStyles.some(row=>row.id===style));
  }
});

test('licensed rig mounts removable headwear, beard and only visible ink on owned bones with disposal',()=>{
  const torso=new T.Bone(),head=new T.Bone(),base=new T.Group();torso.name='Spine';head.name='Head';base.add(torso);torso.add(head);
  const result=mountPlayerDrip(base,resolveDrip({...styled,hat:'chester-cap'}),{low:true});
  assert(result.meshes.some(m=>m.name==='player-drip-hat'&&m.parent===head));
  assert(result.meshes.some(m=>m.name==='avatar-groom-beard-goatee'&&m.parent===head));
  assert(result.meshes.some(m=>m.name==='avatar-ink-neck-north-star'&&m.parent===torso));
  assert(!result.meshes.some(m=>/chest|arm|player-drip-hair/.test(m.name)));
  result.dispose();assert.equal(head.children.length,0);
});
