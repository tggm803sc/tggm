/**
 * Integration diagnostics report (W4-30).
 *
 * One shareable JSON document for a host or support thread: the integration
 * health report, the bounded session log and whatever context the caller adds.
 * Caller context is redacted by key name (keys, tokens, secrets, passwords,
 * credentials) before it is serialised, and the whole document is size-bounded
 * by dropping the oldest log events — never by silently cutting JSON in half.
 */
import { diagnosticsReport } from '../core/diagnostics.js';
import { integrationHealth } from './health.js';

export const DIAGNOSTICS_REPORT_VERSION = 1;
export const DIAGNOSTICS_REPORT_MAX_CHARS = 64 * 1024;
const MAX_DEPTH = 4;
const MAX_ARRAY = 50;

const SECRET_WORDS = new Set([
  'key',
  'keys',
  'apikey',
  'token',
  'secret',
  'password',
  'passphrase',
  'authorization',
  'bearer',
  'credential',
  'credentials',
]);

function isSecretKey(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((word) => SECRET_WORDS.has(word));
}

function redact(value, depth = 0) {
  if (depth > MAX_DEPTH) return '[truncated]';
  if (Array.isArray(value)) return value.slice(0, MAX_ARRAY).map((item) => redact(item, depth + 1));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, isSecretKey(key) ? '[redacted]' : redact(item, depth + 1)]),
    );
  }
  return value;
}

const serialise = (report) => JSON.stringify(report, null, 2);

/**
 * @param {{ extra?: object, health?: object, maxChars?: number }} options
 *   `health` injects an `integrationHealth()` report; `maxChars` bounds the JSON.
 */
export function integrationDiagnosticsReport({
  extra = {},
  health = null,
  maxChars = DIAGNOSTICS_REPORT_MAX_CHARS,
} = {}) {
  const integration = health || integrationHealth();
  const report = diagnosticsReport({
    ...redact(extra),
    reportVersion: DIAGNOSTICS_REPORT_VERSION,
    integration,
  });

  let json = serialise(report);
  let dropped = 0;
  while (json.length > maxChars && report.events.length) {
    report.events.shift();
    dropped += 1;
    json = serialise(report);
  }
  if (dropped) {
    report.eventsTruncated = dropped;
    json = serialise(report);
  }
  if (json.length > maxChars) {
    // The health report alone is larger than the budget: keep the decision
    // summary and say the document was reduced.
    json = serialise({
      app: report.app,
      at: report.at,
      reportVersion: DIAGNOSTICS_REPORT_VERSION,
      integration: { status: integration.status, counts: integration.counts, issues: integration.issues },
      events: [],
      eventsTruncated: dropped + report.events.length,
      oversized: true,
    });
  }
  return json;
}
