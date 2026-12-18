import { applyCareerRewards } from './careers.js';
import { readMusic } from './releases.js';

export const AWARDS_YEAR_DAYS = 28;
export const AWARDS_VENUE = 'scene-venue-the-crown';
export const PLAQUE_TIERS = Object.freeze([
  Object.freeze({ id:'gold', label:'Gold', streams:100_000, color:'#f3c762' }),
  Object.freeze({ id:'platinum', label:'Platinum', streams:1_000_000, color:'#d9e4ee' }),
  Object.freeze({ id:'diamond', label:'Diamond', streams:10_000_000, color:'#a9f3ff' }),
]);
export const AWARDS_CUES = Object.freeze([
  { question:'The host calls your name. When do you step into the light?', options:['On the name call','Before the host speaks'], correct:0 },
  { question:'The winning record is a team effort. Who gets the first thank-you?', options:['The cameras','The studio crew'], correct:1 },
  { question:'Time for the closing bow. Which caption should close the moment?', options:['From Chester, with love','No one helped me'], correct:0 },
]);

const FIRST = ['Neon','Ivory','Quiet','Silver','Amber','Blue','Sunday','Velvet'];
const LAST = ['Signals','Skyline','Porch','Mercury','Afterglow','Harbor','Overpass','Dawn'];
function hash(value) {
  let h=2166136261;
  for (const char of String(value)) h=Math.imul(h^char.charCodeAt(0),16777619);
  return h>>>0;
}
const count = n => Number.isFinite(n) ? Math.max(0,Math.min(1e12,Math.floor(n))) : 0;
const safeId = id => typeof id==='string' && /^[a-z0-9][a-z0-9:_-]{0,95}$/i.test(id);
const dayOf = (save,day) => Math.max(1,count(day??save?.world?.day));
const receiptLimit=24;
function readAwards(save) {
  const raw=save?.world?.musicAwards;
  const hall=Array.isArray(raw?.hall) ? raw.hall.slice(0,3).filter(row => PLAQUE_TIERS.some(t=>t.id===row?.tier) && safeId(row.trackId) &&
    typeof row.title==='string').map(row=>({tier:row.tier,trackId:row.trackId,title:row.title.slice(0,72)})) : [];
  const results=Array.isArray(raw?.results) ? raw.results.slice(-receiptLimit).filter(row => count(row?.year)>0 && Number.isInteger(row.score) &&
    row.score>=0 && row.score<=AWARDS_CUES.length && safeId(row.trackId)).map(row=>({year:row.year,score:row.score,trackId:row.trackId,title:String(row.title??'').slice(0,72)})) : [];
  const a=raw?.active;
  const active=count(a?.year)>0 && safeId(a?.trackId) && Number.isInteger(a?.step) && a.step>=0 && a.step<AWARDS_CUES.length &&
    Number.isInteger(a?.score) && a.score>=0 && a.score<=a.step ? {...a,title:String(a.title??'').slice(0,72)} : null;
  return { hall,results,active,lastSettledYear:Math.max(count(raw?.lastSettledYear),...results.map(row=>row.year)) };
}
function eligibleTracks(save) {
  const found=new Map();
  for(const track of readMusic(save).tracks) if(track.status==='released' && safeId(track.id) && !found.has(track.id) && Number.isSafeInteger(track.release?.day) && track.release.day>0) found.set(track.id,track);
  return [...found.values()];
}
const lifetime = track => count(track.revenue.streams) || count(track.revenue.gross*10);
// Earned tiers are career-display objects, one of each tier, not currency.
export function recordEarnedPlaques(save, at=Date.now(), day) {
  const state=readAwards(save);
  const owned=new Set(state.hall.map(row=>row.tier));
  const tracks=eligibleTracks(save).filter(track=>track.release.day<=dayOf(save,day)).sort((a,b)=>lifetime(b)-lifetime(a) || a.id.localeCompare(b.id));
  const earned=PLAQUE_TIERS.filter(tier=>!owned.has(tier.id)).flatMap(tier=>{
    const track=tracks.find(item=>lifetime(item)>=tier.streams);
    return track ? [{tier:tier.id,trackId:track.id,title:String(track.title??'Untitled').slice(0,72)}] : [];
  });
  return earned.length ? withAwards(save,{...state,hall:[...state.hall,...earned]},at) : save;
}
export function musicPlaques(save) {
  const state=readAwards(recordEarnedPlaques(save));
  return PLAQUE_TIERS.flatMap(tier=>{
    const row=state.hall.find(item=>item.tier===tier.id);
    return row ? [{...row,...tier}] : [];
  });
}
export function musicCharts(save,{day}={}) {
  day=dayOf(save,day);
  const start=Math.max(1,day-6);
  const artist=typeof save?.profile?.name==='string' ? save.profile.name.slice(0,32) : 'Jordan';
  const ledger=readMusic(save).ledger;
  const recent=new Map();
  const include=(trackId,when,streams)=> {
    if(!Number.isInteger(when)||when<start||when>day)return;
    if(!recent.has(trackId)) recent.set(trackId,new Map());
    recent.get(trackId).set(when,count(streams));
  };
  for(const entry of ledger) include(entry.trackId,entry.day,entry.streams??entry.gross*10);
  const player=eligibleTracks(save).filter(track=>day>=track.release.day).map(track=>{
    for(const entry of track.revenue.streamDays||[])include(track.id,entry.day,entry.streams);
    const streams=[...(recent.get(track.id)||[])].reduce((sum,[when,n])=>when>=track.release.day?sum+n:sum,0);
    return {id:track.id,title:String(track.title??'Untitled').slice(0,72),artist,owned:true,streams,lifetime:lifetime(track)};
  }).sort((a,b)=>b.streams-a.streams || b.lifetime-a.lifetime || a.id.localeCompare(b.id));
  const rivals=Array.from({length:40},(_,i)=>({
    id:'rival-'+i,title:FIRST[i%8]+' '+LAST[Math.floor(i/8)],artist:FIRST[(i+3)%8]+' District',
    streams:Math.max(80,19_000-i*462+hash(day+':'+i)%2600),owned:false,
  }));
  const rows=[...rivals,...player].sort((a,b)=>b.streams-a.streams || Number(b.owned)-Number(a.owned) || a.id.localeCompare(b.id)).slice(0,40).map((row,i)=>({...row,rank:i+1}));
  return {day,start,rows,player};
}
function withAwards(save,state,at) {
  return {...save,world:{...save.world,musicAwards:state},modified:at};
}
export function awardsView(save,{day,sceneId}={}) {
  const chart=musicCharts(save,{day});
  const dayInYear=(chart.day-1)%AWARDS_YEAR_DAYS+1;
  const year=Math.floor((chart.day-1)/AWARDS_YEAR_DAYS)+1;
  const state=readAwards(save);
  const nominee=chart.rows.find(row=>row.owned && row.streams>0 && row.lifetime>=PLAQUE_TIERS[0].streams);
  const done=state.lastSettledYear>=year;
  const active=state.active?.year===year && !done ? state.active : null;
  const windowOpen=dayInYear>=AWARDS_YEAR_DAYS-2;
  return { year,dayInYear,windowOpen,nominee,atVenue:sceneId===AWARDS_VENUE,done,active,
    receipt:state.results.find(item=>item.year===year), history:state.results,
    eligible:Boolean(nominee && windowOpen && !done), chart, plaques:musicPlaques(save) };
}
const fail=(save,reason)=>({ok:false,save,reason});
export function applyMusicAwards(save,kind,payload={},context={}) {
  if(!save) return fail(save,'A career is required.');
  const {at=Date.now()}=context;
  const view=awardsView(save,context);
  if (!view.atVenue || context.mode!=='foot') return fail(save,'Enter The Crown in Charlotte and stand on foot for the ceremony.');
  if(view.done) return fail(save,'This year’s result is already recorded.');
  if(!view.windowOpen) return fail(save,'The ceremony runs on the final three city days of the year.');
  // Pin all earned display items and the actual nominee before the ceremony.
  const next=recordEarnedPlaques(save,at,view.chart.day);
  const state=readAwards(next);
  if(kind==='start') {
    if(view.active) return fail(save,'Continue the current ceremony.');
    if(!view.nominee) return fail(save,'Earn Gold and place a released master in the Top 40 to qualify.');
    const {id:trackId,title}=view.nominee;
    return {ok:true,save:withAwards(next,{...state,active:{year:view.year,trackId,title,step:0,score:0}},at)};
  }
  const active=view.active;
  const {step,choice}=payload;
  if(kind!=='cue' || !active || step!==active.step || !AWARDS_CUES[step]?.options[choice] || !Number.isInteger(choice)) return fail(save,'That ceremony cue is not active.');
  const score=active.score+Number(choice===AWARDS_CUES[step].correct);
  if(step<AWARDS_CUES.length-1) return {ok:true,save:withAwards(next,{...state,active:{...active,step:step+1,score}},at)};
  const receipt={year:view.year,trackId:active.trackId,title:active.title,score};
  const won=score>=2;
  const paid=won?applyCareerRewards(next,{cash:300,reputation:5,at}):next;
  return {ok:true,save:withAwards(paid,{...state,active:null,lastSettledYear:view.year,
    results:[...state.results,receipt].slice(-receiptLimit)},at),
    line:won?'Carolina Record of the Year won. +300 career credits.':'Ceremony complete. Your nomination stays in the history.'};
}
