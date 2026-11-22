/**
 * Provider rate-limit handling (W4-40).
 *
 * A 429 pauses only the provider that sent it, for as long as its
 * `Retry-After` asks (default 30 s, capped at fifteen minutes). Later calls
 * fail fast with `api.rate-limit` and the remaining wait instead of hammering
 * the API. Retry loops themselves are W4-41; this module only remembers the
 * cooldown.
 */

export const RATE_LIMIT_DEFAULT_MS = 30_000;
export const RATE_LIMIT_MAX_MS = 15 * 60_000;

/** `Retry-After` is seconds or an HTTP date; return bounded milliseconds. */
export function parseRetryAfter(value, now = Date.now(), maxMs = RATE_LIMIT_MAX_MS) {
  if (value == null || value === '') return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) {
    if (seconds < 0) return null;
    return Math.min(seconds * 1000, maxMs);
  }
  const at = Date.parse(value);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.min(at - now, maxMs));
}

/** Per-provider cooldowns; inject `now` to test without waiting. */
export function createRateLimiter({ now = () => Date.now(), maxMs = RATE_LIMIT_MAX_MS } = {}) {
  const until = new Map();
  return {
    status(provider = 'all') {
      const remainingMs = Math.max(0, (until.get(provider) || 0) - now());
      return { limited: remainingMs > 0, remainingMs };
    },
    block(provider, ms) {
      const wait = Math.min(maxMs, Math.max(0, Number(ms) || 0));
      const at = now() + wait;
      if (at > (until.get(provider) || 0)) until.set(provider, at);
      return wait;
    },
    clear(provider = null) {
      if (provider) until.delete(provider);
      else until.clear();
    },
  };
}

export const rateLimiter = createRateLimiter();
