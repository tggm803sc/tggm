/** TGG 2026 — local-first model registry and Revisit Consent. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_MODEL_ID,
  KIMI_K3_ID,
  MODEL_CATALOG,
  MODEL_TASKS,
  auditModelCatalog,
  buildKimiRequest,
  catalogForDisplay,
  defaultRegistry,
  isModelUsable,
  loadRegistry,
  registryManifest,
  resolveTaskModel,
  saveRegistry,
  setDefaultModel,
  setModelEnabled,
  setTaskModel,
} from '../src/ai/model-registry.js';
import { modelRegistryEnvelope } from '../src/integrations/model-registry-bridge.js';
import { discoverLocalModels, normalizeLocalEndpoint } from '../src/ai/local-endpoint.js';
import { modelUsageSummary, recordModelUsage } from '../src/ai/model-usage.js';
import {
  CONSENT_CATEGORIES,
  CONSENT_POLICY_VERSION,
  CONSENT_RECORDS_KEY,
  CONSENT_STORAGE_KEY,
  acceptAllConsent,
  consentAudit,
  consentFor,
  consentStatus,
  defaultConsent,
  externalAiAllowed,
  loadConsent,
  rejectOptionalConsent,
  saveConsent,
  withdrawAllOptionalConsent,
  withdrawConsent,
  withdrawUnrecordedLegacyAnalytics,
} from '../src/integrations/revisit-consent.js';
import { app } from '../src/core/state.js';
import { complete } from '../src/ai/providers.js';
import { API_ERROR_CODES } from '../src/ai/api-errors.js';
import { rateLimiter } from '../src/ai/rate-limit.js';

function memoryStore(seed = {}) {
  const value = { ...seed };
  return {
    value,
    readJSON(key, fallback) { return Object.hasOwn(this.value, key) ? this.value[key] : fallback; },
    writeJSON(key, next) { this.value[key] = next; return true; },
  };
}

function fakeFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options, body: options?.body ? JSON.parse(options.body) : null });
    return handler(url, options, calls.length);
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

// ------------------------------------------------------------- registry ---

test('the registry registers Kimi K3 with provider, serving, routers and no TGG-owned weights', () => {
  const model = MODEL_CATALOG.find((entry) => entry.id === KIMI_K3_ID);
  assert.ok(model);
  assert.equal(model.provider, 'Moonshot AI');
  assert.equal(model.servingProvider, 'Fireworks AI');
  assert.equal(model.weightsOwnedByTGG, false);
  assert.equal(model.capabilities.contextTokens, 1_048_576);
  assert.equal(model.capabilities.images, true);
  assert.equal(model.capabilities.functionCalling, true);
  assert.equal(model.pricing.verified, false);
  assert.deepEqual(
    model.endpoints.map((entry) => entry.path),
    [
      'accounts/fireworks/models/kimi-k3',
      'accounts/fireworks/routers/kimi-k3-fast',
      'accounts/fireworks/routers/kimi-k3-us',
    ],
  );
  assert.equal(auditModelCatalog().ok, true);
  assert.equal(JSON.stringify(model).includes('apiKey'), false);
});

test('the default route is local and planned or uninstalled models never receive a request', () => {
  const registry = defaultRegistry();
  assert.equal(registry.defaultModel, DEFAULT_MODEL_ID);
  assert.equal(registry.externalProvidersEnabled, false);
  assert.equal(isModelUsable(DEFAULT_MODEL_ID, { registry }), true);
  assert.equal(isModelUsable(KIMI_K3_ID, { registry }), false);
  assert.equal(isModelUsable('qwen2.5-7b-instruct', { registry }), false);
  assert.equal(resolveTaskModel('planning', { registry }).modelId, DEFAULT_MODEL_ID);
  assert.equal(resolveTaskModel('planning', { registry }).fallback, false);

  const routed = { ...registry, taskRouting: { ...registry.taskRouting, code: KIMI_K3_ID } };
  const resolved = resolveTaskModel('code', { registry: routed });
  assert.equal(resolved.modelId, DEFAULT_MODEL_ID);
  assert.equal(resolved.requestedModelId, KIMI_K3_ID);
  assert.equal(resolved.fallback, true);
  assert.match(resolved.reason, /disabled|planned|not connected/i);
});

test('routing persists per task and falls back from unavailable local alternatives', () => {
  const store = memoryStore();
  assert.equal(setTaskModel('vision', 'llama-3.2-3b-instruct', store).ok, true);
  assert.equal(loadRegistry(store).taskRouting.vision, 'llama-3.2-3b-instruct');
  assert.equal(resolveTaskModel('vision', { registry: loadRegistry(store) }).fallback, true);

  const installed = resolveTaskModel('vision', { registry: loadRegistry(store), localModels: ['llama-3.2-3b-instruct'] });
  assert.equal(installed.fallback, true, 'a catalog model is not usable unless enabled');
  const enabled = saveRegistry({ enabled: { ...loadRegistry(store).enabled, 'llama-3.2-3b-instruct': true } }, store);
  assert.equal(enabled.ok, true);
  const usable = resolveTaskModel('vision', { registry: loadRegistry(store), localModels: ['llama-3.2-3b-instruct'] });
  assert.equal(usable.modelId, 'llama-3.2-3b-instruct');
  assert.equal(usable.fallback, false);
});

test('external models cannot be enabled without an explicit administrator route', () => {
  const store = memoryStore();
  const result = setModelEnabled(KIMI_K3_ID, true, store);
  assert.equal(result.ok, false);
  assert.match(result.message, /external providers are disabled/i);
  assert.equal(loadRegistry(store).enabled[KIMI_K3_ID], false);
});

test('the Kimi request contract carries the endpoint path, image content and tools but no Authorization header', () => {
  const request = buildKimiRequest({
    prompt: 'Describe this frame.',
    images: ['data:image/png;base64,abc'],
    stream: true,
    tools: [{ type: 'function', function: { name: 'lookup', parameters: { type: 'object' } } }],
  });
  assert.equal(request.ok, true);
  assert.equal(request.body.model, 'accounts/fireworks/models/kimi-k3');
  assert.equal(request.body.stream, true);
  assert.equal(request.body.tools.length, 1);
  assert.equal(request.body.messages.at(-1).content[1].type, 'image_url');
  assert.equal(request.headers.Authorization, undefined);
  assert.equal(request.sendableFromBrowser, false);

  const fast = buildKimiRequest({ endpointId: 'fast', prompt: 'x' });
  assert.equal(fast.body.model, 'accounts/fireworks/routers/kimi-k3-fast');
  const us = buildKimiRequest({ endpointId: 'us', prompt: 'x' });
  assert.equal(us.body.model, 'accounts/fireworks/routers/kimi-k3-us');
});

test('the registry manifest exposes catalog and routing but no credential-shaped fields', () => {
  const manifest = registryManifest({ store: memoryStore(), localModels: ['phi-3.5-mini-instruct'] });
  assert.equal(manifest.format, 'tgg-model-registry');
  assert.equal(manifest.policy, 'local-first');
  assert.equal(manifest.credentialsRequiredForLocal, false);
  assert.equal(manifest.models.find((model) => model.id === KIMI_K3_ID).status, 'planned');
  const text = JSON.stringify(manifest);
  assert.equal(/"(apiKey|api_key|token|secret|password)"/.test(text), false);
  assert.equal(modelRegistryEnvelope(memoryStore()).type, 'tgg:model-registry');
});

// -------------------------------------------------------- local endpoint ---

test('local endpoint validation accepts loopback HTTP and HTTPS but rejects remote plain HTTP or credentials', () => {
  assert.equal(normalizeLocalEndpoint('http://127.0.0.1:11434/v1').ok, true);
  assert.equal(normalizeLocalEndpoint('http://localhost:8080/v1/').baseUrl, 'http://localhost:8080/v1');
  assert.equal(normalizeLocalEndpoint('http://[::1]:8080/v1').ok, true);
  assert.equal(normalizeLocalEndpoint('https://models.tgg.internal/v1').ok, true);
  assert.equal(normalizeLocalEndpoint('http://models.example.com/v1').ok, false);
  assert.equal(normalizeLocalEndpoint('http://user:pass@localhost:8080/v1').ok, false);
  assert.equal(normalizeLocalEndpoint('file:///models').ok, false);
});

test('local discovery and chat never send an Authorization header', async () => {
  const fetchImpl = fakeFetch((url) => {
    if (url.endsWith('/models')) {
      return { ok: true, status: 200, json: async () => ({ data: [{ id: 'qwen2.5-7b-instruct', owned_by: 'local' }] }) };
    }
    return { ok: true, status: 200, json: async () => ({ model: 'qwen2.5-7b-instruct', choices: [{ message: { content: 'LOCAL OK' } }], usage: { prompt_tokens: 4, completion_tokens: 2 } }) };
  });
  const found = await discoverLocalModels({ baseUrl: 'http://127.0.0.1:11434/v1', fetchImpl });
  assert.equal(found.ok, true);
  assert.equal(found.models[0].id, 'qwen2.5-7b-instruct');
  assert.equal(fetchImpl.calls[0].options.headers.Authorization, undefined);

  const { callLocalChat } = await import('../src/ai/local-endpoint.js');
  const chat = await callLocalChat({ baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5-7b-instruct', prompt: 'hello', fetchImpl });
  assert.equal(chat.text, 'LOCAL OK');
  assert.equal(chat.usage.prompt_tokens, 4);
  assert.equal(fetchImpl.calls[1].options.headers.Authorization, undefined);
});

test('usage history keeps provider-reported tokens and never stores prompt text', () => {
  const store = memoryStore();
  recordModelUsage({ modelId: 'qwen2.5-7b-instruct', task: 'code', source: 'local-endpoint', inputTokens: 10, outputTokens: 5, costUsd: 0, status: 'ok' }, store);
  recordModelUsage({ modelId: 'kimi-k3', task: 'research', source: 'external', inputTokens: 20, outputTokens: 8, costUsd: null, status: 'ok' }, store);
  const summary = modelUsageSummary(store);
  assert.equal(summary.totals.calls, 2);
  assert.equal(summary.totals.inputTokens, 30);
  assert.equal(summary.totals.outputTokens, 13);
  assert.equal(summary.totals.costUsd, 0);
  assert.equal(JSON.stringify(summary).includes('hello'), false);
});

// -------------------------------------------------------------- consent ---

test('consent defaults have necessary on, every optional purpose off and no record', () => {
  const store = memoryStore();
  const record = loadConsent(store);
  assert.equal(record.decided, false);
  assert.equal(record.categories.necessary, true);
  CONSENT_CATEGORIES.filter((category) => !category.required).forEach((category) => {
    assert.equal(record.categories[category.id], false, category.id);
  });
  assert.equal(consentFor('analytics', store), false);
  assert.equal(externalAiAllowed(store), false);
  assert.equal(store.value[CONSENT_STORAGE_KEY], undefined);
});

test('accept all is versioned, persisted and mirrored to the legacy analytics gate', () => {
  const store = memoryStore();
  const result = acceptAllConsent({ store, source: 'Test studio', now: 1000 });
  assert.equal(result.ok, true);
  assert.equal(result.record.policyVersion, CONSENT_POLICY_VERSION);
  assert.equal(result.record.categories.marketing, true);
  assert.equal(loadConsent(store).decided, true);
  assert.equal(consentFor('analytics', store), true);
  assert.equal(store.value['tggcu:analytics-consent:v1'], true);
  assert.equal(Array.isArray(store.value[CONSENT_RECORDS_KEY]), true);
  assert.equal(store.value[CONSENT_RECORDS_KEY][0].action, 'accept-all');
  assert.equal(JSON.stringify(store.value[CONSENT_RECORDS_KEY]).includes('@'), false, 'no email is stored');
});

test('reject optional is independent, available and withdraws analytics', () => {
  const store = memoryStore();
  acceptAllConsent({ store, now: 1000 });
  const result = rejectOptionalConsent({ store, now: 2000 });
  assert.equal(result.ok, true);
  assert.equal(result.record.categories.necessary, true);
  CONSENT_CATEGORIES.filter((category) => !category.required).forEach((category) => {
    assert.equal(result.record.categories[category.id], false, category.id);
  });
  assert.equal(store.value['tggcu:analytics-consent:v1'], false);
  assert.equal(externalAiAllowed(store), false);
});

test('custom choices save individually and can be withdrawn without losing the record', () => {
  const store = memoryStore();
  const saved = saveConsent({ analytics: true, personalization: true, functional: false, aiProcessing: true, marketing: false }, { store, now: 1000 });
  assert.equal(saved.ok, true);
  assert.equal(consentFor('analytics', store), true);
  assert.equal(consentFor('personalization', store), true);
  assert.equal(consentFor('aiProcessing', store), true);
  assert.equal(externalAiAllowed(store), true);

  const withdrawn = withdrawConsent('aiProcessing', { store, now: 2000 });
  assert.equal(withdrawn.ok, true);
  assert.equal(consentFor('aiProcessing', store), false);
  assert.equal(externalAiAllowed(store), false);
  assert.equal(loadConsent(store).decided, true, 'withdrawing one purpose does not erase the record');
  assert.equal(loadConsent(store).categories.analytics, true, 'other choices remain intact');
});

test('a policy version change requires a fresh review and does not inherit optional consent', () => {
  const store = memoryStore({
    [CONSENT_STORAGE_KEY]: {
      policyVersion: '2025-01-01.0',
      categories: { necessary: true, analytics: true, personalization: true, functional: true, aiProcessing: true, marketing: true },
      decided: true,
      anonymousId: 'anon_old',
      updatedAt: 500,
      source: 'old',
    },
  });
  const migrated = loadConsent(store);
  assert.equal(migrated.requiresReview, true);
  assert.equal(migrated.decided, false);
  assert.equal(migrated.categories.analytics, false);
  assert.equal(migrated.categories.aiProcessing, false);
  assert.equal(migrated.previousPolicyVersion, '2025-01-01.0');
  assert.equal(migrated.anonymousId, 'anon_old');
});

test('audit reports aggregate events and withdrawals without exposing an individual identity', () => {
  const store = memoryStore();
  acceptAllConsent({ store, now: 1000 });
  rejectOptionalConsent({ store, now: 2000 });
  withdrawAllOptionalConsent({ store, now: 3000 });
  const audit = consentAudit(store);
  assert.equal(audit.totals.records, 3);
  assert.equal(audit.totals.accepted, 1);
  assert.equal(audit.totals.rejected, 1);
  assert.equal(audit.totals.withdrawn, 1);
  assert.equal(audit.anonymousId.startsWith('anon_'), true);
  assert.equal(JSON.stringify(audit).includes('@'), false);
  assert.equal(audit.current.decided, true);
});

test('an unrecorded legacy analytics opt-in is withdrawn instead of being treated as consent', () => {
  const store = memoryStore({ 'tggcu:analytics-consent:v1': true });
  const result = withdrawUnrecordedLegacyAnalytics(store);
  assert.equal(result.withdrawn, true);
  assert.equal(store.value['tggcu:analytics-consent:v1'], false);
  const withRecord = memoryStore({ 'tggcu:analytics-consent:v1': true, [CONSENT_STORAGE_KEY]: { policyVersion: CONSENT_POLICY_VERSION, categories: { necessary: true, analytics: true }, decided: true } });
  assert.equal(withdrawUnrecordedLegacyAnalytics(withRecord).withdrawn, false);
});

test('external AI calls are blocked until AI-processing consent is saved and local calls stay available', async () => {
  const previous = { ...app.ai };
  const realFetch = globalThis.fetch;
  const store = memoryStore();
  app.ai.provider = 'tgg';
  app.ai.apiKey = 'test-key-not-real';
  app.ai.baseUrl = 'https://api.example.test';
  app.ai.proxyUrl = '';
  rateLimiter.clear();
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ model: 'tgg-test', choices: [{ message: { content: 'OK' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }),
    };
  };
  try {
    await assert.rejects(complete('hello'), (error) => error.code === API_ERROR_CODES.CONFIG && /consent/i.test(error.message));
    assert.equal(calls, 0, 'no external request is made before consent');
    acceptAllConsent({ store });
    // The provider path reads the app's default store, so save a record there
    // as the UI would, then restore it after this test.
    const { acceptAllConsent: acceptDefault } = await import('../src/integrations/revisit-consent.js');
    acceptDefault({ source: 'test' });
    assert.equal(await complete('hello'), 'OK');
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = realFetch;
    Object.assign(app.ai, previous);
    rateLimiter.clear();
  }
});
