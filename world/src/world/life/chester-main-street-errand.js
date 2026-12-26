/** Optional fictional local service errand at two existing Chester counters.
 * One lifetime completion receipt in the existing activities save v1 slice.
 * No main mission flags, story dialogue, offline settlement or new wallet. */
import { readActivities,writeActivities } from './city-activities.js';
import { chesterShopSite,chesterShopInfo } from './chester-walk-in-shops.js';
import { applyCareerRewards } from '../careers.js';

export const CHESTER_ERRAND=Object.freeze({id:'chester-main-street-supply-run',label:'Main Street supply delivery',
  origin:'chester-counter',pickup:'eastside-hardware',reward:24});
const dayOK=n=>Number.isSafeInteger(n)&&n>=1;
const phases=new Set(['accepted','collected','cancelled','complete']);
export function readChesterErrand(save){
 const raw=readActivities(save).chesterErrand;
 if(raw==null)return {id:CHESTER_ERRAND.id,phase:'available'};
 if(!raw||typeof raw!=='object'||raw.id!==CHESTER_ERRAND.id||!phases.has(raw.phase)||!dayOK(raw.acceptedDay))
  return {id:CHESTER_ERRAND.id,phase:'invalid'};
 const picked=raw.phase==='collected'||raw.phase==='complete'||(raw.phase==='cancelled'&&raw.pickupDay!=null);
 if(picked&&(!dayOK(raw.pickupDay)||raw.pickupDay<raw.acceptedDay))
  return {id:CHESTER_ERRAND.id,phase:'invalid'};
 if(raw.phase==='complete'&&(!dayOK(raw.completedDay)||raw.completedDay<raw.pickupDay||raw.reward!==CHESTER_ERRAND.reward))
  return {id:CHESTER_ERRAND.id,phase:'invalid'};
 if(raw.phase==='cancelled'&&(!dayOK(raw.cancelledDay)||raw.cancelledDay<(raw.pickupDay??raw.acceptedDay)))
  return {id:CHESTER_ERRAND.id,phase:'invalid'};
 if(raw.phase==='accepted'&&raw.pickupDay!=null)return {id:CHESTER_ERRAND.id,phase:'invalid'};
 if(raw.phase!=='cancelled'&&raw.cancelledDay!=null)return {id:CHESTER_ERRAND.id,phase:'invalid'};
 if(raw.phase!=='complete'&&(raw.completedDay!=null||raw.reward!=null))return {id:CHESTER_ERRAND.id,phase:'invalid'};
 return {...raw};
}
/** Only the running session supplies this context; the host re-reads it
 * at confirmed click. No phone action or free-roam activity menu can pay it. */
function eligible(ctx){
 if(ctx?.free!==true||ctx.onChesterLot!==true||ctx.mode!=='foot'||ctx.inside!==true||ctx.nearService!==true||
  !['scene-neighborhood','scene-family-home'].includes(ctx.sceneId)||
  !dayOK(ctx.day)||!Number.isFinite(ctx.hour)||ctx.hour<0||ctx.hour>=24||
  ![CHESTER_ERRAND.origin,CHESTER_ERRAND.pickup].includes(ctx.siteId))return false;
 return chesterShopInfo(chesterShopSite(ctx.siteId),{day:ctx.day,hour:ctx.hour})?.open===true;
}
export function chesterErrandChoices(save,ctx){
 if(!eligible(ctx))return [];
 const state=readChesterErrand(save),atOrigin=ctx.siteId===CHESTER_ERRAND.origin;
 if(state.phase==='invalid'||state.phase==='complete')return [];
 if(ctx.day<(state.pickupDay??state.acceptedDay??1))return [];
 if((state.phase==='available'||state.phase==='cancelled')&&atOrigin)
  return [{id:'errand-accept',label:'Accept Main Street supply delivery · earn $24 game cash'}];
 if(state.phase==='accepted'||state.phase==='collected'){
  const choices=[];
  if(state.phase==='accepted'&&!atOrigin)choices.push({id:'errand-pickup',label:'Collect the delivery parcel · no charge'});
  if(state.phase==='collected'&&atOrigin)choices.push({id:'errand-deliver',label:'Hand over the parcel · receive $24 game cash'});
  choices.push({id:'errand-cancel',label:'Drop local errand · no reward'});
  return choices;
 }
 return [];
}
export function applyChesterErrand(save,action,ctx,at=Date.now()){
 const fail=reason=>({ok:false,save,reason});
 const state=readChesterErrand(save);
 if(!chesterErrandChoices(save,ctx).some(c=>c.id===action))return fail('That errand step is not available at this counter.');
 const day=ctx.day;
 let next,line,reward=0;
 switch(action){
  case 'errand-accept':
   next={id:CHESTER_ERRAND.id,phase:'accepted',acceptedDay:day};
   line='Supply delivery accepted · walk to Eastside Hardware and collect the parcel at its counter.';
   break;
  case 'errand-pickup':
   next={...state,phase:'collected',pickupDay:day};
   line='Parcel collected · return to The Chester Counter to hand it over.';
   break;
  case 'errand-cancel':
   next={...state,phase:'cancelled',cancelledDay:day};
   line='Supply delivery dropped · no payment or charge.';
   break;
  case 'errand-deliver':
   if(!Number.isFinite(save?.profile?.cash)||save.profile.cash<0||
      save.profile.cash+CHESTER_ERRAND.reward>Number.MAX_SAFE_INTEGER)return fail('Invalid career cash balance.');
   reward=CHESTER_ERRAND.reward;
   next={...state,phase:'complete',completedDay:day,reward};
   line='Main Street supply delivery complete · +$24 game cash.';
   break;
  default:return fail('Unknown errand action.');
 }
 // Receipt and payment are part of one immutable career document. Host either
 // saves that document once or rolls the whole action back.
 const journaled=writeActivities(save,{chesterErrand:next},action);
 const updated=reward?applyCareerRewards(journaled,{cash:reward,at}):journaled;
 return {ok:true,save:updated,phase:next.phase,action,reward,line};
}

/** Current optional errand target and schedule from the same shop authority
 * used by its door and checkout. Never changes journal, wallet, or clock. */
export function chesterErrandObjective(save,{day,hour}={}){
 const state=readChesterErrand(save);
 if(!['accepted','collected'].includes(state.phase)||!dayOK(day)||!Number.isFinite(hour)||hour<0||hour>=24||
    day<(state.pickupDay??state.acceptedDay))return null;
 const siteId=state.phase==='accepted'?CHESTER_ERRAND.pickup:CHESTER_ERRAND.origin;
 const site=chesterShopSite(siteId), info=chesterShopInfo(site,{day,hour});
 if(!info)return null;
 const verb=state.phase==='accepted'?'Collect parcel':'Deliver parcel';
 const short=state.phase==='accepted'?'Hardware':'Counter';
 const opening=info.open?null:nextChesterErrandOpening(site,{day,hour});
 const openingLabel=opening?(opening.day===day?'today':'tomorrow')+' '+String(opening.hour).padStart(2,'0')+':00':null;
 return {siteId,phase:state.phase,open:info.open,hours:info.hours,opening,openingLabel,
   label:verb+' · '+site.title,shortLabel:verb+' · '+short+(openingLabel?' · opens '+openingLabel:' · open')};
}
/** Both errand stores are daily. Search only the next 24 game hours and
 * use the normal shared shop-hours check; no invented opening shortcuts. */
export function nextChesterErrandOpening(site,{day,hour}){
 if(!site||!dayOK(day)||!Number.isFinite(hour)||hour<0||hour>=24)return null;
 const start=(day-1)*24+hour;
 for(let n=Math.floor(start)+1;n<=Math.floor(start)+24;n++){
   const next={day:Math.floor(n/24)+1,hour:n%24};
   if(chesterShopInfo(site,next)?.open===true)return next;
 }
 return null;
}
export function chesterErrandWaitOffer(save,ctx){
 if(ctx?.free!==true||ctx.onChesterLot!==true||ctx.mode!=='foot'||
    !['scene-neighborhood','scene-family-home'].includes(ctx.sceneId)||
    !(ctx.nearDoor===true||ctx.inside===true&&ctx.nearService===true))return null;
 const objective=chesterErrandObjective(save,ctx);
 return objective&&!objective.open&&objective.siteId===ctx.siteId&&objective.opening?objective:null;
}
/** A capped increment of the normal city clock, never crosses more than one
 * hour boundary per frame. Wait finishes at the exact real opening; actual
 * session still runs canonical hourly persistence and midnight settlement. */
export function chesterErrandWaitHours({day,hour},opening,delta){
 if(!dayOK(day)||!Number.isFinite(hour)||hour<0||hour>=24||!dayOK(opening?.day)||
    !Number.isFinite(opening.hour)||opening.hour<0||opening.hour>=24||!Number.isFinite(delta)||delta<0)return 0;
 const remaining=(opening.day-day)*24+opening.hour-hour;
 if(remaining<=0||remaining>24)return 0;
 return Math.min(remaining,0.25,delta*2);
}
