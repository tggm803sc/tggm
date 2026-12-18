/** The earned, hands-on headliner finale at the authored Meridian site.
 * Separate from both the old Meridian preview and the Crown economy. */
import { ACT4_ENDING_MISSION_ID } from './act4-offer.js';
import { ACT4_CAREER_MISSION_IDS } from './act4-festival.js';
import { crownCueAt, crownPerformanceTimeline, crownSongAt } from './crown-show.js';
import { readSlice, writeSlice } from './life/life-save.js';
import { readMusic } from './releases.js';
import { isVenueOpen, venueById } from './venues.js';

export const TRU_FEST_VENUE='meridian-festival';
export const TRU_FEST_TITLE='Tru Go Getta Fest';
export const TRU_FEST_CHECK_IN=Object.freeze({x:2.9,z:4.45,radius:.62});
export const TRU_FEST_MIC=Object.freeze({x:0,z:-2.20,radius:.64});
export const TRU_FEST_REQUIRED_SONGS=3;
const RECEIPT_KEY='truFestHeadliner';
const id='tru-fest-meridian-masters-v1';
const REQUIRED_CAMPAIGN=[
  'm3-04-signature','m4-04-meridian-festival','m4-28-last-twenty',ACT4_ENDING_MISSION_ID,
];

export function readTruFestHeadliner(save){
  const row=readSlice(save,RECEIPT_KEY);
  return row.id===id&&row.venueId===TRU_FEST_VENUE&&Array.isArray(row.tracks)&&row.tracks.length===3&&
    row.tracks.every(track=>typeof track?.id==='string'&&typeof track.title==='string')&&
    new Set(row.tracks.map(track=>track.id)).size===3&&row.cues===3&&row.ownership==='player' ? row : null;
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
  if(!completed.has(REQUIRED_CAMPAIGN[0])||flags['signature-own']!==true||
      flags['signature-share']===true||flags['signature-sell']===true||flags['catalog-crown']===true)
    return {status:'ownership',line:'Headline while owning the masters: keep them in Signature.'};
  if(flags['festival-open']!==true||REQUIRED_CAMPAIGN.slice(1).some(mission=>!completed.has(mission))||
      !ACT4_CAREER_MISSION_IDS.some(mission=>completed.has(mission)))
    return {status:'campaign',line:'Finish the festival week and Pier 12 before taking the headline slot.'};
  const tracks=festOwnedReleases(save).slice(0,TRU_FEST_REQUIRED_SONGS);
  if(tracks.length!==TRU_FEST_REQUIRED_SONGS)
    return {status:'masters',line:'Bring three independently released masters you still own.',count:tracks.length};
  if(requireOpen&&(!Number.isFinite(hour)||!isVenueOpen(venueById(TRU_FEST_VENUE),hour)))
    return {status:'closed',line:'The field is closed. Check in from 4 p.m. to 2 a.m.'};
  return {status:'ready',tracks};
}

export function createTruFestSet(save,{hour}={}){
  const gate=truFestGate(save,{hour,requireOpen:true});if(gate.status!=='ready')return {...gate,set:null};
  const timeline=crownPerformanceTimeline(gate.tracks);
  return {status:'ready',set:{phase:'checked-in',elapsed:0,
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
  const expected=crownPerformanceTimeline(gate.tracks);
  if(!Array.isArray(set.songs)||set.songs.length!==TRU_FEST_REQUIRED_SONGS||set.seconds!==expected.seconds)
    return {ok:false,reason:'The saved programme does not match the set.',save};
  for(const [i,song] of set.songs.entries()){
    const expectedSong=expected.songs[i],when=song.hit?.at;
    const hit=Number.isFinite(when)&&crownCueAt(expected.songs,when);
    if(expectedSong.id!==song.id||!hit||hit.songIndex!==i||Math.abs(hit.accuracy-song.hit.accuracy)>.0001||
      !Number.isFinite(song.hit.accuracy))
      return {ok:false,reason:'Land all three drops to close the headline set.',save};
  }
  const receipt={id,venueId:TRU_FEST_VENUE,day:Number(day)||1,at,cues:3,ownership:'player',
    tracks:gate.tracks.map(track=>({id:track.id,title:track.title})),
    score:Math.round(set.songs.reduce((sum,song)=>sum+song.hit.accuracy,0)/3*100),
  };
  return {ok:true,receipt,save:writeSlice(save,RECEIPT_KEY,receipt,'tru-fest-headlined',at)};
}
