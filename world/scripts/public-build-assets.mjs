import { cpSync, lstatSync, mkdirSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

const PRIVATE_FOLDERS = [
  { parts: ['audio', 'tgg-catalog'], description: 'local catalog audio' },
  { parts: ['face-scan-kit'], description: 'a local face kit' },
  { parts: ['music'], description: 'raw album input' },
];

function fileInfo(path) {
  try { return lstatSync(path); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function foldersAt(root, parts, index = 0) {
  const info = fileInfo(root);
  // Treat a symlink at a reserved path (or one of its parents) as unsafe.
  if (index === parts.length || info?.isSymbolicLink()) return Boolean(info);
  if (!info?.isDirectory()) return false;
  return readdirSync(root).some(name =>
    name.toLowerCase() === parts[index] && foldersAt(join(root, name), parts, index + 1));
}

/** Paths are relative to a public or built directory, not content or names read from files. */
export function isPrivateBuildAsset(path) {
  const parts = path.toLowerCase().split(/[\\/]/);
  return PRIVATE_FOLDERS.some(folder => folder.parts.every((part, index) => parts[index] === part));
}

/** Detect stale builds independently of the source directory and without deleting anything. */
export function assertNoPrivateBuildAssets(outputDir) {
  const output = physicalPath(resolve(outputDir));
  for (const folder of PRIVATE_FOLDERS) {
    if (foldersAt(output, folder.parts)) {
      throw new Error(`The output already contains ${folder.description}. Use a clean output directory.`);
    }
  }
}

function isInside(root, path) {
  const offset = relative(root, path);
  return !isAbsolute(offset) && offset !== '..' && !offset.startsWith('../') && !offset.startsWith('..\\');
}

function physicalPath(path) {
  if (fileInfo(path)) return realpathSync(path);
  const parent = dirname(path);
  return parent === path ? path : resolve(physicalPath(parent), relative(parent, path));
}

function verifyOutputPath(publicDir, outputDir) {
  if (publicDir) {
    const source = physicalPath(resolve(publicDir));
    const output = physicalPath(resolve(outputDir));
    if (isInside(source, output) || isInside(output, source)) {
      throw new Error('The build output must be separate from the public inputs.');
    }
  }
  assertNoPrivateBuildAssets(outputDir);
}

/** Private audio and optional local scan kit never enter a packaged build. */
export function copyPublicBuildAssets(publicDir, outputDir) {
  verifyOutputPath(publicDir, outputDir);
  if (!publicDir || !fileInfo(publicDir)) return;
  mkdirSync(outputDir, { recursive: true });
  cpSync(publicDir, outputDir, {
    recursive: true,
    force: false,
    filter(source) {
      if (isPrivateBuildAsset(relative(publicDir, source))) return false;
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
  function outputPath(output) {
    // An explicit Rollup output.dir is cwd-relative; Vite's outDir is root-relative.
    return output.dir ? resolve(output.dir) : resolve(config.root, config.build.outDir);
  }
  function preflight() {
    if (!config.build.write) return;
    const outputs = [].concat(config.build.rollupOptions.output || {});
    for (const output of outputs) verifyOutputPath(config.publicDir, outputPath(output));
  }
  return {
    name: 'tgg-private-catalog-build-assets',
    apply: 'build',
    enforce: 'pre',
    config: () => ({ build: { copyPublicDir: false } }),
    configResolved(resolved) {
      config = resolved;
      // Vite may empty the output before writeBundle (including on watch start).
      preflight();
    },
    buildStart: preflight,
    load(id) {
      if (!config.publicDir || id.startsWith('\0')) return;
      const source = id.split(/[?#]/, 1)[0];
      if (isAbsolute(source) && (isPrivateBuildAsset(relative(config.publicDir, source))
        || (source.startsWith('/') && isPrivateBuildAsset(source.slice(1))))) {
        throw new Error('Local-only public files cannot be imported into a build.');
      }
    },
    writeBundle(output) {
      copyPublicBuildAssets(config.publicDir, outputPath(output));
    },
  };
}
