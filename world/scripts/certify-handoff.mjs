/**
 * Certify the Studio → World handoff outside the browser.
 *
 * Builds a real package for the monolith (untextured, so it processes in Node),
 * writes the delivered JSON, then re-imports that exact file through the World
 * side of the contract and reports what the package carries.
 *
 * The textured block needs a browser for its PNGs, so its package is certified
 * from the studio page; see docs/acceptance/TGG-WORLD-HANDOFF-2026-11-28.md.
 *
 *   node scripts/certify-handoff.mjs [--version 1.0.1] [--preset "material=presetId"]… [--report <file>]
 *
 * A finish pass is a new delivery version, not an edit of an old one, so bumping
 * `--version` and applying `--preset` produces a second package the ledger keeps
 * beside the first. `--report` keeps a variant run from overwriting the record of
 * the original delivery.
 */
import './lib/dom-shims.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { processGLB, exportLODChain } from '../src/graphics/pipeline.js';
import { buildLODChain } from '../src/graphics/lod.js';
import {
  HandoffHistory,
  buildPackage,
  importPackage,
  serialisePackage,
  sha256Hex,
  validatePackage,
} from '../src/graphics/handoff.js';

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1] ?? fallback;
};
const pairs = (name) => args.reduce((list, arg, index) => (arg === name && args[index + 1] ? [...list, args[index + 1]] : list), []);

const ASSET = 'tgg.studio-monolith';
const VERSION = flag('--version', '1.0.0');
const NAME = 'Studio monolith';
const MATERIAL_PRESETS = Object.fromEntries(
  pairs('--preset')
    .map((pair) => pair.split('='))
    .filter(([material, id]) => material && id),
);
const REPORT = flag('--report', 'public/assets/studio/handoff-report.json');
const root = new URL('../', import.meta.url);
const outDir = new URL('artifacts/handoff/', root);
await mkdir(outDir, { recursive: true });

const bytes = new Uint8Array(await readFile(new URL('public/assets/studio/studio-monolith-source.glb', root)));
const source = bytes.slice().buffer;

const results = {};
for (const profile of ['pc', 'mobile']) {
  const result = await processGLB(source, {
    name: NAME,
    profile,
    materialPresets: Object.keys(MATERIAL_PRESETS).length ? MATERIAL_PRESETS : null,
  });
  if (!result.ok) {
    console.error(`${profile} failed: ${result.error || result.validation?.errors?.join('; ')}`);
    process.exit(1);
  }
  const finish = result.actions.find((action) => action.id === 'material-presets');
  if (finish) console.log(`${profile.padEnd(6)} finish ${finish.detail}`);
  const chain = buildLODChain(result.optimizedScene, { profile, name: NAME });
  const exported = await exportLODChain(chain, { animations: result.source.animations });
  if (!exported.ok) {
    console.error(`${profile} chain export failed.`);
    process.exit(1);
  }
  results[profile] = { result, exported };
  console.log(
    `${profile.padEnd(6)} optimized ${result.after.bytes} B · chain ` +
      exported.levels.map((level) => `${level.triangles}t/${level.bytes}B@${level.distance}m`).join(' '),
  );
}

const pkg = await buildPackage({
  assetId: ASSET,
  version: VERSION,
  name: NAME,
  createdAt: new Date().toISOString(),
  targetProfile: 'pc',
  source: { buffer: source },
  optimized: { buffer: results.pc.result.buffer },
  chains: { pc: results.pc.exported, mobile: results.mobile.exported },
});
if (!pkg.ok) {
  console.error('Package build failed:', pkg.errors.map((error) => error.message).join('; '));
  process.exit(1);
}

const validation = await validatePackage(pkg);
console.log(`checks ${validation.checks.filter((check) => check.ok).length}/${validation.checks.length} pass · state ${validation.state}`);
for (const check of validation.checks) console.log(`  ${check.ok ? 'pass' : 'fail'}  ${check.detail}`);
if (!validation.ok) process.exit(1);

const text = serialisePackage(pkg);
const delivered = new URL(`${ASSET}-${VERSION}.tggworld.json`, outDir);
await writeFile(delivered, text);
const deliveredSha = await sha256Hex(new TextEncoder().encode(text));
console.log(`wrote ${delivered.pathname} (${text.length} B, sha256 ${deliveredSha.slice(0, 16)}…)`);

// Re-import exactly what was written, as TGG World would.
const history = new HandoffHistory({ records: [] });
const first = await importPackage(await readFile(delivered, 'utf8'), { history });
const second = await importPackage(await readFile(delivered, 'utf8'), { history });
if (!first.ok || first.state !== 'imported') {
  console.error('Re-import failed:', first.errors.map((error) => error.message).join('; '));
  process.exit(1);
}
if (!second.ok || !second.alreadyImported) {
  console.error('Re-import was not idempotent.');
  process.exit(1);
}
console.log(`re-import ${first.state} · history ${history.list().length} record · second import alreadyImported=${second.alreadyImported}`);

const report = {
  format: pkg.manifest.format,
  generatedAt: new Date().toISOString(),
  assetId: ASSET,
  version: VERSION,
  materialPresets: MATERIAL_PRESETS,
  package: { path: delivered.pathname.split('/').slice(-2).join('/'), bytes: text.length, sha256: deliveredSha },
  manifest: pkg.manifest,
  checks: validation.checks,
  reimport: { state: first.state, records: history.list().length, idempotent: Boolean(second.alreadyImported) },
};
await writeFile(new URL(REPORT, root), `${JSON.stringify(report, null, 2)}\n`);
console.log(`report ${REPORT}`);
console.log(`PC ${pkg.manifest.lod.pc.length} levels · Android ${pkg.manifest.lod.android.length} levels · ${pkg.manifest.totals.files} files · ${pkg.manifest.totals.bytes} B`);
