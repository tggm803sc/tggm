import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptBooking, bookingNight, completeBooking, ensureBookings, readBookings } from '../src/world/bookings.js';
import { applyCareerRewards } from '../src/world/careers.js';
import { createCareerSave, loadSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { payVenueActivity, planVenueActivity } from '../src/world/venue-activity-run.js';
import { readVenueState } from '../src/world/venues.js';

const neon='neon-room';

test('Show-Day Save Check: reserved slot survives Continue and pays once across midnight',()=>{
  const files=new Map();
  const storage={getItem:key=>files.get(key)??null,setItem:(key,value)=>files.set(key,value)};
  const first=createCareerSave({profile:{id:'show-day-qa',name:'Disposable Show-Day QA',careerId:'artist',cash:500,reputation:8,xp:0}}).save;
  const board=ensureBookings(first,{day:3,hour:23}).save;
  const offer=readBookings(board).offers.find(row=>row.venueId===neon);
  assert.ok(offer,'the regular board must offer the Neon Room');
  const accepted=acceptBooking(board,{id:offer.id,day:3,hour:23});
  assert.ok(accepted.ok);
  const reserved=writeSave(accepted.save,storage);
  assert.ok(reserved.ok,reserved.message);

  const continued=loadSave(first.slot,storage).save;
  assert.equal(readBookings(continued).offers.find(row=>row.id===offer.id).status,'accepted');
  for(const key of ['cash','xp','reputation'])assert.equal(continued.profile[key],first.profile[key]);

  const day=4,hour=1,night=bookingNight(day,hour);
  assert.equal(night,3);
  const payout=payVenueActivity(neon,readVenueState(continued,neon),day,hour,night);
  assert.ok(payout?.cash>0);
  const withVenue={...continued,world:{...continued.world,venues:{...continued.world.venues,[neon]:payout.state}}};
  // Use the real venue payout, the existing reward projection, and the normal
  // booking completion. The browser check separately exercises actual controls.
  const paid=applyCareerRewards(withVenue,payout);
  const result=completeBooking(paid,{venueId:neon,action:'set',day,hour,result:payout});
  assert.equal(result?.status,'completed');
  for(const key of ['cash','xp','reputation'])assert.equal(result.save.profile[key],continued.profile[key]+payout[key]);
  const committed=writeSave(result.save,storage);
  assert.ok(committed.ok,committed.message);

  const durable=files.get(SAVE_KEY);
  for(let i=0;i<2;i++){
    const reopened=loadSave(first.slot,storage).save;
    const state=readVenueState(reopened,neon);
    assert.deepEqual(reopened.profile,committed.save.profile);
    assert.equal(state.following,readVenueState(committed.save,neon).following);
    assert.equal(state.lastActivityNight,night);
    assert.equal(planVenueActivity(neon,state,day,night).status,'locked');
    assert.equal(payVenueActivity(neon,state,day,hour,night),null);
    assert.equal(completeBooking(reopened,{id:offer.id,day,hour,result:payout}),null);
    assert.equal(reopened.world.career.history.filter(row=>row.bookingId===offer.id).length,1);
    assert.deepEqual(readBookings(reopened).offers.find(row=>row.id===offer.id).report,result.report);
    assert.equal(files.get(SAVE_KEY),durable);
  }
  // A second tab that continued before the room paid cannot overwrite it.
  const stale=writeSave(continued,storage);
  assert.equal(stale.stale,true);
  assert.equal(files.get(SAVE_KEY),durable);
});
