/**
 * API error taxonomy (W4-42).
 *
 * Provider failures become one of a small set of codes with a human message and
 * a retryable flag, so callers (settings, planner, ops) can decide what to do
 * without parsing provider-specific text. Unknown errors still classify to
 * `api.unknown` with their original message.
 */
export const API_ERROR_CODES = Object.freeze({
  AUTH: 'api.auth',
  FORBIDDEN: 'api.forbidden',
  QUOTA: 'api.quota',
  RATE_LIMIT: 'api.rate-limit',
  BAD_REQUEST: 'api.bad-request',
  NOT_FOUND: 'api.not-found',
  TIMEOUT: 'api.timeout',
  NETWORK: 'api.network',
  SERVER: 'api.server',
  CONFIG: 'api.config',
  UNKNOWN: 'api.unknown',
});

const DEFAULTS = Object.freeze({
  [API_ERROR_CODES.AUTH]: 'The provider rejected the API key.',
  [API_ERROR_CODES.FORBIDDEN]: 'The provider refused this model or endpoint.',
  [API_ERROR_CODES.QUOTA]: 'The provider account is out of quota.',
  [API_ERROR_CODES.RATE_LIMIT]: 'The provider is rate limiting requests.',
  [API_ERROR_CODES.BAD_REQUEST]: 'The provider rejected the request.',
  [API_ERROR_CODES.NOT_FOUND]: 'The model or endpoint was not found.',
  [API_ERROR_CODES.TIMEOUT]: 'The provider request timed out.',
  [API_ERROR_CODES.NETWORK]: 'The provider could not be reached.',
  [API_ERROR_CODES.SERVER]: 'The provider had a server error.',
  [API_ERROR_CODES.CONFIG]: 'This AI provider is not configured yet.',
  [API_ERROR_CODES.UNKNOWN]: 'The provider request failed.',
});

const RETRYABLE = new Set([
  API_ERROR_CODES.RATE_LIMIT,
  API_ERROR_CODES.TIMEOUT,
  API_ERROR_CODES.NETWORK,
  API_ERROR_CODES.SERVER,
]);
const KNOWN = new Set(Object.values(API_ERROR_CODES));

/** HTTP status → code, or null when the status says nothing useful. */
export function apiCodeForStatus(status) {
  const value = Number(status);
  if (value === 400 || value === 409 || value === 413 || value === 415 || value === 422) return API_ERROR_CODES.BAD_REQUEST;
  if (value === 401) return API_ERROR_CODES.AUTH;
  if (value === 402) return API_ERROR_CODES.QUOTA;
  if (value === 403) return API_ERROR_CODES.FORBIDDEN;
  if (value === 404) return API_ERROR_CODES.NOT_FOUND;
  if (value === 408) return API_ERROR_CODES.TIMEOUT;
  if (value === 429) return API_ERROR_CODES.RATE_LIMIT;
  if (value >= 500 && value <= 599) return API_ERROR_CODES.SERVER;
  return null;
}

/** Build a thrown API error that already carries its code and status. */
export function apiError(code, message, { status = null } = {}) {
  const resolved = KNOWN.has(code) ? code : API_ERROR_CODES.UNKNOWN;
  const error = new Error(message || DEFAULTS[resolved]);
  error.code = resolved;
  error.status = status;
  return error;
}

/**
 * Classify anything caught around a provider call into a plain result.
 * An existing API code wins; then HTTP status; then abort/network shapes.
 */
export function classifyApiError(input, { status = null } = {}) {
  const source = input && typeof input === 'object' ? input : { message: String(input ?? '') };
  const effectiveStatus = Number(status ?? source.status) || null;
  let code = KNOWN.has(source.code) ? source.code : apiCodeForStatus(effectiveStatus);
  if (!code) {
    if (source.name === 'AbortError' || source.code === 'ETIMEDOUT' || source.code === 'UND_ERR_CONNECT_TIMEOUT') {
      code = API_ERROR_CODES.TIMEOUT;
    } else if (source.name === 'TypeError' || /failed to fetch|networkerror|load failed/i.test(source.message || '')) {
      code = API_ERROR_CODES.NETWORK;
    } else {
      code = API_ERROR_CODES.UNKNOWN;
    }
  }
  return {
    code,
    message: String(source.message || DEFAULTS[code]),
    status: effectiveStatus,
    retryable: RETRYABLE.has(code),
  };
}
