/**
 * The production build, served over plain HTTP with a strict Content-Security
 * Policy such as an embedded or panel host would send.
 *
 * The dev server transforms modules (HMR, inline scripts) in ways a strict CSP
 * refuses, so a boot under Vite says nothing about a boot under CSP. This serves
 * `dist/` as-is and answers every request with the policy below; the drive gate
 * then runs against it exactly as against the dev server.
 *
 *   node scripts/serve-csp.mjs [port]     (default 5281)
 *
 * The policy is deliberately close to "self + data: + audio", because the audio
 * graph plays synthesised AudioBuffers through WebAudio and a host must not have
 * to allow those as a blob or inline source.
 */
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat, realpath } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const port = Number(process.argv[2] || 5281);
const root = await realpath(resolve('dist'));
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
};

const server = http.createServer(async (request, response) => {
  response.setHeader('Content-Security-Policy', CSP);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/healthz') {
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true }));
      return;
    }
    if (pathname.split('/').some((part) => part.startsWith('.'))) {
      response.writeHead(403).end();
      return;
    }
    let file = await realpath(resolve(root, `.${pathname === '/' ? '/universe.html' : pathname}`));
    if (file !== root && !file.startsWith(root + sep)) {
      response.writeHead(403).end();
      return;
    }
    let info = await stat(file);
    if (info.isDirectory()) {
      file = await realpath(resolve(file, 'index.html'));
      info = await stat(file);
    }
    response.writeHead(200, { 'Content-Type': types[extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': info.size });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    if (!response.headersSent) response.writeHead(404);
    response.end();
  }
});

server.listen(port, '127.0.0.1', () => console.log(`CSP static host http://127.0.0.1:${port} (${root})`));
