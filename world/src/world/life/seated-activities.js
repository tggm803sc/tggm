import { readSlice, writeSlice } from './life-save.js';
import { DEFAULT_NEEDS, needEffects } from './needs.js';

const COOLDOWN=120_000;
const ACTIONS=Object.freeze({
 notebook:{message:'Wrote a studio idea in your notebook.', effects:{inspiration:3}, record:'notebookEntries'},
 studio:{message:'Played a quick four-pad pattern.',effects:{mood:1,inspiration:3},record:'practiceTakes'},
});
// The prompt verifies a real, reachable object and a fully seated character.
// This layer owns only the small saved result; never wallet, mission or stats
// outside the existing life-needs slice.
export function applySeatedActivity(save,kind,{at=Date.now()}={}){
 const def=Object.hasOwn(ACTIONS,kind)?ACTIONS[kind]:null;
 if(!save||!def||!Number.isFinite(at)||at<0)return {ok:false,save};
 if(kind==='notebook'&&save.world?.entry?.chapterOneKit!==true)return {ok:false,save};
 const state=readSlice(save,'activities',()=>({stats:DEFAULT_NEEDS}));
 const used=state.seatedUseAt||{}, before=used[kind];
 if(Number.isFinite(before)&&at-before<COOLDOWN)return {ok:false,save,message:'You just did that.'};
 const seated=state.seated||{};
 const count=Math.max(0,Number.isSafeInteger(seated[def.record])?seated[def.record]:0);
 const next=writeSlice(save,'activities',{
  ...state,stats:needEffects(state.stats,def.effects),
  seated:{...seated,[def.record]:Math.min(99999,count+1)},
  seatedUseAt:{...used,[kind]:at},
 },'life:seated-'+kind,at);
 return {ok:true,save:next,message:def.message};
}
