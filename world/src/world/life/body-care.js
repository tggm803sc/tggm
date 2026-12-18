import { readActivities,writeActivities } from './city-activities.js';
import { readSlice,writeSlice } from './life-save.js';
import { needEffects } from './needs.js';

const care=Object.freeze({
  shower:Object.freeze({hygiene:38,mood:3}),
  sleep:Object.freeze({energy:36,stress:-9}),
});
const locations=new Set(['chester-family-home','apartment-2b','harbor-row-loft','uptown-penthouse']);

export function finishBodyCare(save,{kind,place,day,completed,at=Date.now()}={}){
  if(!save?.profile||!Object.hasOwn(care,kind)||!locations.has(place)||!Number.isSafeInteger(day)||day<1||completed!==true)
    return {ok:false,save,reason:'Finish the real home activity first.'};
  const visits=readSlice(save,'bodyCare');
  if((visits[kind]?.day||0)>=day)return {ok:false,save,already:true};
  const stats=needEffects(readActivities(save).stats,care[kind]);
  const next=writeActivities(save,{stats},'body-care:'+kind);
  return {ok:true,save:writeSlice(next,'bodyCare',{...visits,[kind]:{place,day,at}},'body-care:'+kind,at),
    message:kind==='shower'?'Shower complete · Hygiene restored':'Rest complete · Energy restored'};
}
