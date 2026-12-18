/**
 * Provider retry and backoff (W4-41).
 *
 * Only transient failures retry: timeout, network and server. Authentication,
 * quota, bad requests and configuration fail immediately, and a rate limit is
 * left to `rate-limit.js` — hammering a provider that just asked us to wait is
 * exactly what the cooldown exists to prevent.
 *
 * Delays are exponential from `RETRY_BASE_MS`, capped at `RETRY_MAX_MS`, with
 * ±jitter so parallel callers do not retry in lockstep.
 */
import { API_ERROR_CODES as API, classifyApiError } from './api-errors.js';

export const RETRY_ATTEMPTS = 3;
export const RETRY_BASE_MS = 400;
export const RETRY_MAX_MS = 8000;
export const RETRY_JITTER = 0.25;

const RETRYABLE = new Set([API.TIMEOUT, API.NETWORK, API.SERVER]);

/** Exponential delay for a 1-based attempt, jittered and capped. */
export function backoffDelay(attempt, {
  baseMs = RETRY_BASE_MS,
  maxMs = RETRY_MAX_MS,
  jitter = RETRY_JITTER,
  random = Math.random,
} = {}) {
  const raw = Math.min(maxMs, baseMs * 2 ** (Math.max(1, attempt) - 1));
  const spread = raw * jitter * (random() * 2 - 1);
  return Math.max(0, Math.round(raw + spread));
}

/**
 * Run `fn(attempt)` until it succeeds, fails permanently, or attempts run out.
 * `sleep` and `random` are injectable so tests do not wait.
 */
export async function withRetry(fn, {
  attempts = RETRY_ATTEMPTS,
  baseMs = RETRY_BASE_MS,
  maxMs = RETRY_MAX_MS,
  jitter = RETRY_JITTER,
  random = Math.random,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const total = Math.max(1, Math.floor(attempts));
  for (let attempt = 1; attempt <= total; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (error) {
      const code = classifyApiError(error).code;
      const canRetry = RETRYABLE.has(code);
      if (!canRetry || attempt >= total) throw error;
      await sleep(backoffDelay(attempt, { baseMs, maxMs, jitter, random }));
    }
  }
}
