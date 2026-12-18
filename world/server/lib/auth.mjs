/**
 * TGG Security — Bearer authentication and login rate limiting.
 *
 * There is deliberately no cookie session. Applications are hosted on the same
 * origin as the panel, so an ambient browser credential would be attached to a
 * request made by any hosted page while an administrator is signed in. The
 * panel keeps the token in memory and sends it as a Bearer credential; it is
 * never written to a cookie, localStorage or sessionStorage.
 *
 * Tokens are compared by SHA-256 in constant time. Login is rate limited per
 * address. A restart does not revive anything: there is no stored session.
 */
import { createHash, timingSafeEqual } from 'node:crypto';

const ROLES = { viewer: 1, admin: 2 };

const digest = (value) => createHash('sha256').update(String(value)).digest();

function safeEqual(a, b) {
  return timingSafeEqual(digest(a), digest(b));
}

export function createAuth({
  adminToken,
  viewerToken = null,
  loginLimit = 5,
  loginWindowMs = 60 * 1000,
  now = () => Date.now(),
} = {}) {
  if (typeof adminToken !== 'string' || adminToken.length < 16) {
    throw new Error('A TGG admin token of at least 16 characters is required.');
  }
  const attempts = new Map();

  const rateLimited = (ip) => {
    const recent = (attempts.get(ip) || []).filter((at) => now() - at < loginWindowMs);
    attempts.set(ip, recent);
    return recent.length >= loginLimit;
  };

  const recordFailure = (ip) => {
    const recent = (attempts.get(ip) || []).filter((at) => now() - at < loginWindowMs);
    recent.push(now());
    attempts.set(ip, recent.slice(-loginLimit));
  };

  const tokenSession = (req) => {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return null;
    const value = header.slice(7).trim();
    if (!value) return null;
    if (safeEqual(value, adminToken)) return { role: 'admin' };
    if (viewerToken && safeEqual(value, viewerToken)) return { role: 'viewer' };
    return null;
  };

  const check = (session, role) => {
    if (!session) {
      const error = new Error('A Bearer token is required.');
      error.code = 'TGG_UNAUTHENTICATED';
      throw error;
    }
    if ((ROLES[session.role] || 0) < ROLES[role]) {
      const error = new Error('This account may not perform that action.');
      error.code = 'TGG_FORBIDDEN';
      throw error;
    }
    return session;
  };

  return {
    /** Validate the administrator token; never issues a cookie. */
    login(token, ip = 'unknown') {
      if (rateLimited(ip)) {
        const error = new Error('Too many login attempts. Wait a minute and try again.');
        error.code = 'TGG_RATE_LIMITED';
        throw error;
      }
      if (!safeEqual(token || '', adminToken)) {
        recordFailure(ip);
        return null;
      }
      return { role: 'admin' };
    },

    viewerLogin(token, ip = 'unknown') {
      if (!viewerToken) return null;
      if (rateLimited(ip)) {
        const error = new Error('Too many login attempts. Wait a minute and try again.');
        error.code = 'TGG_RATE_LIMITED';
        throw error;
      }
      if (!safeEqual(token || '', viewerToken)) {
        recordFailure(ip);
        return null;
      }
      return { role: 'viewer' };
    },

    token: tokenSession,

    require(req, role = 'viewer') {
      return check(tokenSession(req), role);
    },

    /** Writes need the administrator credential, never a viewer or a cookie. */
    requireWrite(req, role = 'admin') {
      const session = check(tokenSession(req), role);
      if (session.role !== 'admin') {
        const error = new Error('Administrator access is required.');
        error.code = 'TGG_FORBIDDEN';
        throw error;
      }
      return session;
    },
  };
}
