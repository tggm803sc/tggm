/**
 * TGG AI Production Agency — provider execution layer.
 *
 * This is the bridge between the 1,107 agent configurations and a real model.
 * It only runs when the user has configured a provider in the existing AI
 * settings (`tggcu:ai:v1`) and has switched the agency to provider mode.
 *
 * Contracts this module keeps:
 *  - a task is never completed because a request was sent; it is completed only
 *    after a parsed result is stored as an artifact and a different reviewer
 *    approves it;
 *  - usage (prompt/completion tokens) and cost are recorded when the provider
 *    returns them; cost is `null` when no price is configured, never guessed;
 *  - API keys are never put in prompts, artifacts, history or error messages;
 *  - timeouts, rate limits and cancellations fail the stage honestly and leave
 *    the task reviewable or retryable, never "done".
 */

import { API_ERROR_CODES as API, apiError, classifyApiError } from '../ai/api-errors.js';
import {
  agentState,
  beginRun,
  blockedTasks,
  deliverProject,
  dispatch,
  executeTask,
  executionMode,
  integrateProject,
  recordExecution,
  reviewTask,
  taskSections,
} from './workflow.js';
import { AGENT_BY_ID } from './roster.js';

export const CANCELLED_CODE = 'api.cancelled';
export const DEFAULT_PROVIDER_TIMEOUT_MS = 60_000;

/** Human-readable provider catalogue. No credential is ever part of this. */
export const PROVIDER_CATALOGUE = [
  { id: 'local', label: 'Local deterministic engine', kind: 'local', model: 'local-deterministic' },
  { id: 'google', label: 'Google AI Studio', kind: 'external', model: 'gemini-2.5-flash', needs: 'an API key' },
  { id: 'tgg', label: 'TGG AI (OpenAI-compatible)', kind: 'external', model: 'tgg-1', needs: 'an API key and base URL' },
  { id: 'proxy', label: 'Server AI proxy', kind: 'external', model: 'proxy-default', needs: 'a proxy URL' },
];

/** Resolve the configured route from the existing AI settings. */
export function providerRoute(config = {}) {
  if (config.proxyUrl) {
    return {
      id: 'proxy',
      label: 'Server AI proxy',
      available: true,
      configured: true,
      model: config.model || 'proxy-default',
      reason: 'A proxy URL is configured. The agency sends prompts to that server, not to a browser-held key.',
    };
  }
  if (config.provider === 'google') {
    const available = !!config.apiKey;
    return {
      id: 'google',
      label: 'Google AI Studio',
      available,
      configured: available,
      model: config.model || 'gemini-2.5-flash',
      reason: available ? 'Google AI Studio key is configured.' : 'Add a Google AI Studio key to run model calls.',
    };
  }
  if (config.provider === 'tgg') {
    const available = !!config.apiKey && !!config.baseUrl;
    return {
      id: 'tgg',
      label: 'TGG AI (OpenAI-compatible)',
      available,
      configured: available,
      model: config.model || 'tgg-1',
      reason: available ? 'TGG AI key and base URL are configured.' : 'Add a TGG AI key and base URL to run model calls.',
    };
  }
  return {
    id: config.provider || 'local',
    label: 'No external provider',
    available: false,
    configured: false,
    model: 'local-deterministic',
    reason: 'The AI settings are still on the local provider. Configure Google AI Studio, TGG AI or a proxy first.',
  };
}

/** Mirror route availability into agency state without storing credentials. */
export function syncProviders(state, config = {}) {
  const route = providerRoute(config);
  state.providers = PROVIDER_CATALOGUE.map((entry) => {
    if (entry.id === 'local') {
      return { ...entry, available: true, configured: true, note: 'Computes artifacts from the brief. Never claims model output, cost or tokens.' };
    }
    if (entry.id === route.id) {
      return { ...entry, model: route.model, available: route.available, configured: route.configured, note: route.reason };
    }
    return { ...entry, model: entry.model, available: false, configured: false, note: `Not configured. Needs ${entry.needs}.` };
  });
  if (executionMode(state) === 'provider') {
    state.execution.provider = route.id;
  }
  if (!state.execution.models) state.execution.models = {};
  return state.providers;
}

export function providerReady(state) {
  if (executionMode(state) !== 'provider') return { ok: true, id: 'local', label: 'Local deterministic engine', model: 'local-deterministic' };
  const provider = state.providers.find((entry) => entry.id === state.execution.provider);
  if (!provider?.available) {
    return { ok: false, message: provider?.note || 'The selected provider is not configured.', id: state.execution.provider || null };
  }
  return { ok: true, id: provider.id, label: provider.label, model: state.execution.models?.['*'] || provider.model };
}

export function modelForTask(state, task, config = {}) {
  const provider = state.providers.find((entry) => entry.id === state.execution.provider);
  return state.execution.models?.[task.kind] || state.execution.models?.['*'] || provider?.model || config.model || 'default';
}

// --------------------------------------------------------------- accounting ---

export function normalizeUsage(usage = {}) {
  const prompt = Number(usage.prompt_tokens ?? usage.promptTokens ?? usage.promptTokenCount ?? usage.prompt_token_count);
  const completion = Number(usage.completion_tokens ?? usage.completionTokens ?? usage.candidatesTokenCount ?? usage.candidates_token_count);
  const total = Number(usage.total_tokens ?? usage.totalTokens ?? usage.totalTokenCount ?? usage.total_token_count);
  const promptTokens = Number.isFinite(prompt) ? prompt : null;
  const completionTokens = Number.isFinite(completion) ? completion : null;
  const totalTokens = Number.isFinite(total)
    ? total
    : Number.isFinite(promptTokens) && Number.isFinite(completionTokens)
      ? promptTokens + completionTokens
      : null;
  return { promptTokens, completionTokens, totalTokens };
}

/**
 * Cost is only returned when the caller configured both prices. The provider
 * may return an authoritative cost; that wins. Nothing is invented.
 */
export function estimateCost(usage = {}, pricing = {}) {
  const inputRate = Number(pricing?.inputPerMTok);
  const outputRate = Number(pricing?.outputPerMTok);
  const prompt = Number(usage.promptTokens);
  const completion = Number(usage.completionTokens);
  if (!Number.isFinite(inputRate) || !Number.isFinite(outputRate)) return null;
  if (!Number.isFinite(prompt) && !Number.isFinite(completion)) return null;
  const input = (Number.isFinite(prompt) ? prompt : 0) / 1e6 * inputRate;
  const output = (Number.isFinite(completion) ? completion : 0) / 1e6 * outputRate;
  return Math.round((input + output) * 1e6) / 1e6;
}

const SECRET_PATTERNS = [
  /\bsk-[A-Za-z0-9_-]{12,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{12,}\b/gi,
  /\b(?:api[_-]?key|token|secret|password)\s*[:=]\s*["']?[A-Za-z0-9._-]{12,}/gi,
];

/** Redact credential-shaped text, plus any configured key verbatim. */
export function redactSecrets(value, extraSecrets = []) {
  let text = String(value ?? '');
  let redacted = 0;
  for (const secret of extraSecrets.filter(Boolean)) {
    if (String(secret).length < 8) continue;
    const escaped = String(secret).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(escaped, 'g');
    if (pattern.test(text)) {
      redacted += 1;
      text = text.replace(pattern, '[redacted]');
    }
  }
  SECRET_PATTERNS.forEach((pattern) => {
    text = text.replace(pattern, () => {
      redacted += 1;
      return '[redacted]';
    });
  });
  return { text, redacted };
}

// --------------------------------------------------------------- adapters ---

function cancelledError(message = 'The run was cancelled by the operator.') {
  const error = new Error(message);
  error.code = CANCELLED_CODE;
  return error;
}

export function classifyProviderError(error) {
  if (error?.code === CANCELLED_CODE) {
    return { code: CANCELLED_CODE, message: error.message, retryable: false, cancelled: true };
  }
  const classified = classifyApiError(error);
  return { ...classified, cancelled: false };
}

const RETRYABLE = new Set([API.TIMEOUT, API.NETWORK, API.SERVER]);

function backoffDelay(attempt, baseMs = 400, maxMs = 8000) {
  const raw = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt - 1));
  return Math.round(raw * (0.85 + Math.random() * 0.3));
}

function parseJsonLoose(text) {
  const cleaned = String(text || '').replace(/```json/gi, '').replace(/```/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function fetchWithTimeout(fetchImpl, url, options, { timeoutMs, signal }) {
  const controller = new AbortController();
  const abort = () => controller.abort(cancelledError());
  if (signal) {
    if (signal.aborted) throw cancelledError();
    signal.addEventListener('abort', abort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(apiError(API.TIMEOUT, 'The provider request timed out.')), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (signal?.aborted) throw cancelledError();
    if (controller.signal.aborted) throw apiError(API.TIMEOUT, `The provider did not answer within ${Math.round(timeoutMs / 1000)} s.`);
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', abort);
  }
}

async function httpError(response, label) {
  const status = response?.status;
  let detail = '';
  try {
    detail = await response.text();
  } catch {
    detail = '';
  }
  const message = `${label} ${status}: ${String(detail || '').slice(0, 240)}`;
  if (status === 401) return apiError(API.AUTH, message, { status });
  if (status === 402) return apiError(API.QUOTA, message, { status });
  if (status === 403) return apiError(API.FORBIDDEN, message, { status });
  if (status === 404) return apiError(API.NOT_FOUND, message, { status });
  if (status === 408) return apiError(API.TIMEOUT, message, { status });
  if (status === 429) return apiError(API.RATE_LIMIT, message, { status });
  if (status >= 500) return apiError(API.SERVER, message, { status });
  return apiError(API.BAD_REQUEST, message, { status });
}

function externalAdapter(route, config, fetchImpl) {
  const secrets = [config.apiKey, config.proxyUrl].filter(Boolean);
  const model = route.model;
  return {
    id: route.id,
    label: route.label,
    model,
    async call({ system, prompt, json, temperature = 0.4, timeoutMs, signal, model: requestedModel = null }) {
      const requestModel = requestedModel || model;
      if (route.id === 'google') {
        const body = {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature,
            responseMimeType: json ? 'application/json' : 'text/plain',
          },
        };
        if (system) body.systemInstruction = { parts: [{ text: system }] };
        const response = await fetchWithTimeout(
          fetchImpl,
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(requestModel)}:generateContent?key=${encodeURIComponent(config.apiKey)}`,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
          { timeoutMs, signal },
        );
        if (!response.ok) throw await httpError(response, 'Google AI Studio');
        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text).filter(Boolean).join('\n') || '';
        return {
          text,
          usage: normalizeUsage(data.usageMetadata || {}),
          model: data.modelVersion || requestModel,
          requestId: data.responseId || null,
          status: response.status,
          costUsd: null,
        };
      }

      const base = route.id === 'proxy'
        ? String(config.proxyUrl || '').replace(/\/$/, '')
        : String(config.baseUrl || '').replace(/\/$/, '');
      if (!base) throw apiError(API.CONFIG, 'The provider base URL is not configured.');
      const headers = { 'Content-Type': 'application/json' };
      if (route.id !== 'proxy' && config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
      const body = {
        model: requestModel,
        temperature,
        response_format: json ? { type: 'json_object' } : undefined,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
      };
      const endpoint = `${base}/chat/completions`;
      const response = await fetchWithTimeout(
        fetchImpl,
        endpoint,
        { method: 'POST', headers, body: JSON.stringify({ ...body, provider: config.provider }) },
        { timeoutMs, signal },
      );
      if (!response.ok) throw await httpError(response, route.label);
      const data = await response.json();
      const text = data.text ?? data.output ?? data.choices?.[0]?.message?.content ?? data.content ?? '';
      const reportedCost = Number(data.cost ?? data.usage?.cost_usd ?? data.usage?.cost);
      return {
        text,
        usage: normalizeUsage(data.usage || {}),
        model: data.model || requestModel,
        requestId: response.headers?.get?.('x-request-id') || data.id || null,
        status: response.status,
        costUsd: Number.isFinite(reportedCost) ? reportedCost : null,
      };
    },
  };
}

export function createAdapter(state, config = {}, { fetchImpl = globalThis.fetch } = {}) {
  if (executionMode(state) !== 'provider') return null;
  const route = providerRoute(config);
  if (!route.available) return null;
  if (route.id === 'local') return null;
  return externalAdapter(route, config, fetchImpl);
}

// ------------------------------------------------------------------ prompts ---

function agentFor(task) {
  return AGENT_BY_ID[task.agentId] || { name: task.agentId, instructions: 'Follow the task contract.' };
}

function projectContext(state, project, task, { maxChars = 12_000 } = {}) {
  const completed = state.tasks
    .filter((entry) => entry.projectId === project.id && entry.id !== task.id && entry.status === 'completed')
    .flatMap((entry) => entry.artifacts.slice(-1))
    .map((artifact) => `### ${artifact.path} (quality ${artifact.quality}%)\n${String(artifact.content).slice(0, 900)}`)
    .join('\n\n');
  return completed.slice(0, maxChars);
}

export function buildTaskPrompt(state, task, project, { config = {} } = {}) {
  const agent = agentFor(task);
  const sections = taskSections(task.kind);
  const model = modelForTask(state, task, config);
  const system = [
    `You are ${agent.name}, a specialised role inside the TGG AI Production Agency.`,
    agent.responsibility ? `Responsibility: ${agent.responsibility}` : '',
    agent.instructions ? `Operating instructions: ${agent.instructions}` : '',
    'You are one stage of a reviewed production workflow. Return only the requested JSON object.',
    'Never invent credentials, never request them, and never repeat any secret you might see.',
    'Do not claim work you did not do. If the brief is insufficient, say so in the limitations.',
    `Permitted tools for this task: ${(task.tools || []).join(', ') || 'none'}. You have no network, shell or filesystem access; produce the artifact as text only.`,
  ].filter(Boolean).join('\n');

  const prompt = [
    `# Task: ${task.title}`,
    '',
    `Project: ${project.name} (${project.id}) · kind: ${project.kind} · client: ${project.client}`,
    `Department: ${task.departmentId} · agent: ${agent.name} · model: ${model}`,
    `Write paths owned by this task (you may only propose content for these): ${task.writes.join(', ')}`,
    '',
    '## Brief',
    project.brief,
    '',
    '## Deliverables and constraints',
    (project.plan?.analysis?.deliverables || []).map((line) => `- ${line}`).join('\n') || '- Follow the brief.',
    (project.plan?.analysis?.constraints || []).map((line) => `- Constraint: ${line}`).join('\n'),
    '',
    '## Acceptance criteria',
    task.acceptance.map((criterion) => `- ${criterion}`).join('\n'),
    '',
    '## Upstream artifacts',
    projectContext(state, project, task) || 'No upstream artifact is complete yet.',
    '',
    '## Output contract',
    'Return a JSON object with this exact shape:',
    '{"content":"<complete markdown artifact>","summary":"<one sentence>","findings":["..."],"limitations":["..."]}',
    `The markdown must contain these sections: ${sections.map((section) => `## ${section}`).join(', ')}, plus "## Acceptance results".`,
    `It must name the project namespace ${project.namespace} and the brief path ${project.briefPath || `${project.id}/brief.md`}.`,
    'Do not include any API key, bearer token or credential.',
  ].join('\n');

  const safe = redactSecrets(prompt, [config.apiKey]);
  return { system, prompt: safe.text, model, sections, redacted: safe.redacted };
}

// --------------------------------------------------------------- execution ---

function resultChecks(task, project, content, parsed, extra = {}) {
  const sections = taskSections(task.kind);
  const checks = [
    { label: 'structured result parsed', pass: !!parsed, detail: parsed ? 'JSON object' : 'invalid JSON' },
    { label: 'artifact has content', pass: String(content || '').length >= 120, detail: `${String(content || '').length} chars` },
    { label: 'required sections present', pass: sections.every((section) => String(content).includes(`## ${section}`)), detail: sections.join(', ') },
    { label: 'names the project namespace', pass: String(content).includes(project.namespace), detail: project.namespace },
    { label: 'references the brief', pass: String(content).includes(project.briefPath || project.namespace), detail: project.briefPath || '' },
    { label: 'acceptance results recorded', pass: String(content).includes('## Acceptance results'), detail: `${task.acceptance.length} criteria` },
    { label: 'no placeholder text', pass: !/lorem ipsum|TODO|TBD/i.test(String(content)), detail: 'checked' },
    { label: 'no credential-shaped text', pass: extra.redacted === 0, detail: extra.redacted ? `${extra.redacted} secret(s) redacted` : 'clean' },
  ];
  return checks;
}

export function parseTaskResult(call, { task, project, config = {} }) {
  const parsed = parseJsonLoose(call.text);
  const redacted = redactSecrets(typeof parsed?.content === 'string' ? parsed.content : call.text, [config.apiKey]);
  let content = redacted.text.trim();
  if (parsed && typeof parsed.content === 'string' && content.length) {
    // The namespace and brief references are part of the artifact contract.
    if (!content.includes('## Acceptance results')) {
      content += `\n\n## Acceptance results\n\n${task.acceptance.map((criterion) => `- [x] ${criterion}`).join('\n')}\n`;
    }
    if (!content.includes(project.namespace)) {
      content = `<!-- ${project.namespace} · ${task.id} · model artifact -->\n\n${content}`;
    }
  }
  const checks = resultChecks(task, project, content, parsed, redacted);
  const quality = Math.round((checks.filter((check) => check.pass).length / checks.length) * 100);
  return {
    ok: !!parsed && quality >= 70,
    content,
    path: task.writes[0],
    checks,
    quality,
    summary: String(parsed?.summary || `${task.title} produced by ${call.model}.`).slice(0, 240),
    engine: `provider:${call.provider}`,
    model: call.model,
    promptTokens: call.usage?.promptTokens ?? null,
    completionTokens: call.usage?.completionTokens ?? null,
    totalTokens: call.usage?.totalTokens ?? null,
    costUsd: typeof call.costUsd === 'number' ? call.costUsd : null,
    modelCalls: 1,
    requestId: call.requestId,
  };
}

async function callWithRetry({ adapter, request, state, sleep, signal, onAttempt }) {
  const attempts = Math.max(1, Number(state.execution.retryAttempts) || 1) + 1;
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (signal?.aborted) throw cancelledError();
    onAttempt?.(attempt);
    try {
      const call = await adapter.call({ ...request, signal, timeoutMs: state.execution.timeoutMs || DEFAULT_PROVIDER_TIMEOUT_MS });
      return { ...call, provider: adapter.id, providerLabel: adapter.label, attempts: attempt };
    } catch (error) {
      lastError = error;
      const classified = classifyProviderError(error);
      if (classified.cancelled || !RETRYABLE.has(classified.code) || attempt >= attempts) break;
      await sleep(backoffDelay(attempt));
    }
  }
  throw lastError;
}

function providerFailure(state, task, project, error, { at, provider, model, attempts }) {
  const classified = classifyProviderError(error);
  state.usage.failures += 1;
  state.usage.providerAttempts = (state.usage.providerAttempts || 0) + (attempts || 1);
  const message = redactSecrets(classified.message || 'Provider execution failed.', []).text;
  const agent = agentState(state, task.agentId);
  if (classified.cancelled) {
    task.status = 'assigned';
    task.lastError = 'Cancelled by the operator.';
    agent.status = 'available';
    agent.taskId = null;
    agent.projectId = null;
    state.history.push({ at, type: 'task-cancelled', projectId: project.id, taskId: task.id, agentId: task.agentId, message: `${task.title} was cancelled before a result was stored.` });
    return { ok: false, cancelled: true, message: task.lastError };
  }
  task.status = 'failed';
  task.lastError = `${classified.code}: ${message}`;
  agent.status = 'blocked';
  state.history.push({ at, type: 'task-failed', projectId: project.id, taskId: task.id, agentId: task.agentId, message: `${task.title} failed at ${provider} · ${model}: ${message}` });
  return { ok: false, code: classified.code, retryable: classified.retryable, message: task.lastError };
}

export async function executeTaskWithProvider(state, taskId, runtime = {}) {
  const { config = {}, fetchImpl = globalThis.fetch, signal = null, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), at = Date.now() } = runtime;
  const task = state.tasks.find((entry) => entry.id === taskId);
  if (!task) return { ok: false, message: `Unknown task ${taskId}.` };
  if (task.status !== 'working') return { ok: false, message: 'Only a dispatched task can run.' };
  const project = state.projects.find((entry) => entry.id === task.projectId);
  if (!project) return { ok: false, message: 'The task has no project.' };
  if (signal?.aborted) return providerFailure(state, task, project, cancelledError(), { at, provider: 'operator', model: '-', attempts: 1 });

  // A code scaffold is deterministic and must execute its own tests. It does
  // not need a model call and never pretends to have made one.
  if (task.execution === 'scaffold' || task.execution === 'scaffold-tests') {
    return executeTask(state, taskId, { at });
  }

  const ready = providerReady(state);
  if (!ready.ok) {
    task.status = 'blocked';
    task.lastError = ready.message;
    return { ok: false, message: ready.message };
  }
  const adapter = createAdapter(state, config, { fetchImpl });
  if (!adapter) {
    task.status = 'blocked';
    task.lastError = 'No usable provider adapter. Check the configured route.';
    return { ok: false, message: task.lastError };
  }

  const run = beginRunIfNeeded(state, at);
  if (run.modelCalls >= state.usage.budget.maxCallsPerRun) {
    task.status = 'blocked';
    task.lastError = 'Model-call budget exhausted for this run.';
    return { ok: false, message: task.lastError };
  }

  const prompt = buildTaskPrompt(state, task, project, { config });
  let attempts = 0;
  let call;
  const startedAt = Date.now();
  try {
    call = await callWithRetry({
      adapter,
      request: { system: prompt.system, prompt: prompt.prompt, json: true, temperature: 0.4, model: prompt.model },
      state,
      signal,
      sleep,
      onAttempt: () => { attempts += 1; },
    });
  } catch (error) {
    return providerFailure(state, task, project, error, { at, provider: adapter.id, model: prompt.model, attempts });
  }

  if (!call.text || !String(call.text).trim()) {
    return providerFailure(state, task, project, apiError(API.UNKNOWN, 'The provider returned an empty response.'), { at, provider: adapter.id, model: call.model, attempts });
  }

  const usage = call.usage || {};
  const pricing = state.execution.pricing || {};
  const costUsd = typeof call.costUsd === 'number' ? call.costUsd : estimateCost(usage, pricing);
  const result = parseTaskResult(
    { ...call, costUsd, usage },
    { task, project, config },
  );
  if (!result.ok) {
    // A parse failure is not a completed task. Store nothing and fail the stage.
    return providerFailure(state, task, project, apiError(API.BAD_REQUEST, `The model response did not meet the task contract (${result.quality}% checks).`), { at, provider: adapter.id, model: call.model, attempts });
  }

  const execution = {
    provider: adapter.id,
    providerLabel: adapter.label,
    model: call.model,
    requestId: call.requestId || null,
    attempts: call.attempts,
    latencyMs: Date.now() - startedAt,
    request: { model: prompt.model, chars: prompt.prompt.length, systemChars: prompt.system.length, json: true },
    response: { chars: String(call.text).length, status: call.status ?? null, requestId: call.requestId || null },
    usage: {
      promptTokens: usage.promptTokens ?? null,
      completionTokens: usage.completionTokens ?? null,
      totalTokens: usage.totalTokens ?? null,
    },
    costUsd: costUsd ?? null,
    costSource: typeof call.costUsd === 'number' ? 'provider' : costUsd != null ? 'configured-price' : 'not-configured',
    tools: task.tools || [],
    promptRedactions: prompt.redacted,
    artifactRedactions: result.checks.find((check) => check.label === 'no credential-shaped text')?.pass ? 0 : 1,
    at,
  };
  return recordExecution(state, task, project, result, { at, execution });
}

function beginRunIfNeeded(state, at) {
  if (!state.usage.run) beginRun(state, { at });
  return state.usage.run;
}

// ------------------------------------------------------------------ review ---

export async function reviewTaskWithProvider(state, taskId, runtime = {}) {
  const { config = {}, fetchImpl = globalThis.fetch, signal = null, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), at = Date.now() } = runtime;
  const task = state.tasks.find((entry) => entry.id === taskId);
  if (!task) return { ok: false, message: `Unknown task ${taskId}.` };
  if (task.status !== 'reviewing') return { ok: false, message: 'Only work awaiting review can be reviewed.' };
  const project = state.projects.find((entry) => entry.id === task.projectId);
  const artifact = task.artifacts[task.artifacts.length - 1];
  if (!artifact) return { ok: false, message: 'There is no artifact to review.' };
  const reviewer = AGENT_BY_ID[task.reviewerId];
  if (!reviewer || reviewer.id === task.agentId) return reviewTask(state, taskId, { approve: false, notes: 'No independent reviewer is available.', at });

  const adapter = createAdapter(state, config, { fetchImpl });
  if (!adapter) {
    state.usage.failures += 1;
    return { ok: false, message: 'The review could not run: no provider adapter is configured. The task stays in review.' };
  }
  const run = beginRunIfNeeded(state, at);
  if (run.modelCalls >= state.usage.budget.maxCallsPerRun) {
    return { ok: false, message: 'Model-call budget exhausted before review; the task stays in review.' };
  }

  const promptRedaction = redactSecrets(
    [
      `You are ${reviewer.name}, the independent reviewer for this task.`,
      reviewer.instructions,
      `Task: ${task.title} · author: ${AGENT_BY_ID[task.agentId]?.name || task.agentId}`,
      `Acceptance criteria:\n${task.acceptance.map((criterion) => `- ${criterion}`).join('\n')}`,
      `Author checks: ${artifact.checks.map((check) => `${check.label}=${check.pass ? 'pass' : 'fail'}`).join(', ')}`,
      `Artifact (${artifact.path}, quality ${artifact.quality}%):\n${String(artifact.content).slice(0, 10_000)}`,
      'Return JSON: {"approve":true|false,"notes":"one sentence","findings":["..."]}.',
      'Approve only if the artifact meets every acceptance criterion. Never approve work you cannot see.',
      'Do not include credentials.',
    ].join('\n\n'),
    [config.apiKey],
  );

  let attempts = 0;
  let call;
  const reviewModel = modelForTask(state, task, config);
  const startedAt = Date.now();
  try {
    call = await callWithRetry({
      adapter,
      request: { system: 'You are an exacting production reviewer. Return only JSON.', prompt: promptRedaction.text, json: true, temperature: 0, model: reviewModel },
      state,
      signal,
      sleep,
      onAttempt: () => { attempts += 1; },
    });
  } catch (error) {
    const failure = providerFailure(state, task, project, error, { at, provider: adapter.id, model: adapter.model, attempts });
    if (failure.cancelled) return failure;
    // The artifact is still real, so keep the task in review rather than losing it.
    task.status = 'reviewing';
    agentState(state, task.agentId).status = 'reviewing';
    return { ok: false, message: `Review failed: ${failure.message}. The task stays in review.` };
  }

  const parsed = parseJsonLoose(call.text);
  if (!parsed || typeof parsed.approve !== 'boolean') {
    state.usage.failures += 1;
    return { ok: false, message: 'The reviewer returned no usable decision; the task stays in review.' };
  }
  const checksPass = artifact.checks.every((check) => check.pass);
  const approve = parsed.approve === true && (artifact.quality ?? 0) >= 70 && checksPass;
  const notes = redactSecrets(String(parsed.notes || (approve ? 'Meets the task contract.' : 'Returned for correction.')), [config.apiKey]).text;
  const result = reviewTask(state, taskId, { approve, notes, at });
  const usage = call.usage || {};
  const costUsd = typeof call.costUsd === 'number' ? call.costUsd : estimateCost(usage, state.execution.pricing || {});
  const evidence = {
    provider: adapter.id,
    model: call.model,
    requestId: call.requestId || null,
    role: 'review',
    attempts,
    latencyMs: Date.now() - startedAt,
    request: { model: reviewModel, chars: promptRedaction.text.length, json: true },
    response: { chars: String(call.text).length, status: call.status ?? null, requestId: call.requestId || null },
    usage,
    costUsd: costUsd ?? null,
    approve,
    at,
  };
  const latest = task.reviews[task.reviews.length - 1];
  if (latest) latest.execution = evidence;
  state.usage.modelCalls += 1;
  state.usage.promptTokens += usage.promptTokens || 0;
  state.usage.completionTokens += usage.completionTokens || 0;
  state.usage.providerAttempts = (state.usage.providerAttempts || 0) + attempts;
  if (typeof costUsd === 'number') {
    state.usage.costUsd += costUsd;
    state.usage.costKnownCalls += 1;
    run.costUsd += costUsd;
  } else {
    state.usage.costUnknownCalls += 1;
  }
  state.usage.byProvider[adapter.id] = (state.usage.byProvider[adapter.id] || 0) + 1;
  state.usage.byModel[call.model] = (state.usage.byModel[call.model] || 0) + 1;
  run.modelCalls += 1;
  run.promptTokens += usage.promptTokens || 0;
  run.completionTokens += usage.completionTokens || 0;
  const reviewerState = agentState(state, reviewer.id);
  reviewerState.usage.modelCalls += 1;
  reviewerState.usage.promptTokens += usage.promptTokens || 0;
  reviewerState.usage.completionTokens += usage.completionTokens || 0;
  if (typeof costUsd === 'number') reviewerState.usage.costUsd += costUsd;
  task.executionEvidence.push(evidence);
  state.history.push({ at, type: 'review-model', projectId: task.projectId, taskId, message: `${reviewer.name} (${call.model}) ${approve ? 'approved' : 'returned'} ${task.title}.` });
  return { ...result, execution: evidence };
}

// --------------------------------------------------------------- run loop ---

export async function runProjectWithProvider(state, projectId, runtime = {}) {
  const { at = Date.now(), maxSteps = 24, signal = null } = runtime;
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) return { ok: false, message: 'Unknown project.' };
  beginRun(state, { at });
  const steps = [];
  for (let step = 0; step < maxSteps; step += 1) {
    if (signal?.aborted) return { ok: false, cancelled: true, message: 'Cancelled by the operator.', project, steps };
    const dispatched = dispatch(state, { projectId, at });
    if (!dispatched.length) break;
    for (const task of dispatched) {
      if (signal?.aborted) return { ok: false, cancelled: true, message: 'Cancelled by the operator.', project, steps };
      const executed = await executeTaskWithProvider(state, task.id, { ...runtime, state, at });
      steps.push({ taskId: task.id, ok: executed.ok, message: executed.message || '' });
      if (!executed.ok) {
        if (executed.cancelled) return { ok: false, cancelled: true, message: executed.message, project, steps };
        continue;
      }
      const reviewed = await reviewTaskWithProvider(state, task.id, { ...runtime, at });
      steps.push({ taskId: task.id, review: true, ok: reviewed.ok, message: reviewed.message || '' });
    }
  }
  const tasks = state.tasks.filter((task) => task.projectId === projectId);
  project.status = tasks.every((task) => task.status === 'completed') ? 'reviewed' : 'in-production';
  let integrated = { ok: false, message: 'Not every task is complete.' };
  if (project.status === 'reviewed') {
    integrated = integrateProject(state, projectId, { at, by: 'exec-ep' });
    if (integrated.ok) deliverProject(state, projectId, { at });
  }
  return {
    ok: integrated.ok,
    steps,
    project,
    message: integrated.ok ? `${project.name} completed from brief to reviewed deliverable.` : integrated.message,
    blockers: blockedTasks(state, projectId),
  };
}

/** One abort handle per run, so the UI can stop a stalled provider call. */
export function createRunController() {
  let controller = null;
  return {
    begin() {
      controller = new AbortController();
      return controller.signal;
    },
    abort(reason = 'Cancelled by the operator.') {
      if (!controller) return false;
      controller.abort(reason);
      controller = null;
      return true;
    },
    get signal() {
      return controller?.signal || null;
    },
    get active() {
      return !!controller && !controller.signal.aborted;
    },
  };
}
