const STEAM_OPENID_ENDPOINT = 'https://steamcommunity.com/openid/login';
const OPENID_NAMESPACE = 'http://specs.openid.net/auth/2.0';

/**
 * Validate the relying-party bindings on a Steam OpenID 2.0 response.
 * Signature verification is performed separately by Steam's check_authentication
 * endpoint; this function ensures the signed response is for this exact callback.
 */
export function readVerifiedSteamId(
  params: URLSearchParams,
  callbackUrl: string,
  expectedState: string,
): string | null {
  if (params.get('openid.ns') !== OPENID_NAMESPACE || params.get('openid.mode') !== 'id_res') return null;
  const signed = new Set((params.get('openid.signed') ?? '').split(','));
  for (const field of ['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce']) {
    if (!signed.has(field)) return null;
  }
  if (params.get('openid.op_endpoint') !== STEAM_OPENID_ENDPOINT) return null;

  const claimedId = params.get('openid.claimed_id') ?? '';
  if (params.get('openid.identity') !== claimedId) return null;

  let identityUrl: URL;
  let expectedReturnTo: URL;
  let actualReturnTo: URL;
  try {
    identityUrl = new URL(claimedId);
    expectedReturnTo = new URL(callbackUrl);
    expectedReturnTo.searchParams.set('state', expectedState);
    actualReturnTo = new URL(params.get('openid.return_to') ?? '');
  } catch {
    return null;
  }
  if (
    identityUrl.protocol !== 'https:' ||
    identityUrl.hostname !== 'steamcommunity.com' ||
    identityUrl.port !== '' ||
    identityUrl.username !== '' ||
    identityUrl.password !== '' ||
    !/^\/openid\/id\/\d+$/.test(identityUrl.pathname) ||
    identityUrl.search !== '' ||
    identityUrl.hash !== '' ||
    actualReturnTo.toString() !== expectedReturnTo.toString()
  ) return null;

  const match = identityUrl.pathname.match(/^\/openid\/id\/(\d+)$/);
  return match?.[1] ?? null;
}
