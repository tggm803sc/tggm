// Native Studio's private, one-use QA server. It serves only an approved packaged copy.
import { createReadStream } from 'node:fs';
import { lstat, readFile, realpath, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runBatch, verifyBuild } from './local-qa-auto-next.mjs';

const type = Object.freeze({
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.map': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.gltf': 'model/gltf+json',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webm': 'video/webm',
  '.hdr': 'application/octet-stream', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2',
});
const stampName = 'tgg-desktop-build.json';
const shaPattern = /^[a-f0-9]{40}$/;

const samePath = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
const actual = async path => {
  const resolved = await realpath(path);
  if (!samePath(path, resolved)) throw new Error('A packaged QA path is not canonical.');
  return resolved;
};
const contained = (base, path) => {
  const remainder = relative(base, path);
  return remainder && !isAbsolute(remainder) && remainder !== '..' && !remainder.startsWith('..' + sep);
};

export async function selectPackage(app, root, sha) {
  if (!shaPattern.test(sha)) throw new Error('Expected the selected 40-character build ID.');
  const approved = [join(app, 'web'), join(app, 'studio-updates', 'revisions', sha)];
  if (!approved.some(path => samePath(path, root))) throw new Error('Not the installed Studio package or pinned Studio revision.');
  return actual(root);
}

function assetParts(target) {
  const path = new URL(target, 'http://127.0.0.1').pathname;
  if (target !== path || !/^\/(?:[a-z0-9_.-]+\/)*[a-z0-9_.-]+$/i.test(path) || target.includes('..')) return null;
  if (path === '/world.html' || path === '/game-runtime.js') return path.slice(1).split('/');
  if (!/^\/(?:assets|geo)\//.test(path) || !Object.hasOwn(type, extname(path).toLowerCase())) return null;
  return path.slice(1).split('/');
}

export async function startDisposableServer(root) {
  const server = createServer(async (request, response) => {
    const code = number => response.writeHead(number).end();
    try {
      if (request.headers.host !== '127.0.0.1:' + server.address().port) return code(403);
      if (request.method !== 'GET' && request.method !== 'HEAD') return code(405);
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      if (request.url === '/tgg-preview-build.json') {
        const stamp = await actual(join(root, stampName));
        const info = await lstat(stamp);
        if (!info.isFile() || info.size > 8192) return code(404);
        const parsed = JSON.parse(await readFile(stamp, 'utf8'));
        if (!shaPattern.test(parsed.commit)) return code(404);
        response.setHeader('Content-Type', 'application/json');
        return response.end(request.method === 'HEAD' ? undefined : JSON.stringify({ commit: parsed.commit }));
      }
      const parts = assetParts(request.url);
      if (!parts) return code(404);
      const file = await actual(join(root, ...parts));
      if (!contained(root, file)) return code(404);
      const info = await lstat(file);
      if (!info.isFile()) return code(404);
      response.setHeader('Content-Type', type[extname(file).toLowerCase()]);
      response.setHeader('Content-Length', info.size);
      if (request.method === 'HEAD') return response.end();
      const stream = createReadStream(file);
      response.on('close', () => stream.destroy());
      stream.on('error', () => response.destroy());
      stream.pipe(response);
    } catch {
      if (response.headersSent) response.destroy();
      else code(404);
    }
  });
  server.requestTimeout = 15_000;
  server.keepAliveTimeout = 2000;
  server.on('upgrade', (_, socket) => socket.destroy());
  await new Promise((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done));
  return {
    url: 'http://127.0.0.1:' + server.address().port + '/world.html',
    close: () => new Promise(done => {
      server.close(done);
      server.closeAllConnections();
    }),
  };
}

async function main(args) {
  const [root, sha, evidence, mode] = args;
  if (args.length !== 4 || !['headless', 'headed', 'verify-dry-run'].includes(mode) || !isAbsolute(evidence)) {
    throw new Error('Expected arguments from the Engine Studio QA toolbar.');
  }
  const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const packagedRoot = await selectPackage(app, root, sha);
  const runDir = await actual(evidence);
  const disposable = await startDisposableServer(packagedRoot);
  const ctl = new AbortController();
  const stop = () => ctl.abort(new Error('User stopped the Studio test.'));
  const input = createInterface({ input: process.stdin });
  input.on('line', line => { if (line === 'stop') stop(); });
  input.on('close', stop);
  try {
    const dryRun = mode === 'verify-dry-run';
    const options = { url: disposable.url, sha, evidence: runDir, show: mode === 'headed', dryRun };
    if (dryRun) await verifyBuild(options, ctl.signal);
    const receipt = await runBatch(options, { signal: ctl.signal, output: id => console.log('Running ' + id) });
    await writeFile(join(runDir, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    return receipt.outcome === 'pass' || receipt.outcome === 'dry-run' ? 0 : receipt.outcome === 'fail' ? 1 : 2;
  } finally {
    input.removeListener('close', stop);
    input.close();
    process.stdin.pause();
    await disposable.close();
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main(process.argv.slice(2)).then(code => { process.exitCode = code; }, err => {
    console.error(err.message);
    process.exitCode = 2;
  });
}
