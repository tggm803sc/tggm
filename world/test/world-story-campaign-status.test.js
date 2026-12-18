import test from 'node:test';
import assert from 'node:assert/strict';
import { campaignActStatus } from '../src/world/story-campaign-status.js';
import { missionById } from '../src/world/data/story.js';
import { FREIGHT_MISSION_ID } from '../src/world/cargo-freight.js';
import { missionAvailable, startMission } from '../src/world/progression.js';
import { storyOffer, nextStoryMission, recordStoryStart } from '../src/world/story-journey.js';
import { launchMissionId } from '../src/world/launch.js';
import { missionRows } from '../src/world/phone.js';
import { mayaPhoneStage } from '../src/world/maya-phone.js';
import { publishConsoleMaster } from '../src/world/releases.js';

const GATE9 = 'm1-01-deadline-gate-9';
const LEGACY_ROOM = 'm1-02-the-room';
const MAYA_INTRO = 'm7-01-the-room-answers';
const MAYA_TAKE = 'm7-02-first-take';
const RISE_OPEN = 'm4-04-meridian-festival';
const RISE_PRODUCER = 'm4-22-producer-room';
const RISE_CLOSER = 'm4-28-last-twenty';
const RISE_PIER = 'm4-33-pier-twelve';

function career(done=[], flags={}) {
  return { profile:{id:'local',name:'Local',careerId:'producer',cash:150,reputation:12,xp:400},
    progress:{missionsCompleted:[...done]},
    world:{entry:{mode:'campaign'},story:{flags:{...flags}}} };
}

test('the old Gate 9 clear, a legacy journal, or an old replay never substitutes for the modern freight receipt',()=>{
  const save=career([GATE9, LEGACY_ROOM, MAYA_TAKE], {'maya-terms-producer':true,'gate9-called':true});
  save.journal={completed:['airport-cargo:van-collected','airport-cargo:cargo-loaded','airport-cargo:cargo-delivered','airport-cargo:van-returned','maya:story-unlocked']};
  const before=structuredClone(save);
  for(const id of [LEGACY_ROOM,MAYA_INTRO,MAYA_TAKE]){
    assert.equal(missionAvailable(save,missionById(id)).blockedBy,FREIGHT_MISSION_ID);
    assert.equal(startMission(save,id).ok,false);
    assert.equal(recordStoryStart(save,id),save);
    assert.equal(missionRows(save).catalogue.find(x=>x.id===id).state,'locked');
  }
  assert.equal(mayaPhoneStage(save),'closed');
  assert.equal(launchMissionId(save),FREIGHT_MISSION_ID);
  assert.equal(storyOffer(save)?.id,FREIGHT_MISSION_ID);
  assert.deepEqual(save,before);
});

test('the real early freight completion opens Maya without making later chapters leapfrog unplayed missions',()=>{
  const save=career([GATE9,FREIGHT_MISSION_ID]);
  assert.equal(missionAvailable(save,missionById(LEGACY_ROOM)).available,true);
  assert.equal(missionAvailable(save,missionById(MAYA_INTRO)).available,true);
  assert.equal(missionAvailable(save,missionById(MAYA_TAKE)).available,false);
  assert.equal(mayaPhoneStage(save),'freight');
  assert.equal(nextStoryMission(save)?.id,LEGACY_ROOM);
  assert.equal(launchMissionId(save),LEGACY_ROOM);
  const later=career([GATE9,FREIGHT_MISSION_ID,MAYA_INTRO,MAYA_TAKE],{'maya-terms-producer':true});
  assert.equal(nextStoryMission(later)?.id,LEGACY_ROOM);
  assert.equal(launchMissionId(later),LEGACY_ROOM);
});

test('The Room preview and a real release remain distinct from unauthored Dante and Act V',()=>{
  const save=career([GATE9,FREIGHT_MISSION_ID,MAYA_INTRO,MAYA_TAKE],{'maya-terms-producer':true});
  const out=publishConsoleMaster(save,{title:'A finished take',signature:'qa',at:100});
  assert.equal(out.ok,true);
  const [building,,legacy]=campaignActStatus(out.save);
  assert.equal(building.rows.find(r=>r.label==='Maya and Studio 808').value,'Maya meeting saved');
  assert.equal(building.rows.find(r=>r.label==='Studio take').value,'First Take saved');
  assert.match(building.rows.find(r=>r.label==='Dante and the approved story sequence').value,/Not yet authored/);
  assert.match(building.rows.find(r=>r.label==='Portfolio').value,/1 released.*not a Dante/);
  assert.equal(legacy.state,'Planned');
  assert.match(legacy.rows[0].value,/Free roam/);
});

test('existing Rise choices require actual masters, festival, and career receipts; no ceremonial Act V completion',()=>{
  const stale=career([RISE_CLOSER,RISE_PIER],{'signature-own':true,'festival-open':true});
  const staleRise=campaignActStatus(stale)[1];
  assert.notEqual(staleRise.rows[0].value,'Kept the masters');
  assert.notEqual(staleRise.rows[1].value,'Opened through its mission');
  assert.equal(staleRise.rows.some(r=>r.label==='Pier Twelve'),false);
  const save=career(['m3-04-signature',RISE_OPEN,RISE_PRODUCER,RISE_CLOSER,RISE_PIER],{'signature-own':true,'festival-open':true});
  const before=structuredClone(save);
  const acts=campaignActStatus(save);
  assert.equal(acts[1].state,'Existing Act IV route finished');
  assert.equal(acts[1].rows[0].value,'Kept the masters');
  assert.equal(acts[1].rows[1].value,'Opened through its mission');
  assert.equal(acts[1].rows[2].value,'1 room complete');
  assert.equal(acts[1].rows[3].value,'Festival closing choice saved');
  assert.match(acts[1].rows.find(r=>r.label==='Pier Twelve').value,/not an Act V ending/);
  assert.equal(acts[2].state,'Planned');
  assert.deepEqual(save,before);
});
