import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProjectLensSnapshot } from './project-lens.mjs';

test('builds a stable read-only project overview from registry and source evidence', () => {
  const result = buildProjectLensSnapshot({
    registry: { projects: [
      { id: 'world', name: 'TGG World', status: 'active', source_repository: 'tgg-world', purpose: 'game' },
      { id: 'graphics', name: 'Graphics Studio', status: 'active-design' },
      { name: 'invalid row' },
    ] },
    repositories: [{ name: 'tgg-world', branch: 'main', head: 'abc123' }],
    health: { 'tgg-source': { ok: true, service: 'tgg-source' }, 'tgg-projects': { ok: false, error: 'offline' } },
    revision: 'registry-sha',
    generatedAt: '2026-12-04T00:00:00.000Z',
  });
  assert.equal(result.mode, 'read-only');
  assert.equal(result.project_count, 2);
  assert.equal(result.projects[0].branch, 'main');
  assert.equal(result.projects[0].revision, 'abc123');
  assert.equal(result.projects[1].source, 'not-linked');
  assert.equal(result.services['tgg-source'].state, 'healthy');
  assert.equal(result.services['tgg-projects'].state, 'degraded');
  assert.equal(result.services['tgg-agent'].state, 'unknown');
});

test('does not invent health or repository state when evidence is missing', () => {
  const result = buildProjectLensSnapshot({ registry: { projects: [{ id: 'x' }] } });
  assert.equal(result.services['tgg-source'].state, 'unknown');
  assert.equal(result.projects[0].branch, null);
  assert.equal(result.projects[0].revision, null);
  assert.equal(result.evidence.repository_list_loaded, false);
});

test('redacts credential-shaped fields and values recursively', () => {
  const result = buildProjectLensSnapshot({
    registry: { projects: [{ id: 'x', purpose: 'safe', api_key: 'do-not-leak' }] },
    health: { 'tgg-source': { ok: false, error: 'Bearer abcdefghijklmnop' } },
  });
  assert.equal(result.services['tgg-source'].detail, '[REDACTED]');
  assert.equal(result.projects[0].purpose, 'safe');
});
