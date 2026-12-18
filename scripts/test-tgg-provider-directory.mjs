import assert from 'node:assert/strict';
import { ProviderDirectory } from '../tgg-providers/directory.mjs';

let now = Date.parse('2026-11-30T12:00:00.000Z');
const calls = [];
const directory = new ProviderDirectory({
  now: () => now,
  timeoutMs: 500,
  fetchImpl: async (url, options) => {
    calls.push({ url: String(url), options });
    return { ok: true, status: 200 };
  },
});

const descriptor = {
  id: 'tgg-coordination',
  owner: 'TGG',
  name: 'TGG Coordination',
  version: '1.0.0',
  base_url: 'http://127.0.0.1:10070',
  health_path: '/health',
  capabilities: ['leases', 'fencing-tokens'],
  storage_mode: 'single-authority-durable-json',
  high_availability: false,
};
const registered = directory.register({ ...descriptor, instance_id: 'coord-1' });
assert.equal(registered.health, 'unknown');
assert.equal(registered.high_availability, false);
assert.deepEqual(registered.capabilities, ['fencing-tokens', 'leases']);
assert.equal(directory.list({ capability: 'leases' }).length, 1);
assert.equal(directory.list({ capability: 'missing' }).length, 0);
assert.deepEqual(directory.heartbeat('tgg-coordination', 'wrong-instance'), { ok: false, error: 'provider_instance_mismatch' });
assert.equal(directory.heartbeat('tgg-coordination', 'coord-1').ok, true);

const health = await directory.check('tgg-coordination');
assert.equal(health.ok, true);
assert.equal(health.provider.health, 'healthy');
assert.equal(calls.length, 1);
assert.equal(calls[0].url, 'http://127.0.0.1:10070/health');
assert.equal(directory.list({ includeUnhealthy: false }).length, 1);

const badFetch = new ProviderDirectory({ fetchImpl: async () => { throw new Error('offline'); } });
badFetch.register({ ...descriptor, instance_id: 'coord-2' });
const down = await badFetch.check('tgg-coordination');
assert.equal(down.ok, false);
assert.equal(down.provider.health, 'unhealthy');
assert.equal(down.provider.last_error, 'health_unreachable');
assert.equal(badFetch.list({ includeUnhealthy: false }).length, 0);

assert.throws(() => directory.register({ ...descriptor, owner: 'vendor' }), /provider_owner_must_be_TGG/);
assert.throws(() => directory.register({ ...descriptor, base_url: 'https://user:pass@example.com' }), /invalid_provider_base_url/);
assert.throws(() => directory.register({ ...descriptor, health_path: '//evil.example/health' }), /invalid_provider_health_path/);
assert.throws(() => directory.register({ ...descriptor, health_path: '/../admin' }), /invalid_provider_health_path/);
assert.throws(() => directory.register({ ...descriptor, capabilities: ['leases', 'leases'] }), /invalid_provider_capabilities/);
assert.deepEqual(directory.unregister('tgg-coordination', 'wrong-instance'), { ok: false, error: 'provider_instance_mismatch' });
assert.deepEqual(directory.unregister('tgg-coordination', 'coord-1'), { ok: true, removed: true });
assert.equal(directory.list().length, 0);
assert.deepEqual(await directory.check('not-found'), { ok: false, error: 'provider_not_found' });

now += 1000;
console.log('TGG provider directory regression passed');
