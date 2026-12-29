/** Authored wall sockets, per-career design v1. No arbitrary transform or
 * structural placement: only heights checked for this same wall mirror. */
import { readSlice, writeSlice } from './life-save.js';
export const FAMILY_FIXTURE_KEY='familyFixtures';
export const MIRROR_HEIGHTS=Object.freeze({lower:1.45,original:1.60,higher:1.75});
export const DEFAULT_FAMILY_FIXTURES=Object.freeze({version:1,mirror:'original'});
const fields=Object.keys(DEFAULT_FAMILY_FIXTURES);
export function validateFamilyFixtures(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==fields.length||
    !fields.every(k=>Object.hasOwn(value,k))||value.version!==1||typeof value.mirror!=='string'||!Object.hasOwn(MIRROR_HEIGHTS,value.mirror))return {ok:false,reason:'Choose an authored mirror height.'};
 return {ok:true,plan:{version:1,mirror:value.mirror}};
}
export function readFamilyFixtures(save){
 const raw=readSlice(save,FAMILY_FIXTURE_KEY,()=>({}));
 const valid=validateFamilyFixtures(raw);
 return valid.ok?valid.plan:{...DEFAULT_FAMILY_FIXTURES};
}
export function changeFamilyFixtures(save,plan){
 const valid=validateFamilyFixtures(plan);
 if(!save||!valid.ok)return {...valid,ok:false,save};
 return {...valid,save:writeSlice(save,FAMILY_FIXTURE_KEY,valid.plan,'family-fixture-design')};
}
export function findFamilyMirror(root){
 const frame=root?.getObjectByName('sister-bedroom-mirror-frame');
 const glass=root?.getObjectByName('sister-bedroom-mirror-glass');
 return frame?.isGroup&&glass?.isMesh?{frame,glass}:null;
}
export function applyFamilyFixtures(root,plan){
 const valid=validateFamilyFixtures(plan),parts=findFamilyMirror(root);
 if(!valid.ok||!parts)return {ok:false,reason:'Authored mirror is unavailable.'};
 const y=MIRROR_HEIGHTS[valid.plan.mirror];
 parts.frame.position.y=y;parts.glass.position.y=y;parts.frame.updateMatrixWorld(true);parts.glass.updateMatrixWorld(true);
 return {ok:true,plan:valid.plan};
}

/** Restore the committed authored fixture before closing the editor. The
 * browser close event is queued, so restoration cannot rely on it alone. */
export function closeFamilyFixturePreview(editor,close){
 if(editor)editor.restore();
 close();
}
