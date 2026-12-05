import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ENGINEERING_NAMESPACES,
  ENGINEERING_EVENT_TYPE_PREFIXES,
  ENGINEERING_PROJECT_FORMAT,
  isNamespace,
} from '../src/engineering/contracts.js';
import { createEngineeringEvent } from '../src/engineering/event.js';
import { EngineeringMemoryStorage } from '../src/engineering/storage.js';
import { PermissionError } from '../src/engineering/permissions.js';
import {
  VENUEOS_EVENT_TYPES,
  VENUEOS_STORAGE_KEY,
  assertTimeZone,
  createEventRecord,
  createSpaceRecord,
  venueProjectId,
  validateBooking,
} from '../src/venueos/contracts.js';
import { VenueOSStore } from '../src/venueos/store.js';
import { VenueOSWorkspace } from '../src/venueos/service.js';

const T0 = '2026-12-01T18:00:00.000Z';
const T1 = '2026-12-02T19:00:00.000Z';
const T2 = '2026-12-02T22:00:00.000Z';
const T3 = '2026-12-03T19:00:00.000Z';
const T4 = '2026-12-03T22:00:00.000Z';

function clockAt(start = T0) {
  let value = Date.parse(start);
  return {
    now: () => value,
    advance(ms) {
      value += ms;
      return value;
    },
    set(iso) {
      value = Date.parse(iso);
      return value;
    },
  };
}

function venueInput(overrides = {}) {
  return {
    id: 'venue-harbour',
    name: 'Harbour Hall',
    timezone: 'Europe/London',
    address: '12 Dock Street',
    ...overrides,
  };
}

function spaceInput(overrides = {}) {
  return {
    id: 'space-main',
    venueId: 'venue-harbour',
    name: 'Main Stage',
    kind: 'stage',
    capacity: 120,
    ...overrides,
  };
}

function eventInput(overrides = {}) {
  return {
    id: 'event-launch',
    venueId: 'venue-harbour',
    spaceId: 'space-main',
    title: 'Winter Launch',
    startsAt: T1,
    endsAt: T2,
    ...overrides,
  };
}

function seededStore(clock = clockAt()) {
  const storage = new EngineeringMemoryStorage();
  const store = new VenueOSStore({ storage, now: clock.now });
  store.createVenue(venueInput());
  store.addSpace(spaceInput());
  store.scheduleEvent(eventInput());
  return { storage, store, clock };
}

test('contracts reject invalid venue, space, event and booking records', () => {
  assert.throws(() => assertTimeZone('Mars/Olympus'), /recognized IANA time zone/);
  assert.equal(assertTimeZone('Europe/London'), 'Europe/London');
  assert.throws(() => createSpaceRecord(spaceInput({ capacity: 0 })), /capacity must be a whole number/);
  assert.throws(
    () => createEventRecord(eventInput({ endsAt: T1 })),
    /must be after event\.startsAt/,
  );
  assert.equal(validateBooking({ format: 'tgg-venueos-booking', version: 1, id: 'b', eventId: 'e', holderRef: 'r', seats: 0, status: 'held' }).ok, false);
  assert.throws(() => createEventRecord(eventInput({ startsAt: 'not-a-date' })), /valid ISO date/);
});

test('a venue, space and event persist together and reload from the same document', () => {
  const { storage, store } = seededStore();
  assert.equal(store.listVenues().length, 1);
  assert.equal(store.listSpaces('venue-harbour').length, 1);
  assert.equal(store.listEvents().length, 1);
  assert.equal(store.state.revision, 3);

  const reloaded = new VenueOSStore({ storage });
  assert.equal(reloaded.loadError, null);
  assert.equal(reloaded.getVenue('venue-harbour').name, 'Harbour Hall');
  assert.equal(reloaded.getSpace('space-main').capacity, 120);
  assert.equal(reloaded.getEvent('event-launch').startsAt, T1);
  assert.equal(reloaded.getEvent('event-launch').capacity, 120, 'event capacity defaults to the space capacity');
});

test('overlapping events are rejected in one space, allowed in another and freed by cancellation', () => {
  const { store } = seededStore();
  assert.throws(
    () => store.scheduleEvent(eventInput({ id: 'event-clash', startsAt: '2026-12-02T21:00:00.000Z', endsAt: T3 })),
    (error) => error.code === 'event_overlap',
  );

  store.addSpace(spaceInput({ id: 'space-yard', name: 'Yard', kind: 'outdoor', capacity: 60 }));
  const second = store.scheduleEvent(eventInput({ id: 'event-yard', spaceId: 'space-yard' }));
  assert.equal(second.duplicate, false);

  store.cancelEvent('event-launch', { reason: 'artist unavailable' });
  const replacement = store.scheduleEvent(eventInput({ id: 'event-replacement', startsAt: T1, endsAt: T2 }));
  assert.equal(replacement.event.id, 'event-replacement');
});

test('holds respect capacity, expire and stop counting against availability', () => {
  const clock = clockAt();
  const { store } = seededStore(clock);
  store.publishEvent('event-launch');

  const first = store.placeHold({ id: 'hold-a', eventId: 'event-launch', seats: 3, holderRef: 'guest-1' });
  assert.equal(first.duplicate, false);
  assert.equal(store.availableSeats('event-launch'), 117);

  assert.throws(
    () => store.placeHold({ id: 'hold-b', eventId: 'event-launch', seats: 118, holderRef: 'guest-2' }),
    (error) => error.code === 'event_capacity_exceeded',
  );

  clock.advance(16 * 60 * 1000);
  assert.equal(store.availableSeats('event-launch'), 120, 'an expired hold releases its seats');
  assert.equal(store.expireHolds(), 1);
  assert.equal(store.getBooking('hold-a').status, 'expired');
  assert.equal(store.expireHolds(), 0);
});

test('an expired hold cannot be confirmed and is marked expired instead', () => {
  const clock = clockAt();
  const { store } = seededStore(clock);
  store.publishEvent('event-launch');
  store.placeHold({ id: 'hold-expiring', eventId: 'event-launch', seats: 2, holderRef: 'guest-1' });

  clock.advance(16 * 60 * 1000);
  const result = store.confirmBooking('hold-expiring');
  assert.equal(result.ok, false);
  assert.equal(result.code, 'hold_expired');
  assert.equal(result.booking.status, 'expired');
  assert.equal(store.availableSeats('event-launch'), 120);
  assert.throws(
    () => store.cancelBooking('hold-expiring'),
    (error) => error.code === 'invalid_booking_transition',
  );
});

test('cancelling an event cascades to active bookings without deleting their history', () => {
  const { store } = seededStore();
  store.publishEvent('event-launch');
  store.placeHold({ id: 'hold-confirmed', eventId: 'event-launch', seats: 2, holderRef: 'guest-1' });
  store.placeHold({ id: 'hold-open', eventId: 'event-launch', seats: 1, holderRef: 'guest-2' });
  store.confirmBooking('hold-confirmed');

  const cancelled = store.cancelEvent('event-launch', { reason: 'venue maintenance' });
  assert.equal(cancelled.cancelledBookings, 2);
  assert.equal(cancelled.event.status, 'cancelled');
  assert.equal(cancelled.event.cancelReason, 'venue maintenance');
  assert.equal(store.getBooking('hold-confirmed').status, 'cancelled');
  assert.equal(store.getBooking('hold-confirmed').cancelReason, 'event_cancelled');
  assert.equal(store.getBooking('hold-open').status, 'cancelled');
  assert.equal(store.listBookings({ eventId: 'event-launch' }).length, 2);
});

test('illegal transitions are rejected without changing stored state', () => {
  const { store } = seededStore();
  const before = JSON.stringify(store.listEvents());
  assert.throws(
    () => store.publishEvent('event-missing'),
    (error) => error.code === 'event_not_found',
  );
  store.cancelEvent('event-launch');
  const cancellation = JSON.stringify(store.listEvents());
  assert.throws(
    () => store.publishEvent('event-launch'),
    (error) => error.code === 'invalid_event_transition',
  );
  assert.equal(JSON.stringify(store.listEvents()), cancellation);
  assert.notEqual(cancellation, before);
});

test('the workspace emits Engineering events, maps projects and keeps a verifiable audit chain', async () => {
  const clock = clockAt();
  const storage = new EngineeringMemoryStorage();
  const workspace = new VenueOSWorkspace({ storage, now: clock.now });

  const created = await workspace.createVenue(venueInput());
  assert.equal(created.projectId, venueProjectId('venue-harbour'));
  await workspace.addSpace(spaceInput());
  await workspace.scheduleEvent(eventInput());
  await workspace.publishEvent('event-launch');
  await workspace.placeHold({ id: 'hold-1', eventId: 'event-launch', seats: 4, holderRef: 'guest-1' });
  await workspace.confirmBooking('hold-1');

  const project = workspace.registry.get(venueProjectId('venue-harbour'));
  assert.equal(project.format, ENGINEERING_PROJECT_FORMAT);
  assert.equal(project.productNamespace, 'engineering.venueos');
  assert.equal(project.native.sourceSystem, 'tgg-venueos');
  assert.equal(project.native.sourceProjectId, 'venue-harbour');
  assert.equal(project.metadata.spaceCount, 1);
  assert.equal(project.metadata.eventCount, 1);

  const types = workspace.eventLog.query({ typePrefix: 'venueos.' }).map((event) => event.type).sort();
  assert.deepEqual(types, [
    VENUEOS_EVENT_TYPES.venueCreated,
    VENUEOS_EVENT_TYPES.spaceCreated,
    VENUEOS_EVENT_TYPES.eventScheduled,
    VENUEOS_EVENT_TYPES.eventPublished,
    VENUEOS_EVENT_TYPES.bookingHeld,
    VENUEOS_EVENT_TYPES.bookingConfirmed,
  ].sort());
  assert.ok(workspace.eventLog.query({}).every((event) => event.source.product === 'engineering.venueos'));
  assert.ok(workspace.eventLog.query({}).every((event) => event.projectId === venueProjectId('venue-harbour')));

  const verification = await workspace.verifyAudit();
  assert.equal(verification.ok, true);
  assert.equal(verification.records, 6, 'one audit record per accepted action, not a separate permission allow');
  assert.ok(workspace.audit.list().every((record) => record.action.startsWith('venueos.')));
  assert.deepEqual(workspace.audit.list()[0].details.policy, {
    role: 'admin',
    action: 'venueos.manage',
    reason: 'allowed',
  });

  const snapshot = workspace.snapshot({ venueId: 'venue-harbour' });
  assert.equal(snapshot.venues.length, 1);
  assert.equal(snapshot.events[0].availableSeats, 116);
  assert.equal(snapshot.bookings[0].status, 'confirmed');
  assert.equal(snapshot.storageError, null);
  assert.equal(snapshot.auditError, null);

  assert.equal(snapshot.projects.length, 1);
  assert.equal(snapshot.projects[0].productNamespace, 'engineering.venueos');
});

test('repeated identical requests are idempotent and do not duplicate events', async () => {
  const workspace = new VenueOSWorkspace({ storage: new EngineeringMemoryStorage() });
  const first = await workspace.createVenue(venueInput());
  const second = await workspace.createVenue(venueInput());
  assert.equal(first.duplicate, false);
  assert.equal(second.duplicate, true);
  assert.equal(workspace.eventLog.query({ typePrefix: 'venueos.' }).length, 1);
  assert.equal((await workspace.verifyAudit()).records, 1, 'only the accepted write is audited; the idle duplicate is not');

  await assert.rejects(
    () => workspace.createVenue(venueInput({ name: 'Renamed Hall' })),
    (error) => error.code === 'venue_exists',
  );
  assert.equal(workspace.store.getVenue('venue-harbour').name, 'Harbour Hall');
});

test('a viewer cannot manage venues and the denial is durably audited', async () => {
  const storage = new EngineeringMemoryStorage();
  const workspace = new VenueOSWorkspace({ storage, role: 'viewer' });
  await assert.rejects(
    () => workspace.createVenue(venueInput()),
    (error) => error instanceof PermissionError && error.code === 'denied',
  );
  assert.equal(workspace.store.listVenues().length, 0);
  assert.equal(workspace.eventLog.query({ typePrefix: 'venueos.' }).length, 0);
  const records = workspace.audit.list();
  assert.equal(records.length, 1);
  assert.equal(records[0].action, 'permission.denied');
  assert.equal(records[0].details.requestedAction, 'venueos.manage');
  assert.equal((await workspace.verifyAudit()).ok, true);
});

test('a failed storage write rolls the in-memory workspace back', () => {
  const storage = new EngineeringMemoryStorage();
  const store = new VenueOSStore({ storage });
  const setItem = storage.setItem.bind(storage);
  storage.setItem = () => {
    throw new Error('simulated quota failure');
  };

  assert.throws(
    () => store.createVenue(venueInput()),
    (error) => error.code === 'venueos_storage_failed',
  );
  assert.equal(store.listVenues().length, 0);
  assert.equal(store.state.revision, 0);
  assert.equal(storage.getItem(VENUEOS_STORAGE_KEY), null);

  storage.setItem = setItem;
  assert.equal(store.createVenue(venueInput()).duplicate, false);
  assert.equal(store.listVenues().length, 1);
});

test('a corrupt workspace fails visibly and is never overwritten', async () => {
  const storage = new EngineeringMemoryStorage({ [VENUEOS_STORAGE_KEY]: '{not-json' });
  const store = new VenueOSStore({ storage });
  assert.equal(store.loadError.code, 'invalid_venueos_workspace');
  assert.equal(store.snapshot().loadError.code, 'invalid_venueos_workspace');
  assert.throws(
    () => store.createVenue(venueInput()),
    (error) => error.code === 'invalid_venueos_workspace',
  );
  assert.equal(storage.getItem(VENUEOS_STORAGE_KEY), '{not-json');

  const workspace = new VenueOSWorkspace({ storage });
  assert.equal(workspace.snapshot().storageError.code, 'invalid_venueos_workspace');
  await assert.rejects(
    () => workspace.createVenue(venueInput()),
    (error) => error.code === 'invalid_venueos_workspace',
  );
  assert.equal(storage.getItem(VENUEOS_STORAGE_KEY), '{not-json');
});

test('an audit write failure surfaces and reconciliation appends one record per event', async () => {
  const storage = new EngineeringMemoryStorage();
  const workspace = new VenueOSWorkspace({ storage });
  const append = workspace.audit.append.bind(workspace.audit);
  workspace.audit.append = async (record) => {
    if (String(record?.action).startsWith('venueos.')) {
      throw new Error('simulated audit storage failure');
    }
    return append(record);
  };

  await workspace.createVenue(venueInput());
  assert.match(workspace.auditError, /simulated audit storage failure/);
  assert.equal(workspace.eventLog.query({ typePrefix: 'venueos.' }).length, 1);
  assert.equal(workspace.audit.list().length, 0, 'the allow is not written as a separate record');

  workspace.audit.append = append;
  const reconciled = await workspace.reconcileAudit();
  assert.equal(reconciled.appended, 1);
  assert.equal(reconciled.pending, 0);
  assert.equal(workspace.auditError, null);
  assert.equal(workspace.snapshot().auditError, null);

  const again = await workspace.reconcileAudit();
  assert.equal(again.appended, 0);
  assert.equal((await workspace.verifyAudit()).ok, true);
  assert.equal(workspace.audit.list().length, 1);
  const domain = workspace.audit.list().find((record) => record.action === VENUEOS_EVENT_TYPES.venueCreated);
  assert.equal(domain.details.reconciled, true);
  assert.equal(domain.projectId, venueProjectId('venue-harbour'));
});

test('an authorized action that fails before its domain record writes one failure record', async () => {
  const clock = clockAt();
  const workspace = new VenueOSWorkspace({ storage: new EngineeringMemoryStorage(), now: clock.now });
  await workspace.createVenue(venueInput());
  await workspace.addSpace(spaceInput());
  await workspace.scheduleEvent(eventInput());
  await workspace.publishEvent('event-launch');
  const eventsBefore = workspace.eventLog.query({ typePrefix: 'venueos.' }).length;
  const auditBefore = workspace.audit.list().length;
  assert.equal(auditBefore, 4);

  await assert.rejects(
    () => workspace.placeHold({ id: 'hold-too-many', eventId: 'event-launch', seats: 500, holderRef: 'guest-1' }),
    (error) => error.code === 'event_capacity_exceeded',
  );

  const records = workspace.audit.list();
  assert.equal(records.length, auditBefore + 1, 'the failed attempt is audited once');
  const failure = records.at(-1);
  assert.equal(failure.action, 'venueos.book');
  assert.equal(failure.outcome, 'failure');
  assert.equal(failure.eventId, null);
  assert.equal(failure.details.code, 'event_capacity_exceeded');
  assert.deepEqual(failure.details.policy, { role: 'admin', action: 'venueos.book', reason: 'allowed' });
  assert.equal(workspace.eventLog.query({ typePrefix: 'venueos.' }).length, eventsBefore, 'no domain event for a failed attempt');
  assert.equal(workspace.store.getBooking('hold-too-many'), null);
  assert.equal((await workspace.verifyAudit()).ok, true);
});

test('an authorized write that fails in storage records one failure and persists nothing', async () => {
  const storage = new EngineeringMemoryStorage();
  const workspace = new VenueOSWorkspace({ storage, now: clockAt().now });
  const setItem = storage.setItem.bind(storage);
  storage.setItem = (key, value) => {
    if (key === VENUEOS_STORAGE_KEY) throw new Error('simulated disk full');
    return setItem(key, value);
  };

  await assert.rejects(
    () => workspace.createVenue(venueInput()),
    (error) => error.code === 'venueos_storage_failed',
  );
  assert.equal(workspace.store.listVenues().length, 0);
  assert.equal(workspace.eventLog.query({ typePrefix: 'venueos.' }).length, 0);

  const records = workspace.audit.list();
  assert.equal(records.length, 1);
  assert.equal(records[0].action, 'venueos.manage');
  assert.equal(records[0].outcome, 'failure');
  assert.equal(records[0].eventId, null);
  assert.equal(records[0].details.code, 'venueos_storage_failed');
  assert.equal(records[0].details.policy.reason, 'allowed');
  assert.equal((await workspace.verifyAudit()).ok, true);

  storage.setItem = setItem;
  assert.equal((await workspace.createVenue(venueInput())).duplicate, false);
  assert.equal(workspace.audit.list().length, 2);
});

test('VenueOS registers as an additive Engineering namespace and permission surface', () => {
  assert.equal(isNamespace('engineering.venueos'), true);
  assert.equal(ENGINEERING_NAMESPACES.includes('engineering.pulse'), true);
  assert.equal(ENGINEERING_EVENT_TYPE_PREFIXES.includes('venueos'), true);
  assert.equal(ENGINEERING_EVENT_TYPE_PREFIXES.includes('pulse'), true);

  const event = createEngineeringEvent({
    type: VENUEOS_EVENT_TYPES.eventScheduled,
    projectId: venueProjectId('venue-harbour'),
    source: { system: 'tgg-venueos', product: 'engineering.venueos' },
  });
  assert.equal(event.type, 'venueos.event.scheduled');
  assert.equal(event.source.product, 'engineering.venueos');
});
