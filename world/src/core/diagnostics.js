/**
 * Small bounded diagnostics log for boot, autosave and runtime failures.
 * Error objects are copied into plain data so the log never retains scene
 * graphs, DOM nodes or other large/circular objects.
 */
const MAX_EVENTS = 50;
const events = [];
let sequence = 0;

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z_-]{20,}/g,
  /sk-[A-Za-z0-9_-]{16,}/g,
  /Bearer\s+[A-Za-z0-9._-]{12,}/gi,
];

/** Remove secret-shaped values before anything reaches the diagnostics log. */
export function redactSecrets(value) {
  let text = String(value ?? '');
  SECRET_PATTERNS.forEach((pattern) => {
    text = text.replace(pattern, '[redacted]');
  });
  return text;
}

function copyError(error) {
  if (!error) return null;
  if (typeof error === 'string') return { name: 'Error', message: redactSecrets(error), stack: '' };
  return {
    name: String(error.name || 'Error'),
    message: redactSecrets(error.message || error),
    stack: redactSecrets(error.stack || '').slice(0, 1200),
  };
}

export function recordDiagnostic(kind, detail = '', error = null) {
  const event = {
    seq: ++sequence,
    at: Date.now(),
    kind: String(kind || 'event'),
    detail: redactSecrets(detail),
    error: copyError(error),
  };
  events.push(event);
  if (events.length > MAX_EVENTS) events.shift();
  return { ...event, error: event.error ? { ...event.error } : null };
}

export function listDiagnostics() {
  return events.map((event) => ({
    ...event,
    error: event.error ? { ...event.error } : null,
  }));
}

export function clearDiagnostics() {
  events.length = 0;
}

export function diagnosticsReport(extra = {}) {
  return {
    app: 'tgg-creative-universe',
    at: Date.now(),
    ...extra,
    events: listDiagnostics(),
  };
}
