/**
 * AI providers.
 *
 * Keys are entered by the user at runtime and stored only in this browser's
 * localStorage. Nothing is hardcoded, committed or sent anywhere except the
 * provider the user selects. `local` needs no key and still drives the whole
 * studio through the deterministic planner.
 */
import { app, saveAiPrefs } from '../core/state.js';
import { API_ERROR_CODES as API, apiCodeForStatus, apiError, classifyApiError } from './api-errors.js';
import { RATE_LIMIT_DEFAULT_MS, parseRetryAfter, rateLimiter } from './rate-limit.js';
import { RETRY_BASE_MS, RETRY_MAX_MS, withRetry } from './retry.js';
import { callLocalChat, discoverLocalModels, normalizeLocalEndpoint } from './local-endpoint.js';
import { recordModelUsage } from './model-usage.js';
import { externalAiAllowed } from '../integrations/revisit-consent.js';

export const PROVIDERS = {
  local: {
    label: 'TGG Local Engine',
    hint: 'On-device director. No key, no network, always available.',
    needsKey: false,
  },
  'local-endpoint': {
    label: 'Local / TGG endpoint',
    hint: 'OpenAI-compatible local inference. No API key is requested or sent.',
    needsKey: false,
  },
  google: {
    label: 'Google AI Studio',
    hint: 'Gemini via the Google AI Studio API key.',
    needsKey: true,
    keyUrl: 'https://aistudio.google.com/app/apikey',
  },
  tgg: {
    label: 'TGG AI',
    hint: 'Your TGG AI endpoint (OpenAI-compatible chat completions).',
    needsKey: true,
  },
};

export function providerReady(provider = app.ai.provider) {
  if (provider === 'local') return true;
  if (provider === 'local-endpoint') return normalizeLocalEndpoint(app.ai.localEndpoint).ok;
  if (app.ai.proxyUrl) return true;
  if (provider === 'google') return !!app.ai.apiKey;
  if (provider === 'tgg') return !!app.ai.apiKey && !!app.ai.baseUrl;
  return false;
}

export function setProvider(patch) {
  Object.assign(app.ai, patch);
  saveAiPrefs();
  return app.ai;
}

export function providerStatus() {
  const name = PROVIDERS[app.ai.provider]?.label || app.ai.provider;
  if (app.ai.provider === 'local') return `${name} · ready`;
  if (app.ai.provider === 'local-endpoint') {
    return providerReady() ? `${name} · ${app.ai.localModel || 'discover a model'}` : `${name} · add a local endpoint in Settings`;
  }
  if (!providerReady()) return `${name} · not configured`;
  if (!externalAiAllowed()) return `${name} · external AI consent required`;
  return `${name} · ${app.ai.model || 'default model'}`;
}

function stripDataUrl(dataUrl) {
  const match = /^data:([^;]+);base64,(.*)$/.exec(dataUrl || '');
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function rateLimitError(waitMs) {
  const error = apiError(API.RATE_LIMIT, `Rate limited; retry in ${Math.ceil(waitMs / 1000)} s.`, { status: 429 });
  error.retryAfterMs = waitMs;
  return error;
}

/** Turn a non-ok response into a coded error, pausing the provider on 429. */
async function httpError(res, label) {
  if (res.status === 429) {
    const wait = parseRetryAfter(res.headers?.get?.('Retry-After')) ?? RATE_LIMIT_DEFAULT_MS;
    rateLimiter.block(app.ai.provider, wait);
    return rateLimitError(wait);
  }
  const detail = await res.text().catch(() => '');
  return apiError(apiCodeForStatus(res.status), `${label} ${res.status}: ${detail.slice(0, 240)}`, { status: res.status });
}

async function callProxy(payload) {
  const res = await fetch(app.ai.proxyUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, provider: app.ai.provider, model: app.ai.model }),
  });
  if (!res.ok) throw await httpError(res, 'AI proxy');
  const data = await res.json();
  return data.text ?? data.output ?? data.content ?? '';
}

async function callGoogle({ system, prompt, images = [], json, temperature }) {
  if (!app.ai.apiKey) throw apiError(API.CONFIG, 'Add your Google AI Studio key in Settings.');
  const model = app.ai.model || 'gemini-2.5-flash';
  const parts = [{ text: prompt }];
  images.forEach((image) => {
    const parsed = stripDataUrl(image);
    if (parsed) parts.push({ inline_data: { mime_type: parsed.mimeType, data: parsed.data } });
  });
  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: temperature ?? app.ai.creativity ?? 0.7,
      responseMimeType: json ? 'application/json' : 'text/plain',
    },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(app.ai.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) throw await httpError(res, 'Google AI Studio');
  const data = await res.json();
  const usage = data.usageMetadata || {};
  recordModelUsage({
    modelId: model,
    task: 'studio',
    source: 'external',
    inputTokens: usage.promptTokenCount,
    outputTokens: usage.candidatesTokenCount,
    totalTokens: usage.totalTokenCount,
    costUsd: null,
    status: 'ok',
  });
  const candidate = data.candidates?.[0];
  return candidate?.content?.parts?.map((p) => p.text).filter(Boolean).join('\n') || '';
}

async function callLocalEndpoint({ system, prompt, images = [], json, temperature }) {
  const result = await callLocalChat({
    baseUrl: app.ai.localEndpoint,
    model: app.ai.localModel || app.ai.model || 'local-model',
    prompt,
    system,
    images,
    json,
    temperature: temperature ?? app.ai.creativity ?? 0.7,
  });
  const usage = result.usage || {};
  recordModelUsage({
    modelId: result.model,
    task: 'studio',
    source: 'local-endpoint',
    inputTokens: usage.prompt_tokens ?? usage.promptTokens,
    outputTokens: usage.completion_tokens ?? usage.completionTokens,
    totalTokens: usage.total_tokens ?? usage.totalTokens,
    costUsd: 0,
    status: 'ok',
  });
  return result.text;
}

async function callTGG({ system, prompt, images = [], json, temperature }) {
  if (!app.ai.apiKey) throw apiError(API.CONFIG, 'Add your TGG AI key in Settings.');
  const base = (app.ai.baseUrl || '').replace(/\/$/, '');
  if (!base) throw apiError(API.CONFIG, 'Set the TGG AI base URL in Settings.');
  const userContent = images.length
    ? [
        { type: 'text', text: prompt },
        ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
      ]
    : prompt;
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${app.ai.apiKey}`,
    },
    body: JSON.stringify({
      model: app.ai.model || 'tgg-1',
      temperature: temperature ?? app.ai.creativity ?? 0.7,
      response_format: json ? { type: 'json_object' } : undefined,
      messages: [
        ...(system ? [{ role: 'system', content: system }] : []),
        { role: 'user', content: userContent },
      ],
    }),
  });
  if (!res.ok) throw await httpError(res, 'TGG AI');
  const data = await res.json();
  recordModelUsage({
    modelId: data.model || app.ai.model || 'tgg-1',
    task: 'studio',
    source: 'external',
    inputTokens: data.usage?.prompt_tokens,
    outputTokens: data.usage?.completion_tokens,
    totalTokens: data.usage?.total_tokens,
    costUsd: null,
    status: 'ok',
  });
  return data.choices?.[0]?.message?.content || '';
}

async function requestCompletion(prompt, { system = '', json = true, images = [], temperature } = {}) {
  if (!providerReady()) throw apiError(API.CONFIG, 'This AI provider is not configured yet.');
  const external = app.ai.provider === 'google' || app.ai.provider === 'tgg' || !!app.ai.proxyUrl;
  if (external && !externalAiAllowed()) {
    throw apiError(API.CONFIG, 'External AI processing is off. Local models need no consent; Revisit Consent can enable external processing.');
  }
  const gate = rateLimiter.status(app.ai.provider);
  if (gate.limited) throw rateLimitError(gate.remainingMs);
  if (app.ai.proxyUrl) {
    return callProxy({ prompt, system, json, temperature });
  }
  if (app.ai.provider === 'local-endpoint') {
    return callLocalEndpoint({ system, prompt, json, images, temperature });
  }
  if (app.ai.provider === 'google') {
    return callGoogle({ system, prompt, json, images, temperature });
  }
  if (app.ai.provider === 'tgg') {
    return callTGG({ system, prompt, json, images, temperature });
  }
  return null;
}

/** Complete a prompt, retrying transient provider failures with backoff. */
export async function complete(prompt, options = {}) {
  if (app.ai.provider === 'local') return null;
  return withRetry(() => requestCompletion(prompt, options), {
    baseMs: app.ai.retryBaseMs ?? RETRY_BASE_MS,
    maxMs: RETRY_MAX_MS,
  });
}

export function parseJSON(text) {
  if (!text) return null;
  const cleaned = String(text)
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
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
    const arrStart = cleaned.indexOf('[');
    const arrEnd = cleaned.lastIndexOf(']');
    if (arrStart >= 0 && arrEnd > arrStart) {
      try {
        return JSON.parse(cleaned.slice(arrStart, arrEnd + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function completeJSON(prompt, opts = {}) {
  const text = await complete(prompt, { ...opts, json: true });
  return parseJSON(text);
}

export async function completeVision(dataUrl, prompt, { json = true, system } = {}) {
  const text = await complete(prompt, { images: [dataUrl], json, system });
  return text;
}

export async function testConnection() {
  if (app.ai.provider === 'local') {
    return { ok: true, message: 'Local director is ready.' };
  }
  if (app.ai.provider === 'local-endpoint') {
    const result = await discoverLocalModels({ baseUrl: app.ai.localEndpoint });
    return { ok: result.ok, message: result.message, models: result.models, status: result.status };
  }
  try {
    const text = await complete('Reply with exactly: TGG ONLINE', { json: false, temperature: 0 });
    return { ok: !!text, message: text ? `Connected: ${String(text).slice(0, 60)}` : 'Empty response.' };
  } catch (err) {
    const error = classifyApiError(err);
    return { ok: false, code: error.code, retryable: error.retryable, message: error.message };
  }
}

export function aiUsageNote() {
  return 'Local inference is the default and needs no API key. External AI is disabled and requires a saved AI-processing choice plus a server-side route.';
}
