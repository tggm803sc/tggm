#!/usr/bin/env node
// TGG FORGE - backup, verification and retention for the Git engine.
//
//   node platform/forge/scripts/backup.mjs --forgejo /usr/local/bin/forgejo \
//     --config /etc/tgg-forge/app.ini --out /backups/tgg-forge --keep 7
//   node platform/forge/scripts/backup.mjs --verify /backups/tgg-forge/<file>.tar.gz
//
// A backup is only reported as good when the archive lists cleanly (verify) and
// the manifest records its measured bytes and sha256. Nothing here writes to the
// engine; `dump` is a read-only export.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = new Map();
for (let i = 2; i < process.argv.length; i += 1) {
  const key = process.argv[i];
  if (!key.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next && !next.startsWith('--')) {
    args.set(key.slice(2), next);
    i += 1;
  } else {
    args.set(key.slice(2), true);
  }
}

const forgejo = args.get('forgejo') || 'forgejo';
const config = args.get('config');
const outDir = args.get('out') || '/backups/tgg-forge';
const keep = Number(args.get('keep') || 7);

if (args.has('verify')) {
  const file = args.get('verify');
  const listed = spawnSync('tar', ['-tzf', file], { encoding: 'utf8' });
  if (listed.status !== 0) {
    console.error(`verify failed: ${listed.stderr.trim()}`);
    process.exit(1);
  }
  const entries = listed.stdout.trim().split('\n').filter(Boolean);
  console.log(JSON.stringify({ ok: true, file, entries: entries.length }));
  process.exit(0);
}

if (!config) {
  console.error('usage: backup.mjs --forgejo <bin> --config <app.ini> [--out dir] [--keep n]');
  process.exit(2);
}

fs.mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const file = path.join(outDir, `tgg-forge-${stamp}.tar.gz`);

const dump = spawnSync(forgejo, ['dump', '--config', config, '--file', file, '--type', 'tar.gz'], { encoding: 'utf8' });
if (dump.status !== 0) {
  console.error(`dump failed: ${(dump.stderr || dump.stdout || '').trim()}`);
  process.exit(1);
}

const bytes = fs.statSync(file).size;
const sha256 = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const verify = spawnSync('tar', ['-tzf', file], { encoding: 'utf8' });
const entries = verify.status === 0 ? verify.stdout.trim().split('\n').filter(Boolean).length : 0;

const manifest = { file: path.basename(file), bytes, sha256, entries, verified: verify.status === 0, createdAt: new Date().toISOString() };
fs.writeFileSync(`${file}.json`, JSON.stringify(manifest, null, 2) + '\n');

if (!manifest.verified) {
  console.error('backup written but did not verify; keeping the failed archive for inspection');
  process.exit(1);
}

const archives = fs.readdirSync(outDir).filter((name) => name.endsWith('.tar.gz')).sort();
for (const stale of archives.slice(0, Math.max(0, archives.length - keep))) {
  fs.rmSync(path.join(outDir, stale), { force: true });
  fs.rmSync(path.join(outDir, `${stale}.json`), { force: true });
}

console.log(JSON.stringify(manifest));
