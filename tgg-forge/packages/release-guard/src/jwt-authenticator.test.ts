import { describe, expect, it } from 'vitest';
import { generateKeyPairSync, sign } from 'node:crypto';
import { JwtReleaseAuthenticator } from './jwt-authenticator.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
function token(claims: Record<string, unknown>, algorithm = 'RS256'): string {
  const header = Buffer.from(JSON.stringify({ alg: algorithm, typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const input = header + '.' + payload;
  return input + '.' + sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url');
}
const baseClaims = () => ({
  iss: 'https://identity.tgg.example',
  aud: ['tgg-forge', 'other-client'],
  sub: 'operator-42',
  exp: Math.floor(Date.now() / 1000) + 300,
  roles: ['releaser', 'reviewer', 'unknown-role'],
});

describe('JwtReleaseAuthenticator', () => {
  const authenticator = new JwtReleaseAuthenticator({
    issuer: 'https://identity.tgg.example',
    audience: 'tgg-forge',
    publicKey,
  });

  it('verifies RS256 signatures and maps only approved role claims', async () => {
    await expect(authenticator.authenticate(token(baseClaims()))).resolves.toEqual({
      subject: 'operator-42',
      roles: ['releaser', 'reviewer'],
    });
  });

  it('rejects an untrusted issuer, audience, and expired credential', async () => {
    await expect(authenticator.authenticate(token({ ...baseClaims(), iss: 'https://evil.example' }))).rejects.toThrow(/issuer/);
    await expect(authenticator.authenticate(token({ ...baseClaims(), aud: 'other-client' }))).rejects.toThrow(/audience/);
    await expect(authenticator.authenticate(token({ ...baseClaims(), exp: 1 }))).rejects.toThrow(/expired/);
  });

  it('rejects unsupported algorithm headers', async () => {
    await expect(authenticator.authenticate(token(baseClaims(), 'none'))).rejects.toThrow(/algorithm/);
  });

  it('rejects tampered signatures and malformed credentials', async () => {
    const signed = token(baseClaims());
    const parts = signed.split('.');
    const signature = parts[2]!;
    parts[2] = (signature.startsWith('A') ? 'B' : 'A') + signature.slice(1);
    const tampered = parts.join('.');
    await expect(authenticator.authenticate(tampered)).rejects.toThrow(/signature/);
    await expect(authenticator.authenticate('not-a-jwt')).rejects.toThrow(/three segments/);
  });

  it('supports a custom role claim and not-before enforcement', async () => {
    const custom = new JwtReleaseAuthenticator({
      issuer: 'https://identity.tgg.example',
      audience: 'tgg-forge',
      publicKey,
      roleClaim: 'tgg_roles',
    });
    await expect(custom.authenticate(token({ ...baseClaims(), tgg_roles: ['admin'], nbf: Math.floor(Date.now() / 1000) + 600 })))
      .rejects.toThrow(/not yet valid/);
    await expect(custom.authenticate(token({ ...baseClaims(), tgg_roles: ['admin'] })))
      .resolves.toMatchObject({ subject: 'operator-42', roles: ['admin'] });
  });
});
