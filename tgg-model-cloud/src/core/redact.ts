const SECRET_KEY_PATTERN = /(token|secret|password|passwd|apikey|api_key|authorization|credential|private[_-]?key)/i;

const VALUE_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: "openai_style_key", pattern: /\bsk-[A-Za-z0-9_-]{16,}\b/g },
  { name: "anthropic_style_key", pattern: /\bsk-ant-[A-Za-z0-9_-]{16,}\b/g },
  { name: "aws_access_key", pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { name: "google_api_key", pattern: /\bAIza[0-9A-Za-z_-]{30,}\b/g },
  { name: "github_token", pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { name: "bearer_header", pattern: /\bBearer\s+[A-Za-z0-9._~+/-]{12,}=*/g },
  { name: "private_key_block", pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
];

/**
 * Redact secret-looking values from arbitrary data before logging or auditing.
 * Returns a structured clone with sensitive keys replaced, never the original text.
 */
export function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[depth-limit]";
  if (typeof value === "string") return redactString(value);
  if (Array.isArray(value)) return value.map((entry) => redactValue(entry, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SECRET_KEY_PATTERN.test(key) ? "[REDACTED]" : redactValue(entry, depth + 1);
    }
    return out;
  }
  return value;
}

export function redactString(input: string): string {
  let output = input;
  for (const rule of VALUE_PATTERNS) {
    rule.pattern.lastIndex = 0;
    output = output.replace(rule.pattern, `[REDACTED:${rule.name}]`);
  }
  return output;
}

export interface SecretFinding {
  rule: string;
  count: number;
  /** Never the secret itself: only a masked location hint. */
  sample: string;
}

/** Scan text for known credential shapes without returning any matched value. */
export function scanForSecrets(text: string): SecretFinding[] {
  const findings: SecretFinding[] = [];
  for (const rule of VALUE_PATTERNS) {
    rule.pattern.lastIndex = 0;
    const matches = text.match(rule.pattern);
    if (matches && matches.length > 0) {
      findings.push({ rule: rule.name, count: matches.length, sample: `masked:${matches[0].slice(0, 4)}…` });
    }
  }
  return findings;
}

/** Strip any secret-format values from a public response body. */
export function publicSafe<T>(value: T): T {
  return redactValue(value) as T;
}
