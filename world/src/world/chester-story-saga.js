import { CHESTER_HOUSE_SETBACK } from './life/chester-property-layout.js';

const option=(id,label)=>Object.freeze({id,label});
const scene=(frame,label,x,z,radius=.95)=>Object.freeze({frame,label,x,z,radius});
const chapter=(id,title,...steps)=>Object.freeze({id,title,steps:Object.freeze(steps.map(Object.freeze))});
export const CHESTER_SAGA_OPENING=Object.freeze([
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
    actions:[option('finish-take','Play the private take · close Act I')],answer:'finish-take',cue:2,
    note:'Chester Park playback complete. The demo is still private.',
  }),
]);

// These chapter titles and beats were authored for the sequel; no external
// roadmap, recordings, or career progression is required.
export const CHESTER_SAGA_SEQUEL=Object.freeze([
  chapter('keep-the-headroom','Keep the Headroom',{
    id:'annex-level',prompt:'Set the reference level',site:scene('scene-chester-studio-808-annex','Studio 808 Chester Annex · side of control room',-2.7,1.68),
    speaker:'Maya Osei',line:'That trunk test told us the tail works. Set the reference low first. We listen for the space; we don’t win by pushing the meter red.',
    actions:[option('low','Set a low reference level'),option('red','Push into the red')],answer:'low',
    miss:'Red hides the difference we came here to hear. Back it down before we compare.',cue:1,note:'Annex reference: low level, clear tail.',
  },{
    id:'annex-print',prompt:'Keep a listening copy',site:scene('scene-chester-studio-808-annex','Studio 808 Chester Annex · side of control room',-2.7,1.68),
    speaker:'Maya Osei',line:'Now we know what to compare. Make one listening copy. The original stays in the notebook plan, not on a public upload.',
    actions:[option('copy','Keep the private listening copy'),option('publish','Post the original')],answer:'copy',
    miss:'We haven’t agreed to release anything. Keep a private reference instead.',note:'Separate listening copy logged; the original stays private.',
  }),
  chapter('hardwares-borrowed-case','The Borrowed Case',{
    id:'hardware-case',site:scene('street','Eastside Hardware · Main Street sidewalk',-45,16.35),
    speaker:'Eastside clerk',line:'You can borrow a padded case for the listening night. Take the return tag too so it comes back with your name on it. The loan is free.',
    actions:[option('return-tag','Take case and return tag'),option('untagged','Take the untagged case')],answer:'return-tag',
    miss:'I cannot lend it without the tag. The crew needs to know what to return.',note:'Loan recorded: padded case and its return tag, no charge.',
  }),
  chapter('test-the-tail','Test the Tail',{
    id:'park-a-b',site:scene('street','Chester Park Court · south apron',46.8,33),
    speaker:'Dante',line:'Compare the original two hits against the crowded loop. We want the one where a person can answer back before the next beat.',
    actions:[option('crowded','Choose the packed loop'),option('breath','Choose the version with space')],answer:'breath',
    miss:'The packed loop takes up the whole conversation. Give the reply a breath.',cue:1,note:'Park A/B choice: use the open version.',
  }),
  chapter('pine-bend-postcard','A Postcard at Pine Bend',{
    id:'pine-bend-note',site:scene('street','Chester State Park · Pine Bend',-152.2,38.7),
    speaker:'Jordan',line:'No room noise here except footsteps. I can hear Denise’s porch promise again. Write two quiet counts into the intro before the first kick.',
    actions:[option('two-counts','Write in two silent counts')],answer:'two-counts',note:'Pine Bend intro: two quiet counts before the first kick.',
  }),
  chapter('small-sign-on-saluda','Small Sign on Saluda',{
    id:'saluda-invite',site:scene('street','Saluda Street · neighborhood notice frontage',-138.55,-208.50),
    speaker:'Tariq Vaughn',line:'Put a start time, a place and “listening only” on the card. Nobody needs a surprise set after their shift. No tickets, no release link.',
    actions:[option('clear-time','Put up the listening-only invite'),option('ticket','Sell a ticket')],answer:'clear-time',
    miss:'It’s a free listening circle, not a paid set. The card needs the time and place.',note:'Saluda card: 7 PM, family yard, listening only.',
  }),
  chapter('sleeve-with-a-name','A Sleeve with a Name',{
    id:'spin-sleeve',site:scene('scene-chester-second-spin','Second Spin Records · empty sleeve crate',-1.78,-2.55),
    speaker:'Second Spin clerk',line:'Label the listening copy, credit Jordan’s notes and the crew’s feedback, and set that sleeve apart from anything for sale.',
    actions:[option('private-sleeve','Label and file the private sleeve'),option('sale-bin','Put it in the sale bin')],answer:'private-sleeve',
    miss:'That bin is for stock. Your listening copy needs to stay with the set kit.',note:'Second Spin sleeve filed separately from sale stock.',
  }),
  chapter('yard-listening-night','The Yard Listening Night',{
    id:'yard-count',prompt:'Count the yard in',site:scene('family','Stackhouse backyard · patio approach',.5,-10.85),
    speaker:'Denise Stackhouse',line:'Everybody’s here to hear the quiet bit too. Count it in like you did at the park, then let the first two hits speak for themselves.',
    actions:[option('quiet-count','Give the two-count and cue the demo'),option('skip-count','Start over the conversation')],answer:'quiet-count',
    miss:'Give everyone a moment to listen first. Start with the two-count.',cue:3,note:'Yard playback: two-count, then the private listening cue.',
  },{
    id:'yard-feedback',prompt:'Log local feedback',site:scene('family','Stackhouse backyard · patio approach',.5,-10.85),
    speaker:'Denise Stackhouse',line:'The first pair landed. On the last pair, leave the tail even longer. Take that decision back to the courthouse when you’re ready.',
    actions:[option('log-tail','Write “leave a longer tail”')],answer:'log-tail',note:'Denise’s yard note: leave a longer tail on the final pair.',
  }),
  chapter('chester-keeps-a-copy','Chester Keeps a Copy',{
    id:'square-legacy',site:scene('street','Historic courthouse square · listening mark',-196.5,-175.9,1.15),
    speaker:'Maya Osei',line:'The block gets a labeled listening copy. You still own the original and choose if it ever comes out. Save the longer tail and close the notebook.',
    actions:[option('seal-private','Keep the longer tail and close the notebook'),option('ship','Release the master now')],answer:'seal-private',
    miss:'This is a private handoff, not a release. Save the note without making it public.',cue:3,note:'Chester listening copy complete. The master remains private.',
  }),
]);
export const CHESTER_SAGA_FINALE=Object.freeze([
  chapter('one-copy-only','One Copy Only',{
    id:'spin-loan-card',site:scene('scene-chester-second-spin','Second Spin Records · sleeve crate',-1.78,-2.55),
    speaker:'Second Spin clerk',
    line:'Somebody asked to carry the sleeve home. Mark it as a listening loan with a return slot. The original stays out of the crate.',
    actions:[option('loan-card','Write a return-only loan card'),option('master-in-crate','Leave the original with it')],answer:'loan-card',
    miss:'The crate holds the listening copy, not the master. Add a return card instead.',note:'Second Spin: one listening loan with return instructions.',
  }),
  chapter('return-the-case','The Case Comes Back',{
    id:'return-tag-check',site:scene('street','Eastside Hardware · Main Street sidewalk',-45,16.35),
    speaker:'Eastside clerk',
    line:'I see our padded case. Match the return tag before you leave it here. Nothing to buy today. The crew can borrow again because the first one came home.',
    actions:[option('return-match','Match the tag and record the return'),option('leave-untagged','Leave the case without its tag')],answer:'return-match',
    miss:'Use the original return tag; otherwise the loan would still look open.',note:'Case returned to Eastside Hardware. No fees or purchases.',
  }),
  chapter('tape-has-names','The Tape Has Names',{
    id:'annex-credits',prompt:'Choose the sleeve credits',site:scene('scene-chester-studio-808-annex','Studio 808 Chester Annex · side of control room',-2.7,1.68),
    speaker:'Maya Osei',
    line:'Credit Jordan for the beat and the crew for the feedback. Name what each person did. A credit is not a deal or a release.',
    actions:[option('specific-credit','Credit the beat and the listening crew'),option('all-jordan','List Jordan for everything')],answer:'specific-credit',
    miss:'That leaves the listening crew off the sleeve. Keep the work and the notes distinct.',note:'Annex credits: Jordan, production; crew, listening and feedback.',
  },{
    id:'annex-checksum',prompt:'Check the private handoff',site:scene('scene-chester-studio-808-annex','Studio 808 Chester Annex · side of control room',-2.7,1.68),
    speaker:'Maya Osei',
    line:'Play the private reference once to confirm the longer tail, then file the sleeve with its credit note. The master is still separate.',
    actions:[option('verify-tail','Audition the longer tail and file the note'),option('skip-audition','Skip the check')],answer:'verify-tail',
    miss:'Give the tail one listen before the sleeve leaves the room.',cue:4,note:'Annex handoff checked: longer tail retained; master held back.',
  }),
  chapter('quiet-route','Walk the Quiet Route',{
    id:'pine-quiet-count',site:scene('street','Chester State Park · Pine Bend',-152.2,38.7),
    speaker:'Jordan',
    line:'Start at Pine Bend and write down where the pine needles swallow footsteps. Keep the recorder off; tonight this is a listening note. Take it on foot to the lakeside lookout.',
    actions:[option('note-pine','Write down the quiet bend')],answer:'note-pine',
    note:'Pine Bend observation filed before walking to the lookout.',
  },{
    id:'lookout-wide-count',site:scene('street','Chester State Park · Lakeside Lookout',-153.55,70.45),
    speaker:'Jordan',
    line:'The space opens out beside the water. Hold the last beat back instead of making it louder. That is the last change to the private copy.',
    actions:[option('hold-beat','Save the lookout’s long pause'),option('loud-beat','Turn the final beat up')],answer:'hold-beat',
    miss:'Louder is not the same as wider. Keep the extra pause after the last hit.',note:'Lakeside lookout: leave air after the final hit.',
  }),
  chapter('one-more-chair','One More Chair on Saluda',{
    id:'saluda-open-chair',site:scene('street','Saluda Street · neighborhood notice frontage',-138.55,-208.50),
    speaker:'Tariq Vaughn',
    line:'Make room for one neighbor who did not get the invite. The card still says free and listening only. Take that back to the yard.',
    actions:[option('extra-chair','Add one open chair to the invitation'),option('paid-reserve','Reserve the last chair for a fee')],answer:'extra-chair',
    miss:'Nobody needs to pay for a neighbor’s chair.',note:'One open chair added to the private Saluda invitation.',
  },{
    id:'yard-neighbor-story',site:scene('family','Stackhouse backyard · patio approach',.5,-10.85),
    speaker:'Denise Stackhouse',
    line:'That neighbor remembers when the old hall filled the whole block with music. Write it down as a lead. Ask before promising anybody a project.',
    actions:[option('memory-only','Keep the memory as a lead'),option('promise-work','Promise a renovation tonight')],answer:'memory-only',
    miss:'We don’t have a plan or permission yet. Record the memory, not a promise.',note:'Yard memory logged for future community research. No project started.',
  }),
  chapter('chester-ledger','The Chester Ledger',{
    id:'square-close-ledger',site:scene('street','Historic courthouse square · listening mark',-196.5,-175.9,1.15),
    speaker:'Maya Osei',
    line:'Close the listening ledger: one copy, clear credits, returned case and notes from the block. The old hall and service station can wait for their own decisions. No announcements or construction tonight.',
    actions:[option('file-ledger','File the private ledger and finish'),option('announce-works','Announce both projects')],answer:'file-ledger',
    miss:'There is no approval for a project tonight. Close the listening ledger only.',cue:4,
    note:'Chester Story Saga complete: listening ledger filed privately. Preservation leads are notes only.',
  }),
]);
export const CHESTER_SAGA=Object.freeze([...CHESTER_SAGA_OPENING,...CHESTER_SAGA_SEQUEL,...CHESTER_SAGA_FINALE]);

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
  if(cue===3)return [.84,1.20,1.86,2.22];
  if(cue===4)return [.84,1.20,2.24,2.60];
  return [];
}
