// #1086: fictional encounters in TGG World. Names come from the owner’s cast
// list; dialogue, costumes and encounters are game fiction, not biographies,
// quotations, artist credits, or permission to ship a likeness/voice.
import { KEON_VAULT } from './keon-skyline-hook.js';
import { CAST_CLIPS, CAST_OUTFITS } from './character-catalog.js';

const site = (district,sceneId,venueId) => ({ district,sceneId,venueId });
export const CAST_1086_SITES = Object.freeze({
  studio:site('charlotte','scene-venue-studio-808','studio-808'),
  records:site('chester','scene-chester-second-spin','second-spin'),
  vault:site('charlotte','scene-venue-the-vault','the-vault'),
  house:site('chester','scene-family-home','chester-family-home'),
  diner:site('charlotte','scene-venue-meridian-diner','meridian-diner'),
  kumler:site('chester','scene-chester-kumler-hall','kumler-hall'),
  field:site('chester','scene-neighborhood','chester-high-campus'),
  barber:site('chester','scene-neighborhood','chester-barbershop'),
  motors:site('chester','scene-neighborhood','chester-motors-yard'),
  depot:site('chester','scene-neighborhood','chester-gadsden-depot'),
  fuel:site('rock-hill','scene-corridor','rock-hill-fuel-and-go'),
  oldTown:site('rock-hill','scene-corridor','rock-hill-old-town'),
  exit65:site('chester','scene-corridor','exit65-dispatch'),
  nightlife:site('charlotte','scene-venue-neon-room','neon-room'),
  arena:site('charlotte','scene-venue-uptown-arena','uptown-arena'),
});

const fit = (rig,hairstyle,outerwear,accent,idle) => ({
  appearance:{bodyPreset:CAST_OUTFITS[rig],hairstyle,outerwear,accent,reference:'original-fictional'},
  idle:{role:idle,clip:CAST_CLIPS[idle]},
});
const rows=[];
function add(group,id,name,place,anchor,visual,copy,mission) {
  const {district,sceneId,venueId}=CAST_1086_SITES[place];
  const [greeting,choice,line,leave,memory]=copy;
  const [title,objective,checkpoints,reward]=mission;
  const encounterId='tgg-cast-1086:'+id;
  rows.push({
    id,name,group,district,sceneId,anchorId:anchor,existingNpcId:null,...visual,
    dialogue:{greeting,leave,memory,choices:[{id:'offer',label:choice,line,action:{type:'offer',targetId:encounterId}}]},
    encounter:{id:encounterId,venueId,title,objective,checkpoints,reward:{id:reward,uses:1}},
  });
}
const collaborator=(...args)=>add('collaborator',...args);
const townsperson=(...args)=>add('townsperson',...args);

collaborator('trey-v','Trey V','studio','control-room-wall',fit(2,'close-crop','slate bomber','#78a9c9','talk'),
  ['Same hook, same tempo. I want you to hear what one empty beat does.','Start Two-Take Late Night','Audition both original desk loops, then tell me which leaves the hook clear.','The booth will be here when you come back.','We kept the pocket clear before the hook. The reference card’s yours.'],
  ['Two-Take Late Night','Audition both original Studio 808 loops, then choose the arrangement with space for the hook.',['audition-first-take','audition-space-take','choose-hook-arrangement'],'booth-retake']);
collaborator('g-boy','G-Boy','studio','live-room-west',fit(2,'taper','ink varsity','#e4b85a','idle'),
  ['Count me in without the click for the first four.','Run a count-in','Tap the four-count and check the drummer’s cue.','Keep it simple.','I still use that four-count when the room gets loud.'],
  ['Four Before One','Rehearse a count-in with a silent first bar.',['tap-four-count','check-drum-cue'],'count-in-guide']);
collaborator('bowser','Bowser','motors','trunk-test-side',fit(0,'short-twist','moss utility jacket','#a5bf67','idle'),
  ['Leave your car parked. We’ll check the low end on my demo coupe.','Start the 32 Hz Trunk Test','Open the demo trunk from the gold mark and check both meter readings.','Come by when the bay is clear.','The 32 Hz reference is on your card. We didn’t touch anybody’s tune.'],
  ['32 Hz Trunk Test','Open the parked demo trunk, measure both synth tones, then identify the 32 Hz setting.',['open-demo-trunk','measure-demo-a','measure-demo-b','identify-32hz'],'32hz-meter-reference']);
collaborator('pachino','Pachino','records','master-print-aisle',fit(0,'side-part','rust overcoat','#d77e58','talk'),
  ['Before we file this reference, let’s make sure the bass leaves room for the melody.','Start Star Carolina Master Print','Compare both versions at the practice desk, pick the trimmed mix, then print your private cue card.','No copies leave the shop.','You gave the melody room. Your private cue card is still on file.'],
  ['Star Carolina Master Print','Audition two mixes at Second Spin, choose the one with reduced bass, and print a private cue card.',['audition-master-a','audition-master-b','choose-bass-trim','print-reference-card'],'star-carolina-private-card']);
collaborator('lord-g','Lord-G','exit65','dispatch-apron',fit(0,'shaved','plum show jacket','#bb92cf','idle'),
  ['Take the reference north. Keep it steady and leave it at the marked South End curb, not the station tracks.','Start Midnight Run to South End','Merge north, take the signed Exit 9 connector, park off the travel lane, and make the drop on foot.','The dispatch stays here if you need to come back.','South End signed for the reference. No rush and no scratches.'],
  ['Midnight Run to South End','Complete the ordinary signed road handoffs and leave the reference at the South End curb.',['merge-northbound','take-exit-nine','park-south-end','deliver-south-end'],'south-end-drop-receipt']);
collaborator('keon','Keon','records','listening-wall',fit(2,'short-coils','cream overshirt','#ddc9a8','idle'),
  ['Don’t buy it yet. Hear where the kick sits first.','Run a listening comparison','Audition a practice loop with a kick, keep the take, then bring me its first kick.','Put it back in the right crate.','I moved the demo you marked to the front of the bin.'],
  ['Find the First Kick','Audition and keep one original practice loop, then mark its first kick.',['keep-kick-practice-take','mark-kick-cue'],'rehearsal-cue-marker']);
collaborator('juice','Juice','records','counter-side',fit(2,'short-locs','teal track jacket','#63cfb2','talk'),
  ['Can you hear the change without watching the dial?','Try a blind transition','Switch between the shop loops and call the bar change.','Trust your ears.','You caught that change without touching the dial.'],
  ['Blind Switch','Recognize a bar change in a labeled practice deck.',['start-blind-demo','call-bar-change'],'transition-practice-slot']);
collaborator('yon-cali','Yon Cali','vault','stage-left-wall',fit(2,'high-top','midnight vest','#6690df','perform'),
  ['Leave me a beat to answer before the next cue.','Rehearse the response','Play the call cue and answer on the next beat.','Don’t hurry the gap.','That response cue is still taped beside the monitor.'],
  ['Leave One Beat','Rehearse a call-and-response in the concert cue lane.',['play-call-cue','time-response'],'concert-response-cue']);
collaborator('live-sosa','Live Sosa','vault','mix-booth-wall',fit(0,'low-fade','burgundy coach jacket','#e4788d','talk'),
  ['Make the set breathe before you bring the room back up.','Plan the set break','Add a rest beat and preview the handoff.','Give the room that one breath.','The new set keeps the pause you tried.'],
  ['One Breath','Add and preview a pause before the final stage handoff.',['place-rest-cue','preview-handoff'],'concert-set-break']);
collaborator('meechie-bow-boa','Meechie Bow Boa','studio','patch-bay-side',fit(2,'cropped-coils','bronze windbreaker','#c1a05a','idle'),
  ['Keep the guide down until the first line’s on tape.','Lay a guide pass','Set the guide level and mark a clean entry point.','Keep the guide separate.','The guide and the take are still on separate lanes.'],
  ['Separate Guide','Set a guide-mix level and mark a clean booth entry.',['set-guide-level','mark-take-entry'],'guide-mix-preset']);
collaborator('nyce-the-rapper','Nyce the Rapper','records','practice-bench',fit(2,'braided-back','charcoal denim','#ae9483','talk'),
  ['Start on the pickup, not right on top of the downbeat.','Practice the pickup','Cue the practice beat and land the pickup marker.','Keep the notebook handy.','The pickup marker you placed is still in the practice deck.'],
  ['Before the Downbeat','Place a pickup marker against a practice rhythm.',['cue-practice-deck','place-pickup-marker'],'pickup-guide']);
collaborator('uncle-ray','Uncle Ray','house','entry-porch-side',fit(0,'silver-crop','olive knit cardigan','#aab785','idle'),
  ['Before you hit the road, let’s hear how you’d bring this one home.','Start Family Ties Porch Homecoming','Read the notebook cue, then walk to the porch mark.','Leave the walkway clear.','You left room for the first two counts. Bring that same space to the booth.'],
  ['Family Ties Porch Homecoming','Read the notebook, walk through the porch mark, and call the entrance count.',['read-notebook-cue','reach-porch-mark','practice-porch-count'],'first-count-guide']);

townsperson('ms-evelyn','Ms. Evelyn','diner','end-counter',fit(1,'wrapped-bun','blue apron','#86b7c7','talk'),
  ['The corner booth is clear, but the next tray needs a spot.','Set the corner booth','Check the table marker, then place the tray.','Come back when you’re hungry.','I still keep that corner booth clear at lunch.'],
  ['Corner Booth','Set a marked diner booth without blocking the aisle.',['check-table-marker','place-service-tray'],'diner-water-voucher']);
townsperson('deacon-marcus','Deacon Marcus','kumler','side-table',fit(0,'silver-part','deep-green blazer','#91aa92','idle'),
  ['Can you leave a full aisle between those chairs?','Check the hall setup','Check the marked rows and confirm the aisle stays open.','Thank you for making room.','People can walk the whole aisle without squeezing through now.'],
  ['A Clear Aisle','Verify two marked chair rows at Kumler Hall.',['check-front-row','check-rear-row'],'hall-setup-reference']);
townsperson('coach-darnell','Coach Darnell','field','sideline-fence',fit(2,'high-fade','royal warm-up jacket','#9abadf','walk'),
  ['Foot on the stripe first. Then show me your pace.','Run the warm-up','Touch both sideline markers in order.','Walk it off before the next run.','You stayed inside the sideline all the way through.'],
  ['Paint to Paint','Complete the two-marker Cyclone Field warm-up.',['tag-sideline-start','tag-sideline-finish'],'field-warmup-plan']);
townsperson('tasha-barber','Tasha Barber','barber','storefront-sidewalk',fit(3,'long-braids','olive work apron','#a6bd83','talk'),
  ['Use the mirror preview first. You can back out without buying.','Compare two looks','Open the posted style card and compare two previews.','Keep the look you like.','I’ve still got that look bookmarked in the preview.'],
  ['Mirror Check','Preview two posted styles without requiring a purchase.',['open-style-preview','compare-two-styles'],'barber-preview-favorite']);
townsperson('big-earl','Big Earl','motors','apron-wait-line',fit(2,'bald','navy work shirt','#e0ab54','idle'),
  ['Start with the stock readout before you turn a wrench.','Log a baseline','Read the tuning card and record the baseline on the bay sheet.','Stock numbers first.','Your baseline is still posted by the bay.'],
  ['Before the Wrench','Record the car’s baseline at the yard before changing a tune.',['inspect-tune-card','record-baseline'],'dyno-baseline-note']);
townsperson('conductor-sam','Conductor Sam','depot','platform-waiting-side',fit(0,'short-gray','graphite railway vest','#a3bdd1','talk'),
  ['The yellow stripe is the waiting line, not a shortcut.','Read the platform board','Check the local board and find the marked waiting area.','Stay behind the stripe.','You found the waiting side without crossing the rails.'],
  ['Behind the Stripe','Locate the depot information board and the safe waiting marker.',['read-depot-board','find-waiting-marker'],'depot-wayfinding-note']);
townsperson('driver-denise','Driver Denise','fuel','coach-waiting-side',fit(1,'short-wrap','navy transit jacket','#edc664','idle'),
  ['Wait at the curb until the bus is fully stopped.','Find the boarding side','Read the stop sign and check the paved waiting side.','I’ll call the stop from here.','You picked the curb where everybody can see the door.'],
  ['Curbside Check','Locate the signed curb and its clear foot approach.',['read-stop-sign','check-board-side'],'bus-stop-reference']);
townsperson('nurse-carmen','Nurse Carmen','oldTown','walkway-rest-point',fit(1,'low-bun','teal community volunteer jacket','#78cdb9','idle'),
  ['Can you show me a short loop that uses the sidewalk the whole way?','Check the walking loop','Walk to the bench marker and back to the gathering point.','Use the marked crossing.','The sidewalk loop you checked is still the one on the sign.'],
  ['Old Town Loop','Check a walkable rest-point loop on the Old Town sidewalk.',['reach-old-town-bench','return-walkway-marker'],'old-town-walking-map']);
townsperson('officer-daniels','Officer Daniels','oldTown','crosswalk-wait-side',fit(0,'close-wave','blue duty jacket','#87a3c9','walk'),
  ['Tell me which button belongs to this crossing. No need to step into the road.','Check the corner signal','Find the push button and identify its matching walk signal while waiting.','Wait for the walk signal.','The crossing is easier to spot from this side now.'],
  ['Corner Signal','Identify the marked game crossing from its sidewalk.',['find-signal-button','identify-walk-signal'],'old-town-crossing-marker']);
townsperson('static','Static','nightlife','green-room-wall',fit(2,'undercut','silver windbreaker','#c8d4dc','idle'),
  ['That cable needs to stay out of the door path.','Check the changeover','Read the setup card and mark a clear route along the wall.','Keep the doorway open.','We still route the cable along that wall.'],
  ['Clear Changeover','Check the club stage setup and preserve a clear doorway.',['read-setup-card','mark-wall-route'],'stage-changeover-note']);
townsperson('dj-blaze','DJ Blaze','nightlife','booth-sidewall',fit(3,'high-ponytail','orange moto jacket','#f49b51','perform'),
  ['I need one clean cue before the dancers take the floor.','Run the cue deck','Set the cue marker and hear the next bar in the preview.','Leave the dance floor to the dancers.','I kept that opening cue in the preview deck.'],
  ['Doors in One Bar','Set the first cue and preview a stage deck transition.',['set-deck-cue','preview-next-bar'],'club-deck-cue']);
townsperson('aria-vance','Aria Vance','arena','stage-door-wall',fit(1,'side-swept','indigo stage blazer','#9eafff','talk'),
  ['The crowd can hear a rushed handoff. Let’s walk it once.','Walk the stage handoff','Touch the wings marker and confirm the stage-ready cue.','See you at the wings.','That wings-to-stage cue is now on the rehearsal sheet.'],
  ['Wings to Stage','Practice the onstage handoff from the arena wings.',['touch-wings-marker','confirm-arena-ready'],'arena-rehearsal-cue']);

function freeze(value) {
  if(value && typeof value==='object') {
    for(const part of Object.values(value))freeze(part);
    Object.freeze(value);
  }
  return value;
}
freeze(CAST_1086_SITES);
export const CAROLINAS_AUTHORED_CAST=freeze(rows);
// A second encounter for the same cast member, not another cast identity.
const keon=rows.find(npc=>npc.id==='keon');
const keonVault=freeze({
  ...keon,id:KEON_VAULT.actor,actorId:keon.id,...CAST_1086_SITES.vault,anchorId:KEON_VAULT.anchor,
  dialogue:{
    greeting:'Tonight the hook needs a pickup. Try it once from the rehearsal mark.',
    leave:'The mark will be here when you come back.',
    memory:'Step six got us into the hook. That was our Vault rehearsal, not the Second Spin take.',
    choices:[{id:'offer',label:'Start Skyline Hook Session',
      line:'Walk to the gold mark, add Melody step 6, and audition the full guide.',
      action:{type:'offer',targetId:KEON_VAULT.id}}],
  },
  encounter:{id:KEON_VAULT.id,venueId:KEON_VAULT.venue,title:KEON_VAULT.title,
    objective:'Walk to the rehearsal mark, program the hook pickup, audition it, and report back.',
    checkpoints:KEON_VAULT.checkpoints,reward:{id:'skyline-stage-cue-card',uses:1}},
});
export const CAST_1086_ENCOUNTER_ACTORS=Object.freeze([...rows,keonVault]);
const byId=new Map(CAST_1086_ENCOUNTER_ACTORS.map(npc=>[npc.id,npc]));
const byEncounter=new Map(CAST_1086_ENCOUNTER_ACTORS.map(npc=>[npc.encounter.id,npc]));
export const MAX_ACTIVE_CAST_1086=4;

export const getAuthoredCastNpc=id=>byId.get(id)||null;

// The caller supplies only resolved walkable anchors in the active venue; an
// unresolved point never mounts an actor at (0,0) or on a rail, road or doorway.
export function castAtVenue({sceneId,venueId,resolveAnchor,focus,registry=CAROLINAS_AUTHORED_CAST,limit=MAX_ACTIVE_CAST_1086}={}) {
  if(typeof resolveAnchor!=='function'||!Array.isArray(registry))return [];
  const max=Number.isInteger(limit)?Math.max(0,Math.min(MAX_ACTIVE_CAST_1086,limit)):0;
  if(!max)return [];
  const mounted=[];
  for(const npc of registry) {
    if(npc.sceneId!==sceneId||npc.encounter.venueId!==venueId)continue;
    const anchor=resolveAnchor(npc.anchorId,npc);
    if(!anchor||![anchor.x,anchor.y,anchor.z,anchor.heading].every(Number.isFinite)||anchor.walkable!==true)continue;
    const {x,y,z,heading}=anchor;
    mounted.push({npc,position:{x,y,z,heading}});
  }
  // The studio has five authored anchors but mounts no more than four at a
  // time. Nearby actors take precedence instead of hiding the last row.
  if(Number.isFinite(focus?.x)&&Number.isFinite(focus?.z)){
    const distanceSquared=({position})=>(position.x-focus.x)**2+(position.z-focus.z)**2;
    mounted.sort((a,b)=>distanceSquared(a)-distanceSquared(b));
  }
  return mounted.slice(0,max);
}

// One bounded save namespace; no direct cash/REP or audio mutations. The
// caller validates gameplay completion before emitting a checkpoint event.
export function normalizeCastProgress(raw) {
  const completed=Object.keys(raw?.completed||{}).filter(id=>byEncounter.has(id)&&raw.completed[id]===true).sort();
  const redeemed=completed.filter(id=>raw?.redeemed?.[id]===true);
  const active=byEncounter.get(raw?.active?.id);
  const step=Number.isInteger(raw?.active?.step)?raw.active.step:0;
  return {
    active:active&&!completed.includes(active.encounter.id)&&step>=0&&step<active.encounter.checkpoints.length
      ?{id:active.encounter.id,step}:null,
    completed:Object.fromEntries(completed.map(id=>[id,true])),
    redeemed:Object.fromEntries(redeemed.map(id=>[id,true])),
  };
}

export function castEncounterView(npcId,raw) {
  const npc=byId.get(npcId);
  if(!npc)return null;
  const state=normalizeCastProgress(raw), id=npc.encounter.id;
  const completed=state.completed[id]===true;
  return {speaker:npc.name,greeting:completed?npc.dialogue.memory:npc.dialogue.greeting,
    choices:completed?[]:npc.dialogue.choices,leave:npc.dialogue.leave,completed,
    checkpoint:state.active?.id===id?npc.encounter.checkpoints[state.active.step]:null,
    rewardAvailable:completed&&state.redeemed[id]!==true};
}

export function stepCastEncounter(raw,event,{sceneId,venueId}={}) {
  const state=normalizeCastProgress(raw), npc=byEncounter.get(event?.id);
  const fail=reason=>({state,ok:false,reason});
  if(!npc||sceneId!==npc.sceneId||venueId!==npc.encounter.venueId)return fail('wrong-venue');
  const {id,checkpoints,reward}=npc.encounter;
  if(event.type==='offer') {
    if(state.active||state.completed[id])return fail('unavailable');
    return {ok:true,state:{...state,active:{id,step:0}},checkpoint:checkpoints[0]};
  }
  if(event.type==='cancel') {
    if(state.active?.id!==id)return fail('not-active');
    return {ok:true,state:{...state,active:null}};
  }
  if(event.type==='checkpoint'){
    if(state.active?.id!==id||event.checkpoint!==checkpoints[state.active.step])return fail('unexpected-checkpoint');
    const next=state.active.step+1;
    if(next<checkpoints.length)return {ok:true,state:{...state,active:{id,step:next}},checkpoint:checkpoints[next]};
    return {ok:true,state:{...state,active:null,completed:{...state.completed,[id]:true}},completed:true};
  }
  if(event.type==='redeem'){
    if(!state.completed[id]||state.redeemed[id])return fail('unavailable');
    return {ok:true,state:{...state,redeemed:{...state.redeemed,[id]:true}},reward};
  }
  return fail('unknown-action');
}
