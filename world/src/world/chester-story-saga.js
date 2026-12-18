import { CHESTER_HOUSE_SETBACK } from './life/chester-property-layout.js';

const option=(id,label)=>Object.freeze({id,label});
const scene=(frame,label,x,z,radius=.95)=>Object.freeze({frame,label,x,z,radius});
const chapter=(id,title,...steps)=>Object.freeze({id,title,steps:Object.freeze(steps.map(Object.freeze))});
export const CHESTER_SAGA=Object.freeze([
  chapter('porch-lights','Porch Lights on Saluda',{
    id:'porch-plan',site:scene('family','Stackhouse front porch',-2.35,8.9), speaker:'Denise Stackhouse',
    line:'Saluda goes quiet after the porch lights come on. If you want the block to hear you someday, start with one rough demo. Try Second Spin; ask what is on the used shelf.',
    actions:[option('promise','Write down Second Spin')],answer:'promise',note:'Porch promise: bring one rough demo back to the neighborhood.',
  }),
  chapter('forty-interface','The $40 Interface',{
    id:'interface',site:scene('scene-chester-second-spin','Second Spin Records · used counter',-2.55,2.36),speaker:'Second Spin clerk',
    line:'Forty credits for the used interface. The input light works. Take a receipt and test it at the bedroom desk before you promise anybody a mix.',
    actions:[option('purchase','Buy the tested interface · $40')],answer:'purchase',cost:40,note:'Used interface and the $40 receipt.',
  }),
  chapter('first-808','First 808 in the Bedroom',{
    id:'sound-check',prompt:'Check interface input',site:scene('family','Stackhouse bedroom · Jordan’s desk',-4.23,-4.9),speaker:'Jordan',
    line:'The interface is in. Tap the kick first so I can check that the input light follows the low end.',
    actions:[option('kick','Tap the kick pad'),option('hat','Tap the hat pad')],answer:'kick',
    miss:'The top end is fine. I need the kick to test the low input first.',cue:0,note:'Kick input checked on the used interface.',
  },{
    id:'bedroom-take',prompt:'Keep a bedroom take',site:scene('family','Stackhouse bedroom · Jordan’s desk',-4.23,-4.9),speaker:'Jordan',
    line:'That came through. Leave the space after two kicks. I’m keeping this take private; the courthouse gets a rough listen, not the master.',
    actions:[option('keep-gap','Play and keep the two-kick take'),option('fill-gap','Fill every gap')],answer:'keep-gap',
    miss:'That crowds the whole loop. Leave an opening after the second kick.',cue:1,note:'Private bedroom take: two hits and an open tail.',
  }),
  chapter('courthouse-concrete','Courthouse Concrete',{
    id:'square-listen',site:scene('street','Historic courthouse square',-196.5,-175.9,1.15),speaker:'Tariq Vaughn',
    line:'You hear how the courthouse throws the bass back? Keep the little gap. Maya said bring that rough demo to the Meridian Diner out on the bypass.',
    actions:[option('note-gap','Audition the rough take in the square')],answer:'note-gap',cue:1,
    note:'Tariq’s square note: leave room after the second kick.',
  }),
  chapter('maya-notebook','Maya’s Notebook',{
    id:'notebook',site:scene('street','Meridian Diner · Chester bypass frontage',772,22.65),speaker:'Maya Osei',
    line:'Put this in the notebook: keep the two-count opening and leave the tail clean. Now Dante can show you what it does on actual speakers in Chester.',
    actions:[option('write-margin','Copy Maya’s mix notes')],answer:'write-margin',
    note:'Maya’s notebook: keep the count-in and leave the end clean.',
  }),
  chapter('dante-speakers','Dante’s Trunk Speakers',{
    id:'speaker-handoff',site:scene('street','TGG Motors Yard · Chester bypass frontage',848,22.65,1.1),speaker:'Dante',
    line:'The speakers are already set up. Bring the rough take to the park on foot for one quiet test. No cash, no keys, no changes to your car.',
    actions:[option('take-cue','Take Dante’s speaker-test note')],answer:'take-cue',note:'Dante’s quiet trunk-speaker test is ready at Chester Park.',
  },{
    id:'park-playback',site:scene('street','Chester Park Court · apron',47.1,34.3,1.1),speaker:'Dante',
    line:'Right here. Play the bedroom take once, just loud enough to hear the tail. That porch promise is good. Keep the master with you.',
    actions:[option('finish-take','Play the private take · finish the saga')],answer:'finish-take',cue:2,
    note:'Chester Park playback complete. The demo is still private.',
  }),
]);

const flat=CHESTER_SAGA.flatMap((ep,index)=>ep.steps.map((step)=>Object.freeze({...step,ep:ep.id,title:ep.title,number:index+1})));
const inChester=(id)=>id==='scene-family-home'||id==='scene-neighborhood';
export function sagaPoint(site,sceneId){
  if(site.frame==='family'||site.frame==='street'){
    if(!inChester(sceneId))return null;
    const z=site.z+(site.frame==='family'?(sceneId==='scene-neighborhood'?-CHESTER_HOUSE_SETBACK:0):
      sceneId==='scene-family-home'?CHESTER_HOUSE_SETBACK:0);
    return {x:site.x,z,radius:site.radius,label:site.label};
  }
  return site.frame===sceneId?{x:site.x,z:site.z,radius:site.radius,label:site.label}:null;
}
function canonicalReceipts(save){
  const block=save?.world?.chesterStorySaga;
  if(block?.version!==1||!Array.isArray(block.receipts))return [];
  const clean=[];
  for(const [i,step] of flat.entries()){
    const receipt=block.receipts[i];
    if(receipt?.id!==step.id||receipt.choice!==step.answer||receipt.cost!==(step.cost??0))break;
    clean.push({id:step.id,choice:step.answer,cost:step.cost??0});
  }
  return clean;
}
export function chesterSagaView(save,sceneId){
  const receipts=canonicalReceipts(save), next=flat[receipts.length]??null;
  return {next:next?{...next,point:sagaPoint(next.site,sceneId)}:null,checkpoint:receipts.length,total:CHESTER_SAGA.length,
    completed:CHESTER_SAGA.filter(ep=>ep.steps.every(step=>receipts.some(check=>check.id===step.id))).length,
    notes:receipts.map((_,i)=>flat[i].note),
    rows:CHESTER_SAGA.map((ep,index)=>({id:ep.id,number:index+1,title:ep.title,site:ep.steps[0].site.label,
      state:ep.steps.every(step=>receipts.some(check=>check.id===step.id))?'saved':ep.id===next?.ep?'next':'locked'}))};
}
/** No caller can settle from phone menus, another scene, a stale dialogue or a different career. */
export function applyChesterSaga(save,{id,choice,profileId}={},ctx={}){
  const fail=reason=>({ok:false,save,reason});
  const receipts=canonicalReceipts(save), row=flat[receipts.length];
  if(!row||row.id!==id||!profileId||profileId!==save?.profile?.id||!save?.world||
     !ctx.onFoot||!ctx.grounded||!ctx.free)return fail('This story stop is no longer active.');
  const point=sagaPoint(row.site,ctx.sceneId);
  if(!point||!Number.isFinite(ctx.position?.x)||!Number.isFinite(ctx.position?.z)||
     Math.hypot(ctx.position.x-point.x,ctx.position.z-point.z)>point.radius)
    return fail('Step to this episode’s marked spot first.');
  if(choice!==row.answer)return fail(row.miss||'No decision saved.');
  const cost=row.cost??0, cash=save.profile.cash;
  if(cost&&(!Number.isSafeInteger(cash)||cash<cost))return fail('You need $40 in career cash. Come back when you have it.');
  const next={...save,profile:cost?{...save.profile,cash:cash-cost}:save.profile,
    world:{...save.world,chesterStorySaga:{version:1,receipts:[...receipts,{id:row.id,choice,cost}]}}};
  return {ok:true,save:next,line:row.note,cue:row.cue};
}
export function sagaNotesForCue(cue){
  if(cue===0)return [0];
  if(cue===1)return [0,.36];
  if(cue===2)return [0,.36,.96,1.32];
  return [];
}
