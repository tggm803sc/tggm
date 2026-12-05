import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDeployRuntime } from './runtime.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': body.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = []; let size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > 32 * 1024) throw new Error('Request body exceeds 32 KB'); chunks.push(chunk); }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function isInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

export function createDeployServer({
  runtime = createDeployRuntime(),
  host = process.env.TGG_DEPLOY_BIND || '127.0.0.1',
  port = Number(process.env.TGG_DEPLOY_PORT || 8788),
  token = process.env.TGG_DEPLOY_TOKEN || '',
  artifactRoot = process.env.TGG_DEPLOY_ARTIFACT_ROOT || 'dist',
  corsOrigins = process.env.TGG_DEPLOY_CORS_ORIGINS || '',
  defaultProject = process.env.TGG_DEPLOY_DEFAULT_PROJECT || 'tgg-os',
  hostMap = process.env.TGG_DEPLOY_HOST_MAP || '{}',
} = {}) {
  const root = path.resolve(artifactRoot);
  const allowedOrigins = new Set(corsOrigins.split(',').map((value) => value.trim()).filter(Boolean));
  const projectByHost = typeof hostMap === 'string' ? JSON.parse(hostMap || '{}') : hostMap;
  if (!projectByHost || typeof projectByHost !== 'object' || Array.isArray(projectByHost)) throw new Error('TGG_DEPLOY_HOST_MAP must be a JSON object');
  const projectForRequest = (req) => {
    const header = String(req.headers.host || '').toLowerCase();
    const hostname = header.startsWith('[') ? header.slice(1, header.indexOf(']')) : header.split(':')[0];
    return projectByHost[hostname] || defaultProject;
  };
  const remote = !['127.0.0.1', '::1', 'localhost'].includes(host);
  if (remote && (!token || process.env.TGG_DEPLOY_ALLOW_REMOTE !== '1')) throw new Error('Remote binding requires TGG_DEPLOY_TOKEN and TGG_DEPLOY_ALLOW_REMOTE=1');

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
      res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
      res.setHeader('access-control-allow-headers', 'authorization,content-type');
      res.setHeader('access-control-max-age', '600');
    }
    if (req.method === 'OPTIONS') { res.writeHead(origin && !allowedOrigins.has(origin) ? 403 : 204); return res.end(); }

    try {
      const url = new URL(req.url || '/', 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/v1/health') return sendJson(res, 200, { ok: true, authority: 'TGG', service: 'TGG Native Deploy', at: new Date().toISOString() });
      if (req.method === 'GET' && ['/v1/projects', '/v1/status', '/v1/releases'].includes(url.pathname) && (!token || req.headers.authorization !== `Bearer ${token}`)) return sendJson(res, 401, { ok: false, error: 'UNAUTHORIZED' });
      if (req.method === 'GET' && url.pathname === '/v1/projects') return sendJson(res, 200, { projects: await runtime.listProjects(), defaultProject });
      if (req.method === 'GET' && url.pathname === '/v1/status') return sendJson(res, 200, await runtime.status(url.searchParams.get('project') || defaultProject));
      if (req.method === 'GET' && url.pathname === '/v1/releases') return sendJson(res, 200, { releases: await runtime.list(url.searchParams.get('project') || defaultProject) });
      if (req.method === 'POST' && ['/v1/deploy', '/v1/rollback'].includes(url.pathname)) {
        if (token ? req.headers.authorization !== 'Bearer ' + token : remote) return sendJson(res, 401, { ok: false, error: 'UNAUTHORIZED' });
        const input = await readJsonBody(req);
        const project = input.project || defaultProject;
        if (url.pathname === '/v1/rollback') return sendJson(res, 200, await runtime.rollback({ project, releaseId: input.releaseId }));
        const artifactPath = path.resolve(root, String(input.artifactPath || '.'));
        if (!isInside(root, artifactPath)) return sendJson(res, 400, { ok: false, error: 'ARTIFACT_PATH_OUTSIDE_ROOT' });
        return sendJson(res, 201, await runtime.deploy({ artifactPath, expectedSha256: input.expectedSha256, project, label: input.label }));
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        let project = projectForRequest(req);
        let requestPath;
        try { requestPath = decodeURIComponent(url.pathname); }
        catch { return sendJson(res, 400, { ok: false, error: 'INVALID_PATH' }); }
        // Project-scoped paths allow independent Website Builder sites on one TGG host.
        const sitePath = /^\/sites\/([a-z0-9][a-z0-9._-]{0,63})(?:\/(.*))?$/.exec(requestPath);
        let relative;
        if (sitePath) {
          project = sitePath[1];
          relative = sitePath[2] || 'index.html';
        } else {
          relative = requestPath.replace(/^\/+/, '') || 'index.html';
        }
        const site = await runtime.site(project);
        if (!site) return sendJson(res, 503, { ok: false, error: 'NO_RELEASE', message: 'No TGG release has been deployed for this project yet' });
        if (relative.split('/').includes('..')) return sendJson(res, 400, { ok: false, error: 'INVALID_PATH' });
        let file = path.resolve(site, relative);
        if (!isInside(site, file) || file === site) file = path.join(site, 'index.html');
        try {
          const stat = await fs.stat(file);
          if (stat.isDirectory()) file = path.join(file, 'index.html');
          const body = await fs.readFile(file);
          res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': body.length, 'x-content-type-options': 'nosniff' });
          return req.method === 'HEAD' ? res.end() : res.end(body);
        } catch (error) {
          if (error.code === 'ENOENT') {
            try { const body = await fs.readFile(path.join(site, 'index.html')); res.writeHead(200, { 'content-type': MIME['.html'], 'content-length': body.length, 'x-content-type-options': 'nosniff' }); return req.method === 'HEAD' ? res.end() : res.end(body); } catch {}
          }
          return sendJson(res, 404, { ok: false, error: 'NOT_FOUND' });
        }
      }
      return sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
    } catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message || 'BAD_REQUEST' });
    }
  });
  return { server, host, port };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const service = createDeployServer();
  service.server.listen(service.port, service.host, () => process.stdout.write(`TGG Native Deploy listening at http://${service.host}:${service.port}\n`));
}
