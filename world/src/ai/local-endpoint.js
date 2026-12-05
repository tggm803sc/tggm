/**
 * Local / TGG-controlled OpenAI-compatible inference.
 *
 * No API key is read, stored or sent. Plain HTTP is accepted only for loopback
 * hosts; a remote TGG-managed endpoint must use HTTPS. Discovery and chat
 * requests time out instead of leaving a studio waiting forever.
 */
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
export const LOCAL_DISCOVERY_TIMEOUT_MS = 3500;
export const LOCAL_CHAT_TIMEOUT_MS = 60_000;

export function isLoopbackHost(hostname = '') {
  return LOOPBACK_HOSTS.has(String(hostname).toLowerCase());
}

/** Normalize an endpoint to its base URL, rejecting embedded credentials. */
export function normalizeLocalEndpoint(value) {
  const raw = String(value || '').trim();
  if (!raw) return { ok: false, message: 'Enter a local OpenAI-compatible base URL.' };
  let url;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, message: 'That is not a valid URL.' };
  }
  if (url.username || url.password) {
    return { ok: false, message: 'Credentials in the URL are not supported. TGG does not ask for API keys.' };
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    return { ok: false, message: 'Use an http:// loopback URL or an https:// TGG-controlled URL.' };
  }
  if (url.protocol === 'http:' && !isLoopbackHost(url.hostname)) {
    return { ok: false, message: 'Plain HTTP is allowed only on localhost or 127.0.0.1. Use HTTPS for a remote endpoint.' };
  }
  let path = url.pathname.replace(/\/+$/, '');
  if (path.endsWith('/chat/completions')) path = path.slice(0, -'/chat/completions'.length);
  if (path.endsWith('/models')) path = path.slice(0, -'/models'.length);
  const baseUrl = `${url.origin}${path}`;
  return {
    ok: true,
    baseUrl,
    host: url.hostname,
    loopback: isLoopbackHost(url.hostname),
    secure: url.protocol === 'https:',
  };
}

function timeoutSignal(timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(250, Number(timeoutMs) || LOCAL_DISCOVERY_TIMEOUT_MS));
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

function modelId(entry) {
  if (typeof entry === 'string') return entry.trim();
  return String(entry?.id || entry?.name || '').trim();
}

function modelList(payload) {
  const entries = Array.isArray(payload) ? payload : payload?.data || payload?.models || [];
  const seen = new Set();
  return entries
    .map((entry) => ({
      id: modelId(entry),
      ownedBy: typeof entry?.owned_by === 'string' ? entry.owned_by : typeof entry?.ownedBy === 'string' ? entry.ownedBy : '',
    }))
    .filter((entry) => {
      if (!entry.id || seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
}

/** GET /models from a local runtime. Never sends an Authorization header. */
export async function discoverLocalModels({
  baseUrl,
  fetchImpl = globalThis.fetch,
  timeoutMs = LOCAL_DISCOVERY_TIMEOUT_MS,
  signal: externalSignal = null,
} = {}) {
  const normalized = normalizeLocalEndpoint(baseUrl);
  if (!normalized.ok) return { ok: false, status: 'invalid', models: [], message: normalized.message };
  if (typeof fetchImpl !== 'function') return { ok: false, status: 'unavailable', models: [], message: 'No fetch implementation is available.' };

  const timed = timeoutSignal(timeoutMs);
  const started = Date.now();
  try {
    const response = await fetchImpl(`${normalized.baseUrl}/models`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: externalSignal || timed.signal,
    });
    if (!response?.ok) {
      return {
        ok: false,
        status: 'unreachable',
        baseUrl: normalized.baseUrl,
        models: [],
        message: `The endpoint returned HTTP ${response?.status || 'unknown'}.`,
        latencyMs: Date.now() - started,
      };
    }
    const payload = await response.json().catch(() => null);
    const models = modelList(payload);
    return {
      ok: true,
      status: 'connected',
      baseUrl: normalized.baseUrl,
      models,
      message: models.length ? `${models.length} local model${models.length === 1 ? '' : 's'} found.` : 'Endpoint reachable; it returned no model ids.',
      latencyMs: Date.now() - started,
    };
  } catch (error) {
    const timeout = error?.name === 'AbortError';
    return {
      ok: false,
      status: timeout ? 'timeout' : 'unreachable',
      baseUrl: normalized.baseUrl,
      models: [],
      message: timeout ? 'The local endpoint did not answer in time.' : `The local endpoint could not be reached: ${error?.message || error}`,
      latencyMs: Date.now() - started,
    };
  } finally {
    timed.clear();
  }
}

function contentFor(prompt, images = []) {
  if (!images?.length) return prompt;
  return [
    { type: 'text', text: prompt },
    ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
  ];
}

/**
 * POST /chat/completions without credentials. Returns provider-reported usage
 * when present; never invents token counts or cost.
 */
export async function callLocalChat({
  baseUrl,
  model,
  prompt = '',
  system = '',
  images = [],
  messages = null,
  json = false,
  temperature = 0.7,
  maxTokens = null,
  fetchImpl = globalThis.fetch,
  timeoutMs = LOCAL_CHAT_TIMEOUT_MS,
  signal: externalSignal = null,
} = {}) {
  const normalized = normalizeLocalEndpoint(baseUrl);
  if (!normalized.ok) {
    const error = new Error(normalized.message);
    error.code = 'api.config';
    throw error;
  }
  if (typeof fetchImpl !== 'function') {
    const error = new Error('No fetch implementation is available.');
    error.code = 'api.config';
    throw error;
  }
  const body = {
    model: model || 'local-model',
    messages: messages || [
      ...(system ? [{ role: 'system', content: system }] : []),
      { role: 'user', content: contentFor(prompt, images) },
    ],
    temperature,
    stream: false,
  };
  if (json) body.response_format = { type: 'json_object' };
  if (Number.isFinite(maxTokens) && maxTokens > 0) body.max_tokens = maxTokens;

  const timed = timeoutSignal(timeoutMs);
  try {
    const response = await fetchImpl(`${normalized.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: externalSignal || timed.signal,
    });
    if (!response?.ok) {
      const detail = await response?.text?.().catch?.(() => '') || '';
      const error = new Error(`Local endpoint ${response?.status || 'failed'}: ${String(detail).slice(0, 240)}`);
      error.status = response?.status || null;
      error.code = response?.status === 429 ? 'api.rate-limit' : 'api.server';
      throw error;
    }
    const data = await response.json();
    const message = data?.choices?.[0]?.message?.content;
    const text = Array.isArray(message)
      ? message.map((part) => part?.text || part?.content || '').join('\n')
      : String(message ?? data?.text ?? data?.output ?? '');
    return {
      text,
      model: data?.model || body.model,
      usage: data?.usage || null,
      responseId: data?.id || null,
    };
  } catch (error) {
    if (error?.name === 'AbortError') {
      const timeout = new Error('The local endpoint request timed out.');
      timeout.code = 'api.timeout';
      timeout.name = 'AbortError';
      throw timeout;
    }
    throw error;
  } finally {
    timed.clear();
  }
}
