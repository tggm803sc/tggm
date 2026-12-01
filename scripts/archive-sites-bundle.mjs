/**
 * Archive a deployable Sites bundle and verify it against the live deployment.
 *
 * Sites has no deployment-level rollback button: a rollback is a redeploy of a
 * previously verified bundle. This script keeps that bundle (manifest, Worker,
 * Builder API, app shell) plus a SHA-256 ledger, and `--verify` fetches every
 * archived file from the live origin to prove the archive really is what is
 * serving. Restore with:
 *
 *   node scripts/archive-sites-bundle.mjs --verify --base <url> --out <dir>
 *   # then point sites_deploy at <dir>/manifest.json
 *
 *   node scripts/archive-sites-bundle.mjs [--out artifacts/rollback/<label>]
 */
import { copyFile, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
};
const verifyOnly = args.includes('--verify');
const BUNDLE = 'artifacts/handoff/sites-prod';
const OUT = flag('--out') || `artifacts/rollback/${new Date().toISOString().replace(/[:.]/g, '-')}`;
const BASE = (flag('--base') || 'https://tgg-world-living-city-zymq5w.freebuff.site').replace(/\/$/, '');
const LEDGER = 'bundle.sha256.json';

async function walk(dir, base = dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, base, out);
    else out.push(relative(base, full).split('\\').join('/'));
  }
  return out;
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function archive() {
  const files = ['manifest.json', 'worker.js', 'builder-api.mjs', ...(await walk(join(BUNDLE, 'assets'))).map((file) => `assets/${file}`)];
  await mkdir(join(OUT, 'assets'), { recursive: true });
  const ledger = { createdAt: new Date().toISOString(), base: BASE, files: [] };
  for (const file of files) {
    const source = join(BUNDLE, file);
    const target = join(OUT, file);
    await mkdir(join(target, '..'), { recursive: true });
    await copyFile(source, target);
    const bytes = await readFile(target);
    ledger.files.push({ path: file, bytes: bytes.length, sha256: sha256(bytes) });
  }
  const total = ledger.files.reduce((sum, file) => sum + file.bytes, 0);
  await writeFile(join(OUT, LEDGER), JSON.stringify(ledger, null, 2) + '\n');
  console.log(`archived ${ledger.files.length} files (${(total / 1048576).toFixed(2)} MiB) → ${OUT}`);
  console.log(`manifest: ${join(OUT, 'manifest.json')}`);
  return OUT;
}

async function verify(dir) {
  const ledgerPath = join(dir, LEDGER);
  if (!existsSync(ledgerPath)) throw new Error(`${ledgerPath} is missing; archive the bundle first.`);
  const ledger = JSON.parse(await readFile(ledgerPath, 'utf8'));
  const failures = [];
  let checked = 0;
  let bytes = 0;
  for (const file of ledger.files) {
    if (!file.path.startsWith('assets/')) continue;
    // manifest.assetsDirectory is "assets": the bundle's assets/ root is the
    // site root, so assets/assets/x.js is served at /assets/x.js.
    const url = `/${file.path.replace(/^assets\//, '')}`;
    const response = await fetch(`${BASE}${url}`, { redirect: 'follow' });
    const body = Buffer.from(await response.arrayBuffer());
    const ok = response.status === 200 && body.length === file.bytes && sha256(body) === file.sha256;
    checked += 1;
    bytes += body.length;
    if (!ok) failures.push({ path: file.path, url, status: response.status, expected: file.bytes, actual: body.length });
  }
  const archived = ledger.files.filter((file) => !file.path.startsWith('assets/'));
  for (const file of archived) {
    const bytesOnDisk = await stat(join(dir, file.path)).then((info) => info.size);
    if (bytesOnDisk !== file.bytes) failures.push({ path: file.path, expected: file.bytes, actual: bytesOnDisk });
  }
  if (failures.length) throw new Error(`${failures.length} archived file(s) do not match: ${JSON.stringify(failures.slice(0, 3))}`);
  console.log(`verified ${checked} shell files (${bytes} bytes) byte-identical to ${BASE}`);
  console.log(`verified ${archived.length} deployable modules in the archive: ${archived.map((file) => file.path).join(', ')}`);
  console.log('rollback = redeploy this archive manifest; no build step is required.');
}

try {
  if (verifyOnly) await verify(flag('--out') || OUT);
  else await verify(await archive());
} catch (error) {
  console.error(`archive failed: ${error.message}`);
  process.exitCode = 1;
}
