import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashArtifact } from './runtime.mjs';

const MiB = 1024 * 1024;
export const gameSiteBudget = Object.freeze({ total: 128 * MiB, file: 24 * MiB, entries: 4096, reserve: 64 * MiB });
const safeName = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const safeType = /\.(?:html?|m?js|css|json|webmanifest|svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|glb|gltf|hdr|ktx2|wasm|bin|mp[34]|ogg|opus|wav|webm|txt|md|riv|pdf)$/i;

export async function inspectGameSite(source, budget = gameSiteBudget) {
  const root = path.resolve(source);
  const info = await fs.lstat(root);
  if (info.isSymbolicLink() || !info.isDirectory()) throw new Error('Bundle must be a real directory');
  const files = [];
  let bytes = 0, entries = 0;
  async function walk(dir, relative = '', depth = 0) {
    if (depth > 16) throw new Error('Bundle directory depth exceeded');
    const items = await fs.opendir(dir);
    for await (const item of items) {
      if (++entries > budget.entries) throw new Error('Bundle entry limit exceeded');
      if (!safeName.test(item.name)) throw new Error('Unsupported bundle filename: ' + item.name);
      const name = relative ? relative + '/' + item.name : item.name;
      const from = path.join(dir, item.name);
      const meta = await fs.lstat(from);
      if (meta.isSymbolicLink()) throw new Error('Symbolic links are not allowed in bundles');
      if (meta.isDirectory()) await walk(from, name, depth + 1);
      else if (meta.isFile() && safeType.test(item.name)) {
        if (meta.size > budget.file) throw new Error('Bundle file limit exceeded: ' + name);
        if ((bytes += meta.size) > budget.total) throw new Error('Bundle byte limit exceeded');
        files.push({name, from});
      } else throw new Error('Unsupported bundle entry: ' + name);
    }
  }
  await walk(root);
  if (!files.some(f => f.name === 'index.html') || !files.some(f => f.name === 'world.html')) {
    throw new Error('Bundle must contain index.html and world.html');
  }
  const entry = await fs.readFile(path.join(root, 'world.html'), 'utf8');
  const module = entry.match(/<script[^>]+type="module"[^>]+src="\.\/(assets\/[A-Za-z0-9_.-]+\.js)"/i)?.[1];
  if (!/<title>\s*TGG World\s*<\/title>/i.test(entry) || !module || !files.some(f => f.name === module)) {
    throw new Error('Bundle does not contain the compiled TGG World entry and module');
  }
  return {root, files, bytes, module};
}

/** Stages only; does not activate any existing deployment or edit the source. */
export async function stageGameSite({ source, stagingRoot, expectedSha256, budget = gameSiteBudget }) {
  if (typeof expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedSha256)) throw new Error('An approved SHA-256 is required');
  const checked = await inspectGameSite(source, budget);
  const stageRoot = await fs.realpath(stagingRoot);
  const relative = path.relative(checked.root, stageRoot);
  if (relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep))) {
    throw new Error('Staging root must be outside the source bundle');
  }
  const {bsize, bavail} = await fs.statfs(stageRoot, {bigint:true});
  if (bsize * bavail < BigInt(2 * checked.bytes + budget.reserve)) throw new Error('Insufficient free space for staging plus a second release copy');
  const dest = await fs.mkdtemp(path.join(stageRoot, 'tgg-world-view-'));
  let complete = false;
  try {
    for (const file of checked.files) {
      const target = path.join(dest, ...file.name.split('/'));
      await fs.mkdir(path.dirname(target), {recursive:true});
      await fs.copyFile(file.from, target);
    }
    const copied = await inspectGameSite(dest,budget);
    const digest = await hashArtifact(dest);
    if (digest.sha256 !== expectedSha256.toLowerCase() || digest.bytes !== copied.bytes || digest.files !== copied.files.length) {
      throw new Error('Staged bundle does not match the approved artifact');
    }
    complete = true;
    return {schema:'tgg.game-site.staging.v1', state:'STAGED_NOT_DEPLOYED', path:dest, ...digest, entry:'world.html'};
  } finally {
    if (!complete) await fs.rm(dest, {recursive:true,force:true});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , source, stagingRoot, expectedSha256] = process.argv;
  if (!source || !stagingRoot || !expectedSha256) {
    console.error('Usage: node tgg-deploy/stage-game-site.mjs <compiled-dist> <existing-staging-root> <approved-sha256>');
    process.exitCode = 2;
  } else {
    try { console.log(JSON.stringify(await stageGameSite({source, stagingRoot, expectedSha256}), null, 2)); }
    catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}
