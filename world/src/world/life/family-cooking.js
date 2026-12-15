import { completeMovingDay, isNewLife } from '../entry.js';
import { eatFamilyMeal } from './family-visits.js';

export const FAMILY_COOKTOP = Object.freeze({ id:'cook-breakfast', label:'Cook breakfast',
  prompt:'Cook breakfast at the stove', x:7.3, z:5.52, radius:.85 });
export const FAMILY_RECIPES = Object.freeze([
  Object.freeze({ id:'skillet-eggs', name:'Skillet eggs and toast' }),
  Object.freeze({ id:'apple-oats', name:'Apple cinnamon oats' }),
]);

export function canCookFamilyMeal(position){
  if (position?.sceneId !== 'scene-family-home' || position.mode !== 'foot') return false;
  const p=position.player;
  return Number.isFinite(p?.x) && Number.isFinite(p?.z) &&
    Math.hypot(p.x-FAMILY_COOKTOP.x,p.z-FAMILY_COOKTOP.z)<=FAMILY_COOKTOP.radius;
}

/** Cooking and the table use the same daily meal. One transaction also records
 * the existing Moving Day breakfast step for a new life at home. */
export function cookFamilyMeal(save, id, {day,at=Date.now()}={}){
  const recipe=FAMILY_RECIPES.find(item=>item.id===id);
  if(!save || !recipe) return null;
  const meal=eatFamilyMeal(save,{day,at});
  if(meal.already) return meal;
  const starter=isNewLife(meal.save)?completeMovingDay(meal.save,'breakfast',at):null;
  const next=starter?.ok?starter.save:meal.save;
  return {...meal,save:next,speaker:'Chester kitchen',
    line:recipe.name+' is ready.'+(meal.visitCompleted?' Good to be home.':'')};
}
