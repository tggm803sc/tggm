/** The earned, hands-on headliner finale at the authored Meridian site.
 * Separate from both the old Meridian preview and the Crown economy. */
import { ACT4_ENDING_MISSION_ID } from './act4-offer.js';
import { ACT4_CAREER_CHAPTERS } from './act4-festival.js';
import { careerLabel, readCareer } from './careers.js';
import { crownCueAt, crownPerformanceTimeline, crownSongAt } from './crown-show.js';
import { readFamilyVisits } from './life/family-visits.js';
import { readLife, readSlice, writeSlice } from './life/life-save.js';
import { MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID, mayaUnlocked } from './maya-story.js';
import { GATE9_MISSION_ID } from './progression.js';
import { readMusic } from './releases.js';
import { isVenueOpen, venueById } from './venues.js';

export const TRU_FEST_VENUE='meridian-festival';
export const TRU_FEST_TITLE='Tru Go Getta Fest';
export const TRU_FEST_CHECK_IN=Object.freeze({x:2.9,z:4.45,radius:.62});
export const TRU_FEST_MIC=Object.freeze({x:0,z:-2.20,radius:.64});
export const TRU_FEST_REQUIRED_SONGS=3;
const RECEIPT_KEY='truFestHeadliner';
const id='tru-fest-meridian-legacy-v1';
const originalId='tru-fest-meridian-masters-v1';

// Each earned profession has a playable bill. These are production cues,
// not invented songs, character biographies, or campaign endings.
const BILL=Object.freeze({
  artist: ['Open the live set', 'Bring in the hook', 'Close the headline set'],
  producer: ['Bring up the drums', 'Unmute the feature stems', 'Land the final mix'],
  dj: ['Cue the opener', 'Make the crossfade', 'Drop the closing record'],
  actor: ['Roll the opening scene', 'Hit the close-up cue', 'Run the closing credits'],
  creator: ['Go live from the main stage', 'Cut to the crowd camera', 'Run the headline recap'],
  entrepreneur: ['Open the showcase', 'Spotlight the local booths', 'Bring up the closing bill'],
  promoter: ['Call the opening act', 'Bring on the co-headliner', 'Cue the final bow'],
});
const CREW=Object.freeze({
  'denise-stackhouse': 'Denise',
  'tariq-vaughn': 'Tariq',
  'maya-osei': 'Maya',
  'dante-story': 'Dante',
  'ray-stackhouse': 'Ray',
});
const REQUIRED_CAMPAIGN=[
  'm3-04-signature','m4-04-meridian-festival','m4-28-last-twenty',ACT4_ENDING_MISSION_ID,
];

export function readTruFestHeadliner(save){
  const row=readSlice(save,RECEIPT_KEY);
  const complete=row.venueId===TRU_FEST_VENUE&&Array.isArray(row.tracks)&&row.tracks.length===3&&
    row.tracks.every(track=>typeof track?.id==='string'&&typeof track.title==='string')&&
    new Set(row.tracks.map(track=>track.id)).size===3&&row.cues===3;
  const validBill=Object.hasOwn(BILL,row.careerId)&&['player','career-bill'].includes(row.ownership);
  return complete&&((row.id===id&&validBill)||(row.id===originalId&&row.ownership==='player')) ? row : null;
}

export function festCrewCredits(save){
  const persisted=readLife(save).crewRelationships||{};
  const family=readFamilyVisits(save).conversations;
  const clears=new Set(save?.progress?.missionsCompleted||[]);
  const meetup=save?.world?.lastCrewHangout;
  const dante=save?.world?.story?.danteMeeting;
  const metDante=mayaUnlocked(save)&&clears.has(MAYA_INTRO_MISSION_ID)&&
    dante?.id==='act-iii-dante-meeting-v1'&&dante.sceneId==='scene-venue-studio-808'&&
    Number.isSafeInteger(dante.day)&&dante.day>=1&&dante.day<=100000&&Number.isSafeInteger(dante.at)&&dante.at>=0;
  const story={
    'denise-stackhouse':Number.isSafeInteger(family['denise-stackhouse'])?'Family visit':null,
    'ray-stackhouse':Number.isSafeInteger(family['ray-stackhouse'])?'Family visit':null,
    'tariq-vaughn':clears.has(GATE9_MISSION_ID)?'Completed Gate 9 together':null,
    'maya-osei':mayaUnlocked(save)&&clears.has(MAYA_INTRO_MISSION_ID)&&clears.has(MAYA_TAKE_MISSION_ID)?'Completed the Studio 808 story sessions':null,
    'dante-story':metDante?'Studio 808 story introduction':null,
  };
  return Object.entries(CREW).flatMap(([crewId,name])=>{
    const row=persisted[crewId];
    const repeat=Number.isSafeInteger(row?.lastDay)&&row.lastDay>=0&&
      Number.isSafeInteger(row.events)&&row.events>=3&&row.events<=10;
    const visitId=typeof meetup?.id==='string'?meetup.id.split('/'):[];
    const realMeetup=meetup?.contactId===crewId&&['diner','pickup','studio'].includes(meetup.kind)&&
      visitId.length===3&&visitId[0]===crewId&&visitId[1]===meetup.kind&&/^\d+$/.test(visitId[2]);
    const evidence=realMeetup?'Completed a crew meetup':repeat?'Repeated crew encounters':story[crewId];
    return evidence?[{id:crewId,name,evidence}]:[];
  });
}

export function festCareerBill(save,completed=new Set(save?.progress?.missionsCompleted||[])){
  const career=readCareer(save);
  const eligible=ACT4_CAREER_CHAPTERS.filter(row=>completed.has(row.missionId));
  // A newly switched but unfinished profession cannot take the credit.
  const earned=eligible.find(row=>row.careerId===career.careerId)??(eligible.length===1?eligible[0]:null);
  if(!earned)return null;
  const flags=save?.world?.story?.flags||{};
  return {careerId:earned.careerId,label:careerLabel(earned.careerId),missionId:earned.missionId,
    decision:earned.flags.find(flag=>flags[flag]===true)||null,actions:BILL[earned.careerId]};
}

export function festOwnedReleases(save){
  // readMusic keeps old master metadata compatible. Release ownership and
  // channel must also be explicit; neither a demo nor label royalties qualify.
  const owned=new Map();
  const explicit=new Map((Array.isArray(save?.world?.music?.tracks)?save.world.music.tracks:[])
    .filter(track=>track?.id).map(track=>[track.id,track.master]));
  for(const track of readMusic(save).tracks){
    if(track.status==='released'&&explicit.get(track.id)==='player'&&track.release?.ownership==='player'&&
        track.release.channel==='independent'&&Number.isFinite(track.release.at)&&track.release.at>0){
      owned.set(track.id,track);
    }
  }
  return [...owned.values()].sort((a,b)=>Number(b.release.at)-Number(a.release.at)||a.id.localeCompare(b.id));
}

export function truFestGate(save,{hour,requireOpen=false}={}){
  const receipt=readTruFestHeadliner(save);
  if(receipt)return {status:'complete',receipt};
  const completed=new Set(save?.progress?.missionsCompleted||[]);
  const flags=save?.world?.story?.flags||{};
  if(flags['festival-open']!==true||REQUIRED_CAMPAIGN.some(mission=>!completed.has(mission)))
    return {status:'campaign',line:'Finish Signature, festival week, and Pier 12 before taking the headline slot.'};
  const bill=festCareerBill(save,completed);
  if(!bill)return {status:'career',line:'Finish a career room, or switch to an earned career, to headline this bill.'};
  const masters=festOwnedReleases(save).slice(0,TRU_FEST_REQUIRED_SONGS);
  const retained=flags['signature-own']===true&&!flags['signature-share']&&!flags['signature-sell']&&!flags['catalog-crown'];
  const ownership=retained&&masters.length===TRU_FEST_REQUIRED_SONGS?'player':'career-bill';
  const tracks=bill.actions.map((action,index)=>ownership==='player'
    ?{...masters[index],action}
    :{id:'fest:'+bill.careerId+':'+index,title:action,action});
  if(requireOpen&&(!Number.isFinite(hour)||!isVenueOpen(venueById(TRU_FEST_VENUE),hour)))
    return {status:'closed',line:'The field is closed. Check in from 4 p.m. to 2 a.m.'};
  return {status:'ready',tracks,bill,ownership,ownedCount:masters.length,crew:festCrewCredits(save)};
}

export function truFestPhoneView(save,{hour}={}){
  if(save?.world?.story?.flags?.['festival-open']!==true&&!readTruFestHeadliner(save))return null;
  const gate=truFestGate(save);
  const complete=gate.status==='complete';
  const ready=gate.status==='ready';
  const open=isVenueOpen(venueById(TRU_FEST_VENUE),hour);
  const who=complete?gate.receipt.careerLabel:gate.bill?.label;
  const credit=complete?gate.receipt.crew:gate.crew;
  const owns=(complete?gate.receipt.ownership:gate.ownership)==='player';
  return {
    title:TRU_FEST_TITLE,label:(who?who+' · ':'')+(complete?'Headliner complete':ready?'Ready for the headliner':'Act V · Legacy'),
    detail:complete?(owns?'Headlined with masters retained.':'Completed the career showcase.'):ready
      ?(owns?'Perform three independently released masters.':'Perform three cues on your earned career bill.')+
        (open?' Check in at Meridian Festival.':' Doors open 4 p.m.–2 a.m.')
      :gate.line,
    programme:ready||complete?(complete?gate.receipt.tracks:gate.tracks).map(song=>song.title):[],
    crew:(credit||[]).map(person=>person.name),
    route:ready?'venue:'+TRU_FEST_VENUE:null,
  };
}

function festivalTimeline(gate){
  const base=crownPerformanceTimeline(gate.tracks);
  const boost=Math.min(gate.crew.length,3)*.08;
  return {...base,songs:base.songs.map(song=>({...song,window:song.window+boost}))};
}

export function createTruFestSet(save,{hour}={}){
  const gate=truFestGate(save,{hour,requireOpen:true});if(gate.status!=='ready')return {...gate,set:null};
  const timeline=festivalTimeline(gate);
  return {status:'ready',bill:gate.bill,set:{phase:'checked-in',elapsed:0,careerId:gate.bill.careerId,ownership:gate.ownership,crew:gate.crew,
    songs:timeline.songs.map(song=>({...song,hit:null})),seconds:timeline.seconds}};
}

/** Raw input while physically at the microphone. E/ACT starts after check-in,
 * plays actual timed drops, and cannot complete the receipt by itself. */
export function tickTruFestSet(set,{delta=0,interact=false,atMic=false}={}){
  if(!set)return null;
  if(set.phase==='checked-in')return interact&&atMic ? {...set,phase:'playing'} : set;
  if(set.phase!=='playing')return set;
  if(!atMic)return {...set,phase:'abandoned'};
  const elapsed=set.elapsed+Math.min(.25,Math.max(0,Number(delta)||0));
  const cue=crownCueAt(set.songs,elapsed);
  const hit=interact&&cue&&cue.song.hit===null ? cue : null;
  const songs=hit ? set.songs.map((song,i)=>i===hit.songIndex?{...song,hit:{at:elapsed,accuracy:hit.accuracy}}:song) : set.songs;
  return {...set,songs,elapsed,phase:elapsed>=set.seconds?'played':'playing'};
}

export function truFestAt(set){
  if(set?.phase!=='playing')return {song:null,cue:null};
  return {song:crownSongAt(set.songs,set.elapsed),cue:crownCueAt(set.songs,set.elapsed)};
}

export function settleTruFestHeadliner(save,set,{at=Date.now(),day=1}={}){
  const gate=truFestGate(save);
  if(gate.status!=='ready')return {ok:false,reason:gate.status,save};
  if(set?.phase!=='played'||!Number.isFinite(set.elapsed)||set.elapsed<set.seconds)
    return {ok:false,reason:'Finish the whole headline set.',save};
  const expected=festivalTimeline(gate);
  if(!Array.isArray(set.songs)||set.songs.length!==TRU_FEST_REQUIRED_SONGS||set.seconds!==expected.seconds||
      set.careerId!==gate.bill.careerId||set.ownership!==gate.ownership)
    return {ok:false,reason:'The saved programme does not match the set.',save};
  for(const [i,song] of set.songs.entries()){
    const expectedSong=expected.songs[i],when=song.hit?.at;
    const hit=Number.isFinite(when)&&crownCueAt(expected.songs,when);
    if(expectedSong.id!==song.id||!hit||hit.songIndex!==i||Math.abs(hit.accuracy-song.hit.accuracy)>.0001||
      !Number.isFinite(song.hit.accuracy))
      return {ok:false,reason:'Land all three drops to close the headline set.',save};
  }
  const receipt={id,venueId:TRU_FEST_VENUE,day:Number(day)||1,at,cues:3,ownership:gate.ownership,
    careerId:gate.bill.careerId,careerLabel:gate.bill.label,careerMission:gate.bill.missionId,
    careerDecision:gate.bill.decision,crew:gate.crew,ownedCount:gate.ownedCount,
    tracks:gate.tracks.map(track=>({id:track.id,title:track.title})),
    score:Math.round(set.songs.reduce((sum,song)=>sum+song.hit.accuracy,0)/3*100),
  };
  return {ok:true,receipt,save:writeSlice(save,RECEIPT_KEY,receipt,'tru-fest-headlined',at)};
}
