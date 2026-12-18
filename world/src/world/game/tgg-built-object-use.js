/** Live-mode interactions for actual purchased instances, not catalog entries.
 * Uses the active room and world collider set; never moves the foot capsule. */
import { SPECTRUM_ROUTER } from '../life/tgg-build-catalog.js';
import { ownsStorefront, storefrontIdFromUnit } from '../storefront-empire.js';
import { ownsBuildZone, catalogFurniture, footprint, readRoom, furnitureBaseHeight, FAMILY_BUILD_UNIT, FAMILY_YARD_UNIT } from '../life/furniture-room.js';
import { readSlice, writeSlice } from '../life/life-save.js';
import { chesterFridgeLabel, useChesterFridge } from '../life/chester-market.js';
import { DEFAULT_NEEDS, needEffects } from '../life/needs.js';
import { FOOT, blockedByCapsule } from './foot-physics.js';
import { availableFurnitureSeat } from './furniture-seating.js';

const TYPES = Object.freeze({
  [SPECTRUM_ROUTER]: 'fiber',
  'tgg-build-bed': 'bed', 'tgg-build-fridge': 'drink', 'tgg-compact-fridge': 'drink',
  'tgg-build-sink': 'wash', 'tgg-build-shower': 'wash',
  'tgg-build-turntable': 'listen', 'tgg-build-speakers': 'listen', 'studio-monitor-stand': 'listen',
  'flat-screen-tv': 'watch', 'warm-floor-lamp':'lights','tgg-build-fan':'lights','tgg-build-neon':'lights',
});
const USES = Object.freeze({
  fiber: { label: 'Toggle TGG Spectrum Wi-Fi', effects: {} },
  drink: { label: 'Get a cold drink', receipt: 'Had a cold drink.', effects: { hunger: 2, comfort: 2 } },
  wash: { label: 'Wash up', receipt: 'Washed up.', effects: { comfort: 4, stress: -2 } },
  listen: { label: 'Listen to the mix', receipt: 'Took a moment to listen to the mix.', effects: { mood: 2, inspiration: 4 } },
  watch: { label: 'Take a TV break', receipt: 'Took a short TV break.', effects: { mood: 3, stress: -2 } },
  record:{label:'Try a booth take',receipt:'Checked a short vocal take.',effects:{inspiration:3}},
  mix:{label:'Practice a mix',receipt:'Worked on the mix for a moment.',effects:{inspiration:3,stress:-1}},
  play:{label:'Play for a moment',receipt:'Took a quick game break.',effects:{mood:3,stress:-1}},
  inspect:{label:'Inspect the piece',receipt:'Took a closer look.',effects:{}},
  cook:{label:'Prepare a snack',receipt:'Made a quick snack.',effects:{hunger:4}},
  grill:{label:'Grill a snack',receipt:'Grilled a quick snack outside.',effects:{hunger:4,mood:1}},
  shoot:{label:'Take a practice shot',receipt:'Practiced at the hoop.',effects:{mood:2}},
  store:{label:'Open or close storage',receipt:'Toggled the storage door.',effects:{}},
  lights:{label:'Switch the light',receipt:'Toggled the light.',effects:{}},
  use:{label:'Try the controls',receipt:'Checked the controls.',effects:{}},

});
export const BUILT_USE_COOLDOWN_MS = 120_000;
const definitions={get:catalogFurniture};
const toggles=new Set(['lights','store','fiber']);
export function builtObjectUseKind(id){
 const c=definitions.get(id);
 if(!c)return null;
 const kind=c.use??(Object.hasOwn(TYPES,id)?TYPES[id]:(c.generated||id.startsWith('tgg-night-'))&&!c.seatY?'inspect':null);
 return kind==='bed'||Object.hasOwn(USES,kind)?kind:null;
}
function isGroceryFridge(id) {
 const c=definitions.get(id);
 return ['tgg-build-fridge','tgg-compact-fridge','tgg-night-double-fridge'].includes(id) || c?.form==='double-fridge';
}
export function builtObjectActionLabel(save,selected){
 if(!selected)return '';
 return isGroceryFridge(selected.catalogId)?chesterFridgeLabel(save,selected.unit):selected.label;
}
const itemKey=(unit,itemId,catalogId)=>JSON.stringify([unit,itemId,catalogId]);
export function readBuiltObjectPower(save,unit,item){
 const state=readSlice(save,'activities',()=>({})).builtObjectPower;
 return state?.[itemKey(unit,item.id,item.catalogId)]===true;
}
export const isSpectrumUnit=unit=>unit===FAMILY_BUILD_UNIT||unit==='2b'||unit==='808';
export function spectrumOnline(save,unit,placed){
 return isSpectrumUnit(unit)&&Array.isArray(placed)&&placed.some(item=>
  item.catalogId===SPECTRUM_ROUTER&&readBuiltObjectPower(save,unit,item));
}
export const studioUploadDelayMs=(connected)=>connected?600:1800;
export function ownsBuiltObjectUnit(save,unit){
 if(unit==='2b')return ownsBuildZone(save);
 const storefront=storefrontIdFromUnit(unit);
 return storefront?ownsStorefront(save,storefront):unit==='808'||unit===FAMILY_BUILD_UNIT||unit===FAMILY_YARD_UNIT;
}


export function availableBuiltObjectUse(room, player, colliders = [], radius = 0.52) {
  if (!Array.isArray(room?.items) || ![player?.x, player?.z].every(Number.isFinite)) return null;
  const feet = player.y || 0;
  if (blockedByCapsule(colliders, player.x, player.z, feet)) return null;
  let nearest = radius;
  let choice = null;
  for (const item of room.items) {
    const kind = builtObjectUseKind(item?.catalogId);
    const def = definitions.get(item?.catalogId);
    if (!kind || !def || ![item.x, item.z, item.rotation].every(Number.isFinite)) continue;
    const heading = item.rotation * Math.PI / 180;
    const box = footprint(item);
    const forward=[Math.sin(heading),Math.cos(heading)], side=[Math.cos(heading),-Math.sin(heading)];
    const dirs=kind==='bed'?[side,side.map(v=>-v)]:['inspect','lights','play','shoot','fiber'].includes(kind)?
      [forward,side,side.map(v=>-v),forward.map(v=>-v)]:[forward];
    for (const [dx, dz] of dirs) {
      const pad = FOOT.radius + 0.055;
      const tx = Math.abs(dx) < 1e-9 ? Infinity : ((dx > 0 ? box.maxX + pad : box.minX - pad) - item.x) / dx;
      const tz = Math.abs(dz) < 1e-9 ? Infinity : ((dz > 0 ? box.maxZ + pad : box.minZ - pad) - item.z) / dz;
      const distance = Math.min(tx, tz);
      const x = item.x + dx * distance, z = item.z + dz * distance;
      const gap = Math.hypot(player.x - x, player.z - z);
      if (gap > nearest || blockedByCapsule(colliders, x, z, feet)) continue;
      // The approach itself must be reachable from the capsule’s current
      // position; no using the object remotely through a wall or another prop.
      let clear = true;
      for (let step = 1; step <= 6; step++) {
        const t = step / 6;
        if (blockedByCapsule(colliders, player.x + (x - player.x) * t, player.z + (z - player.z) * t, feet)) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      let seat = null;
      if (kind === 'bed') {
        seat = { id: 'bought-rest:' + item.id, label: 'bed', kind: 'sleep', x: item.x, z: item.z,
          y: (def.restY??def.sleepY??0.448*def.h)+furnitureBaseHeight(room.unit,item.z), heading: heading + Math.PI, approachX: x, approachZ: z, colliderTag: box.tag };
        if (!availableFurnitureSeat([seat], player, colliders, radius)) continue;
      }
      nearest = gap;
      choice = { kind, unit:room.unit, itemId: item.id, catalogId: item.catalogId, seat,
        label: seat ? 'Rest on the bed' : USES[kind].label };
    }
  }
  return choice;
}

/** Small, bounded existing needs effects. Shared per action across owned
 * objects/rooms and persisted with the career, not reset by Continue. */
export function useBuiltObject(save, selected, { at = Date.now() } = {}) {
  if (!save || !Number.isFinite(at) || !selected ||
      builtObjectUseKind(selected.catalogId) !== selected.kind || !Object.hasOwn(USES, selected.kind)) return { ok: false, save };
  if(selected.unit&&(!ownsBuiltObjectUnit(save,selected.unit)||!readRoom(save,selected.unit).items.some(item=>
    item.id===selected.itemId&&item.catalogId===selected.catalogId)))return {ok:false,save};
  if (selected.unit && isGroceryFridge(selected.catalogId)) {
    const stocked=useChesterFridge(save,selected.unit,{at});
    if(stocked)return stocked;
  }
  const activity = readSlice(save, 'activities', () => ({ stats: DEFAULT_NEEDS }));
  if(toggles.has(selected.kind)){
    if(!selected.unit || (selected.kind==='fiber'&&!isSpectrumUnit(selected.unit)))return {ok:false,save};
    const unit=selected.unit;
    const key=itemKey(unit,selected.itemId,selected.catalogId);
    const old=activity.builtObjectPower??{};
    const power=old[key]!==true;
    const kept=Object.entries(old).filter(([k,v])=>k!==key&&v===true).slice(-95);
    const builtObjectPower=Object.fromEntries(power?[...kept,[key,true]]:kept);
    return {ok:true,power,message:selected.kind==='lights'?(power?'Light on.':'Light off.'):selected.kind==='fiber'?(power?'TGG Spectrum Wi-Fi connected · faster studio uploads here.':'TGG Spectrum Wi-Fi disconnected.'):(power?'Opened storage.':'Closed storage.'),
      save:writeSlice(save,'activities',{...activity,builtObjectPower},'life-needs:built-'+selected.kind,at)};
  }
  const prior = activity.builtUseAt?.[selected.kind];
  if (Number.isFinite(prior) && at - prior < BUILT_USE_COOLDOWN_MS) {
    return { ok: false, save, message: 'You did that recently.' };
  }
  const use = USES[selected.kind],def=definitions.get(selected.catalogId);
  if(selected.kind==='inspect'&&!def.generated)return {ok:true,save,message:def.label,inspectOnly:true};
  const bonus=def.bonuses;
  const effects=bonus?{...use.effects,comfort:(use.effects.comfort??0)+bonus.comfort,
    mood:(use.effects.mood??0)+bonus.hype,inspiration:(use.effects.inspiration??0)+bonus.studio}:use.effects;
  return { ok: true, message: selected.kind==='inspect'?def.label:use.receipt, save: writeSlice(save, 'activities', {
    ...activity, stats: needEffects(activity.stats,effects),
    builtUseAt: { ...activity.builtUseAt, [selected.kind]: at },
  }, 'life-needs:built-' + selected.kind, at) };
}
