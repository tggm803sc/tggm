/**
 * Remote asset URL policy.
 *
 * Remote imports (GLB from a URL, and any host-driven fetch) must not become an
 * arbitrary network surface. Only https URLs on an explicit host allowlist are
 * accepted; plain http is allowed for loopback development only, and URLs with
 * embedded credentials are always rejected.
 */

const DEFAULT_HOSTS = Object.freeze([
  'raw.githubusercontent.com',
  'cdn.jsdelivr.net',
  'unpkg.com',
  'threejs.org',
  'localhost',
  '127.0.0.1',
  '[::1]',
]);

const allowedHosts = new Set(DEFAULT_HOSTS);

export function remoteAssetAllowlist() {
  return [...allowedHosts];
}

/** Replace the extra hosts; the built-in hosts always stay allowed. */
export function setRemoteAssetAllowlist(hosts = []) {
  allowedHosts.clear();
  DEFAULT_HOSTS.forEach((host) => allowedHosts.add(host));
  hosts.forEach((host) => {
    const value = String(host || '').trim().toLowerCase();
    if (value) allowedHosts.add(value);
  });
  return remoteAssetAllowlist();
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function isLoopback(hostname) {
  return LOOPBACK_HOSTS.has(hostname);
}

/** Returns a readable reason, or null when the URL may be fetched. */
export function remoteAssetUrlError(url) {
  let parsed = null;
  try {
    parsed = new URL(String(url));
  } catch {
    return 'The remote asset URL is not valid.';
  }
  if (parsed.username || parsed.password) {
    return 'Remote asset URLs must not embed credentials.';
  }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback(host))) {
    return 'Remote assets must use https; plain http is allowed only for localhost.';
  }
  if (!allowedHosts.has(host)) {
    return `The host “${host}” is not on the remote asset allowlist.`;
  }
  return null;
}

export function isRemoteAssetAllowed(url) {
  return remoteAssetUrlError(url) == null;
}

/**
 * Fetch a remote asset and re-check the allowlist against the **final** URL, so
 * an allowed host cannot redirect the loader to an unapproved one. Credentials
 * are never sent (`credentials: 'omit'`) and the caller receives bytes rather
 * than a URL, so a loader cannot follow a second redirect chain itself.
 */
export async function fetchRemoteAsset(url, { fetchImpl = globalThis.fetch } = {}) {
  const policyError = remoteAssetUrlError(url);
  if (policyError) return { ok: false, message: policyError };
  if (typeof fetchImpl !== 'function') return { ok: false, message: 'Remote fetching is unavailable in this host.' };
  let response = null;
  try {
    response = await fetchImpl(url, { redirect: 'follow', credentials: 'omit' });
  } catch (error) {
    return { ok: false, message: `Remote asset request failed: ${error.message || error}` };
  }
  const finalUrl = response?.url || url;
  const redirectError = remoteAssetUrlError(finalUrl);
  if (redirectError) return { ok: false, message: `Redirected asset rejected: ${redirectError}` };
  if (!response?.ok) return { ok: false, message: `Remote asset request failed (${response?.status ?? 'no response'}).` };
  try {
    return { ok: true, url: finalUrl, buffer: await response.arrayBuffer() };
  } catch (error) {
    return { ok: false, message: `Could not read the remote asset: ${error.message || error}` };
  }
}
