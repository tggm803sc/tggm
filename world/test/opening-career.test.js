import test from 'node:test';
import assert from 'node:assert/strict';
import { openingCareerGig } from '../src/world/opening-career.js';
import { MOVING_DAY, newLifeState } from '../src/world/entry.js';
import { applyCareerActivity, CAREER_LOOPS } from '../src/world/career-loops.js';
import { storyOffer } from '../src/world/story-journey.js';
const life = (careerId='producer') => ({
  profile:{careerId,cash:1000,xp:0,reputation:0},
  progress:{missionsCompleted:[]},
  world:{ entry:{...newLifeState({at:1}),stage:'first-apartment',movingDay:{done:MOVING_DAY.map(r=>r.id)}},
    life:{apartment:{keys:true,studio:true}},day:2,hour:22,story:{flags:{}} },
});
test('the optional first gig waits for Moving Day, keys and the home recording corner',()=>{
  for (const fixture of [
    {...life(),world:{...life().world,entry:newLifeState({at:1})}},
    {...life(),world:{...life().world,life:{apartment:{keys:false,studio:true}}}},
    {...life(),world:{...life().world,life:{apartment:{keys:true}}}},
  ]) assert.equal(openingCareerGig(fixture),null);
  assert.equal(storyOffer(life())?.id,'m1-01-deadline-gate-9','the canonical story route is still available');
});

test('progression uses the actual first playable activity of all seven selected careers',()=>{
  for (const [careerId,loop] of Object.entries(CAREER_LOOPS)) {
    const save=life(careerId);
    const before=structuredClone(save);
    const authored=loop.activities[0];
    const first=openingCareerGig(save);
    assert.equal(first.id,authored.id);
    assert.equal(first.marker,'venue:'+authored.venueId);
    assert.equal(first.navigation,'opening-gig:'+authored.id);
    assert.ok(first.venueName&&first.brief);
    assert.deepEqual(save,before);
  }
});

test('opening hours, retry and old completion come from the same career ledger',()=>{
  const save=life();
  assert.equal(openingCareerGig(save,{hour:17,day:2}).state,'closed');
  assert.equal(openingCareerGig(save,{hour:22,day:2}).state,'open');
  const fail=applyCareerActivity(save,{venueId:'the-vault',action:'pitch',day:2,success:false});
  assert.equal(openingCareerGig(fail.save,{hour:22,day:2}).state,'retry');
  assert.equal(openingCareerGig(fail.save,{hour:22,day:3}).state,'open');
  const pass=applyCareerActivity(fail.save,{venueId:'the-vault',action:'pitch',day:3});
  const restored=JSON.parse(JSON.stringify(pass.save));
  assert.equal(openingCareerGig(restored).state,'complete');
  assert.equal(openingCareerGig(restored).receipt,pass.gig.success);
  assert.equal(applyCareerActivity(restored,{venueId:'the-vault',action:'pitch',day:4}),null,'no duplicate payout after reload');
});
