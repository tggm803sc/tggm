import { cpSync, lstatSync, mkdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const LOCAL_CATALOG_DIR = ['audio', 'tgg-catalog'];

function fileInfo(path) {
  try { return lstatSync(path); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** Copy the regular public tree, never traversing the private catalog folder. */
export function copyPublicBuildAssets(publicDir, outputDir) {
  if (!publicDir || !fileInfo(publicDir)) return;
  const privateOutput = join(outputDir, ...LOCAL_CATALOG_DIR);
  if (fileInfo(privateOutput)) {
    throw new Error('The output already contains local catalog audio. Use a clean output directory.');
  }
  mkdirSync(outputDir, { recursive: true });
  cpSync(publicDir, outputDir, {
    recursive: true,
    force: false,
    filter(source) {
      const parts = relative(publicDir, source).split(sep).map(part => part.toLowerCase());
      if (LOCAL_CATALOG_DIR.every((part, i) => parts[i] === part)) return false;
      // Refuse aliases rather than unknowingly copying or publishing another
      // location through a link, including a link to the excluded directory.
      if (lstatSync(source).isSymbolicLink()) throw new Error('Symlinked public assets cannot be packaged.');
      return true;
    },
  });
}

/** Dev retains its regular public directory; only artifact builds filter it. */
export function privateCatalogBuildAssets() {
  let config;
  return {
    name: 'tgg-private-catalog-build-assets',
    apply: 'build',
    config: () => ({ build: { copyPublicDir: false } }),
    configResolved(resolved) { config = resolved; },
    writeBundle(output) {
      copyPublicBuildAssets(config.publicDir, resolve(config.root, output.dir || config.build.outDir));
    },
  };
}
