import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {createCareerSave,loadSave,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {talkToFamily} from '../src/world/life/family-visits.js';
import {readNeeds} from '../src/world/life/needs.js';
import {GATE9_MISSION_ID,missionAvailable,recordGate9Call} from '../src/world/progression.js';
import {MAYA_INTRO_MISSION_ID,MAYA_TAKE_MISSION_ID} from '../src/world/maya-story.js';
import {recordBookingPlayed,relationshipFor} from '../src/world/relationships.js';
import {beginRivalRace,settleRivalRace} from '../src/world/act2-rival-race.js';
import {EXIT78_TRIAL} from '../src/world/exit78-race.js';
import {crewRelationshipView,recordCrewEncounter,recordCrewFreeRoamTalk} from '../src/world/crew-relationships.js';
import {renderCrewRelationships} from '../src/world/game/crew-relationships-panel.js';
import {installDom} from './fixtures/headless-dom.js';

const dom=installDom();after(()=>dom.restore());
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
function career(){
  const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Crew QA'}),
    backgroundId:'graft',careerId:'producer',now:10}).profile;
  return createCareerSave({profile,now:11}).save;
}
const card=(save,id)=>crewRelationshipView(save).find(row=>row.id===id);
function visit(save,id,day){
  const result=talkToFamily(save,id,{day,hour:18,opening:false,at:100+day});
  if(result.already)return save;
  return recordCrewEncounter(result.save,{crewId:id,action:'family-talk',day,from:save,at:100+day});
}

test('genuine home encounters are independent once per contact and per day across Continue',()=>{
  const first=career();
  const denise=visit(first,'denise-stackhouse',1);
  const ray=visit(denise,'ray-stackhouse',1);
  assert.equal(card(ray,'denise-stackhouse').score,1);
  assert.equal(card(ray,'ray-stackhouse').score,1);
  assert.equal(visit(ray,'ray-stackhouse',1),ray);
  assert.equal(recordCrewEncounter(ray,{crewId:'ray-stackhouse',action:'family-talk',day:0}),ray);
  const familiar=visit(visit(ray,'ray-stackhouse',2),'ray-stackhouse',3);
  assert.match(card(familiar,'ray-stackhouse').favor.text,/garage/);
  assert.equal(card(familiar,'denise-stackhouse').score,1);
  const store=storage();
  assert.ok(writeSave(familiar,store).ok);
  assert.equal(card(loadSave(familiar.slot,store).save,'ray-stackhouse').score,3);
  assert.deepEqual(familiar.profile,first.profile);
  assert.deepEqual(familiar.progress,first.progress);
});

test('an old save imports only known facts and missing records stay at zero',()=>{
  const save=career();
  assert.equal(crewRelationshipView(save).length,5);
  assert.ok(crewRelationshipView(save).every(r=>r.score===0&&!r.favor));
  const old=talkToFamily(save,'ray-stackhouse',{day:5,hour:20}).save;
  const next=visit(old,'ray-stackhouse',6);
  assert.equal(card(old,'ray-stackhouse').score,1);
  assert.equal(card(next,'ray-stackhouse').score,2);
  assert.equal(recordCrewFreeRoamTalk(save,{npcId:'maya-osei',sceneId:'scene-apartments',day:2}),save);
  assert.equal(recordCrewFreeRoamTalk(save,{npcId:'unknown',sceneId:'scene-airport',day:2}),save);
});

test('Tariq follows real Gate 9 state while Maya conversation never changes booking trust or gates',()=>{
  const original=career();
  const deferred=recordGate9Call(original,{deferred:true});
  assert.equal(card(deferred,'tariq-vaughn').score,0);
  const accepted=recordGate9Call(original);
  const hadDelivery={...accepted,progress:{...accepted.progress,missionsCompleted:[GATE9_MISSION_ID,GATE9_MISSION_ID]}};
  assert.equal(card(hadDelivery,'tariq-vaughn').score,3);
  assert.match(card(hadDelivery,'tariq-vaughn').favor.text,/Studio 808/);
  const phone=recordCrewFreeRoamTalk(accepted,{npcId:'tariq-vaughn',sceneId:'scene-airport',day:1});
  assert.equal(card(phone,'tariq-vaughn').score,2);
  assert.equal(readNeeds(phone).social,readNeeds(accepted).social+3);
  assert.equal(recordCrewFreeRoamTalk(phone,{npcId:'tariq-vaughn',sceneId:'scene-airport',day:1}),phone);
  let maya=recordBookingPlayed(original,{npcId:'maya-osei',venueId:'studio-808',night:1,at:20});
  const host=relationshipFor(maya,'maya-osei');
  const gateBefore=missionAvailable(maya,MAYA_INTRO_MISSION_ID);
  for(let day=1;day<30;day++)maya=recordCrewFreeRoamTalk(maya,{npcId:'maya-osei',sceneId:'venue-studio-808',day});
  assert.equal(card(maya,'maya-osei').score,10);
  assert.equal(card(maya,'maya-osei').hostTrust,1);
  assert.deepEqual(relationshipFor(maya,'maya-osei'),host);
  assert.deepEqual(missionAvailable(maya,MAYA_INTRO_MISSION_ID),gateBefore);
  assert.match(card(maya,'maya-osei').planned,/not available/);
  // A repeated completion id cannot multiply this permanent story evidence.
  maya={...original,progress:{...original.progress,missionsCompleted:[MAYA_INTRO_MISSION_ID,MAYA_INTRO_MISSION_ID,MAYA_TAKE_MISSION_ID]}};
  assert.equal(card(maya,'maya-osei').score,3);
});

test('the separate Relay race never creates unsupported canon Dante loyalty',()=>{
  const options={storage:storage(),id:'relay-one',at:30};
  const save=career();
  const begun=beginRivalRace(save,{rivalId:'relay',kind:'stem',stakeId:'jordan-midnight',confirmed:true},options);
  assert.ok(begun.ok,begun.reason);
  const race={route:EXIT78_TRIAL.id,rollingStarted:true,phase:'finished',seconds:4,gate:EXIT78_TRIAL.gates.length};
  const result=settleRivalRace(save,begun.ticket,race,40);
  assert.equal(result.outcome,'won');
  assert.equal(card(result.save,'dante').score,0);
  assert.match(card(result.save,'dante').how,/not authored/);
  assert.equal(recordCrewEncounter(result.save,{crewId:'dante',action:null,day:1}),result.save);
});

test('Contacts renders named bounded meters and only real unlocked notes as interactive favors',()=>{
  function h(tag,attrs={},...children){
    const n=dom.createElement(tag);
    for(const [k,v] of Object.entries(attrs))if(k==='text')n.textContent=v;else n.setAttribute(k,String(v));
    for(const child of children)if(child!=null)n.appendChild(typeof child==='string'?document.createTextNode(child):child);
    return n;
  }
  const save=career(),rows=crewRelationshipView(visit(visit(visit(save,'ray-stackhouse',1),'ray-stackhouse',2),'ray-stackhouse',3));
  const p=renderCrewRelationships(rows,h);
  assert.equal(p.querySelectorAll('meter').length,5);
  assert.equal(p.querySelectorAll('meter')[4].getAttribute('aria-label'),'Ray Stackhouse loyalty');
  assert.equal(p.querySelectorAll('meter')[4].getAttribute('value'),'3');
  assert.equal(p.querySelectorAll('summary').length,1);
  assert.match(p.textContent,/not available through Crew Loyalty/);
});
