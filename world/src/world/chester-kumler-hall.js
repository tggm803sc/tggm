import { CHESTER_HOUSE_SETBACK } from './life/chester-property-layout.js';
/** Fictional preservation planning. The game does not map or enter Kumler Hall.
 * Historical context is paraphrased from the SCDAH register and NPS record:
 * https://www.nationalregister.sc.gov/chester/S10817712013/index.htm
 * https://npgallery.nps.gov/AssetDetail/NRIS/83002190
 */
const option=(id,label)=>Object.freeze({id,label});
const site=(frame,label,x,z,radius=.95)=>Object.freeze({frame,label,x,z,radius});

export const KUMLER_STOPS=Object.freeze([
  {
    id:'kumler-survey',prompt:'Kumler · read the public survey card',
    site:site('street','Courthouse square · public history table',-196.5,-175.9,1.15),
    speaker:'Chester volunteer',
    line:'Kumler Hall was a Brainerd Institute dormitory built around 1916. The institute educated Black students in Chester. We’re reading an exterior reference card here in the square, not visiting the property. Mark what the record establishes and leave current conditions unverified.',
    actions:[option('record-only','Log the source and mark conditions unverified'),option('inspect-site','Enter the building to check conditions')],
    answer:'record-only',miss:'This mission does not enter or assess the real building. Use the public reference card.',
    note:'Kumler · exterior reference reviewed. Source credited; present-day condition unverified.',
  },{
    id:'kumler-audio',prompt:'Kumler · make a captioned exhibit cue',
    site:site('scene-chester-studio-808-annex','Studio 808 Chester Annex · listening station',-2.65,-.12),
    speaker:'Maya Osei',
    line:'Write a cue sheet for two soft pulses and a long pause. Give the visitor a written label they can read without sound. Leave the recording and any voice off this exhibit plan.',
    actions:[option('original-caption','Write the two-pulse cue and keep the caption'),option('unasked-voice','Record a visitor’s voice')],
    answer:'original-caption',miss:'This step makes a cue sheet, not a voice recording.',
    note:'Kumler · original two-pulse cue sheet and exhibit caption filed. No audio or voice recorded.',
  },{
    id:'kumler-stewardship',prompt:'Kumler · choose a stewardship plan',
    site:site('street','Chester Park Court · public apron',46.8,33),
    speaker:'Denise Stackhouse',
    line:'Start with the community: invite descendants and neighbors to review the wording, ask the owner what’s allowed, and leave repair decisions to qualified people. Nothing in our note awards permission.',
    actions:[option('consult-first','Draft community review and permission steps'),option('announce-work','Announce repair work today')],
    answer:'consult-first',miss:'No work is approved here. Write down who needs to be consulted first.',
    note:'Kumler · community-first stewardship plan drafted. Owner permission and professional review are still needed.',
  },{
    id:'kumler-handoff',prompt:'Kumler · file the exhibit sleeve',
    site:site('scene-chester-second-spin','Second Spin Records · credited exhibit sleeve table',-1.6,-4.25),
    speaker:'Second Spin clerk',
    line:'File one labeled copy for the fictional exhibit organizers. The archive source credit goes on the sleeve. Jordan’s audio master stays private, and the organizer’s copy is not for sale.',
    actions:[option('keep-master','File the credited exhibit copy and keep the master'),option('sell-master','Put the master in the sale crate')],
    answer:'keep-master',miss:'The record-store activity is a handoff, not a sale. Keep the master.',
    note:'Kumler · credited exhibit sleeve handed off in-game; the master remains private.',
  },{
    id:'kumler-exhibit',prompt:'Kumler · open the square listening card',
    site:site('street','Dreamland Little Theater · public in-game exhibit stage',-264.75,-214.6),
    speaker:'Chester volunteer',
    line:'Open the small listening card here on the game’s open-air Dreamland stage. The story is about the education Brainerd offered and what the community wants remembered. End with the note that nothing has been restored and the hall isn’t open through this mission.',
    actions:[option('close-card','Present the caption and file the exhibit plan'),option('claim-restored','Say the hall has been restored')],
    answer:'close-card',miss:'This is the fictional exhibit and plan, not restoration, public access, or an approval.',
    note:'Kumler Hall Revival · fictional Dreamland exhibit and stewardship plan complete. No restoration or site access.',
  },
].map(step=>Object.freeze({...step,actions:Object.freeze(step.actions),title:'Kumler Hall Revival'})));


export const KUMLER_ID='chester-kumler-hall-revival';
const MISSION=Object.freeze({id:KUMLER_ID,title:'Kumler Hall Revival',chapter:'chester-preservation',chapterTitle:'Chester Preservation'});
export function kumlerAvailable(save){
  const kit=save?.world?.chesterCareerRoute?.receipts?.['collect-kit'];
  return !!(save?.profile?.id&&kit?.id==='collect-kit'&&kit.type==='pickup'&&kit.count===1);
}
export function readKumler(save){
  const raw=save?.world?.chesterPreservation?.kumlerHall;
  const receipts=[];
  if(raw?.version===1&&Array.isArray(raw.receipts)){
    for(const [i,row] of KUMLER_STOPS.entries()){
      const receipt=raw.receipts[i];
      if(receipt?.id!==row.id||receipt.choice!==row.answer)break;
      receipts.push({id:row.id,choice:row.answer});
    }
  }
  return {active:raw?.version===1&&raw.active===true&&receipts.length<KUMLER_STOPS.length,
    complete:receipts.length===KUMLER_STOPS.length,receipts};
}
export function kumlerScene(save){
  const state=readKumler(save),row=KUMLER_STOPS[state.receipts.length];
  if(!kumlerAvailable(save)||!state.active||!row)return null;
  const outside=row.site.frame==='street';
  const target={name:row.site.label,sceneId:outside?'scene-family-home':row.site.frame,
    point:{x:row.site.x,z:row.site.z+(outside?CHESTER_HOUSE_SETBACK:0),radius:row.site.radius}};
  return {mission:MISSION, step:state.receipts.length===0?'verse':state.receipts.length===1?'hook':'consequence',
    place:row.id,target,line:`Stop ${state.receipts.length+1}/${KUMLER_STOPS.length} · ${target.name}. ${row.line}`,
    options:row.actions};
}
export function kumlerBoardRow(save){
  if(!kumlerAvailable(save))return null;
  const state=readKumler(save);
  return {...MISSION,state:state.complete?'complete':state.active?'active':'available',
    receipt:state.complete?{effect:{label:KUMLER_STOPS.at(-1).note}}:null};
}
export function applyKumler(save,action,{id}={},context={},at=Date.now()){
  const fail=reason=>({ok:false,reason});
  if(!kumlerAvailable(save)||context.inMission!==false)return fail('Pick up the Chester Local Set kit and finish other active play first.');
  const state=readKumler(save);
  if(state.complete)return fail('Kumler’s fictional exhibit and stewardship plan are already filed.');
  const write=(block,line)=>({ok:true,line,save:{...save,modified:at,world:{...save.world,
    chesterPreservation:{...save.world.chesterPreservation,kumlerHall:{version:1,...block}}}}});
  if(action==='track'&&id===KUMLER_ID){
    if(state.active)return {ok:true,save,line:'Already tracking Kumler Hall Revival.'};
    return write({active:true,receipts:state.receipts},'Kumler Hall Revival · meet at the courthouse reference table.');
  }
  const scene=kumlerScene(save),row=KUMLER_STOPS[state.receipts.length];
  if(action!=='select'||!scene||context.sceneId!==scene.target.sceneId||context.reachable!==true||context.onFoot!==true)
    return fail('Reach this public in-game stop on foot. Nothing was saved.');
  if(id!==row.answer)return fail(row.miss);
  const receipts=[...state.receipts,{id:row.id,choice:row.answer}];
  return write({active:receipts.length<KUMLER_STOPS.length,receipts},row.note);
}

export function suspendKumler(save,at=Date.now()){
  const state=readKumler(save);
  if(!state.active)return save;
  return {...save,modified:at,world:{...save.world,chesterPreservation:{...save.world.chesterPreservation,
    kumlerHall:{version:1,active:false,receipts:state.receipts}}}};
}
