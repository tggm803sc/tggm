/**
 * Build the FreeBuff Sites bundle for Living City.
 *
 * Sites caps *Worker code* at 10 MiB but uploads static assets separately
 * (20,000 files, 25 MiB each), so the licensed models, HDR skies and audio ship
 * with the deployment by default. They used to be left to the site's R2 bucket,
 * and an environment without the FILES binding answered every GLB/HDR request
 * with the SPA fallback — which is why the avatar loaded as procedural.
 *
 * `--r2-heavy` strips the heavy files again for an environment that seeds the
 * bucket instead; deploy/sites/worker.js still serves them from R2 when bound.
 *
 *   node scripts/build-sites-bundle.mjs [--out artifacts/handoff/sites-prod] [--r2-heavy]
 */
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { walk } from '../tools/tgg-browser/src/fs.mjs';
import { assertNoPrivateBuildAssets } from './public-build-assets.mjs';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const OUT = outIndex >= 0 ? args[outIndex + 1] : 'artifacts/handoff/sites-prod';
const DIST = 'dist';
const CODE_LIMIT = 10 * 1024 * 1024;
const ASSET_LIMIT = 25 * 1024 * 1024;
const ASSET_COUNT_LIMIT = 20000;
const R2_HEAVY = args.includes('--r2-heavy');

if (!existsSync(DIST)) throw new Error('dist/ is missing — run npm run build first.');
assertNoPrivateBuildAssets(DIST);

await rm(join(OUT, 'assets'), { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
await cp(DIST, join(OUT, 'assets'), { recursive: true });

let removed = 0;
if (R2_HEAVY) {
  for (const file of await walk(join(OUT, 'assets'))) {
    if (/\.(html|js|css)$/i.test(file)) continue;
    // The world's PBR maps still ship inside the deployment: relying on the
    // bucket for them left the live world untextured whenever it was unbound.
    if (/(^|[\\/])2026[\\/]web[\\/].*\.jpe?g$/i.test(file.replace(/\\/g, '/'))) continue;
    await rm(join(OUT, 'assets', file), { force: true });
    removed += 1;
  }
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
const assets = [];
for (const file of shellFiles) assets.push({ file, size: (await stat(join(OUT, 'assets', file))).size });
const bytes = assets.reduce((sum, asset) => sum + asset.size, 0);
const codeBytes = assets.filter((asset) => /\.(html|js|css)$/i.test(asset.file)).reduce((sum, asset) => sum + asset.size, 0);
const apiBytes = (await stat(join(OUT, 'builder-api.mjs'))).size;
const workerBytes = (await stat(join(OUT, 'worker.js'))).size;
const codeTotal = codeBytes + apiBytes + workerBytes;
const total = bytes + apiBytes + workerBytes;

console.log(`shell: ${shellFiles.length} files, ${bytes} bytes`);
console.log(`worker: ${workerBytes} bytes · builder API: ${apiBytes} bytes`);
console.log(`heavy files moved to R2: ${removed}`);
console.log(`code: ${codeTotal} bytes (${(codeTotal / 1048576).toFixed(2)} MiB of ${(CODE_LIMIT / 1048576).toFixed(0)} MiB)`);
console.log(`upload: ${total} bytes (${(total / 1048576).toFixed(2)} MiB, ${shellFiles.length} assets)`);
if (codeTotal > CODE_LIMIT) throw new Error(`Worker code exceeds the ${CODE_LIMIT}-byte Sites cap.`);
if (shellFiles.length > ASSET_COUNT_LIMIT) throw new Error(`Deployment has ${shellFiles.length} assets, the Sites cap is ${ASSET_COUNT_LIMIT}.`);
const oversized = assets.filter((asset) => asset.size > ASSET_LIMIT);
if (oversized.length) throw new Error(`Asset ${oversized[0].file} is ${oversized[0].size} bytes, the Sites cap is ${ASSET_LIMIT}.`);

const manifest = JSON.parse(await readFile(join(OUT, 'manifest.json'), 'utf8'));
if (!manifest.modules.some((module) => module.name === 'builder-api.mjs')) throw new Error('manifest is missing builder-api.mjs');
await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
