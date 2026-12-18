import canonical from './dark-days-chapter.json' with { type: 'json' };
import playable from './dark-days-playable.json' with { type: 'json' };
import { isDarkDaysDriveNight } from './dark-days-drive.js';
const chapter = { ...playable, missions:playable.missions.map((mission,i)=>{
  const row=canonical[i];
  const authored=[row.hookChoice.optionA,row.hookChoice.optionB];
  const entries=Object.entries(mission.branches);
  return {...mission, title:row.title, assetFilename:row.assetFilename, duration:row.duration,
    verse:{...mission.verse,line:row.verseSetup+' '+mission.verse.line},
    hook:{...mission.hook,line:row.hookChoice.prompt, options:authored.map((option,j)=>
      [option.id, mission.id==='goals' ? mission.hook.options[j][1] : option.label])},
    branches:Object.fromEntries(entries.map(([original,branch],j)=>[authored[j].id,
      {...branch,gig:authored[j].nextGig,route:mission.id==='heart-racing-demon-chasing'?original:null}])),
  };
}) };
import { receiveMessage } from '../phone.js';
import { applyCareerRewards } from '../careers.js';
import { readFamilyVisits } from '../life/family-visits.js';

export const DARK_DAYS = chapter;
const missions = chapter.missions;
const value = (obj, key) => obj && Object.hasOwn(obj, key) ? obj[key] : null;
const places = {
  studio: { venue: 'studio-808', sceneId: 'scene-venue-studio-808' },
  booth: { venue: 'studio-808', sceneId: 'scene-venue-studio-808', point:{x:-9.15,z:-5.4,radius:1.1} },
  cargo: { sceneId: 'scene-airport', name:'Airport cargo dispatch' },
  home: { sceneId: 'scene-family-home', name:'Chester family table' },
  'chester-cypher': { sceneId:'scene-neighborhood', name:'Chester Park old spot' },
  'charlotte-cypher': { sceneId:'scene-district', name:'Cypher Street Plaza · West End' },
  'meridian-diner': { venue:'meridian-diner', sceneId:'scene-venue-meridian-diner' },
  'the-current': { venue:'the-current', sceneId:'scene-venue-the-current' },
  drive: { sceneId:'scene-corridor', name:'Night drive' },
};
const minutes = ({ day, hour } = {}) => Number.isInteger(day) && day>=0 && Number.isFinite(hour) && hour>=0 && hour<24
  ? Math.floor(day * 1440 + hour * 60) : null;
export const darkDaysAtNight = (hour) => Number.isFinite(hour) && (hour >= 21 || hour < 5);
const read = (save) => save?.world?.darkDays ?? {};
const options = (rows) => rows.map(([id,label])=>({id,label}));
const settledCount = (save) => {
  let n = 0;
  while(n < missions.length && value(read(save).receipts,missions[n].id)?.missionId === missions[n].id) n++;
  return n;
};
export function darkDaysScene(save) {
  const state = read(save);
  const mission = missions[settledCount(save)];
  if (state.step === 'bonus' && state.active) {
    const take = value(state.receipts, state.bonusMission);
    return take?.branch?.place && !take.followUp && take.bonusKind ? { step:'consequence',
      mission:missions.find(row=>row.id===state.bonusMission), place:take.branch.place, target:places[take.branch.place],
      line:take.bonusKind==='record-first'?'Run the booked workshop and keep an original rough master.':
        take.bonusKind==='audience-first'?'Open the listening session and collect two distinct audience notes.':`Play your unlocked gig: ${take.branch.gig}.`,
      options:options(take.bonusKind==='record-first' ? [['keep-master','Keep the rough master']] :
        take.bonusKind==='audience-first' ? [['keep-notes','Keep count-in and final transition notes']] : [['finish-gig','Complete the booked gig']]) } : null;
  }
  if (!mission || state.active !== mission.id) return null;
  const step = ['verse','hook','consequence'].includes(state.step) ? state.step : 'verse';
  if(step !== 'consequence') {
    const beat=mission[step];
    return { mission, step, place:beat.place, target:places[beat.place], line:beat.line, options:options(beat.options) };
  }
  const branch=value(mission.branches,state.choice);
  if(!branch)return null;
  const via=branch.via&&!state.handoff ? branch.via : null;
  const place=via||branch.place;
  const rows=via ? [['handoff','Hand off the freight to the crew']] : branch.pattern ?
    [['0','1 · Hold the pocket'],['1','2 · Answer the cue'],['2','3 · Close the phrase']] :
    branch.proof==='drive' ? [['start-drive','Start the marked night run']] :
    [['settle',branch.cost ? `Confirm booking · $${branch.cost}` : 'Finish and save this chapter mission']];
  const cue=branch.pattern?.[state.cues||0];
  return { mission, step, place, target:places[place], branch, via, options:options(rows),
    choice:state.choice, deadline:state.deadline??null,
    line:branch.pattern ? `${branch.line} Cue ${(state.cues||0)+1}/${branch.pattern.length}: ${rows[cue]?.[1] || 'Ready'}.` : branch.line };
}
export function darkDaysBoard(save) {
  const state=read(save), count=settledCount(save), scene=darkDaysScene(save);
  return { title:chapter.title, completed:count, scene:scene&&{label:scene.line,place:scene.target?.name??scene.target?.venue,
      stage:scene.step, affordable:!scene.branch?.cost||save.profile.cash>=scene.branch.cost },
    rows:missions.map((row,i)=>({ id:row.id,title:row.title,state:i<count?'complete':i===count?(state.active===row.id?'active':'available'):'locked',
      receipt:value(state.receipts,row.id) })) };
}
function write(save,state,at) { return {...save, modified:at, world:{...save.world,darkDays:state}}; }
const ok = (save, line) => ({ok:true,save,line});
const fail = (reason) => ({ok:false,reason});
export function darkDaysCanInteract(scene, context) {
  return Boolean(scene && context?.inMission === false && context?.reachable === true &&
    scene.target?.sceneId === context.sceneId && (scene.place==='drive'||context.onFoot===true));
}
export function applyDarkDays(save, action, payload={}, ctx={}, at=Date.now()) {
  if(!save?.profile?.id || ctx.inMission!==false) return fail('Finish the active story objective first.');
  const old=read(save), current=missions[settledCount(save)];
  if(action==='track') {
    if(payload.id!==current?.id) return fail('Finish the preceding song mission first.');
    if(old.active===current.id) return ok(save,'Already tracking this mission.');
    return ok(write(save,{...old,active:current.id,step:'verse',choice:null,cues:0},at),'Chapter mission tracked.');
  }
  if(action==='gig') {
    const receipt=value(old.receipts,payload.id);
    if(!receipt?.bonusKind || receipt.followUp) return fail('This gig is unavailable.');
    if(old.active && old.step!=='bonus') return fail('Finish the tracked song mission first.');
    return ok(write(save,{...old,active:current?.id??'epilogue',step:'bonus',bonusMission:payload.id},at),'Unlocked gig tracked.');
  }
  const active=darkDaysScene(save);
  if(!active || !darkDaysCanInteract(active,ctx))return fail('Reach the marked place on foot first.');
  const id=payload.id;
  const now=minutes(ctx);
  if(old.step==='bonus'&&action==='select'&&active.options.some(option=>option.id===id)) {
    const receipt=old.receipts[old.bonusMission];
    const followUp=receipt.bonusKind==='record-first'?{ roughMaster:true }:
      receipt.bonusKind==='audience-first'?{ feedback:['Make the count-in clearer','Hold the final transition longer'] }:{completed:true};
    const next=write(save,{...old,active:null,step:null,bonusMission:null,receipts:{...old.receipts,
      [old.bonusMission]:{...receipt,followUp}}},at);
    return ok(applyCareerRewards(next,{cash:30,reputation:1,at}),'Unlocked gig finished and saved.');
  }
  if(active.deadline!==null&&active.deadline!==undefined&&(now===null||now>active.deadline)) {
    return ok(write(save,{...old,step:'hook',choice:null,deadline:null,handoff:false,cues:0},at),'Missed the booth window. Return to Tariq to try again.');
  }
  if(action==='drive-complete' && active.branch?.proof==='drive') {
    if(ctx.driveVerified!==true || !isDarkDaysDriveNight(ctx.hour)) return fail('A complete clean night run is required.');
  } else if(action!=='select' || !active.options.some(option=>option.id===id)) {
    return fail('That cue is not available.');
  } else if(active.step==='verse') {
    if(active.mission.id==='digital-mindset' && ctx.mayaAvailable!==true) return fail('Meet Maya through the Studio 808 story first.');
    const studioTake = active.mission.id==='digital-mindset' ? {
      title:`${String(save.profile.name||'Jordan').slice(0,80)} · Digital Mindset`,
      cue:id==='raw'?24:0, mix:id,
    } : undefined;
    return ok(write(save,{...old,step:'hook',verse:id,studioTake},at),'Verse saved.');
  } else if(active.step==='hook') {
    const branch=value(active.mission.branches,id);
    if(!branch) return fail('Choose a valid direction.');
    const deadline=active.mission.id==='got-the-time'&&now!==null ? now+90 : null;
    let next=write(save,{...old,step:'consequence',choice:id,deadline,handoff:false,cues:0,
      mealDayAtChoice:readFamilyVisits(save).mealDay},at);
    if(branch.caller)next=receiveMessage(next,branch.caller,branch.line,at);
    return ok(next,branch.line);
  } else if(active.via) {
    return ok(write(save,{...old,handoff:true},at),'Crew handoff saved. Head to Studio 808.');
  } else if(active.branch?.proof==='drive') {
    return fail('Use the real timed night route; selecting the prompt cannot finish it.');
  } else if(active.branch?.proof==='meal' && (readFamilyVisits(save).mealDay!==ctx.day || readFamilyVisits(save).mealDay===old.mealDayAtChoice)) {
    return fail('Finish a new seated family meal first. If you already ate today, come back tomorrow.');
  } else if(active.branch?.proof==='night' && !darkDaysAtNight(ctx.hour)) {
    return fail('The lock-in runs from 9 p.m. to 5 a.m.');
  }
  const branch=active.branch;
  if(!branch)return fail('No branch selected.');
  if(branch.pattern) {
    const cue=old.cues||0;
    if(Number(id)!==branch.pattern[cue])return fail('The timing slipped. Listen for the current cue and try again.');
    if(cue+1<branch.pattern.length) return ok(write(save,{...old,cues:cue+1},at),'Cue kept.');
  }
  if (branch.cost && (!Number.isFinite(save.profile.cash) || save.profile.cash<branch.cost)) return fail('Not enough career cash. Nothing was charged.');
  const receipt={missionId:active.mission.id, verse:old.verse, choice:old.choice, branch:{gig:branch.gig,place:branch.place},
    paid:branch.cost??0,at,bonusKind:branch.nextAct ?? (active.mission.id==='digital-mindset' ? 'first-gig' : null),
    ...(old.studioTake?{take:old.studioTake}:{}),
  };
  const next=write({...save,profile:{...save.profile,cash:save.profile.cash-(branch.cost??0)}},
    {...old,active:null,step:null,choice:null,cues:0,handoff:false,deadline:null,studioTake:null,
      nextAct:branch.nextAct??old.nextAct??null,receipts:{...old.receipts,[active.mission.id]:receipt}},at);
  return ok(applyCareerRewards(next,{cash:branch.cash??0,reputation:branch.rep??0,at}),`Saved · ${branch.gig}`);
}
