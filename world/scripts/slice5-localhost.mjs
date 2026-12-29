/** Serve the staged World build on a dedicated, loopback-only origin. */
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCoopMiddleware } from '../server/lib/coop-rooms.mjs';
import { createSealedReviewProvider,sendSealedReceiptResponse } from './sealed-review-receipts.mjs';
import { SEALED_ROUTE } from '../game-studio/src/sealed-receipts-domain.mjs';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(packageRoot, 'dist');
const host = '127.0.0.1';
const [mode = '--solo', portOption = '48675', ...extra] = process.argv.slice(2);
const port = Number(portOption);
const manifestPin=extra.length===1&&mode==='--solo'?/^--review-receipts=([a-f0-9]{64})$/.exec(extra[0])?.[1]:null;
if ((extra.length&&!manifestPin) || !['--solo', '--coop'].includes(mode) ||
    !Number.isInteger(port) || port < 1024 || port > 65535) {
  console.error('Usage: node scripts/slice5-localhost.mjs [--solo|--coop] [port] [--review-receipts=<pinned manifest SHA256> (solo only)]');
  process.exit(1);
}
const expectedHost = host + ':' + port;
const origin = 'http://' + expectedHost;
const coop = mode === '--coop' ? createCoopMiddleware() : null;
const sealedProvider=manifestPin?createSealedReviewProvider({packageRoot,manifestSha256:manifestPin}):null;
const MIME = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.json':'application/json', '.gltf':'model/gltf+json', '.glb':'model/gltf-binary',
  '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp',
  '.svg':'image/svg+xml', '.woff2':'font/woff2', '.wav':'audio/wav', '.mp3':'audio/mpeg',
};
const deny = (res, status) => { res.writeHead(status, {'Content-Type':'text/plain; charset=utf-8'}); res.end('Unavailable'); };

await stat(resolve(dist, 'world.html'));
const server = createServer({requestTimeout: 10_000, headersTimeout: 5_000}, async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  // GLTFLoader reads packaged textures via same-origin, browser-created blob URLs.
  res.setHeader('Content-Security-Policy', "connect-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; object-src 'none'");
  if (req.socket.remoteAddress !== host || req.headers.host !== expectedHost ||
      Object.keys(req.headers).some(k => k === 'forwarded' || k.startsWith('x-forwarded-'))) return deny(res, 403);
  if (!req.url?.startsWith('/') || req.url.startsWith('//')) return deny(res, 400);
  if (req.url===SEALED_ROUTE || req.url.startsWith(SEALED_ROUTE+'?')) return sendSealedReceiptResponse(req,res,{provider:sealedProvider,origin});
  if (req.url.startsWith('/__tgg/')) {
    if (!coop || !req.url.startsWith('/__tgg/coop/')) return deny(res, 404);
    if (req.headers.origin !== origin || req.headers['sec-fetch-site'] === 'cross-site') return deny(res, 403);
    return coop(req, res, () => deny(res, 404));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return deny(res, 405);
  try {
    const path = decodeURIComponent(new URL(req.url, origin).pathname);
    if (path.includes('\\') || path.includes('\0')) return deny(res, 400);
    const file = resolve(dist, '.' + (path === '/' ? '/world.html' : path));
    if (!file.startsWith(dist + sep)) return deny(res, 404);
    const info = await stat(file);
    if (!info.isFile()) return deny(res, 404);
    res.writeHead(200, {'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Content-Length': info.size});
    if (req.method === 'HEAD') return res.end();
    const stream = createReadStream(file);
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  } catch {
    if (!res.headersSent) deny(res, 404);
  }
});
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
server.listen(port, host, () => console.log('TGG World Slice 5 (' + mode.slice(2) + '): ' + origin + '/world.html'));
