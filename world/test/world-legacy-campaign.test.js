import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyCampaignView } from '../src/world/story/legacy-campaign.js';
import { CHAPTERS, MISSIONS } from '../src/world/data/story.js';
import { CHARACTERS } from '../src/world/data/cast.js';
import { VENUES } from '../src/world/venues.js';
import { day4Mission } from '../src/world/day4-missions.js';
import { FLATS_INVITE_ID } from '../src/world/story/flats-invite-route.js';
import { missionAvailable, missionPrerequisites } from '../src/world/progression.js';

const mission = id => MISSIONS.find(row => row.id === id);
const makeSave = (ids, ...flags) => ({
  progress: { missionsCompleted: [...ids] },
  world: { story: { flags: Object.fromEntries(flags.map(flag => [flag, true])) } },
});
const late = view => view.legacyChapters.slice(3).flatMap(chapter => chapter.missions);
const lookup = (view, id) => late(view).find(row => row.id === id);

test('journal separates eight numbered legacy arcs from the five canonical Act 4 installments', () => {
  const view = legacyCampaignView(null);
  assert.deepEqual(view.legacyChapters.map(row => row.number), [1,2,3,5,6,7,8,9]);
  assert.deepEqual(view.act4Installments.map(row => row.number), ['4.1','4.2','4.3','4.4','4.5']);
  assert.equal(view.legacyChapters.length + view.act4Installments.length, CHAPTERS.length);
  assert.deepEqual(view.legacyChapters.slice(3).map(row => [row.title,row.missions.length]), [
    ['Street Level',2], ['Freight',1], ['The Room',2], ['Name on It',2], ['The Headline',2],
  ]);
  assert(late(view).every(row => row.sceneId && row.state === 'locked'));
  assert.equal(view.nextMissionId, null);
});

test('exactly twenty authored cast arcs and evidenced credits never infer character completion', () => {
  const save = makeSave(['m6-01-airport-freight']);
  const prior = structuredClone(save);
  const {characterArcs} = legacyCampaignView(save);
  assert.equal(characterArcs.length,20);
  assert.equal(new Set(characterArcs.map(row=>row.id)).size,20);
  assert.deepEqual(characterArcs.map(row=>[row.id,row.name,row.arc]), CHARACTERS.map(row=>[row.id,row.name,row.arc]));
  for (const row of characterArcs) {
    assert.equal(Object.hasOwn(row,'complete'), false);
    for (const room of row.authoredRooms) {
      const v=VENUES.find(v=>v.id===room.id);
      assert([v.npc,...(v.extraNpcs||[])].some(actor=>actor?.id===row.id));
    }
  }
  assert(characterArcs.find(row=>row.id==='lena-park').authoredRooms.length>0);
  assert(characterArcs.find(row=>row.id==='tariq-vaughn').missionGiverCredits
    .some(row=>row.id==='m6-01-airport-freight'&&row.state==='complete'));
  assert.deepEqual(save,prior);
});

test('late chapter cards share native predecessors and both saved branch gates', () => {
  const gated=makeSave(['m4-33-pier-twelve']);
  assert.deepEqual(missionPrerequisites(mission('m5-01-block-walk')),['m4-33-pier-twelve']);
  assert.equal(lookup(legacyCampaignView(gated),'m5-01-block-walk').state,'locked');
  gated.world.story.flags['signature-own']=true;
  assert.equal(lookup(legacyCampaignView(gated),'m5-01-block-walk').state,'next');
  assert.equal(lookup(legacyCampaignView(gated,{activeMissionId:'m5-01-block-walk'}),'m5-01-block-walk').state,'active');
  const ids=['m4-33-pier-twelve','m5-01-block-walk','m5-02-night-market','m6-01-airport-freight',
    'm7-01-the-room-answers','m7-02-first-take'];
  for (const [path,open,closed,ending] of [
    ['artist','m8-01-the-set-that-sticks','m8-02-the-credit','m9-01-the-headline'],
    ['producer','m8-02-the-credit','m8-01-the-set-that-sticks','m9-02-the-executive-room'],
  ]) {
    const branch=makeSave(ids,'signature-own','maya-terms-'+path);
    assert.equal(legacyCampaignView(branch).nextMissionId,open);
    assert.equal(lookup(legacyCampaignView(branch),closed).state,'locked');
    assert.equal(lookup(legacyCampaignView(branch),closed).reason,missionAvailable(branch,mission(closed)).reason);
    branch.progress.missionsCompleted.push(open);
    assert.equal(legacyCampaignView(JSON.parse(JSON.stringify(branch))).nextMissionId,ending);
  }
});

test('journal displays the actual Flats radio contact without rewriting legacy mission metadata',()=>{
  assert.equal(mission(FLATS_INVITE_ID).giverId,'juno-reyes');
  assert.equal(day4Mission(FLATS_INVITE_ID).giverId,'nia-bellamy');
  const {characterArcs}=legacyCampaignView(null);
  const credit=id=>characterArcs.find(row=>row.id===id).missionGiverCredits.find(row=>row.id===FLATS_INVITE_ID);
  assert.equal(credit('juno-reyes'),undefined);
  assert.equal(credit('nia-bellamy').giverId,'nia-bellamy');
});
