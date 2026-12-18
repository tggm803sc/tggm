import { readActivities, writeActivities } from './city-activities.js';
import { readSlice, writeSlice } from './life-save.js';
import { needEffects } from './needs.js';

const homeOnly='chester-family-home';
const recipes=new Set(['eggs','bacon','pancakes','steak','pasta']);
export function chesterCookStatus(save,{day,site=homeOnly}={}){
  if(!save?.profile||site!==homeOnly||!Number.isSafeInteger(day)||day<=0)
    return {ok:false,reason:'No active kitchen meal.'};
  if(save.world?.entry?.stage==='family-home')return {ok:false,reason:'Finish the Moving Day opening first.'};
  if((readSlice(save,'homeCooking')[site]?.day||0)>=day)
    return {ok:false,reason:'You already cooked here today.'};
  return {ok:true};
}
export function finishChesterCooking(save,{day,site=homeOnly,recipe,cleaned,at=Date.now()}={}){
  const status=chesterCookStatus(save,{day,site});
  if(!status.ok||cleaned!==true||!recipes.has(recipe))return {ok:false,save,reason:status.reason||'This meal was not completed.'};
  const stats=needEffects(readActivities(save).stats,{hunger:28,mood:3});
  const fed=writeActivities(save,{stats},'home-cooked-meal');
  const receipt={day,site,recipe,at};
  return {ok:true,receipt,save:writeSlice(fed,'homeCooking',{...readSlice(fed,'homeCooking'),[site]:receipt},'home-cooking:'+site,at)};
}
