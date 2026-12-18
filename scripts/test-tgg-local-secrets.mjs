import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'tgg-local-secrets-'));
try {
  const output = join(dir, '.env.tgg.local');
  const run = () => spawnSync(process.execPath, ['scripts/bootstrap-tgg-local-secrets.mjs'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, TGG_SECRETS_OUTPUT: output },
  });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const content = readFileSync(output, 'utf8');
  const values = Object.fromEntries(content.split(/\r?\n/).filter(line => /^[A-Z0-9_]+=/.test(line)).map(line => {
    const index = line.indexOf('=');
    return [line.slice(0, index), line.slice(index + 1)];
  }));
  for (const key of ['POSTGRES_PASSWORD', 'TGG_COORDINATION_DB_PASSWORD', 'TGG_COORDINATION_TOKEN', 'TGG_PLAYER_SESSION_SECRET', 'TGG_VIDEO_AI_INTERNAL_TOKEN', 'DATABASE_URL']) {
    assert.ok(values[key], key + ' must be generated');
  }
  assert.equal(values.POSTGRES_PASSWORD.length, 64);
  assert.equal(values.TGG_COORDINATION_DB_PASSWORD.length, 64);
  assert.equal(values.TGG_COORDINATION_TOKEN.length, 96);
  assert.equal(values.TGG_PLAYER_SESSION_SECRET.length, 96);
  assert.equal(values.TGG_VIDEO_AI_INTERNAL_TOKEN.length, 96);
  assert.match(values.DATABASE_URL, new RegExp('postgresql://tgg:' + values.POSTGRES_PASSWORD + '@postgres:5432/tgg'));
  assert.equal(new Set([values.POSTGRES_PASSWORD, values.TGG_COORDINATION_DB_PASSWORD, values.TGG_COORDINATION_TOKEN, values.TGG_PLAYER_SESSION_SECRET, values.TGG_VIDEO_AI_INTERNAL_TOKEN]).size, 5);
  if (process.platform !== 'win32') assert.equal(statSync(output).mode & 0o777, 0o600);
  const second = run();
  assert.notEqual(second.status, 0, 'must refuse to overwrite existing secrets');
  assert.match(second.stderr, /Refusing to overwrite/);
  assert.equal(readFileSync(output, 'utf8'), content, 'existing credentials must remain unchanged');
  console.log('TGG local secret bootstrap passed: generated independent credentials, private permissions, and no-overwrite protection.');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
