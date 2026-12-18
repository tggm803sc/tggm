import { readActivities,writeActivities } from './city-activities.js';
import { readSlice,writeSlice } from './life-save.js';
import { needEffects } from './needs.js';

const care=Object.freeze({
  shower:Object.freeze({hygiene:38,mood:3}),
  sleep:Object.freeze({energy:36,stress:-9}),
});
const locations=new Set(['chester-family-home','apartment-2b']);
export const CHESTER_NAP_MINUTES = 30;
const LAST_SAME_DAY_MINUTE=23+59/60;

/** A daytime/evening nap never runs the overnight economy or changes the day. */
export function chesterNapClock(hour,day) {
  if(!Number.isFinite(hour)||hour<0||hour>=24||!Number.isSafeInteger(day)||day<1)return null;
  const available=Math.floor((LAST_SAME_DAY_MINUTE-hour)*60+1e-7);
  const minutes=Math.min(CHESTER_NAP_MINUTES,available);
  return minutes>0?{hour:Math.min(LAST_SAME_DAY_MINUTE,hour+minutes/60),day,minutes}:null;
}

export function finishBodyCare(save,{kind,place,day,hour,completed,at=Date.now()}={}){
  if(!save?.profile||!Object.hasOwn(care,kind)||!locations.has(place)||!Number.isSafeInteger(day)||day<1||completed!==true)
    return {ok:false,save,reason:'Finish the real home activity first.'};
  const visits=readSlice(save,'bodyCare');
  if((visits[kind]?.day||0)>=day)return {ok:false,save,already:true};
  const stats=needEffects(readActivities(save).stats,care[kind]);
  const next=writeActivities(save,{stats},'body-care:'+kind);
  const napClock=kind==='sleep'&&place==='chester-family-home'?chesterNapClock(hour,day):null;
  const receipt={place,day,at,...(napClock?{napMinutes:napClock.minutes,wakeHour:napClock.hour}:{})};
  const credited=writeSlice(next,'bodyCare',{...visits,[kind]:receipt},'body-care:'+kind,at);
  const updated=napClock?{...credited,world:{...credited.world,hour:napClock.hour,day:napClock.day}}:credited;
  return {ok:true,save:updated,...(napClock?{napClock}:{}),
    message:kind==='shower'?'Shower complete · Hygiene restored':napClock
      ?'Nap complete · '+napClock.minutes+' min passed · Energy restored'
      :'Rest complete · Energy restored'};
}
