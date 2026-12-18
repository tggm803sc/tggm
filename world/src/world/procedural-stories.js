import { CHAPTERS, MISSIONS } from './data/story.js';
import { applyCareerRewards } from './careers.js';
import { readMusic } from './releases.js';
import { readLabelDeal } from './label-deal.js';

const INTERVAL=3;
const DEADLINE=3;
const HISTORY_LIMIT=12;

// A group is the completed authored route, not an arbitrary world flag.
// The festival’s career side jobs are optional; Ch8/9 have two real endings.
const missionIds=new Set(MISSIONS.filter(m=>m.status==='implemented').map(m=>m.id));
const alternate={
  'ch-a4-03':[['m4-04-meridian-festival','m4-28-last-twenty']],
  'ch8-name-on-it':[['m7-01-the-room-answers','m7-02-first-take','m8-01-the-set-that-sticks'],['m7-01-the-room-answers','m7-02-first-take','m8-02-the-credit']],
  'ch9-the-headline':[['m7-01-the-room-answers','m7-02-first-take','m8-01-the-set-that-sticks','m9-01-the-headline'],['m7-01-the-room-answers','m7-02-first-take','m8-02-the-credit','m9-02-the-executive-room']],
};
const chapterRoutes=CHAPTERS.flatMap(chapter=>{
  const groups=alternate[chapter.id] || [chapter.missionIds];
  return groups.filter(group=>group?.length && group.every(id=>missionIds.has(id)))
    .map(group=>({title:chapter.title,group}));
});
export function completedProceduralChapter(save) {
  const completed=new Set(Array.isArray(save?.progress?.missionsCompleted)?save.progress.missionsCompleted:[]);
  return chapterRoutes.find(route=>route.group.every(id=>completed.has(id)))?.title ?? null;
}

const recipe=(id,family,title,caller,site,goal,twists,min=0)=>Object.freeze({id,family,title,caller,site,goal,
  twists:Object.freeze(twists),min});
export const PROCEDURAL_RECIPES=Object.freeze([
  recipe('feature-808','feature','Emergency studio feature','Maya Osei','studio-808',
    'At Studio 808, book and complete a scored take on the console after 6 p.m. or before 6 a.m.',
    ['The feature slot opened when the other session cancelled.','They need a clean guide before the room turns over.'],70),
  recipe('feature-808-hard','feature','Emergency studio feature','Imani Rowe','studio-808',
    'At Studio 808, book and complete a scored take on the console after 6 p.m. or before 6 a.m.',
    ['The clean take has to cover an opening feature slot.','The engineer wants one strong pass, not a pile of cuts.'],80),
  recipe('cypher-chester','cypher','Rival crew challenge','DJ Cedar','chester',
    'Win the three-round rivalry at the Chester Park Cypher.',
    ['The regulars want a rematch on their home circle.','Win the round without buying a place in the circle.']),
  recipe('cypher-courthouse','cypher','Courthouse rematch','DJ Cedar','chester-courthouse',
    'Win the three-round Flash Cypher at Chester County Courthouse Square.',
    ['The court steps are quiet. Cedar wants a clean first verse.','The square crowd wants a real answer on the beat.']),
  recipe('cypher-west','cypher','Rival crew challenge','DJ Vela','charlotte',
    'Win the three-round rivalry at the West End Cypher.',
    ['A crew from across the city claimed the next slot.','The West End circle wants a clean answer over the beat.']),
  recipe('escort','escort','VIP escort run','Tariq Vaughn','vip-chauffeur',
    'Pick up the VIP at Chester Market; finish the real chauffeur handoff at Rock Hill Fuel & Go.',
    ['The regular driver is out. Keep the same car from pickup to handoff.','They moved the drop-off to the guest bay. Stop at the signs, not the road.']),
  recipe('popup-crown','concert','Surprise pop-up concert','Imani Rowe','the-crown',
    'Play a real set at The Crown and clear the performance score shown below.',
    ['The side door crowd is already inside.','An opening act left the room quiet. Bring it back.'],70),
  recipe('popup-neon','concert','Surprise pop-up concert','Zara Kade','neon-room',
    'Play a booked circuit set at The Neon Room and clear the performance score shown below.',
    ['A slot opened on the late bill.','The first call went unanswered; the audience is still there.'],65),
  recipe('desk-release','release','Competing label terms','Imani Rowe','northside',
    'At the Northside release desk, compare the label and independent terms, then release an unreleased master.',
    ['One offer keeps the master; the other trades it for label reach.','The desk wants a signed answer before the record goes out.']),
  recipe('grudge-chester','court','Streetball grudge match','Chester Pickup Captain','chester',
    'Win a played pickup game at Chester Outdoor Court. Idling does not count.',
    ['Yesterday’s side wants that last possession back.','Same court, new score. Finish it on the floor.']),
  recipe('grudge-west','court','Streetball grudge match','West End Pickup Captain','west-end',
    'Win a played pickup game at West End Outdoor Court. Idling does not count.',
    ['The West End squad called for another run.','A run opened after the first team cleared out.']),
]);
const byId=new Map(PROCEDURAL_RECIPES.map(r=>[r.id,r]));
const int=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const dayOf=(save,day)=>Math.max(1,Math.min(1_000_000,int(day??save?.world?.day)));
const weekStart=day=>1+Math.floor((day-1)/INTERVAL)*INTERVAL;
const token=/^[a-z\d][a-z\d._:-]{0,100}$/i;
const safeKey=key=>typeof key==='string'&&token.test(key);
function hash(key) {
  let n=2166136261;
  for(const c of String(key))n=Math.imul(n^c.charCodeAt(0),16777619);
  return n>>>0;
}
const jobId=(cycle,recipe,tune)=>'story:'+cycle+':'+recipe.id+':'+tune;
const pay=tune=>85+tune*15;
function materialize(cycle,recipe,tune) {
  return {...recipe,cycle,id:jobId(cycle,recipe,tune),tune,pay:pay(tune),
    twist:recipe.twists[tune%recipe.twists.length]};
}
function decode(raw) {
  const recipe=byId.get(raw?.recipe);
  return recipe&&Number.isSafeInteger(raw.cycle)&&raw.cycle>=1&&weekStart(raw.cycle)===raw.cycle&&
    Number.isInteger(raw.tune)&&raw.tune>=0&&raw.tune<5?materialize(raw.cycle,recipe,raw.tune):null;
}
export function readProceduralStories(save) {
  const raw=save?.world?.proceduralStories;
  const saved=decode(raw?.active);
  const acceptedDay=int(raw?.active?.acceptedDay);
  const active=saved&&acceptedDay>=saved.cycle&&acceptedDay<saved.cycle+INTERVAL
    ? {...saved,acceptedDay,expiresDay:acceptedDay+DEADLINE} : null;
  const history=Array.isArray(raw?.history)?raw.history.slice(-HISTORY_LIMIT).flatMap(entry=>{
    const offer=decode(entry);
    if (!offer || !['completed','abandoned'].includes(entry.status) || !int(entry.day)
      || (entry.status==='completed' && !safeKey(entry.proof))) return [];
    return [{recipe:offer.id.split(':')[2],cycle:offer.cycle,tune:offer.tune,day:entry.day,status:entry.status,
      ...(entry.status==='completed'?{proof:entry.proof}: {})}];
  }):[];
  return {active,history,closedThrough:Math.max(int(raw?.closedThrough),...history.map(row=>row.cycle),0),
    briefedCycle:int(raw?.briefedCycle),briefedId:safeKey(raw?.briefedId)?raw.briefedId:null};
}
function pack(offer) {return {recipe:offer.id.split(':')[2],cycle:offer.cycle,tune:offer.tune};}
function write(save,state,at) {
  const {active}=state;
  return {...save,modified:at,world:{...save.world,proceduralStories:{...state,active:active?
    {...pack(active),acceptedDay:active.acceptedDay}:null}}};
}
function canOffer(save,entry) {
  if(entry.family==='concert')return readMusic(save).tracks.some(t=>t.status==='released');
  if(entry.family==='release')return readLabelDeal(save).status==='signed' && readMusic(save).tracks.some(t=>t.status==='unreleased');
  return true;
}
function draft(save,cycle,chapter,state,scope) {
  const seed=hash(save?.profile?.id+':'+cycle+':'+chapter);
  // Cool down the most recently completed family where another one is playable.
  const last=byId.get(state.history.at(-1)?.recipe)?.family;
  const ready=PROCEDURAL_RECIPES.filter(entry=>canOffer(save,entry) &&
    (scope==='chester' ? ['cypher-courthouse','grudge-chester'].includes(entry.id) : entry.id!=='cypher-courthouse'));
  const fresh=ready.filter(entry=>entry.family!==last);
  const pool=fresh.length?fresh:ready;
  const recipe=pool[seed%pool.length];
  return materialize(cycle,recipe,Math.floor(seed/pool.length)%5);
}

export function proceduralStoryBoard(save,{day,scope='all'}={}) {
  const today=dayOf(save,day);
  const chapter=completedProceduralChapter(save);
  const state=readProceduralStories(save);
  const cycle=weekStart(today);
  const active=state.active&&today>=state.active.acceptedDay&&today<state.active.expiresDay?state.active:null;
  const closedThrough=Math.max(state.closedThrough,state.active&&!active ? state.active.cycle:0);
  const offer=chapter&&!active&&cycle>closedThrough?draft(save,cycle,chapter,state,scope):null;
  return {chapter,scope,day:today,cycle,nextOfferDay:cycle+INTERVAL,active:chapter?active:null,offer,
    briefed:!!offer && state.briefedCycle===cycle && (!state.briefedId || state.briefedId===offer.id),previous:state.active&&!active?'The previous job expired. No bonus posted.':null,
    history:state.history.map(entry=>({...entry,title:byId.get(entry.recipe).title,pay:entry.status==='completed'?pay(entry.tune):0})).reverse()};
}
const fail=(save,reason)=>({ok:false,save,reason});
export function applyProceduralStory(save,kind,payload={},context={}) {
  const view=proceduralStoryBoard(save,context);
  if(!view.chapter)return fail(save,'Finish an authored story chapter before taking a City Call.');
  if(context.free===false)return fail(save,'Finish or suspend the active story mission first.');
  const state=readProceduralStories(save);
  if(kind==='abandon'){
    if(!view.active || view.active.id!==payload.id)return fail(save,'There is no matching City Call to drop.');
    const old=view.active,next={...state,active:null,closedThrough:Math.max(state.closedThrough,old.cycle),
      history:[...state.history,{...pack(old),day:view.day,status:'abandoned'}].slice(-HISTORY_LIMIT)};
    return {ok:true,save:write(save,next,context.at??Date.now()),line:'City Call dropped. No bonus posted.'};
  }
  const offer=view.offer;
  if(!offer || offer.id!==payload.id)return fail(save,'That City Call is no longer available.');
  if(kind==='brief'){
    // Open a local in-game dispatch briefing only, without calling a real number.
    if(view.briefed)return {ok:true,save,line:offer.caller+': '+offer.twist};
    const clean={...state,active:null,briefedCycle:view.cycle,briefedId:offer.id};
    return {ok:true,save:write(save,clean,context.at??Date.now()),line:offer.caller+': '+offer.twist};
  }
  if(kind!=='accept')return fail(save,'That City Call action is not available.');
  return {ok:true,save:write(save,{...state,active:{...offer,acceptedDay:view.day},closedThrough:view.cycle},context.at??Date.now()),
    line:'City Call accepted. Follow the existing world activity to earn the bonus.'};
}

function gradeCheck(job,event) {
  if(event.family!==job.family || event.site!==job.site || event.success!==true)return false;
  if(job.min>0 && !(Number.isFinite(event.score)&&event.score>=job.min))return false;
  if(job.family==='feature')return Number.isFinite(event.hour)&&(event.hour>=18&&event.hour<24 || event.hour>=0&&event.hour<6);
  return true;
}
export function settleProceduralStory(save,event={},context={}) {
  const view=proceduralStoryBoard(save,context);
  const job=view.active;
  const state=readProceduralStories(save);
  if(!job || !gradeCheck(job,event) || !safeKey(event.key) || state.history.some(r=>r.proof===event.key)) return {ok:false,save};
  const at=context.at??Date.now();
  const result=applyCareerRewards(save,{cash:job.pay,at});
  const history=[...state.history,{...pack(job),day:view.day,proof:event.key,status:'completed'}].slice(-HISTORY_LIMIT);
  return {ok:true,save:write(result,{...state,active:null,history,closedThrough:Math.max(job.cycle,state.closedThrough)},at),
    line:'City Call complete · +$'+job.pay+' bonus',pay:job.pay};
}
