/**
 * TGG Sandbox Manager — secret exclusion.
 *
 * Secrets are excluded from snapshots by default. Detection is pattern-based
 * over the relative file path and is intentionally conservative: it favours
 * excluding a file that might be sensitive over accidentally capturing one.
 */

/** Path patterns that are treated as secret-bearing. */
const SECRET_PATTERNS: readonly RegExp[] = [
  /(^|\/)\.env(\..+)?$/i, // .env, .env.local, .env.production
  /(^|\/)\.env$/i,
  /\.(key|pem|p12|pfx|keystore|jks)$/i, // private keys / keystores
  /(^|\/)(id_rsa|id_dsa|id_ecdsa|id_ed25519)$/i, // ssh private keys
  /(^|\/)\.(npmrc|netrc|pypirc)$/i, // registry / auth configs
  /(^|\/)(credentials|secrets?|passwords?)\.(json|ya?ml|txt|ini|conf)$/i,
  /(^|\/)\.aws\/credentials$/i,
  /(^|\/)\.config\/gcloud\//i,
  /(^|\/)\.ssh\//i,
  /(^|\/)\.gnupg\//i,
  /(^|\/)\.docker\/config\.json$/i,
  /(^|\/)\.kube\/config$/i,
];

/** True when a relative path matches a secret pattern. */
export function isSecretPath(path: string): boolean {
  const normalized = path.replace(/\\/g, '/');
  return SECRET_PATTERNS.some((re) => re.test(normalized));
}

export interface SecretFilterResult {
  included: Record<string, string>;
  excluded: string[];
}

/**
 * Split a file map into included files and excluded (secret) paths.
 * When `includeSecrets` is true, nothing is excluded.
 */
export function filterSecrets(
  files: Record<string, string>,
  includeSecrets = false
): SecretFilterResult {
  if (includeSecrets) {
    return { included: { ...files }, excluded: [] };
  }
  const included: Record<string, string> = {};
  const excluded: string[] = [];
  for (const [path, content] of Object.entries(files)) {
    if (isSecretPath(path)) excluded.push(path);
    else included[path] = content;
  }
  excluded.sort();
  return { included, excluded };
}