/**
 * Secrets-boundary audit (W4-32).
 *
 * Scans exported documents (project JSON, diagnostics, host payloads) for
 * secret-shaped values and secret-named fields. It reports where and why,
 * never the secret itself, and never reads the live provider key.
 */
export const SECRET_KEY_WORDS = Object.freeze([
  'apikey',
  'api_key',
  'token',
  'secret',
  'password',
  'passphrase',
  'authorization',
  'credential',
  'credentials',
]);

const SECRET_PATTERNS = Object.freeze([
  { name: 'Google API key', pattern: /AIza[0-9A-Za-z_-]{20,}/ },
  { name: 'provider API key', pattern: /sk-[A-Za-z0-9_-]{16,}/ },
  { name: 'bearer token', pattern: /Bearer\s+[A-Za-z0-9._-]{12,}/i },
]);

const normalizeKey = (key) => String(key).replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

function walkKeys(value, path, findings, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 6) return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkKeys(item, `${path}[${index}]`, findings, depth + 1));
    return;
  }
  Object.entries(value).forEach(([key, child]) => {
    const here = path ? `${path}.${key}` : key;
    if (SECRET_KEY_WORDS.includes(normalizeKey(key)) && child != null && child !== '') {
      findings.push({ where: here, reason: 'Secret-named field present in an exported document.' });
    }
    walkKeys(child, here, findings, depth + 1);
  });
}

export function auditSecretsBoundary(documents = {}) {
  const findings = [];
  const scanned = [];
  Object.entries(documents).forEach(([where, value]) => {
    if (value == null) return;
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    if (!text) return;
    scanned.push(where);
    SECRET_PATTERNS.forEach(({ name, pattern }) => {
      if (pattern.test(text)) findings.push({ where, reason: `Possible ${name} in ${where}.` });
    });
    if (typeof value !== 'string') walkKeys(value, where, findings);
  });
  return {
    ok: findings.length === 0,
    status: findings.length === 0 ? 'clean' : 'review',
    scanned,
    findings,
  };
}
