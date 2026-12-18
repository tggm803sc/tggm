/**
 * Certify the textured block handoff package in a browser.
 *
 * The monolith certifies in Node (`scripts/certify-handoff.mjs`) because it
 * carries no images. The block's three PNGs have to be decoded before they can
 * be re-embedded in the optimized export and the LOD levels, and Node has no
 * image decoder, so this runs in the studio page and hands the serialised
 * package to the caller to write.
 *
 * Import it from a page served by the dev server:
 *
 *   const built = await (await import('/scripts/browser/certify-textured-block.js')).certifyTexturedBlock();
 *
 * `/assets/studio/textured-block-source.glb` is read, never rewritten.
 */
import { exportLODChain, processGLB } from '../../src/graphics/pipeline.js';
import { buildLODChain } from '../../src/graphics/lod.js';
import { buildPackage, serialisePackage, sha256Hex, validatePackage } from '../../src/graphics/handoff.js';

export const ASSET_ID = 'tgg.textured-block';
export const VERSION = '1.0.1';
export const NAME = 'Textured block';
export const SOURCE_PATH = '/assets/studio/textured-block-source.glb';

export async function certifyTexturedBlock({ version = VERSION } = {}) {
  const response = await fetch(SOURCE_PATH);
  if (!response.ok) throw new Error(`cannot fetch ${SOURCE_PATH}: ${response.status}`);
  const source = await response.arrayBuffer();

  const results = {};
  for (const profile of ['pc', 'mobile']) {
    const result = await processGLB(source, { name: NAME, profile });
    if (!result.ok) throw new Error(`${profile}: ${result.error || result.validation?.errors?.join('; ')}`);
    const exported = await exportLODChain(buildLODChain(result.optimizedScene, { profile, name: NAME }), {
      animations: result.source.animations,
    });
    if (!exported.ok) throw new Error(`${profile}: LOD chain export failed.`);
    results[profile] = { result, exported };
  }

  const pkg = await buildPackage({
    assetId: ASSET_ID,
    version,
    name: NAME,
    createdAt: new Date().toISOString(),
    targetProfile: 'pc',
    source: { buffer: source },
    optimized: { buffer: results.pc.result.buffer },
    chains: { pc: results.pc.exported, mobile: results.mobile.exported },
  });
  if (!pkg.ok) throw new Error(pkg.errors.map((error) => error.message).join('; '));

  const validation = await validatePackage(pkg);
  if (!validation.ok) throw new Error(validation.errors.map((error) => error.message).join('; '));

  const text = serialisePackage(pkg);
  return {
    assetId: ASSET_ID,
    version,
    text,
    sha256: await sha256Hex(new TextEncoder().encode(text)),
    bytes: new TextEncoder().encode(text).length,
    checks: validation.checks,
    manifest: pkg.manifest,
  };
}
