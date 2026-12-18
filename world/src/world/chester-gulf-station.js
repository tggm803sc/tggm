import { CHESTER_HOUSE_SETBACK } from './life/chester-property-layout.js';

/** The archival entry is real. The stops, exhibit and decisions are fictional.
 * Source: https://nationalregister.sc.gov/SurveyReports/HC12001.pdf#page=65
 */
export const GULF_ID='chester-1935-gulf-station-restoration';
const MISSION=Object.freeze({id:GULF_ID,title:'1935 Gulf Station Restoration',
  chapter:'chester-preservation',chapterTitle:'Chester Preservation'});
const STREET='scene-family-home';
const focusLabel=Object.freeze({
  'service-stories':'Service Stories',
  'roadside-design':'Roadside Design',
});
const handoff=(focus)=>focusLabel[focus] ?? 'the station';
const scene=(sceneId,name,x,z,radius=.92)=>Object.freeze({
  sceneId,name,point:Object.freeze({x,z:z+(sceneId===STREET?CHESTER_HOUSE_SETBACK:0),radius}),
});
const choice=(id,label)=>Object.freeze({id,label});
const row=(id,target,line,choices,accept,decline)=>Object.freeze({
  id,target,line,choices:Object.freeze(choices),accept:Object.freeze(accept),decline,
});

export const GULF_STOPS=Object.freeze([
  row('gulf-survey-card',scene(STREET,'Courthouse square · archive citation',-194.8,-173.65),
    'The state survey lists the Gulf Service Station as built around 1935 at 119 Lancaster Street, Chester, site 093-0095.01. We’re filing the source at the public square. The old address does not tell us the station’s current condition or who can enter.',
    [choice('record-citation','File the survey citation, with condition unknown'),choice('claim-inspection','Mark the station inspected and open')],
    ['record-citation'],'An archival entry is not an inspection, an invitation, or proof of present condition.'),
  row('gulf-exhibit-brief',scene(STREET,'TGG Motors Yard · public apron',-176,-113),
    'The shop crew can help you plan a tabletop exhibit. Focus on the people who did everyday work, or compare how old roadside businesses made themselves easy to spot. Either display is a fictional proposal, with no object collected from the property.',
    [choice('service-stories','Choose Service Stories'),choice('roadside-design','Choose Roadside Design')],
    ['service-stories','roadside-design'],'Choose one exhibit focus.'),
  row('gulf-review-copy',scene('scene-chester-second-spin','Second Spin Records · caption proof table',-1.6,-4.25),
    focus=>'Proofread the '+handoff(focus)+' caption. '+(focus==='service-stories'?
      'Invite voluntary, credited accounts from retired workers. Don’t claim any interview took place. ':
      'Label the mockup as original educational art. Don’t describe any specific pump, canopy, or sign as surviving. ')+
      'Put a plain-language caption and space for corrections beside the draft.',
    [choice('approve-caption','File the accessible caption and correction box'),choice('claim-original','Label the exhibit as a recovered original')],
    ['approve-caption'],'The material is a mockup. Keep provenance and corrections visible.'),
  row('gulf-public-proposal',scene(STREET,'Dreamland Little Theater · exhibit mark',-271.35,-214.55),
    focus=>'Present the fictional '+handoff(focus)+' table at Dreamland. It can open as an educational exhibit. Actual condition, owner permission, and professional review are unresolved; the plan does not authorize work at the real place.',
    [choice('file-proposal','Open the in-game exhibit and file the proposal'),choice('authorize-work','Announce on-site restoration has started')],
    ['file-proposal'],'The community proposal does not authorize a repair, construction, or site visit.'),
]);

export function gulfAvailable(save){
  const kit=save?.world?.chesterCareerRoute?.receipts?.['collect-kit'];
  return !!(save?.profile?.id&&kit?.id==='collect-kit'&&kit.type==='pickup'&&kit.count===1);
}
export function readGulf(save){
  const state=save?.world?.chesterPreservation?.gulfStation;
  const receipts=[];
  if(state?.version===1&&Array.isArray(state.receipts)){
    for(const [index,stop] of GULF_STOPS.entries()){
      const receipt=state.receipts[index];
      if(receipt?.id!==stop.id||!stop.accept.includes(receipt.choice))break;
      receipts.push({id:stop.id,choice:receipt.choice});
    }
  }
  const complete=receipts.length===GULF_STOPS.length;
  return {complete,active:!complete&&state?.version===1&&state.active===true,
    receipts,focus:receipts[1]?.choice??null};
}
export function gulfScene(save){
  const state=readGulf(save),stop=GULF_STOPS[state.receipts.length];
  if(!gulfAvailable(save)||!state.active||!stop)return null;
  const detail=typeof stop.line==='function'?stop.line(state.focus):stop.line;
  return {mission:MISSION,step:['verse','hook','consequence'][Math.min(state.receipts.length,2)],
    place:stop.id,target:stop.target,
    line:`Stop ${state.receipts.length+1}/${GULF_STOPS.length} · ${stop.target.name}. ${detail}`,options:stop.choices};
}
export function gulfBoardRow(save){
  if(!gulfAvailable(save))return null;
  const state=readGulf(save);
  return {...MISSION,state:state.complete?'complete':state.active?'active':'available',
    receipt:state.complete?{effect:{label:handoff(state.focus)+' · fictional Dreamland exhibit complete. No restoration or site access.'}}:null};
}
const update=(save,active,receipts,at)=>({...save,modified:at,world:{...save.world,
  chesterPreservation:{...save.world.chesterPreservation,gulfStation:{version:1,active,receipts}}}});
export function suspendGulf(save,at=Date.now()){
  const state=readGulf(save);
  return state.active?update(save,false,state.receipts,at):save;
}
export function applyGulf(save,action,{id}={},context={},at=Date.now()){
  const fail=reason=>({ok:false,reason});
  if(!gulfAvailable(save)||context.inMission!==false)return fail('Pick up the Chester Local Set kit and finish active play first.');
  const state=readGulf(save);
  if(state.complete)return fail('The fictional Gulf Station exhibit is already filed.');
  const stop=GULF_STOPS[state.receipts.length];
  if(action==='track'&&id===GULF_ID){
    return {ok:true,save:state.active?save:update(save,true,state.receipts,at),
      line:'Gulf Station · next stop: '+stop.target.name+'.'};
  }
  const scene=gulfScene(save);
  if(action!=='select'||!scene||context.sceneId!==scene.target.sceneId||context.onFoot!==true||context.reachable!==true)
    return fail('Reach the marked stop on foot. Nothing was saved.');
  if(!stop.accept.includes(id))return fail(stop.decline);
  const receipts=[...state.receipts,{id:stop.id,choice:id}];
  const active=receipts.length<GULF_STOPS.length;
  const result=update(save,active,receipts,at);
  return {ok:true,save:result,line:active?'Filed. Next: '+GULF_STOPS[receipts.length].target.name+'.':
    gulfBoardRow(result).receipt.effect.label};
}
