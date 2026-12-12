const fullSha = /^[0-9a-f]{40}$/;
const validSha = (sha) => typeof sha === 'string' && fullSha.test(sha);

/** configured by the server, never supplied by a verification request */
export function buildIdentityUrl(previewBase) {
  const url = new URL(previewBase.endsWith('/') ? previewBase : previewBase + '/');
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('Release verification requires a configured HTTPS World base');
  }
  return new URL('tgg-preview-build.json', url);
}

export async function verifyDeployment({ currentSha, identityUrl, fetchImpl = fetch }) {
  if (!validSha(currentSha)) throw new Error('Expected a full Git commit SHA');
  const failed = (reason) => ({ status: 'unverified', expectedSha: currentSha, reason });
  try {
    const response = await fetchImpl(identityUrl, {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return failed(`Deployment identity returned HTTP ${response.status}`);
    const reader = response.body.getReader();
    let body = '';
    const decoder = new TextDecoder();
    try {
      let bytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 8192) return failed('Deployment identity exceeds the expected size');
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
    } finally {
      await reader.cancel().catch(() => {});
    }
    const identity = JSON.parse(body);
    if (identity.commit !== currentSha || identity.workflow !== 'tgg-world-pages' || !/^\d+$/.test(identity.run)) {
      return failed('Deployment identity does not match the expected commit and workflow');
    }
    return { status: 'verified', activeSha: currentSha, run: identity.run };
  } catch {
    return failed('Deployment identity could not be read');
  }
}
