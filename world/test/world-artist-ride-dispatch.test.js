import assert from 'node:assert/strict';
import test from 'node:test';
import { artistRideDispatch } from '../src/world/artist-ride-dispatch.js';
import { bookingBoard } from '../src/world/bookings.js';
import { bookStudioRoom } from '../src/world/studio-booking.js';
import { stopById } from '../src/world/transport-data.js';
import { passengerRequest } from '../src/world/transport-ai.js';

function career() {
  return {
    profile: { id: 'qa', careerId: 'music-producer', cash: 1000, reputation: 0 },
    progress: { missionsCompleted: [] }, world: { day: 7, hour: 22 }, releases: [],
  };
}

const dispatch = (save, { day = 7, hour = 22, sceneId = 'scene-district', here = stopById('neon-room'), cash = save.profile.cash } = {}) =>
  artistRideDispatch({ bookings: bookingBoard(save, { day, hour }), sceneId, here, day, hour, cash });

test('Artist Dispatch reads the paid room without booking or changing the original save', () => {
  const start = career();
  assert.equal(dispatch(start), null);
  const booked = bookStudioRoom(start, { optionId: 'studio-two-hours', day: 7, hour: 22, at: 200 });
  assert.equal(booked.ok, true);
  const resumed = JSON.parse(JSON.stringify(booked.save));
  const before = JSON.stringify(resumed);
  const model = dispatch(resumed);
  const quote = passengerRequest({ fromId: 'neon-room', toId: 'studio-808', hour: 22, day: 7 });
  assert.equal(model.venue, 'Studio 808');
  assert.equal(model.from, 'The Neon Room');
  assert.equal(model.doorsOpen, true);
  assert.deepEqual(model.route, { marker: 'venue:studio-808', label: 'Route to Studio 808' });
  assert.deepEqual(model.estimate, { fare: quote.fare, pickupMinutes: quote.eta, tripMinutes: quote.minutes, affordable: true });
  assert.equal(dispatch(resumed, { cash: 0 }).estimate.affordable, false);
  assert.equal(dispatch(resumed, { here: stopById('studio-808') }).sameStop, true);
  assert.equal(dispatch(resumed, { here: stopById('studio-808') }).estimate, null);
  const regional = dispatch(resumed, { sceneId: 'scene-apartments' });
  assert.equal(regional.from, null);
  assert.equal(regional.estimate, null);
  assert.equal(regional.route.marker, 'journey:meridian');
  assert.equal(dispatch(resumed, { sceneId: 'scene-venue-studio-808' }).route, null);
  assert.equal(dispatch(resumed, { hour: 17 }).doorsOpen, false);
  assert.equal(dispatch(resumed, { day: 8, hour: 2 }).venue, 'Studio 808');
  assert.equal(dispatch(resumed, { day: 8, hour: 18 }), null);
  assert.equal(JSON.stringify(resumed), before);
});

test('only the accepted performance gets priority and expired or played bookings do not offer routes', () => {
  const start = career();
  const booked = bookStudioRoom(start, { optionId: 'studio-two-hours', day: 7, hour: 22, at: 200 }).save;
  const show = { id: 'the-crown-7-0', venueId: 'the-crown', title: 'Main room', day: 7, status: 'accepted' };
  const withShow = { ...booked, world: { ...booked.world, bookings: { day: 7, offers: [show] } } };
  assert.equal(dispatch(withShow).route.marker, 'venue:the-crown');
  assert.equal(dispatch(withShow, { day: 8, hour: 2 }).route.marker, 'venue:the-crown');
  assert.equal(dispatch(withShow, { day: 8, hour: 18 }), null);
  const fake = { ...show, status: 'received' };
  assert.equal(dispatch({ ...start, world: { ...start.world, bookings: { day: 7, offers: [fake] } } }), null);
  const played = structuredClone(booked);
  played.world.venues['studio-808'].booking.status = 'played';
  assert.equal(dispatch(played), null);
});
