/** Wave 65 — W4-46/47/48/50 and W5-15/30/31/41/47/48/49/50. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FREEBUFF_MESSAGES,
  freebuffAssetPickerRequest,
  freebuffCapabilityRequest,
  freebuffSaveOpenRequest,
  readFreebuffAssetPicker,
  readFreebuffCapabilities,
  readFreebuffSaveOpen,
} from '../src/integrations/freebuff-contract.js';
import { releaseAuditSummary, runReleaseIntegrationAudit } from '../src/integrations/release-audit.js';
import { buildAnalyticsEvent, analyticsConsent, setAnalyticsConsent, analyticsStatus } from '../src/integrations/analytics.js';
import { COLLECTIBLE_TYPES, collectibleScore, tagCollectibleType } from '../src/game/collectible-types.js';
import { normalisePlatformMotion, platformOffset, tagMovingPlatform, updateMovingPlatforms } from '../src/game/moving-platforms.js';
import { GAME_THREE_VERSION, gameCdnManifest, resolveGameCdn } from '../src/game/cdn.js';
import { desktopMobileMatrix, releaseReadiness, releaseCandidateManifest } from '../src/release/readiness.js';

test('W4-46 FreeBuff capability handshake validates host identity and ids', () => {
  const request = freebuffCapabilityRequest({ requestId: 'req-1', capabilities: ['save', 'open', 'bogus'] });
  assert.deepEqual(request.capabilities, ['save', 'open']);
  const ack = readFreebuffCapabilities({
    type: FREEBUFF_MESSAGES.capabilitiesAck,
    version: 1,
    requestId: 'req-1',
    host: { id: 'fb', name: 'FreeBuff', version: '1.0', capabilities: ['save', 'render'] },
  }, { requestId: 'req-1' });
  assert.equal(ack.ok, true);
  assert.equal(ack.supported.render, true);
  assert.equal(ack.supported.open, false);
  assert.equal(readFreebuffCapabilities({ ...ack, requestId: 'other' }).ok, false);
});

test('W4-47 asset picker filters requests and normalises returned assets', () => {
  const request = freebuffAssetPickerRequest({ requestId: 'pick-1', kind: 'character', query: 'hero' });
  assert.equal(request.filters.kind, 'character');
  const result = readFreebuffAssetPicker({
    type: FREEBUFF_MESSAGES.assetPickerResult,
    requestId: 'pick-1',
    assets: [{ id: 'a1', kind: 'character', name: 'Nova' }, { id: 'a2', kind: 'bogus', name: 'Bad' }],
  }, { requestId: 'pick-1' });
  assert.equal(result.ok, true);
  assert.equal(result.assets.length, 2);
  assert.equal(result.assets[1].kind, '');
  assert.equal(readFreebuffAssetPicker({ type: FREEBUFF_MESSAGES.assetPickerResult, requestId: 'x', assets: [] }).ok, false);
});

test('W4-48 save/open contract requires project identity and a matching ack', () => {
  const missing = freebuffSaveOpenRequest({ action: 'save', project: {} });
  assert.equal(missing.ok, false);
  const saved = freebuffSaveOpenRequest({ action: 'save', requestId: 'save-1', project: { name: 'Pilot', format: 'tgg-project', bytes: 42 } });
  assert.equal(saved.ok, true);
  assert.equal(saved.request.project.name, 'Pilot');
  assert.equal(readFreebuffSaveOpen({ type: FREEBUFF_MESSAGES.saveOpenResult, requestId: 'save-1', ok: true, id: 'file-1' }, { requestId: 'save-1' }).id, 'file-1');
  assert.equal(readFreebuffSaveOpen({ type: FREEBUFF_MESSAGES.saveOpenResult, requestId: 'other', ok: true }, { requestId: 'save-1' }).ok, false);
});

test('W4-50 release integration audit reports blocked probes', () => {
  const ids = ['manifest', 'adapters', 'bridge-schema', 'handshake', 'health', 'freebuff-capabilities', 'asset-picker', 'save-open', 'sync-queue'];
  const ready = runReleaseIntegrationAudit(Object.fromEntries(ids.map((id) => [id, () => ({ ok: true })])));
  assert.equal(ready.status, 'ready');
  assert.match(releaseAuditSummary(ready), /9\/9/);
  const blocked = runReleaseIntegrationAudit({ manifest: () => ({ ok: false, detail: 'missing export' }) });
  assert.equal(blocked.status, 'blocked');
  assert.match(releaseAuditSummary(blocked), /manifest/);
});

test('W5-15 collectible types carry scores and tags', () => {
  assert.equal(collectibleScore('crystal'), COLLECTIBLE_TYPES.crystal.score);
  const object = { userData: {} };
  const tagged = tagCollectibleType(object, 'core');
  assert.equal(tagged.ok, true);
  assert.equal(object.userData.gameTag, 'pickup');
  assert.equal(collectibleScore(object), 250);
  assert.equal(tagCollectibleType(object, 'unknown').type, 'signal');
});

test('W5-41 moving platforms stay stable around their authored base', () => {
  const motion = normalisePlatformMotion({ axis: 'y', amplitude: 50, speed: 0.5 });
  assert.equal(motion.amplitude, 8);
  const a = platformOffset(motion, 0.25);
  const b = platformOffset(motion, 0.25);
  assert.deepEqual(a, b);
  const object = { userData: {}, position: { x: 1, y: 2, z: 3, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, updateMatrixWorld() {} };
  tagMovingPlatform(object, { axis: 'x', amplitude: 2, speed: 0.5 });
  object.userData.movingPlatformBase = [1, 2, 3];
  updateMovingPlatforms([object], 0.2);
  assert.equal(object.position.y, 2);
  assert.notEqual(object.position.x, 1);
});

test('W5-47 analytics requires explicit consent before building an event', () => {
  const memory = { value: {}, readJSON(key, fallback) { return this.value[key] ?? fallback; }, writeJSON(key, value) { this.value[key] = value; return true; } };
  assert.equal(analyticsConsent(memory), false);
  assert.equal(buildAnalyticsEvent('game.start', { score: 10 }, { store: memory }), null);
  setAnalyticsConsent(true, memory);
  memory.value['tggcu:feature-flags:v1'] = { telemetry: true };
  assert.equal(analyticsStatus(memory).consented, true);
  const event = buildAnalyticsEvent('game.start', { score: 10, email: 'private@example.com' }, { store: memory });
  assert.equal(event?.properties.score, 10);
  assert.equal(event?.properties.email, undefined);
});

test('W5-30/W5-31 CDN policy pins three and falls back to jsdelivr', () => {
  const manifest = gameCdnManifest();
  assert.equal(manifest.threeVersion, GAME_THREE_VERSION);
  assert.equal(manifest.sources.length, 2);
  assert.match(manifest.sources[0].module, /esm\.sh/);
  assert.match(manifest.sources[1].module, /jsdelivr/);
  assert.match(manifest.sources[1].loader, /GLTFLoader\.js\/\+esm/);
  assert.equal(gameCdnManifest({ offline: true }).offline.selfContainedRuntime, true);
  assert.equal(gameCdnManifest({ offline: true }).offline.requiresRuntimeCache, false);
  assert.equal(resolveGameCdn({ esmsh: false }).id, 'jsdelivr');
  assert.equal(resolveGameCdn({ esmsh: false, jsdelivr: false }).ok, false);
});

test('W5-48/W5-49/W5-50 readiness distinguishes verified release from blocked', () => {
  const matrix = desktopMobileMatrix({ desktop: { ok: true }, mobile: { ok: true } });
  assert.equal(matrix.ok, true);
  const ready = releaseReadiness({ build: { ok: true }, coreAudit: { ok: true }, integrationAudit: { ok: true }, matrix });
  assert.equal(ready.releaseReady, true);
  const blocked = releaseReadiness({ build: { ok: true }, coreAudit: { ok: false }, integrationAudit: { ok: true }, matrix });
  assert.equal(blocked.releaseReady, false);
  const candidate = releaseCandidateManifest({ build: { hash: 'abc', ok: true }, coreAudit: ready && { ok: true, passed: 8, total: 8 } });
  assert.equal(candidate.audits.core.passed, 8);
});
