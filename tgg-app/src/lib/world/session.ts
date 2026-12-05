import { createHmac, timingSafeEqual } from 'node:crypto';

const SESSION_VERSION = 'v1';
export const PLAYER_SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const MAX_FUTURE_SKEW_SECONDS = 60;

function sessionSecret(): string | null {
  const secret = process.env.TGG_PLAYER_SESSION_SECRET;
  return secret && Buffer.byteLength(secret, 'utf8') >= 32 ? secret : null;
}

/** Create an integrity-protected, time-limited player session token. */
export function createPlayerSessionToken(
  playerId: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  secret = sessionSecret(),
): string | null {
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32 || !playerId || playerId.length > 64 || !Number.isSafeInteger(nowSeconds) || nowSeconds <= 0) {
    return null;
  }
  const encodedId = Buffer.from(playerId, 'utf8').toString('base64url');
  const payload = `${SESSION_VERSION}.${encodedId}.${nowSeconds}`;
  const signature = createHmac('sha256', secret).update(payload, 'utf8').digest('base64url');
  return `${payload}.${signature}`;
}

/** Verify token integrity, issue time, and maximum session age. */
export function verifyPlayerSessionToken(
  token: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
  secret = sessionSecret(),
): string | null {
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32 || !token || token.length > 512 || !Number.isSafeInteger(nowSeconds)) return null;
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== SESSION_VERSION) return null;
  const [, encodedId, issuedAtText, suppliedSignature] = parts;
  if (!/^[A-Za-z0-9_-]+$/.test(encodedId) || !/^\d{1,12}$/.test(issuedAtText)) return null;
  if (!/^[A-Za-z0-9_-]{43}$/.test(suppliedSignature)) return null;

  const issuedAt = Number(issuedAtText);
  if (!Number.isSafeInteger(issuedAt) || issuedAt <= 0 ||
      issuedAt > nowSeconds + MAX_FUTURE_SKEW_SECONDS ||
      nowSeconds - issuedAt > PLAYER_SESSION_MAX_AGE_SECONDS) return null;

  const payload = `${SESSION_VERSION}.${encodedId}.${issuedAtText}`;
  const expected = createHmac('sha256', secret).update(payload, 'utf8').digest();
  let supplied: Buffer;
  try {
    supplied = Buffer.from(suppliedSignature, 'base64url');
  } catch {
    return null;
  }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;

  let playerId: string;
  try {
    playerId = Buffer.from(encodedId, 'base64url').toString('utf8');
  } catch {
    return null;
  }
  if (!playerId || playerId.length > 64 || Buffer.from(playerId, 'utf8').toString('base64url') !== encodedId) return null;
  return playerId;
}
