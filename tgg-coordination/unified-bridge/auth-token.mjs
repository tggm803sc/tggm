/**
 * TGG Authenticated Worker Communication
 * Auto-provisions an ephemeral HMAC-SHA256 secret locally if none is supplied,
 * eliminating manual API key setup while rejecting unauthenticated requests.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export class WorkerAuth {
  constructor({ secret } = {}) {
    this.secret = secret || process.env.TGG_INTERNAL_SECRET || randomBytes(32).toString('hex');
  }

  issueToken({ subject, role = 'worker', ttlMs = 3600_000 }) {
    if (typeof subject !== 'string' || !subject.trim() || !['worker', 'coordinator'].includes(role)) {
      throw new Error('A token subject and supported role are required');
    }
    if (!Number.isSafeInteger(ttlMs) || ttlMs < 1 || ttlMs > 3600_000) throw new Error('Invalid token lifetime');
    const payload = {
      sub: subject,
      role,
      exp: Date.now() + ttlMs,
    };
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = createHmac('sha256', this.secret).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  verifyToken(token) {
    if (!token || typeof token !== 'string' || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) || token.length > 4096) {
      return { valid: false, reason: 'Malformed or missing token' };
    }
    const [encoded, sig] = token.split('.', 2);
    const expectedSig = createHmac('sha256', this.secret).update(encoded).digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return { valid: false, reason: 'Invalid signature' };
    }

    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
      if (!Number.isSafeInteger(payload.exp) || Date.now() >= payload.exp ||
          typeof payload.sub !== 'string' || !payload.sub.trim() || !['worker', 'coordinator'].includes(payload.role)) {
        return { valid: false, reason: 'Token expired' };
      }
      return { valid: true, payload };
    } catch {
      return { valid: false, reason: 'Invalid token payload' };
    }
  }
}
