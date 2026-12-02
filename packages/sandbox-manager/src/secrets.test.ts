import { describe, it, expect } from 'vitest';
import { isSecretPath, filterSecrets } from './secrets.js';

describe('secret detection', () => {
  it('flags common secret files', () => {
    for (const p of [
      '.env',
      '.env.local',
      'config/.env.production',
      'server.key',
      'cert.pem',
      'id_rsa',
      '.npmrc',
      '.aws/credentials',
      'secrets.yaml',
      'config/credentials.json',
      '.ssh/id_ed25519',
      '.kube/config',
    ]) {
      expect(isSecretPath(p), p).toBe(true);
    }
  });

  it('does not flag ordinary source files', () => {
    for (const p of [
      'src/index.ts',
      'README.md',
      'package.json',
      'src/environment.ts',
      'tests/secrets.test.ts',
    ]) {
      expect(isSecretPath(p), p).toBe(false);
    }
  });

  it('excludes secrets by default', () => {
    const files = { 'src/a.ts': 'a', '.env': 'SECRET=1', 'cert.pem': 'x' };
    const { included, excluded } = filterSecrets(files);
    expect(Object.keys(included)).toEqual(['src/a.ts']);
    expect(excluded).toEqual(['.env', 'cert.pem']);
  });

  it('includes everything when includeSecrets is true', () => {
    const files = { 'src/a.ts': 'a', '.env': 'SECRET=1' };
    const { included, excluded } = filterSecrets(files, true);
    expect(Object.keys(included).sort()).toEqual(['.env', 'src/a.ts']);
    expect(excluded).toEqual([]);
  });

  it('normalizes windows-style separators', () => {
    expect(isSecretPath('config\\.env')).toBe(true);
  });
});