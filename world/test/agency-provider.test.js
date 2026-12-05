import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CANCELLED_CODE,
  buildTaskPrompt,
  createRunController,
  estimateCost,
  executeTaskWithProvider,
  normalizeUsage,
  providerRoute,
  redactSecrets,
  reviewTaskWithProvider,
  runProjectWithProvider,
  syncProviders,
} from '../src/agency/provider.js';
import { createAgency, createProject, dispatch, projectSnapshot } from '../src/agency/workflow.js';

const BRIEF =
  'Produce a launch brief for the Studio 808 autumn programme. It must include the audience, the schedule and the budget limit. Deliver a one-page brief and a checklist. Keep the language plain.';

const SECTIONS = [
  'Question', 'Findings', 'Assumptions', 'Limitations', 'Problem', 'Users', 'Scope', 'Non-goals',
  'Acceptance', 'Risks', 'Overview', 'Deliverable', 'Usage', 'Cases', 'Results', 'Blockers',
  'Checklist', 'Verdict', 'Artifacts', 'Dependencies', 'Sign-off', 'How to use', 'Version',
  'Gate evidence', 'Handover', 'Rollback',
];

function documentContent(namespace = 'proj-doc', briefPath = 'proj-doc/brief.md') {
  const body = SECTIONS.map((section) => `## ${section}\n\nThe ${section.toLowerCase()} for the launch brief, checked against the task contract.`).join('\n\n');
  return `# Launch brief — Studio 808\n\nProject: \`${namespace}\` · brief: \`${briefPath}\`\n\n${body}\n\n## Acceptance results\n\n- [x] audience named\n- [x] schedule included\n`;
}

function modelPayload(content, summary = 'Completed.') {
  return JSON.stringify({ content, summary, findings: ['Checked against the brief.'], limitations: ['No external research was fetched.'] });
}

function response(status, data, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headers[name] || headers[name?.toLowerCase?.()] || null },
    async json() {
      return data;
    },
    async text() {
      return typeof data === 'string' ? data : JSON.stringify(data);
    },
  };
}

function openAiResponse(content, usage = { prompt_tokens: 120, completion_tokens: 80, total_tokens: 200 }) {
  return response(200, {
    id: 'req-1',
    model: 'tgg-test',
    choices: [{ message: { content } }],
    usage,
  }, { 'x-request-id': 'req-1' });
}

function fakeFetch(handler) {
  const calls = [];
  const fn = async (url, options) => {
    const call = { url, options, body: options?.body ? JSON.parse(options.body) : null };
    calls.push(call);
    return handler(calls.length, call);
  };
  fn.calls = calls;
  return fn;
}

function configuredState({ mode = 'provider', id = 'proj-doc', kind = 'document', execution = {} } = {}) {
  const state = createAgency({ now: 1 });
  state.execution = { ...state.execution, ...execution };
  const config = {
    provider: 'tgg',
    apiKey: 'sk-test-secret-1234567890',
    baseUrl: 'https://provider.example/v1',
    model: 'tgg-test',
  };
  if (mode === 'provider') state.execution.mode = 'provider';
  syncProviders(state, config);
  const created = createProject(state, { id, name: 'Studio 808 Launch Brief', brief: BRIEF, kind, now: 2 });
  assert.equal(created.ok, true, created.message);
  return { state, config, project: created.project };
}

function authorOrReview(call) {
  const system = call.body?.messages?.[0]?.content || '';
  return /exacting production reviewer/i.test(system) ? 'review' : 'author';
}

// --------------------------------------------------------------- settings ---

test('provider routes come from the existing AI settings and never expose the key', () => {
  assert.equal(providerRoute({ provider: 'local' }).available, false);
  const google = providerRoute({ provider: 'google', apiKey: '' });
  assert.equal(google.available, false);
  assert.match(google.reason, /key/i);
  const tgg = providerRoute({ provider: 'tgg', apiKey: 'secret-value', baseUrl: 'https://api.example/v1' });
  assert.equal(tgg.available, true);
  assert.equal(tgg.id, 'tgg');
  const proxy = providerRoute({ proxyUrl: 'https://proxy.example/v1' });
  assert.equal(proxy.id, 'proxy');
  assert.equal(proxy.available, true);

  const state = createAgency();
  syncProviders(state, { provider: 'tgg', apiKey: 'sk-never-store-this', baseUrl: 'https://api.example/v1' });
  assert.equal(state.providers.find((entry) => entry.id === 'tgg').available, true);
  assert.equal(JSON.stringify(state).includes('sk-never-store-this'), false, 'the agency state must never contain the key');
  assert.equal(state.execution.mode, 'local', 'configuring a provider does not switch execution mode silently');
});

test('usage and cost are recorded only when they are knowable', () => {
  assert.deepEqual(normalizeUsage({ prompt_tokens: 10, completion_tokens: 4 }), { promptTokens: 10, completionTokens: 4, totalTokens: 14 });
  assert.deepEqual(normalizeUsage({ usageMetadata: {} }), { promptTokens: null, completionTokens: null, totalTokens: null });
  assert.equal(estimateCost({ promptTokens: 1_000_000, completionTokens: 500_000 }, { inputPerMTok: 1, outputPerMTok: 2 }), 2);
  assert.equal(estimateCost({ promptTokens: 10, completionTokens: 10 }, {}), null, 'no price means no invented cost');
  const redacted = redactSecrets('key sk-abcdefghijklmnop and Bearer abcdefghijklmnop', ['sk-abcdefghijklmnop']);
  assert.equal(redacted.text.includes('sk-abcdefghijklmnop'), false);
  assert.match(redacted.text, /\[redacted\]/);
  assert.ok(redacted.redacted >= 1);
});

test('the task prompt carries the contract but not the credential', () => {
  const { state, config, project } = configuredState();
  const task = state.tasks.find((entry) => entry.kind === 'research');
  assert.ok(task);
  const prompt = buildTaskPrompt(state, task, project, { config });
  assert.match(prompt.prompt, /## Output contract/);
  assert.match(prompt.prompt, /proj-doc/);
  assert.equal(prompt.prompt.includes(config.apiKey), false);
  assert.equal(prompt.system.includes(config.apiKey), false);
  assert.match(prompt.system, /Never invent credentials/);
});

// -------------------------------------------------------------- execution ---

test('a real provider call produces an artifact with tokens, cost and request evidence', async () => {
  const { state, config, project } = configuredState({ execution: { pricing: { inputPerMTok: 1, outputPerMTok: 2 } } });
  const fetchImpl = fakeFetch(() => openAiResponse(modelPayload(documentContent()), { prompt_tokens: 1_000_000, completion_tokens: 500_000, total_tokens: 1_500_000 }));
  const [task] = dispatch(state, { projectId: project.id });
  assert.equal(task.provider, 'tgg');
  const result = await executeTaskWithProvider(state, task.id, { config, fetchImpl, sleep: async () => {} });
  assert.equal(result.ok, true, result.message);

  const artifact = result.artifact;
  assert.equal(artifact.engine, 'provider:tgg');
  assert.equal(artifact.execution.model, 'tgg-test');
  assert.equal(artifact.execution.usage.promptTokens, 1_000_000);
  assert.equal(artifact.execution.usage.completionTokens, 500_000);
  assert.equal(artifact.execution.costUsd, 2);
  assert.equal(artifact.execution.costSource, 'configured-price');
  assert.equal(artifact.execution.requestId, 'req-1');
  assert.equal(artifact.execution.response.status, 200);
  assert.equal(artifact.execution.response.chars, modelPayload(documentContent()).length);
  assert.ok(artifact.execution.request.chars > 0);
  assert.equal(artifact.execution.request.model, 'tgg-test');
  assert.equal(typeof artifact.execution.latencyMs, 'number');
  assert.ok(artifact.execution.latencyMs >= 0);
  assert.equal(artifact.modelCalls, 1);
  assert.equal(state.usage.modelCalls, 1);
  assert.equal(state.usage.promptTokens, 1_000_000);
  assert.equal(state.usage.costUsd, 2);
  assert.equal(state.usage.localRuns, 0, 'provider work is not counted as a local run');
  assert.equal(state.usage.byProvider.tgg, 1);
  assert.equal(state.agentStates[task.agentId].usage.modelCalls, 1);

  const request = fetchImpl.calls[0];
  assert.equal(request.options.headers.Authorization, `Bearer ${config.apiKey}`);
  assert.equal(request.body.messages[1].content.includes(config.apiKey), false);
  assert.equal(request.body.model, 'tgg-test');
});

test('a task-specific model reaches the real provider request and evidence', async () => {
  const { state, config, project } = configuredState({ execution: { models: { research: 'research-model-2' } } });
  const fetchImpl = fakeFetch(() => response(200, {
    id: 'req-model',
    model: 'research-model-2',
    choices: [{ message: { content: modelPayload(documentContent()) } }],
    usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
  }));
  const [task] = dispatch(state, { projectId: project.id });
  const result = await executeTaskWithProvider(state, task.id, { config, fetchImpl });
  assert.equal(result.ok, true, result.message);
  assert.equal(fetchImpl.calls[0].body.model, 'research-model-2');
  assert.equal(result.artifact.execution.request.model, 'research-model-2');
  assert.equal(result.artifact.execution.model, 'research-model-2');
});

test('a provider task needs an independent model review before it completes', async () => {
  const { state, config, project } = configuredState();
  const fetchImpl = fakeFetch((count, call) => (authorOrReview(call) === 'review'
    ? openAiResponse(JSON.stringify({ approve: true, notes: 'Meets every criterion.', findings: ['Checked the schedule.'] }))
    : openAiResponse(modelPayload(documentContent()))));
  const [task] = dispatch(state, { projectId: project.id });
  assert.equal((await executeTaskWithProvider(state, task.id, { config, fetchImpl })).ok, true);
  const reviewed = await reviewTaskWithProvider(state, task.id, { config, fetchImpl });
  assert.equal(reviewed.ok, true, reviewed.message);
  assert.equal(task.status, 'completed');
  assert.equal(task.reviews.length, 1);
  assert.equal(task.reviews[0].reviewerId, task.reviewerId);
  assert.ok(task.reviews[0].execution);
  assert.equal(task.reviews[0].execution.role, 'review');
  assert.equal(task.reviews[0].execution.response.status, 200);
  assert.equal(typeof task.reviews[0].execution.latencyMs, 'number');
  assert.equal(state.usage.modelCalls, 2, 'author and reviewer are both real model calls');
  assert.equal(project.evidence.length, 1);
});

test('a secret echoed by a model is redacted before it reaches the artifact', async () => {
  const { state, config, project } = configuredState();
  const leaked = `${documentContent()}\n\nNote: the key is sk-test-secret-1234567890 and it should not be here.`;
  const fetchImpl = fakeFetch(() => openAiResponse(modelPayload(leaked)));
  const [task] = dispatch(state, { projectId: project.id });
  const result = await executeTaskWithProvider(state, task.id, { config, fetchImpl });
  assert.equal(result.ok, true, result.message);
  assert.equal(result.artifact.content.includes('sk-test-secret-1234567890'), false);
  assert.match(result.artifact.content, /\[redacted\]/);
  assert.equal(JSON.stringify(state).includes('sk-test-secret-1234567890'), false);
});

test('an authentication failure fails the task instead of inventing a result', async () => {
  const { state, config, project } = configuredState();
  const fetchImpl = fakeFetch(() => response(401, { error: 'bad key' }));
  const [task] = dispatch(state, { projectId: project.id });
  const result = await executeTaskWithProvider(state, task.id, { config, fetchImpl });
  assert.equal(result.ok, false);
  assert.match(result.message, /api\.auth/);
  assert.equal(task.status, 'failed');
  assert.equal(task.artifacts.length, 0);
  assert.equal(state.usage.modelCalls, 0);
  assert.equal(state.usage.failures, 1);
  assert.equal(state.agentStates[task.agentId].status, 'blocked');
});

test('a rate limit fails fast without hammering the provider', async () => {
  const { state, config, project } = configuredState();
  const fetchImpl = fakeFetch(() => response(429, { error: 'slow down' }));
  const [task] = dispatch(state, { projectId: project.id });
  const result = await executeTaskWithProvider(state, task.id, { config, fetchImpl, sleep: async () => {} });
  assert.equal(result.ok, false);
  assert.match(result.message, /api\.rate-limit/);
  assert.equal(fetchImpl.calls.length, 1);
});

test('timeouts retry the configured number of times and then fail honestly', async () => {
  const { state, config, project } = configuredState({ execution: { timeoutMs: 5, retryAttempts: 1 } });
  const fetchImpl = fakeFetch((count, call) => new Promise((resolve, reject) => {
    call.options.signal.addEventListener('abort', () => {
      const error = new Error('aborted');
      error.name = 'AbortError';
      reject(error);
    });
  }));
  const [task] = dispatch(state, { projectId: project.id });
  const result = await executeTaskWithProvider(state, task.id, { config, fetchImpl, sleep: async () => {} });
  assert.equal(result.ok, false);
  assert.match(result.message, /api\.timeout/);
  assert.equal(fetchImpl.calls.length, 2, 'one retry after the first timeout');
  assert.equal(task.status, 'failed');
});

test('cancellation returns work to its owner without a false failure', async () => {
  const { state, config, project } = configuredState();
  const controller = new AbortController();
  controller.abort();
  const [task] = dispatch(state, { projectId: project.id });
  const result = await executeTaskWithProvider(state, task.id, { config, fetchImpl: fakeFetch(() => openAiResponse('{}')), signal: controller.signal });
  assert.equal(result.ok, false);
  assert.equal(result.cancelled, true);
  assert.equal(task.status, 'assigned');
  assert.equal(task.artifacts.length, 0);
  assert.equal(state.agentStates[task.agentId].status, 'available');
  assert.ok(state.history.some((entry) => entry.type === 'task-cancelled'));
  assert.equal(CANCELLED_CODE, 'api.cancelled');
});

test('an unconfigured route blocks dispatch instead of running a fake provider', () => {
  const { state, project } = configuredState();
  syncProviders(state, { provider: 'tgg', apiKey: '', baseUrl: 'https://api.example/v1' });
  assert.equal(dispatch(state, { projectId: project.id }).length, 0);
});

test('a malformed model response is a failed task, not a completed one', async () => {
  const { state, config, project } = configuredState();
  const fetchImpl = fakeFetch(() => openAiResponse('Sure, here is a plan in prose.'));
  const [task] = dispatch(state, { projectId: project.id });
  const result = await executeTaskWithProvider(state, task.id, { config, fetchImpl });
  assert.equal(result.ok, false);
  assert.match(result.message, /api\.bad-request/);
  assert.equal(task.status, 'failed');
  assert.equal(task.artifacts.length, 0);
  assert.equal(project.evidence.length, 0);
});

test('the per-run model budget stops before an extra call', async () => {
  const { state, config, project } = configuredState();
  state.usage.budget.maxCallsPerRun = 0;
  const [task] = dispatch(state, { projectId: project.id });
  const result = await executeTaskWithProvider(state, task.id, { config, fetchImpl: fakeFetch(() => openAiResponse(modelPayload(documentContent()))) });
  assert.equal(result.ok, false);
  assert.match(result.message, /budget/i);
  assert.equal(task.status, 'blocked');
});

// -------------------------------------------------------------- run loop ---

test('a full document project runs through provider authoring and review to delivery', async () => {
  const { state, config, project } = configuredState({ execution: { pricing: { inputPerMTok: 0.5, outputPerMTok: 1.5 } } });
  const fetchImpl = fakeFetch((count, call) => (authorOrReview(call) === 'review'
    ? openAiResponse(JSON.stringify({ approve: true, notes: 'Approved after checking the task contract.' }), { prompt_tokens: 40, completion_tokens: 10 })
    : openAiResponse(modelPayload(documentContent()), { prompt_tokens: 100, completion_tokens: 50 })));
  const result = await runProjectWithProvider(state, project.id, { config, fetchImpl, sleep: async () => {} });
  assert.equal(result.ok, true, result.message);
  assert.equal(project.status, 'delivered');
  const tasks = state.tasks.filter((task) => task.projectId === project.id);
  assert.equal(tasks.filter((task) => task.status === 'completed').length, 8);
  assert.equal(tasks.flatMap((task) => task.artifacts).length, 8);
  assert.equal(project.evidence.length, 8);
  assert.equal(state.usage.modelCalls, 16, 'eight authors plus eight reviewers');
  assert.equal(state.usage.promptTokens, 8 * 100 + 8 * 40);
  assert.equal(state.usage.completionTokens, 8 * 50 + 8 * 10);
  assert.ok(state.usage.costUsd > 0);
  assert.equal(state.usage.localRuns, 0);
  assert.deepEqual(result.blockers, []);
  const snapshot = projectSnapshot(state, project.id);
  assert.equal(snapshot.percent, 100);
  assert.equal(snapshot.integration.checks.every((check) => check.pass), true);
});

test('a reviewer rejection returns the task and stops delivery', async () => {
  const { state, config, project } = configuredState();
  const fetchImpl = fakeFetch((count, call) => (authorOrReview(call) === 'review'
    ? openAiResponse(JSON.stringify({ approve: false, notes: 'The schedule is missing.' }))
    : openAiResponse(modelPayload(documentContent()))));
  const result = await runProjectWithProvider(state, project.id, { config, fetchImpl, sleep: async () => {}, maxSteps: 2 });
  assert.equal(result.ok, false);
  const research = state.tasks.find((task) => task.kind === 'research');
  assert.equal(research.status, 'assigned');
  assert.equal(research.reviews[0].approve, false);
  assert.match(research.corrections[0], /schedule/);
  assert.equal(project.status, 'in-production');
});

test('the run controller aborts a live run and reports it as cancellation', () => {
  const controller = createRunController();
  const signal = controller.begin();
  assert.equal(controller.active, true);
  assert.equal(controller.abort(), true);
  assert.equal(signal.aborted, true);
  assert.equal(controller.active, false);
  assert.equal(controller.abort(), false);
});
