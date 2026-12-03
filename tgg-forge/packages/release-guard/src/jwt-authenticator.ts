/**
 * RS256 JWT authenticator for a host-owned OIDC identity provider.
 * Configure issuer, audience, and trusted public key from host configuration.
 * Caller-supplied actor labels and roles are never trusted.
 */
import { createPublicKey, verify as verifySignature, type KeyObject } from 'node:crypto';
import type { AuthenticatedPrincipal, ReleaseAuthenticator } from './authenticated-service.js';

export interface JwtReleaseAuthenticatorOptions {
  issuer: string;
  audience: string;
  publicKey: string | Buffer | KeyObject;
  roleClaim?: string;
  clockToleranceSeconds?: number;
}

type JwtClaims = Record<string, unknown>;

function decodeSegment(segment: string): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) throw new Error('JWT contains an invalid base64url segment');
  return Buffer.from(segment, 'base64url');
}

export class JwtReleaseAuthenticator implements ReleaseAuthenticator<string> {
  private readonly publicKey: KeyObject;
  private readonly roleClaim: string;
  private readonly tolerance: number;

  constructor(private readonly options: JwtReleaseAuthenticatorOptions) {
    if (!options.issuer.trim() || !options.audience.trim()) throw new Error('JWT issuer and audience are required');
    const suppliedKey = options.publicKey as KeyObject;
    this.publicKey = typeof suppliedKey === 'object' && suppliedKey !== null && suppliedKey.type === 'public'
      ? suppliedKey
      : createPublicKey(options.publicKey);
    this.roleClaim = options.roleClaim ?? 'roles';
    this.tolerance = Math.max(0, Math.min(300, options.clockToleranceSeconds ?? 30));
  }

  async authenticate(token: string): Promise<AuthenticatedPrincipal> {
    if (typeof token !== 'string' || token.length > 16_384) throw new Error('JWT credential is invalid');
    const parts = token.split('.');
    if (parts.length !== 3 || parts.some((part) => !part)) throw new Error('JWT must contain three segments');
    const header = JSON.parse(decodeSegment(parts[0]!).toString('utf8')) as JwtClaims;
    const claims = JSON.parse(decodeSegment(parts[1]!).toString('utf8')) as JwtClaims;
    const signature = decodeSegment(parts[2]!);
    if (!header || header.alg !== 'RS256') throw new Error('JWT algorithm is not allowed; RS256 is required');
    const signingInput = parts[0] + '.' + parts[1];
    const valid = verifySignature('RSA-SHA256', Buffer.from(signingInput, 'utf8'), this.publicKey, signature);
    if (!valid) throw new Error('JWT signature verification failed');

    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== this.options.issuer) throw new Error('JWT issuer is not trusted');
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!audiences.includes(this.options.audience)) throw new Error('JWT audience is not trusted');
    if (typeof claims.sub !== 'string' || !claims.sub.trim()) throw new Error('JWT subject is missing');
    if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp <= now - this.tolerance) {
      throw new Error('JWT is expired or has no valid expiration');
    }
    if (claims.nbf !== undefined &&
        (typeof claims.nbf !== 'number' || !Number.isFinite(claims.nbf) || claims.nbf > now + this.tolerance)) {
      throw new Error('JWT is not yet valid');
    }

    const rawRoles = claims[this.roleClaim];
    const roles = (Array.isArray(rawRoles) ? rawRoles : typeof rawRoles === 'string' ? [rawRoles] : [])
      .filter((role): role is AuthenticatedPrincipal['roles'][number] =>
        role === 'releaser' || role === 'reviewer' || role === 'admin');
    return { subject: claims.sub, roles };
  }
}
