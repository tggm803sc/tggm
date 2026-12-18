/** Optional local residency: the slots and history live in the existing venue ledger. */
import { bookingNight } from './bookings.js';
import { applyCareerRewards } from './careers.js';
import {
  crownCrowdRating, crownCueAt, crownPerformanceTimeline, crownSetlistCheck, crownSetlistOptions, crownSetQuality,
} from './crown-show.js';
import { isVenueOpen, readVenueState, venueById, venueHoursLabel } from './venues.js';
import { UPTOWN_VENUES, uptownClub } from './uptown-club-catalog.js';

const count = value => Number.isSafeInteger(value) && value>=0 ? Math.min(100000,value) : 0;
const dayStamp = value => Number.isSafeInteger(value) && value>0 ? value : null;
const validClock = (day,hour) => dayStamp(day) && Number.isFinite(hour) && hour>=0 && hour<24;
const MIN_SONGS=2;
const MAX_SONGS=3;

export function readResidency(save, venueId) {
  if (!uptownClub(venueId)) return null;
  const raw=readVenueState(save,venueId).residency;
  return {
    joinedOn:dayStamp(raw?.joinedOn), lastNight:dayStamp(raw?.lastNight),
    last:raw?.last && typeof raw.last==='object' ? raw.last : null,
    auditions:count(raw?.auditions), residentSets:count(raw?.residentSets),
  };
}

export function residencyPlan(save,{venueId,day,hour}={}) {
  const club=uptownClub(venueId);
  if (!club || !save?.profile || !validClock(day,hour)) return {status:'unavailable'};
  const venue=venueById(venueId);
  const state=readResidency(save,venueId);
  const night=bookingNight(day,hour);
  const resident=Boolean(state.joinedOn && state.joinedOn<=night);
  const open=isVenueOpen(venue,hour);
  const songs=crownSetlistOptions(save).length;
  const status=!open ? 'closed' : (state.lastNight>=night ? 'played' : songs<MIN_SONGS ? 'need-releases' : 'ready');
  return {
    status, club, venue, state, night, resident, vip:resident, open, songs,
    minSongs:MIN_SONGS,maxSongs:MAX_SONGS,
    title:resident?'Uptown residency':'Late-night audition',
    threshold:resident?club.residencyScore:club.auditionScore,
    pay:resident?club.residencyPay:club.auditionPay,
  };
}

export function residencySetlist(save,trackIds) {
  if (!Array.isArray(trackIds) || trackIds.length<MIN_SONGS || trackIds.length>MAX_SONGS ||
      new Set(trackIds).size!==trackIds.length || trackIds.some(id=>typeof id!=='string')) {
    return {ok:false,reason:'Bring two or three different released singles.'};
  }
  const checked=crownSetlistCheck(save,trackIds);
  return checked.ok ? checked : {ok:false,reason:'Only released masters can be played at these clubs.'};
}

export function residencyBoard(save,{day,hour}={}) {
  return UPTOWN_VENUES.map(club=>{
    const plan=residencyPlan(save,{venueId:club.id,day,hour});
    return {
      id:club.id,name:club.name,promoter:club.promoter,hours:venueHoursLabel(venueById(club.id)),
      status:plan.status,resident:plan.resident===true,vip:plan.vip===true,greenRoom:club.greenRoom,
    };
  });
}

/** Start clock is captured in the actual room. A set may finish after closing, but not run twice. */
export function settleResidencyShow(save,{venueId,startedDay,startedHour,trackIds,cueElapsed}={},at=Date.now()) {
  const plan=residencyPlan(save,{venueId,day:startedDay,hour:startedHour});
  if (plan.status!=='ready') return {ok:false,reason:'No unpaid residency slot for that night.'};
  const set=residencySetlist(save,trackIds);
  if (!set.ok) return set;
  const timeline=crownPerformanceTimeline(set.tracks);
  if (!Array.isArray(cueElapsed) || cueElapsed.length!==timeline.songs.length ||
      cueElapsed.some((value)=>value!==null && (!Number.isFinite(value) || value<0 || value>timeline.seconds))) {
    return {ok:false,reason:'The show receipt does not match the setlist.'};
  }
  let sum=0,hits=0;
  for(let i=0;i<timeline.songs.length;i++) {
    const value=cueElapsed[i];
    if(value===null) continue;
    const cue=crownCueAt(timeline.songs,value);
    if(cue?.songIndex!==i) continue;
    hits++;
    sum+=cue.accuracy;
  }
  const energy=Math.min(94,34+Math.round(41*hits/timeline.songs.length)+Math.round(14*sum/timeline.songs.length));
  const score=crownSetQuality({energy,accuracy:sum/timeline.songs.length},timeline.songs);
  const success=hits>=Math.ceil(timeline.songs.length/2) && score>=plan.threshold;
  const cash=success?plan.pay:0;
  const earnedVIP=success&&!plan.resident;
  const result={
    venueId, night:plan.night, title:plan.title, promoter:plan.club.promoter, score,
    threshold:plan.threshold, hits, songs:timeline.songs.length, trackIds:[...trackIds],
    crowd:crownCrowdRating(score,energy), success, cash, earnedVIP, at,
  };
  const old=readVenueState(save,venueId);
  const paid=success ? applyCareerRewards(save,{cash,xp:plan.resident?70:35,reputation:plan.resident?3:2,at}) : save;
  const venueState={
    ...old, sets:(Number(old.sets)||0)+(success?1:0),
    residency:{
      joinedOn:earnedVIP?plan.night:plan.state.joinedOn,lastNight:plan.night,last:result,
      auditions:count(plan.state.auditions+(plan.resident?0:1)),
      residentSets:count(plan.state.residentSets+(plan.resident&&success?1:0)),
    },
  };
  return {
    ok:true,result,
    save:{...paid,world:{...paid.world,venues:{...paid.world?.venues,[venueId]:venueState}}},
  };
}
