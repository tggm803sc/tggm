/** Offline staging for a verified, disposable Engine Studio package. Never launches any tool. */
import { createHash } from 'node:crypto';
import { cp, lstat, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const sha = /^[a-f0-9]{64}$/;
const revision = /^[a-f0-9]{40}$/;
const schema = 'tgg-engine-studio-qa-inputs/v1';
const files = Object.freeze([
  'local-qa-engine-studio.mjs', 'local-qa-auto-next.mjs', 'local-qa-browser-guard.mjs',
  'accept-richburg-rest-parking.mjs', 'accept-chester-market.mjs'
]);
const scriptsHome = dirname(fileURLToPath(import.meta.url));
const maxBytes = 2 * 1024 ** 3;
const maxFiles = 20000;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const simpleName = /^[a-z0-9_.@+() -]+$/i;
const deny = /^(?:\.git|\.env.*|studio-updates|qa|user data|userdata|saves?|.*\.(?:pem|key|pfx|p12|lnk))$/i;

async function hashFile(filename) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filename)) hash.update(chunk);
  return hash.digest('hex');
}
async function safeInfo(filename) {
  const info = await lstat(filename);
  if (!info.isFile() && !info.isDirectory()) throw new Error('Package links and special files are not allowed.');
  return info;
}
async function regular(filename) {
  if (!(await safeInfo(filename)).isFile()) throw new Error('Expected a regular package file.');
}
async function readJson(filename) {
  const info = await safeInfo(filename);
  if (!info.isFile() || info.size > 4194304) throw new Error('Expected a bounded JSON manifest.');
  return JSON.parse(await readFile(filename, 'utf8'));
}

export async function treeDigest(root) {
  root = resolve(root);
  if (!(await safeInfo(root)).isDirectory()) throw new Error('Expected a prepared directory.');
  const tree = createHash('sha256').update('TGG_ENGINE_STUDIO_TREE_V1\n');
  let total = 0, files = 0;
  const walk = async (folder, depth) => {
    if (depth > 40) throw new Error('Package too deep.');
    const names = (await readdir(folder)).sort();
    const caseKeys = new Set();
    for (const leaf of names) {
      if (!simpleName.test(leaf) || leaf.endsWith('.') || leaf.endsWith(' ') || deny.test(leaf) ||
          /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(leaf) || caseKeys.has(leaf.toLowerCase()))
        throw new Error('Unexpected or private-looking package path.');
      caseKeys.add(leaf.toLowerCase());
      const path = join(folder, leaf);
      const entry = await safeInfo(path);
      const portable = relative(root, path).split(sep).join('/');
      if (entry.isDirectory()) {
        tree.update(JSON.stringify(['d', portable]) + '\n');
        await walk(path, depth + 1);
      } else {
        if ((++files > maxFiles) || ((total += entry.size) > maxBytes)) throw new Error('Package exceeds QA staging limits.');
        tree.update(JSON.stringify(['f', portable, entry.size, await hashFile(path)]) + '\n');
      }
    }
  };
  await walk(root, 0);
  return tree.digest('hex');
}

async function exactChildren(root, names) {
  const children = (await readdir(root)).sort();
  if (JSON.stringify(children) !== JSON.stringify([...names].sort())) throw new Error('Unexpected QA toolchain contents.');
}

async function checkPrerequisites(runtime, lockFile) {
  await exactChildren(runtime, ['node.exe', 'node_modules', 'browsers']);
  await regular(join(runtime, 'node.exe'));
  const mods = join(runtime, 'node_modules');
  await exactChildren(mods, ['playwright', 'playwright-core']);
  const lock = await readJson(lockFile);
  for (const name of ['playwright', 'playwright-core']) {
    const pinned = lock.packages?.['node_modules/' + name]?.version;
    const actual = await readJson(join(mods, name, 'package.json'));
    if (!pinned || actual.name !== name || actual.version !== pinned) throw new Error('Playwright does not match the checked-in lock.');
  }
  const browserManifest = await readJson(join(mods, 'playwright-core', 'browsers.json'));
  const required = {
    'chromium': 'chrome-win/chrome.exe', 'chromium-headless-shell': 'chrome-win/headless_shell.exe',
    'ffmpeg': 'ffmpeg-win64.exe', 'winldd': 'PrintDeps.exe',
  };
  const dirs = [];
  for (const [label, filename] of Object.entries(required)) {
    const info = browserManifest.browsers?.find(item => item.name === label);
    if (!/^\d{1,7}$/.test(info?.revision)) throw new Error('Missing pinned browser tool revision.');
    const dir = label.replaceAll('-', '_') + '_' + info.revision;
    dirs.push(dir);
    const item = join(runtime, 'browsers', dir);
    await regular(join(item, 'INSTALLATION_COMPLETE'));
    await regular(join(item, ...filename.split('/')));
  }
  await exactChildren(join(runtime, 'browsers'), dirs);
}

export async function stageCandidate({ portable, runtime, output, receipt, receiptSha256 },
    { scripts = scriptsHome, lock = join(scriptsHome, '..', 'package-lock.json') } = {}) {
  if (!sha.test(receiptSha256)) throw new Error('Supply the trusted input receipt SHA-256.');
  if (!(await safeInfo(receipt)).isFile() || (await lstat(receipt)).size > 8192) throw new Error('Invalid input receipt.');
  const receiptBytes = await readFile(receipt);
  if (digest(receiptBytes) !== receiptSha256) throw new Error('Input receipt checksum mismatch.');
  const expected = JSON.parse(receiptBytes.toString('utf8'));
  if (expected.schema !== schema || !revision.test(expected.buildId) ||
      !sha.test(expected.studioTreeSha256) || !sha.test(expected.runtimeTreeSha256))
    throw new Error('Invalid trusted input receipt.');

  const roots = await Promise.all([portable, runtime, output].map(path => realpath(path)));
  [portable, runtime, output] = roots;
  const overlaps = (a, b) => a === b || a.startsWith(b + sep) || b.startsWith(a + sep);
  if (overlaps(portable, output) || overlaps(runtime, output) || overlaps(portable, runtime))
    throw new Error('Input and output directories must be separate.');
  if (await treeDigest(portable) !== expected.studioTreeSha256 || await treeDigest(runtime) !== expected.runtimeTreeSha256)
    throw new Error('The prepared Studio or QA runtime did not match the trusted receipt.');
  await regular(join(portable, 'TGG-Engine-Studio.exe'));
  await regular(join(portable, 'web', 'world.html'));
  await regular(join(portable, 'web', 'game-studio', 'index.html'));
  if ((await readJson(join(portable, 'web', 'tgg-desktop-build.json'))).commit !== expected.buildId)
    throw new Error('Portable Studio build differs from the trusted receipt.');
  await checkPrerequisites(runtime, lock);
  if (!(await safeInfo(output)).isDirectory()) throw new Error('Expected a private staging folder.');

  const staging = await mkdtemp(join(output, 'Tgg-Studio-QA-'));
  const candidate = join(staging, 'TGG-Engine-Studio');
  try {
    await cp(portable, candidate, {recursive:true, force:false, errorOnExist:true, verbatimSymlinks:true});
    if (await treeDigest(candidate) !== expected.studioTreeSha256) throw new Error('Copied Studio checksum mismatch.');
    const sidecar = join(candidate, 'qa');
    await cp(runtime, sidecar, {recursive:true, force:false, errorOnExist:true, verbatimSymlinks:true});
    if (await treeDigest(sidecar) !== expected.runtimeTreeSha256) throw new Error('Copied QA runtime checksum mismatch.');
    const helpers = {};
    for (const file of files) {
      await regular(join(scripts,file));
      const bytes = await readFile(join(scripts,file));
      await writeFile(join(sidecar,file), bytes, {flag:'wx'});
      helpers[file] = digest(bytes);
    }
    const stamp = { schema:'tgg-engine-studio-qa-candidate/v1', buildId:expected.buildId,
      inputReceiptSha256:receiptSha256, studioTreeSha256:expected.studioTreeSha256,
      runtimeTreeSha256:expected.runtimeTreeSha256, helpers };
    await writeFile(join(candidate, 'qa-candidate-receipt.json'), JSON.stringify(stamp,null,2) + '\n', {flag:'wx'});
    return { candidate, ...stamp };
  } catch (error) {
    await rm(staging, {recursive:true, force:true});
    throw error;
  }
}

async function main(argv) {
  if (argv.length === 2 && argv[0] === '--fingerprint-directory') {
    // For a trusted build producer to report identity; this alone confers no trust.
    console.log(await treeDigest(argv[1]));
  } else if (argv.length === 6 && argv[0] === '--stage-private-candidate') {
    const [,portable,runtime,output,receipt,receiptSha256] = argv;
    console.log(JSON.stringify(await stageCandidate({portable,runtime,output,receipt,receiptSha256}),null,2));
  } else {
    throw new Error('Use --fingerprint-directory DIR or --stage-private-candidate PORTABLE RUNTIME PRIVATE_OUTPUT RECEIPT RECEIPT_SHA256.');
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode=2; });
