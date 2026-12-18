import { SIDE_HUSTLES } from '../side-hustles.js';

/** Bounded, career-local mastery projection. No cash/XP rewards, runtime debug
 * receipts, random credits, or activity inferred from phone placement alone. */
export const MASTERY_SKILLS=Object.freeze({
  lyricism:{label:'Lyricism',practice:'Win completed three-round Cypher Street Plaza battles.',perk:'Up to 30 ms more early-rebuttal timing grace in zero-stake battles'},
  beat:{label:'Beat Production',practice:'Complete booked Studio 808 takes. Each studio day counts once.',perk:'Up to three points of polish on qualifying booked takes'},
  driving:{label:'Driving',practice:'Complete different regional driving contracts, freight routes, or rival wins.',perk:'Up to 5% more service braking during ordinary free driving'},
  streetball:{label:'Streetball',practice:'Earn made shots, assists, steals, and badges in completed games.',perk:'Up to 10% faster stamina recovery in free pickup'},
  charisma:{label:'Charisma',practice:'Finish crew meetups or full family check-ins. Calls alone do not count.',perk:'Up to 5% more social benefit from family conversations'},
  fitness:{label:'Fitness',practice:'Finish active pickup plays. A completed in-game Active Fit 100 m counts where available.',perk:'Up to 4% faster free-roam sprint'},
});
export const LIFETIME_ASPIRATIONS=Object.freeze({
  'independent-voice':{label:'Independent Voice',levels:[['lyricism',1,'Find your voice'],['beat',2,'Build a catalogue'],
    ['lyricism',3,'Own the verse']],badge:'Independent Voice'},
  'neighborhood-anchor':{label:'Neighborhood Anchor',levels:[['charisma',1,'Show up for your people'],['streetball',2,'Know the court'],
    ['charisma',3,'Build lasting ties']],badge:'Neighborhood Anchor'},
  'road-and-court':{label:'Road & Court',levels:[['driving',1,'Finish an earned route'],['fitness',2,'Put in active reps'],
    ['driving',3,'Earn your road reputation']],badge:'Road & Court'},
});

const skills=Object.keys(MASTERY_SKILLS), aspir=Object.keys(LIFETIME_ASPIRATIONS);
const LIMIT=5, max=999_999;
const int=(n,limit=max)=>Number.isSafeInteger(n)&&n>=0?Math.min(n,limit):0;
const tokens=(n,thresholds,prefix)=>thresholds.filter(t=>n>=t).map(t=>prefix+':'+t);
const thresholds=[1,3,7,12,20];
const rimThresholds=[1,4,10,20,35];
const lifeSource=save=>save?.world?.life||{};
const dayOkay=(day)=>Number.isSafeInteger(day)&&day>=0&&day<=100000;
const contactIds=new Set(['denise-stackhouse','ray-stackhouse','tariq-vaughn','maya-osei','dante-story']);
const meetupKinds=new Set(['diner','pickup','studio']);
const sourceKeys={
  lyricism:/^cypher:wins:(?:1|3|7|12|20)$/,
  beat:/^studio:take-count:(?:1|3|7|12|20)$/,
  driving:/^road:distinct:(?:1|2|3|4|5)$/,
  streetball:/^court:impact:(?:1|4|10|20|35)$/,
  charisma:/^(?:family:full:(?:1|3|7)|visit:(?:denise-stackhouse|ray-stackhouse|tariq-vaughn|maya-osei|dante-story):(?:diner|pickup|studio))$/,
  fitness:/^(?:court:active:(?:1|4|10|20|35)|city:walk:meridian-100m-v1)$/,
};

function sources(save){
  const world=save?.world||{},life=lifeSource(save);
  const cypher=life.plazaCypher;
  const cypherWins=Math.min(int(cypher?.wins),int(cypher?.plays),int(cypher?.lastSerial));
  const takes=new Set((Array.isArray(world.music?.tracks)?world.music.tracks:[]).flatMap(row=>{
    const day=row?.recordedDay;
    return dayOkay(day)&&row.sessionId==='studio-808:d'+day&&Number.isFinite(row.recordedAt)&&row.recordedAt>0&&
      ['northside','desk'].includes(row.coverage)&&typeof row.beatId==='string'&&row.beatId&&
      Number.isFinite(row.percent)&&row.percent>=0&&row.percent<=100?[row.sessionId]:[];
  }));
  const road=new Set();
  const completed=save?.progress?.missionsCompleted;
  if(Array.isArray(completed))for(const id of ['m1-01-deadline-gate-9','m6-01-airport-freight']){
    if(completed.includes(id))road.add(id);
  }
  const hustle=world.sideHustles;
  const settled=Math.min(int(hustle?.settled),int(hustle?.sequence));
  for(const {id} of SIDE_HUSTLES){
    if(settled&&int(hustle?.completed?.[id]))road.add('dispatch:'+id);
  }
  const races=Array.isArray(world.midnightRivals?.results)?world.midnightRivals.results:[];
  for(const row of races)if(row?.outcome==='won'&&typeof row.id==='string'&&row.id&&typeof row.rivalId==='string'&&row.rivalId)
    road.add('rival:'+row.rivalId);
  const ball=world.streetball;
  const genuinelyWon=Math.min(int(ball?.wins),int(ball?.games));
  const activeCount=int(ball?.stats?.makes)+int(ball?.stats?.assists)+int(ball?.stats?.steals);
  const badgeCount=['corner-specialist','ankle-breaker','floor-general'].filter(id=>ball?.badges?.includes?.(id)).length;
  const onCourt=int(ball?.games)>0;
  const family=life.family?.checkIn;
  const charisma=dayOkay(family?.day)?tokens(int(family?.count),[1,3,7],'family:full'):[];
  const meetup=world.lastCrewHangout;
  const visitId=typeof meetup?.id==='string'?meetup.id.split('/'):[];
  if(contactIds.has(meetup?.contactId)&&meetupKinds.has(meetup.kind)&&visitId.length===3&&
      visitId[0]===meetup.contactId&&visitId[1]===meetup.kind&&/^\d+$/.test(visitId[2]))
    charisma.push('visit:'+meetup.contactId+':'+meetup.kind);
  const city=world.activeFit?.city;
  return {
    lyricism:tokens(cypherWins,thresholds,'cypher:wins'),
    beat:tokens(takes.size,thresholds,'studio:take-count'),
    driving:tokens(road.size,[1,2,3,4,5],'road:distinct'),
    streetball:onCourt?tokens(activeCount+genuinelyWon+badgeCount,rimThresholds,'court:impact'):[],
    charisma,
    fitness:[...(onCourt?tokens(activeCount,rimThresholds,'court:active'):[]),
      ...(city?.id==='meridian-100m-v1'&&city.stage==='done'&&city.meters===100?['city:walk:meridian-100m-v1']:[])],
  };
}

function evidence(record,key){
  return Array.isArray(record?.[key])?[...new Set(record[key].filter(v=>typeof v==='string'&&sourceKeys[key].test(v)))].slice(0,LIMIT):[];
}

function masteryRecord(save){
  const previous=lifeSource(save).mastery;
  const present=sources(save);
  const proof=Object.fromEntries(skills.map(key=>[key,[...new Set([...evidence(previous?.proof,key),...present[key]])].slice(0,LIMIT)]));
  const picked=aspir.includes(previous?.picked)?previous.picked:null;
  const milestones={};
  for(const id of aspir){
    const set=LIFETIME_ASPIRATIONS[id];
    const prior=new Set(Array.isArray(previous?.milestones?.[id])?previous.milestones[id]:[]);
    const earned=[];
    for(const [i,[skill,level]] of set.levels.entries()){
      const key=id+':'+(i+1);
      if(prior.has(key)||(id===picked&&proof[skill].length>=level))earned.push(key);
      else break;
    }
    if(earned.length)milestones[id]=earned;
  }
  return {version:1,picked,proof,milestones};
}

function withMastery(save,record){
  const previous=lifeSource(save);
  if(!save?.profile||(!previous.mastery&&!record.picked&&!Object.values(record.proof).some(keys=>keys.length)))return save;
  if(JSON.stringify(previous.mastery)===JSON.stringify(record))return save;
  return {...save,world:{...save.world,life:{...previous,mastery:record}}};
}

export function refreshMastery(save){
  return save?withMastery(save,masteryRecord(save)):save;
}

export function chooseLifetimeAspiration(save,id){
  if(!save?.profile||!aspir.includes(id))return {ok:false,save};
  const old=masteryRecord(save);
  const selected=withMastery(save,{...old,picked:id});
  return {ok:true,save:refreshMastery(selected)};
}

/** Read persisted mastery only at hot paths, never recomputing receipts per frame. */
export function masteryPerk(save,key){
  if(!Object.hasOwn(sourceKeys,key))return 0;
  return evidence(lifeSource(save).mastery?.proof,key).length;
}

export function masteryBrakeForce(save,base,{driving,free,handbrake,hasJob,brake,throttle,speed}={}){
  if(!driving||!free||handbrake||hasJob||!(brake>0||(throttle<0&&speed>.5)))return base;
  return base*(1+.01*masteryPerk(save,'driving'));
}

export function masteryPlan(save){
  const data=masteryRecord(save);
  return {
    skills:skills.map(id=>({id,...MASTERY_SKILLS[id],level:data.proof[id].length,max:LIMIT})),
    aspirations:aspir.map(id=>{
      const {label,levels,badge}=LIFETIME_ASPIRATIONS[id],earned=data.milestones[id]||[];
      return {id,label,badge,selected:data.picked===id,earned:earned.length,total:levels.length,
        steps:levels.map(([skill,level,line],i)=>({label:line,requirement:MASTERY_SKILLS[skill].label+' '+level,
          earned:earned.includes(id+':'+(i+1))}))};
    }),
  };
}
