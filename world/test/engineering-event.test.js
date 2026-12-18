import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ENGINEERING_EVENT_LOG_KEY,
  ENGINEERING_EVENT_LOG_VERSION,
} from '../src/engineering/contracts.js';
import {
  EngineeringEventLog,
  createEngineeringEvent,
  engineeringEventIdempotencyKey,
  validateEngineeringEvent,
} from '../src/engineering/event.js';
import { EngineeringMemoryStorage } from '../src/engineering/storage.js';

const eventFixture = JSON.parse(readFileSync(new URL('./fixtures/engineering/event.json', import.meta.url), 'utf8'));

function eventInput(overrides = {}) {
  return {
    type: 'pulse.project.viewed',
    occurredAt: '2026-11-27T12:10:00.000Z',
    recordedAt: '2026-11-27T12:10:01.000Z',
    projectId: 'engineering-tgg-forge-project-forge-1',
    actor: { kind: 'human', id: 'local-owner', name: 'Local owner' },
    source: { system: 'tgg-forge', product: 'engineering.pulse', version: '0.1.0' },
    severity: 'info',
    payload: { view: 'overview' },
    provenance: { adapter: 'tgg-forge', transport: 'local-adapter' },
    ...overrides,
  };
}

test('the event contract accepts the fixture and rejects newer schema versions safely', () => {
  assert.deepEqual(validateEngineeringEvent(eventFixture), { ok: true, code: null, issues: [] });
  const future = { ...eventFixture, version: ENGINEERING_EVENT_LOG_VERSION + 1 };
  const result = validateEngineeringEvent(future);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'unsupported_version');
  assert.match(result.issues.join(' '), /Unsupported event version/);

  assert.throws(
    () => createEngineeringEvent(eventInput({ type: 'not-namespaced' })),
    /namespaced/,
  );
  assert.throws(
    () => createEngineeringEvent(eventInput({ payload: [] })),
    /payload must be an object/,
  );
});

test('events persist across log instances, deduplicate by id and replay in order', () => {
  const storage = new EngineeringMemoryStorage();
  let clock = Date.UTC(2026, 10, 27, 12, 15, 0);
  const log = new EngineeringEventLog({ storage, now: () => clock });
  const first = createEngineeringEvent(eventInput({ id: 'event-1' }));
  const second = createEngineeringEvent(eventInput({
    id: 'event-2',
    type: 'pulse.project.opened',
    occurredAt: '2026-11-27T12:11:00.000Z',
    recordedAt: '2026-11-27T12:11:01.000Z',
    source: { system: 'engineering.pulse', product: 'engineering.pulse', version: '0.1.0' },
  }));

  assert.equal(engineeringEventIdempotencyKey(first), 'event-1');
  assert.equal(log.ingest(first).duplicate, false);
  assert.equal(log.ingest(first).duplicate, true);
  assert.equal(log.ingest(second).duplicate, false);
  assert.equal(log.size(), 2);

  const rehydrated = new EngineeringEventLog({ storage, now: () => clock });
  assert.equal(rehydrated.size(), 2);
  assert.equal(rehydrated.query({ projectId: first.projectId }).length, 2);
  assert.equal(rehydrated.query({ source: 'tgg-forge' }).length, 1);
  assert.equal(rehydrated.query({ type: 'pulse.project.opened' }).length, 1);
  assert.equal(rehydrated.query({ typePrefix: 'pulse.project.v' }).length, 1);
  assert.equal(rehydrated.query({ since: '2026-11-27T12:10:30.000Z' }).length, 1);
  assert.deepEqual(
    rehydrated.replay().map((event) => event.id),
    ['event-1', 'event-2'],
  );
  assert.deepEqual(
    rehydrated.query({ order: 'desc' }).map((event) => event.id),
    ['event-2', 'event-1'],
  );

  const exported = JSON.parse(rehydrated.export());
  assert.equal(exported.count, 2);
  assert.equal(exported.events.length, 2);
  assert.equal(rehydrated.ingest(first).duplicate, true);
  assert.equal(rehydrated.size(), 2);
  assert.equal(clock, Date.UTC(2026, 10, 27, 12, 15, 0));
});

test('an unsupported stored event-log version is surfaced without overwriting it', () => {
  const storage = new EngineeringMemoryStorage();
  const key = ENGINEERING_EVENT_LOG_KEY;
  const original = JSON.stringify({
    format: 'tgg-engineering-event-log',
    version: ENGINEERING_EVENT_LOG_VERSION + 1,
    events: [],
  });
  storage.setItem(key, original);
  const log = new EngineeringEventLog({ storage });

  assert.equal(log.loadError.code, 'unsupported_event_log_version');
  assert.equal(log.size(), 0);
  assert.equal(storage.getItem(key), original);
  assert.throws(
    () => log.ingest(createEngineeringEvent(eventInput({ id: 'event-future' }))),
    /newer than/,
  );
  assert.equal(storage.getItem(key), original);
});

test('empty logs return empty query results and export cleanly', () => {
  const log = new EngineeringEventLog();
  assert.deepEqual(log.query(), []);
  assert.deepEqual(log.replay(), []);
  assert.deepEqual(JSON.parse(log.export()).events, []);
});

test('a storage failure does not leave an unpersisted event in memory', () => {
  const storage = new EngineeringMemoryStorage();
  storage.setItem = () => { throw new Error('quota exceeded'); };
  const log = new EngineeringEventLog({ storage });
  assert.throws(
    () => log.ingest(createEngineeringEvent(eventInput({ id: 'event-storage-failure' }))),
    /quota exceeded/,
  );
  assert.equal(log.size(), 0);
  assert.equal(storage.getItem(ENGINEERING_EVENT_LOG_KEY), null);
});
