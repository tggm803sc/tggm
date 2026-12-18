import { timingSafeEqual } from 'node:crypto';

/** Compare the service-to-service bearer credential without timing leaks. */
export function isInternalRequestAuthorized(authorization, token = process.env.TGG_VIDEO_AI_INTERNAL_TOKEN) {
  if (!token || Buffer.byteLength(token, 'utf8') < 32) return false;
  const expected = Buffer.from(`Bearer ${token}`, 'utf8');
  const supplied = Buffer.from(authorization ?? '', 'utf8');
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function hasInternalTokenConfigured(token = process.env.TGG_VIDEO_AI_INTERNAL_TOKEN) {
  return Boolean(token && Buffer.byteLength(token, 'utf8') >= 32);
}
