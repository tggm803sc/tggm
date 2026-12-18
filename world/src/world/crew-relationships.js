/** Personal crew ties and host standing never share a score. Story and shop
 * availability still read the existing career systems, not this view. */
import { relationshipFor } from './relationships.js';
import { readFamilyVisits } from './life/family-visits.js';
import { readLife } from './life/life-save.js';
import { readActivities,writeActivities } from './life/city-activities.js';
import { needEffects } from './life/needs.js';
import { GATE9_MISSION_ID, completedMissions, gate9State } from './progression.js';
import { MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID } from './maya-story.js';

const MAX_LOYALTY=10;
const SPECS=Object.freeze([
  Object.freeze({id:'denise-stackhouse',name:'Denise Stackhouse',role:'Family · Mom',action:'family-talk',
    how:'Talk with Denise in the Chester Family House.',
    existing:'The family table still has its normal daily meal; this meter does not charge for it.'}),
  Object.freeze({id:'tariq-vaughn',name:'Tariq Vaughn',role:'Airport · Cargo crew',action:'airport-talk',
    how:'Talk to Tariq at the terminal, take his call, and follow through on the Gate 9 delivery.',
    favor:Object.freeze({threshold:3,label:'Tariq’s Gate 9 note',
      text:'Use the terminal entrance, follow the live cargo signs, and stop the van in the curb return zone. Studio 808 comes after the completed freight run.'})}),
  Object.freeze({id:'maya-osei',name:'Maya Osei',role:'Studio 808 · Producer',action:'studio-talk',
    how:'Talk with Maya at Studio 808 and complete her actual story sessions.',
    planned:'Guest features and beat favors are not available through Crew Loyalty yet.'}),
  Object.freeze({id:'dante',name:'Dante',role:'Act III · Building a Name',
    how:'Dante’s approved 3D story interaction is not authored here yet.',
    planned:'No Dante loyalty or Cypher backup is granted by the separate Relay race.'}),
  Object.freeze({id:'ray-stackhouse',name:'Ray Stackhouse',role:'Family · Dad',action:'family-talk',
    how:'Talk with Ray in the Chester Family House.',
    favor:Object.freeze({threshold:3,label:'Ray’s moving-day reminder',
      text:'Finish the kitchen and packing tasks, then use the kitchen side door to reach the garage. After loading, take the front driveway onto Main Street. Leave with the notebook and keys.'})}),
]);
const contactById=id=>SPECS.find(row=>row.id===id);
const dayValid=day=>Number.isSafeInteger(day)&&day>=0&&day<=100000;
const q=n=>Math.round(Math.max(0,Math.min(MAX_LOYALTY,Number(n)||0)));
const rank=points=>points>=8?'Loyal crew':points>=5?'Close':points>=3?'Reliable':points>0?'Getting acquainted':'No shared moments yet';

function data(save){return readLife(save).crewRelationships||{};}
function crewEntry(save,crewId){
  const raw=data(save)[crewId];
  if(raw&&dayValid(raw.lastDay)&&Number.isSafeInteger(raw.events)&&raw.events>0)
    return {lastDay:raw.lastDay,events:q(raw.events)};
  // Load earlier careers honestly: the old family system remembers the last
  // visit date, not every conversation they had before this feature existed.
  if(crewId==='denise-stackhouse'||crewId==='ray-stackhouse'){
    const oldDay=readFamilyVisits(save).conversations[crewId];
    if(dayValid(oldDay))return {lastDay:oldDay,events:1};
  }
  return {lastDay:null,events:0};
}

export function recordCrewEncounter(save,{crewId,action,day,from=save,at=Date.now()}={}){
  const spec=contactById(crewId);
  if(!save?.profile||!spec?.action||spec.action!==action||!dayValid(day))return save;
  const prior=crewEntry(from,crewId);
  // Latest accepted world day wins. A second callback, camera replay, or a
  // restored old clock cannot award a second point.
  if(prior.lastDay!==null&&day<=prior.lastDay)return save;
  const existing=data(save)[crewId];
  if(dayValid(existing?.lastDay)&&day<=existing.lastDay)return save;
  const life=readLife(save);
  const next={...save,world:{...save.world,life:{...life,
    crewRelationships:{...data(save),[crewId]:{lastDay:day,events:q(prior.events+1)}},
  }},modified:at};
  // Family talks already credit Social in the home visit reducer. Industry
  // encounters only credit once here, alongside their actual accepted visit.
  if(action==='airport-talk'||action==='studio-talk'){
    const stats=needEffects(readActivities(next).stats,{social:3});
    return writeActivities(next,{stats},'crew-talk:'+crewId);
  }
  return next;
}

export function recordCrewFreeRoamTalk(save,{npcId,sceneId,day,at}={}){
  if(npcId==='tariq-vaughn'&&sceneId==='scene-airport')
    return recordCrewEncounter(save,{crewId:npcId,action:'airport-talk',day,at});
  if(npcId==='maya-osei'&&['venue-studio-808','scene-studio'].includes(sceneId))
    return recordCrewEncounter(save,{crewId:npcId,action:'studio-talk',day,at});
  return save;
}

export function crewRelationshipView(save){
  const clears=new Set(completedMissions(save));
  const hasTariqCall=gate9State(save)==='called',hasGate=clears.has(GATE9_MISSION_ID);
  const host=relationshipFor(save,'maya-osei');
  return SPECS.map(({id,name,role,how,favor,existing,planned})=>{
    const row=crewEntry(save,id);
    const events=row.events;
    const shared=id==='tariq-vaughn'?
      Number(hasTariqCall)+2*Number(hasGate):
      id==='maya-osei'?Number(clears.has(MAYA_INTRO_MISSION_ID))+2*Number(clears.has(MAYA_TAKE_MISSION_ID)):0;
    const score=q(events+shared);
    return {id,name,role,how,score,total:MAX_LOYALTY,standing:rank(score),events,
      lastDay:row.lastDay,existing,planned,hostTrust:id==='maya-osei'?host.trust:null,
      favor:favor&&score>=favor.threshold?{label:favor.label,text:favor.text}:null,
      nextFavor:favor&&score<favor.threshold?{label:favor.label,left:favor.threshold-score}:null};
  });
}
