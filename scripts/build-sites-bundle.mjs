/**
 * Build the FreeBuff Sites bundle for Living City.
 *
 * Sites enforces a 10 MiB total deployment cap, so the bundle contains only the
 * app shell (HTML/JS/CSS). Heavy assets are uploaded to the site's R2 bucket
 * separately and served by deploy/sites/worker.js at their original URLs.
 *
 *   node scripts/build-sites-bundle.mjs [--out artifacts/handoff/sites-prod]
 */
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const OUT = outIndex >= 0 ? args[outIndex + 1] : 'artifacts/handoff/sites-prod';
const DIST = 'dist';
const LIMIT = 10 * 1024 * 1024;

async function walk(dir, base = dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, base, out);
    else out.push(relative(base, full));
  }
  return out;
}

if (!existsSync(DIST)) throw new Error('dist/ is missing — run npm run build first.');

await rm(join(OUT, 'assets'), { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
await cp(DIST, join(OUT, 'assets'), { recursive: true });

let removed = 0;
for (const file of await walk(join(OUT, 'assets'))) {
  if (/\.(html|js|css)$/i.test(file)) continue;
  await rm(join(OUT, 'assets', file), { force: true });
  removed += 1;
}

// Drop directories that only held heavy assets.
async function prune(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = join(dir, entry.name);
    await prune(full);
    if ((await readdir(full)).length === 0) await rm(full, { recursive: true, force: true });
  }
}
await prune(join(OUT, 'assets'));

await cp('deploy/sites/worker.js', join(OUT, 'worker.js'));
await cp('deploy/sites/manifest.json', join(OUT, 'manifest.json'));

const esbuild = join('node_modules', '.bin', 'esbuild');
await new Promise((resolve, reject) => {
  const child = spawn(esbuild, ['src/builder/production-api.js', '--bundle', '--format=esm', '--platform=neutral', '--log-level=warning', `--outfile=${join(OUT, 'builder-api.mjs')}`], { stdio: 'inherit' });
  child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`esbuild exited ${code}`))));
});

const shellFiles = await walk(join(OUT, 'assets'));
let bytes = 0;
for (const file of shellFiles) bytes += (await stat(join(OUT, 'assets', file))).size;
const apiBytes = (await stat(join(OUT, 'builder-api.mjs'))).size;
const workerBytes = (await stat(join(OUT, 'worker.js'))).size;
const total = bytes + apiBytes + workerBytes;

console.log(`shell: ${shellFiles.length} files, ${bytes} bytes`);
console.log(`worker: ${workerBytes} bytes · builder API: ${apiBytes} bytes`);
console.log(`heavy files moved to R2: ${removed}`);
console.log(`deployment total: ${total} bytes (${(total / 1048576).toFixed(2)} MiB of ${(LIMIT / 1048576).toFixed(0)} MiB)`);
if (total > LIMIT) throw new Error(`Deployment exceeds the ${LIMIT}-byte Sites cap.`);

const manifest = JSON.parse(await readFile(join(OUT, 'manifest.json'), 'utf8'));
if (!manifest.modules.some((module) => module.name === 'builder-api.mjs')) throw new Error('manifest is missing builder-api.mjs');
await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
