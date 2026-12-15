/**
 * TGG Server — the local hosting runtime.
 *
 * One HTTP server hosts application builds, serves their large assets from TGG
 * Storage, and exposes the management API. The defaults are deliberately
 * local-only: it binds to 127.0.0.1, the management API needs an admin token,
 * and CORS stays off. Exposing it is a network decision, not a default.
 *
 * Static builds are served from `apps/<id>/deployments/<version>`; a missing
 * file falls back to storage key `<app-id>/<path>`, which is how a small
 * application deployment carries a large asset set outside its bundle.
 */
import { randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream, promises as fs } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';

import {
  BACKUP_DIRECTORY,
  createFullBackup,
  listBackups,
  recoverBackups,
  restoreFullBackup,
  verifyBackup,
  writeServerConfig,
} from './backup.mjs';
import { createAuth } from './auth.mjs';
import { createLocalCoopBoundary } from './local-coop-boundary.mjs';
import { createPrivateControllerRelay } from './private-controller-relay.mjs';
import { DeploymentEngine } from './deploy.mjs';
import { deployZip, inspectDeploymentZip, ZIP_LIMITS } from './deploy-zip.mjs';
import { LocalStorage, normalizeStorageKey } from './storage.mjs';

const SERVER_NAME = 'TGG Server';
const SERVER_VERSION = '0.1.0';

const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.hdr': 'image/vnd.radiance',
  '.exr': 'image/x-exr',
  '.ktx2': 'image/ktx2',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.zip': 'application/zip',
  '.woff2': 'font/woff2',
});

const mimeType = (file) => MIME[extname(file || '').toLowerCase()] || 'application/octet-stream';

const API_LIMIT = 1024 * 1024;
const CHUNK_LIMIT = 32 * 1024 * 1024;

function decodePathPart(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    throw httpError(400, 'Malformed URL encoding.');
  }
}

function httpError(status, message, code = null) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function statusFor(error) {
  if (error.status) return error.status;
  switch (error.code) {
    case 'TGG_RATE_LIMITED': return 429;
    case 'TGG_UNAUTHENTICATED': return 401;
    case 'TGG_BEARER_REQUIRED': return 401;
    case 'TGG_FORBIDDEN': return 403;
    case 'TGG_APP_EXISTS': return 409;
    case 'TGG_OFFSET_MISMATCH': return 409;
    case 'TGG_BACKUP_INVALID': return 422;
    case 'TGG_BACKUP_BUSY': return 409;
    case 'TGG_LOCK_BUSY': return 409;
    case 'TGG_RESTORE_TARGET': return 409;
    case 'TGG_ZIP_INVALID':
    case 'TGG_DEPLOY_MANIFEST': return 422;
    case 'TGG_DEPLOY_UNKNOWN_APP':
    case 'TGG_DEPLOY_UNKNOWN': return 404;
    case 'TGG_APP_UNKNOWN': return 404;
    case 'TGG_RETENTION_INVALID':
    case 'TGG_DEPLOY_PROTECTION': return 422;
    case 'TGG_RETENTION_RECOVERY_REQUIRED': return 409;
    case 'TGG_RETENTION_FAILED': return 500;
    case 'TGG_DISK_SPACE': return 507;
    case 'TGG_BODY_TOO_LARGE': return 413;
    case 'TGG_QUOTA_EXCEEDED': return 507;
    case 'TGG_UPLOAD_TOO_LARGE': return 413;
    case 'TGG_DIGEST_MISMATCH':
    case 'TGG_SIZE_MISMATCH': return 422;
    case 'ENOSPC': return 507;
    default: return 400;
  }
}

async function readBody(req, limit = API_LIMIT) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw httpError(413, `Request body exceeds ${limit} bytes.`, 'TGG_BODY_TOO_LARGE');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function receiveArchive(req, file, limit = ZIP_LIMITS.maxArchiveBytes) {
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > limit) throw httpError(413, `Archive exceeds ${limit} bytes.`, 'TGG_BODY_TOO_LARGE');
  await fs.mkdir(dirname(file), { recursive: true });
  let bytes = 0;
  const meter = new Transform({
    transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      if (bytes > limit) {
        callback(httpError(413, `Archive exceeds ${limit} bytes.`, 'TGG_BODY_TOO_LARGE'));
        return;
      }
      callback(null, chunk);
    },
  });
  try {
    await pipeline(req, meter, createWriteStream(file, { flags: 'wx', mode: 0o600 }));
  } catch (error) {
    await fs.rm(file, { force: true });
    throw error;
  }
  return bytes;
}

async function readJson(req, limit = API_LIMIT) {
  const body = await readBody(req, limit);
  if (!body.length) return {};
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    throw httpError(400, 'Request body is not valid JSON.');
  }
}

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
  });
  res.end(body);
}

/** Parse one RFC 7233 byte range. Multiple ranges are refused, not guessed. */
export function parseRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return { invalid: true };
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return { invalid: true };
  let start;
  let end;
  if (!rawStart) {
    const suffix = Number(rawEnd);
    if (!Number.isInteger(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Number(rawEnd) : size - 1;
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || start >= size) {
    return { invalid: true };
  }
  return { start, end: Math.min(end, size - 1) };
}

function baseHeaders() {
  return {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-tgg-server': SERVER_VERSION,
  };
}

/** Normalise a configured control/app host; a bare hostname or full URL is accepted. */
function normalizeHostValue(value, label) {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  try {
    return new URL(raw.includes('://') ? raw : `http://${raw}`).host.toLowerCase();
  } catch {
    throw new Error(`${label} must be a hostname, host:port or URL.`);
  }
}

function normalizeOriginValue(value, label) {
  if (!value) return null;
  try {
    const url = new URL(String(value).trim());
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('unsupported protocol');
    return url.origin;
  } catch {
    throw new Error(`${label} must be an http(s) origin.`);
  }
}

function createLogStore(limit = 500) {
  const entries = [];
  return {
    add(level, message, data = null) {
      entries.push({ at: new Date().toISOString(), level, message, data });
      if (entries.length > limit) entries.shift();
    },
    list(count = 100) {
      return entries.slice(-Math.max(1, Math.min(limit, count))).reverse();
    },
    get size() { return entries.length; },
  };
}

async function serveStream(req, res, { stream, size, type, etag, cacheControl, range, source }) {
  const headers = {
    ...baseHeaders(),
    ...(source ? { 'x-tgg-source': source } : {}),
    'content-type': type,
    'accept-ranges': 'bytes',
    'cache-control': cacheControl,
    etag,
  };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  if (range?.invalid) {
    res.writeHead(416, { ...baseHeaders(), 'content-range': `bytes */${size}` });
    res.end();
    return;
  }
  if (range) {
    headers['content-range'] = `bytes ${range.start}-${range.end}/${size}`;
    headers['content-length'] = range.end - range.start + 1;
    res.writeHead(206, headers);
  } else {
    headers['content-length'] = size;
    res.writeHead(200, headers);
  }
  if (req.method === 'HEAD') {
    stream.destroy?.();
    res.end();
    return;
  }
  await new Promise((resolvePipe, rejectPipe) => {
    stream.on('error', rejectPipe);
    stream.on('end', resolvePipe);
    res.on('close', resolvePipe);
    stream.pipe(res);
  }).catch(() => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
}

async function serveDeploymentFile(req, res, { file, stat, relativePath, manifest }) {
  const type = mimeType(file);
  const immutable = relativePath.startsWith('assets/')
    || (manifest?.cache?.immutable || []).some((prefix) => relativePath.startsWith(prefix));
  const cacheControl = type.startsWith('text/html')
    ? 'no-cache'
    : immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=300';
  const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
  const range = parseRange(req.headers.range, stat.size);
  await serveStream(req, res, {
    stream: createReadStream(file, range && !range.invalid ? { start: range.start, end: range.end } : {}),
    size: stat.size,
    type,
    etag,
    cacheControl,
    range,
    source: 'deployment',
  });
}

async function serveStoredAsset(req, res, { entry, stream, range }) {
  const type = entry.type || mimeType(entry.key);
  const etag = `"${entry.sha256}"`;
  // A storage key can point at a new object after an upload, so it is not
  // immutable; ETag validation keeps repeat reads cheap without serving yesterday's file.
  const cacheControl = 'public, max-age=300';
  await serveStream(req, res, { stream, size: entry.size, type, etag, cacheControl, range, source: 'storage' });
}

/**
 * Start the server. `port: 0` is allowed and the actual URL is returned, which
 * is what the tests use.
 */
export async function createTggServer({
  dataDir = '.tgg-server',
  adminToken,
  viewerToken = null,
  host = '127.0.0.1',
  port = 8787,
  quotaBytes = 10 * 1024 ** 3,
  logLimit = 500,
  panelFile = new URL('../panel.html', import.meta.url),
  controlHost = null,
  appHost = null,
  controlOrigin = null,
  appOrigin = null,
  localCoopPreview = null,
  authenticatePrivateController = null,
  studioConnector = null,
  studioWindowView = null,
} = {}) {
  if (!adminToken) throw new Error('createTggServer needs an adminToken.');
  const strictControlHost = normalizeHostValue(controlHost, 'controlHost');
  const strictAppHost = normalizeHostValue(appHost, 'appHost');
  if (Boolean(strictControlHost) !== Boolean(strictAppHost)) {
    throw new Error('controlHost and appHost must be configured together.');
  }
  if (strictControlHost && strictControlHost === strictAppHost) {
    throw new Error('controlHost and appHost must be different origins.');
  }
  const strictPlanes = Boolean(strictControlHost && strictAppHost);
  const strictControlOrigin = strictPlanes ? normalizeOriginValue(controlOrigin || `http://${strictControlHost}`, 'controlOrigin') : null;
  const strictAppOrigin = strictPlanes ? normalizeOriginValue(appOrigin || `http://${strictAppHost}`, 'appOrigin') : null;
  if (strictPlanes && strictControlOrigin === strictAppOrigin) {
    throw new Error('controlOrigin and appOrigin must be different origins.');
  }
  if(studioConnector && (!strictPlanes || studioConnector.origin!==strictAppOrigin
      || !['127.0.0.1','::1'].includes(host) || typeof studioConnector.claim!=='function'
      || typeof studioConnector.authenticate!=='function' || authenticatePrivateController!==null)){
    throw new Error('Studio connector needs a matching, loopback-bound private application host.');
  }
  if(studioWindowView && (!studioConnector || studioWindowView.origin!==strictAppOrigin ||
      typeof studioWindowView.handle!=='function')){
    throw new Error('Studio Window View needs the existing private connector.');
  }
  const controllerAuth=studioConnector?studioConnector.authenticate:authenticatePrivateController;
  // Controller identity is injected by the private application host, never
  // inferred from viewer/admin credentials or client-provided identity headers.
  if (authenticatePrivateController !== null && (!strictPlanes || typeof authenticatePrivateController !== 'function')) {
    throw new Error('Private controller requires separated hosts and a scoped authenticator.');
  }
  const privateController = createPrivateControllerRelay({
    appOrigin: strictAppOrigin,
    authenticate: controllerAuth,
  });
  const coop = createLocalCoopBoundary({
    bind: host, port, appOrigin: strictAppOrigin, controlOrigin: strictControlOrigin, handler: localCoopPreview,
  });
  await fs.mkdir(dataDir, { recursive: true });
  const storage = await new LocalStorage({ dataDir, quotaBytes }).init();
  const deploy = await new DeploymentEngine({ dataDir }).init();
  const auth = createAuth({ adminToken, viewerToken });
  const logs = createLogStore(logLimit);
  const counters = { requests: 0, errors: 0, storageFallbacks: 0, startedAt: Date.now() };
  const panel = await fs.readFile(panelFile, 'utf8');

  const record = (level, message, data) => {
    logs.add(level, message, data);
  };

  // A previous process may have crashed mid-deploy, mid-rollback, mid-retention
  // cleanup or mid-backup. Both recoveries skip themselves when a live process
  // holds the data lock.
  try {
    const deployRecovery = await deploy.recover({ waitMs: 0 });
    const backupRecovery = await recoverBackups({ dataDir, waitMs: 0 });
    const operations = [...(deployRecovery.deploy || []), ...(deployRecovery.rollback || []), ...(deployRecovery.retention || [])];
    if (operations.length) record('warn', 'recovered interrupted operation', { operations });
    if (deployRecovery.staging?.length) {
      record('warn', 'removed abandoned deployment staging copies', { staging: deployRecovery.staging });
    }
    const backups = [...backupRecovery.completed, ...backupRecovery.discarded];
    if (backups.length) record('warn', 'recovered interrupted backup', { backups });
    if (deployRecovery.skipped || backupRecovery.skipped) {
      record('info', 'recovery skipped: another process holds the data lock', {
        deploy: deployRecovery.skipped || null, backup: backupRecovery.skipped || null,
      });
    }
  } catch (error) {
    record('warn', 'startup recovery failed', { error: error.message });
  }

  const appManifest = (appId) => {
    const app = deploy.getApp(appId);
    if (!app?.current) return null;
    return app.deployments.find((entry) => entry.version === app.current)?.manifest || null;
  };

  const backupSource = (value) => {
    const backupsRoot = resolve(dataDir, BACKUP_DIRECTORY);
    if (typeof value !== 'string' || !value.trim()) throw httpError(400, 'A backup source is required.');
    const candidate = isAbsolute(value) ? resolve(value) : resolve(backupsRoot, value);
    const rel = relative(backupsRoot, candidate);
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
      throw httpError(400, 'Backup source must be inside the server backups directory.');
    }
    return candidate;
  };

  async function route(req, res, url) {
    const pathname = url.pathname;
    const method = req.method || 'GET';
    const ip = req.socket.remoteAddress || 'unknown';

    if (strictPlanes) {
      const requestHost = String(req.headers.host || '').trim().toLowerCase();
      const plane = requestHost === strictControlHost ? 'control' : requestHost === strictAppHost ? 'app' : null;
      if (!plane) throw httpError(421, 'Unknown host.', 'TGG_HOST_UNKNOWN');
      const managementPath = pathname === '/' || pathname === '/admin' || pathname === '/admin/' || pathname.startsWith('/api/');
      const applicationPath = pathname.startsWith('/apps/') || pathname.startsWith('/assets/');
      if (plane === 'app' && managementPath) throw httpError(404, 'Not found.', 'TGG_APP_PLANE');
      if (plane === 'control' && applicationPath) {
        throw httpError(403, 'Hosted applications are served from the application origin.', 'TGG_CONTROL_PLANE');
      }

      // Origin separation is enforced on the server, not delegated to CORS.
      // Browser management calls must come from the control origin; a hosted
      // application origin never receives management API access.
      if (pathname.startsWith('/api/')) {
        const origin = req.headers.origin;
        if (origin && origin !== strictControlOrigin) {
          throw httpError(403, 'Management requests must originate from the control plane.', 'TGG_ORIGIN_FORBIDDEN');
        }
        if (origin === strictControlOrigin) {
          res.setHeader('access-control-allow-origin', strictControlOrigin);
          res.setHeader('access-control-allow-credentials', 'false');
          res.setHeader('vary', 'Origin');
        }
        if (method === 'OPTIONS') {
          if (origin !== strictControlOrigin) throw httpError(403, 'Management preflight must originate from the control plane.', 'TGG_ORIGIN_FORBIDDEN');
          res.writeHead(204, {
            ...baseHeaders(),
            'access-control-allow-origin': strictControlOrigin,
            'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS',
            'access-control-allow-headers': 'authorization, content-type, x-tgg-offset, x-tgg-type',
            'access-control-max-age': '600',
            vary: 'Origin',
          });
          res.end();
          return;
        }
      }
    }

    if (pathname.startsWith('/__tgg/window-view/')) {
      if (!studioWindowView || String(req.headers.host || '').toLowerCase()!==strictAppHost)
        throw httpError(404,'Not found.','TGG_WINDOW_VIEW_OFF');
      await studioWindowView.handle(req,res);
      return;
    }

    if (pathname==='/__tgg/connector/claim') {
      if (!studioConnector || String(req.headers.host || '').toLowerCase()!==strictAppHost) {
        throw httpError(404,'Not found.','TGG_STUDIO_CONNECTOR_OFF');
      }
      await studioConnector.claim(req,res);
      return;
    }

    if (pathname.startsWith('/__tgg/controller/')) {
      // The relay below also enforces exact application Origin/Host and scope.
      // Do not let admin or viewer tokens grant game-input privileges.
      if (!strictPlanes || !controllerAuth
          || String(req.headers.host || '').toLowerCase() !== strictAppHost) {
        throw httpError(404, 'Not found.', 'TGG_PRIVATE_CONTROLLER_OFF');
      }
      await privateController(req, res, pathname);
      return;
    }

    if (pathname === '/health' || pathname === '/api/v1/health') {
      sendJson(res, 200, { ok: true, service: SERVER_NAME, version: SERVER_VERSION, uptimeSeconds: Math.round((Date.now() - counters.startedAt) / 1000) });
      return;
    }

    if (pathname === '/api/v1/info') {
      sendJson(res, 200, {
        service: SERVER_NAME,
        version: SERVER_VERSION,
        capabilities: ['static-hosting', 'asset-delivery', 'deployments', 'rollback', 'retention', 'cross-process-locks', 'resumable-uploads', 'full-backups', 'restore-preview', 'range-requests'],
        listen: { host, port: server.address()?.port ?? port },
        planes: strictPlanes ? { control: strictControlOrigin, application: strictAppOrigin } : null,
      });
      return;
    }

    if (pathname === '/api/v1/auth/login' && method === 'POST') {
      const body = await readJson(req);
      const session = auth.login(body.token, ip) || auth.viewerLogin(body.token, ip);
      if (!session) {
        record('warn', 'login refused', { ip });
        throw httpError(401, 'Invalid token.', 'TGG_UNAUTHENTICATED');
      }
      record('info', 'login', { ip, role: session.role });
      // No cookie: the caller keeps this credential in memory and sends it as Bearer.
      sendJson(res, 200, { role: session.role });
      return;
    }

    if (pathname === '/api/v1/auth/logout' && method === 'POST') {
      auth.require(req, 'viewer');
      sendJson(res, 200, { ok: true, note: 'Bearer tokens are rotated by changing the server token.' });
      return;
    }

    if (pathname === '/api/v1/status' && method === 'GET') {
      auth.require(req, 'viewer');
      let disk = null;
      try {
        const stat = await fs.statfs(dataDir);
        disk = { freeBytes: Number(stat.bavail) * Number(stat.bsize), totalBytes: Number(stat.blocks) * Number(stat.bsize) };
      } catch {
        disk = null;
      }
      await deploy.sync();
      const apps = deploy.listApps();
      const backups = await listBackups(join(dataDir, BACKUP_DIRECTORY));
      sendJson(res, 200, {
        server: { uptimeSeconds: Math.round((Date.now() - counters.startedAt) / 1000), pid: process.pid, node: process.version },
        system: {
          platform: os.platform(), arch: os.arch(), cpus: os.cpus().length,
          loadAverage: os.loadavg(), freeMemoryBytes: os.freemem(), totalMemoryBytes: os.totalmem(),
        },
        process: { rssBytes: process.memoryUsage().rss, heapUsedBytes: process.memoryUsage().heapUsed },
        disk,
        storage: await storage.usage(),
        apps: apps.length,
        deployments: apps.reduce((total, app) => total + app.deployments, 0),
        backups: backups.length,
        lastBackup: backups[0] ? {
          id: backups[0].id, createdAt: backups[0].createdAt, files: backups[0].files, bytes: backups[0].bytes,
        } : null,
        requests: counters.requests,
        errors: counters.errors,
        storageFallbacks: counters.storageFallbacks,
        logEntries: logs.size,
        locks: await deploy.lockStatus(),
        recovery: deploy.recovery,
      });
      return;
    }

    if (pathname === '/api/v1/logs' && method === 'GET') {
      auth.require(req, 'viewer');
      sendJson(res, 200, { entries: logs.list(Number(url.searchParams.get('limit')) || 100) });
      return;
    }

    if (pathname === '/api/v1/apps' && method === 'GET') {
      auth.require(req, 'viewer');
      // Another process may have deployed or cleaned up since this one loaded.
      await deploy.sync();
      sendJson(res, 200, { apps: deploy.listApps() });
      return;
    }

    if (pathname === '/api/v1/apps' && method === 'POST') {
      auth.requireWrite(req, 'admin');
      const body = await readJson(req);
      const app = await deploy.createApp({ id: body.id, name: body.name });
      record('info', 'app created', { app: app.id });
      sendJson(res, 201, { app });
      return;
    }

    const appMatch = /^\/api\/v1\/apps\/([a-z0-9][a-z0-9-]{1,63})(?:\/(.*))?$/.exec(pathname);
    if (appMatch) {
      const appId = appMatch[1];
      const rest = appMatch[2] || '';
      await deploy.sync();
      if (!deploy.getApp(appId)) throw httpError(404, `Unknown app "${appId}".`);
      if (rest === '' && method === 'GET') {
        auth.require(req, 'viewer');
        const app = deploy.getApp(appId);
        sendJson(res, 200, {
          app: {
            id: app.id, name: app.name, createdAt: app.createdAt, updatedAt: app.updatedAt,
            current: app.current, deployments: deploy.deployments(appId), health: await deploy.health(appId),
          },
        });
        return;
      }
      if (rest === 'deployments' && method === 'GET') {
        auth.require(req, 'viewer');
        sendJson(res, 200, { deployments: deploy.deployments(appId), current: deploy.getApp(appId).current });
        return;
      }
      if (rest === 'deploy/zip' && method === 'POST') {
        auth.requireWrite(req, 'admin');
        const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        if (!['application/zip', 'application/x-zip-compressed', 'application/octet-stream'].includes(type)) {
          throw httpError(415, 'ZIP uploads must use application/zip.');
        }
        const temp = join(dataDir, 'staging', `upload-${randomUUID()}.zip`);
        await fs.mkdir(dirname(temp), { recursive: true });
        try {
          const bytes = await receiveArchive(req, temp);
          if (!bytes) throw httpError(422, 'The ZIP archive is empty.', 'TGG_ZIP_INVALID');
          const inspectOnly = url.searchParams.get('inspect') === '1';
          const result = inspectOnly
            ? await inspectDeploymentZip({ dataDir, appId, archive: temp, storage })
            : await deployZip({
              deploy,
              storage,
              dataDir,
              appId,
              archive: temp,
              version: url.searchParams.get('version') || null,
            });
          record('info', inspectOnly ? 'zip inspected' : 'zip deployment', {
            app: appId, bytes, version: result.deployment?.version || null, files: result.inventory.length,
          });
          sendJson(res, inspectOnly ? 200 : 201, result);
          return;
        } finally {
          await fs.rm(temp, { force: true });
        }
      }

      if (rest === 'deploy' && method === 'POST') {
        auth.requireWrite(req, 'admin');
        const body = await readJson(req);
        const result = await deploy.deploy({
          appId,
          directory: body.directory,
          version: body.version,
          manifest: body.manifest,
        });
        record('info', 'deployment', { app: appId, version: result.version, files: result.files });
        sendJson(res, 201, { deployment: result });
        return;
      }
      if (rest === 'rollback' && method === 'POST') {
        auth.requireWrite(req, 'admin');
        const body = await readJson(req);
        const result = await deploy.rollback(appId, body.version);
        record('warn', 'rollback', { app: appId, version: body.version });
        sendJson(res, 200, { deployment: result });
        return;
      }
      const protectionMatch = /^deployments\/([a-zA-Z0-9][a-zA-Z0-9._-]{0,127})\/protection$/.exec(rest);
      if (protectionMatch && method === 'POST') {
        auth.requireWrite(req, 'admin');
        const body = await readJson(req);
        if (typeof body.protected !== 'boolean') {
          throw httpError(422, 'protected must be true or false.', 'TGG_DEPLOY_PROTECTION');
        }
        const result = await deploy.setProtected(appId, protectionMatch[1], body.protected);
        record('warn', 'deployment protection changed', {
          app: appId, version: protectionMatch[1], protected: result.protected,
        });
        sendJson(res, 200, { deployment: result });
        return;
      }
      if (rest === 'retention' && method === 'POST') {
        auth.requireWrite(req, 'admin');
        const body = await readJson(req);
        const apply = body.apply === true;
        const result = await deploy.retention(appId, {
          retain: body.retain ?? 5,
          apply,
          protect: body.protect ?? [],
        });
        record(apply ? 'warn' : 'info', apply ? 'deployment retention' : 'deployment retention preview', {
          app: appId, retain: result.retain, remove: result.remove.length, bytes: result.reclaimedBytes,
        });
        sendJson(res, 200, result);
        return;
      }
      throw httpError(404, 'Unknown app endpoint.');
    }

    if (pathname === '/api/v1/storage' && method === 'GET') {
      auth.require(req, 'viewer');
      sendJson(res, 200, { usage: await storage.usage(), files: storage.list(url.searchParams.get('prefix') || '') });
      return;
    }

    if (pathname.startsWith('/api/v1/storage/assets/')) {
      auth.requireWrite(req, 'admin');
      const key = normalizeStorageKey(decodePathPart(pathname.slice('/api/v1/storage/assets/'.length)));
      if (method === 'PUT' || method === 'POST') {
        const type = req.headers['x-tgg-type'] || mimeType(key);
        const entry = await storage.put(key, req, { type });
        record('info', 'asset stored', { key, bytes: entry.size });
        sendJson(res, 201, { asset: entry });
        return;
      }
      if (method === 'DELETE') {
        const removed = await storage.remove(key);
        if (!removed) throw httpError(404, 'Asset not found.');
        record('warn', 'asset removed', { key });
        sendJson(res, 200, { removed: true, key });
        return;
      }
      throw httpError(405, 'Method not allowed.');
    }

    if (pathname.startsWith('/api/v1/storage/verify/') && method === 'POST') {
      auth.requireWrite(req, 'admin');
      const key = normalizeStorageKey(decodePathPart(pathname.slice('/api/v1/storage/verify/'.length)));
      sendJson(res, 200, await storage.verify(key));
      return;
    }

    if (pathname === '/api/v1/backups' && method === 'GET') {
      auth.require(req, 'viewer');
      const backups = await listBackups(join(dataDir, BACKUP_DIRECTORY));
      sendJson(res, 200, { backups });
      return;
    }

    if (pathname === '/api/v1/backups' && method === 'POST') {
      auth.requireWrite(req, 'admin');
      const body = await readJson(req);
      const result = await createFullBackup({
        dataDir,
        retain: Number.isInteger(body.retain) ? body.retain : undefined,
      });
      record('info', 'full backup', { destination: result.destination, bytes: result.manifest.bytes, files: result.manifest.files });
      sendJson(res, 201, result);
      return;
    }

    if (pathname === '/api/v1/backups/verify' && method === 'POST') {
      auth.requireWrite(req, 'admin');
      const body = await readJson(req);
      const source = backupSource(body.source);
      const result = await verifyBackup(source);
      record('info', 'backup verified', { source, ok: result.ok });
      sendJson(res, 200, result);
      return;
    }

    if (pathname === '/api/v1/backups/restore' && method === 'POST') {
      auth.requireWrite(req, 'admin');
      const body = await readJson(req);
      const source = backupSource(body.source);
      if (typeof body.target !== 'string' || !body.target.trim()) {
        throw httpError(400, 'A restore target directory is required.', 'TGG_RESTORE_TARGET');
      }
      const result = await restoreFullBackup({ source, target: body.target, liveDir: dataDir });
      record('warn', 'full restore', { source, target: result.target });
      sendJson(res, 201, result);
      return;
    }

    if (pathname === '/api/v1/storage/backup' && method === 'POST') {
      auth.requireWrite(req, 'admin');
      const body = await readJson(req);
      const destination = resolve(dataDir, 'backups');
      await fs.mkdir(destination, { recursive: true });
      const result = await storage.backup(body.destination || destination);
      record('info', 'backup', { destination: result.destination, bytes: result.manifest.bytes });
      sendJson(res, 201, result);
      return;
    }

    if (pathname === '/api/v1/storage/restore' && method === 'POST') {
      auth.requireWrite(req, 'admin');
      const body = await readJson(req);
      const backups = resolve(dataDir, 'backups');
      const source = resolve(body.source || '');
      if (!source.startsWith(`${backups}/`)) throw httpError(400, 'Restore source must be a backup directory under the server data dir.');
      const result = await storage.restore(source);
      record('warn', 'restore', { source });
      sendJson(res, 200, result);
      return;
    }

    if (pathname === '/api/v1/uploads' && method === 'POST') {
      auth.requireWrite(req, 'admin');
      const body = await readJson(req);
      const upload = await storage.createUpload({ key: body.key, size: body.size, sha256: body.sha256, type: body.type });
      record('info', 'upload started', { id: upload.id, key: upload.key, bytes: upload.size });
      sendJson(res, 201, { upload: { ...upload, part: undefined } });
      return;
    }

    const uploadMatch = /^\/api\/v1\/uploads\/([0-9a-f-]{36})(?:\/(complete))?$/.exec(pathname);
    if (uploadMatch) {
      auth.requireWrite(req, 'admin');
      const id = uploadMatch[1];
      const complete = uploadMatch[2] === 'complete';
      if (complete && method === 'POST') {
        const stored = await storage.completeUpload(id);
        if (!stored) throw httpError(404, 'Upload not found.');
        record('info', 'upload complete', { id, key: stored.key, bytes: stored.size });
        sendJson(res, 201, { asset: stored });
        return;
      }
      if (method === 'PATCH' || method === 'PUT') {
        const chunk = await readBody(req, CHUNK_LIMIT);
        const offsetHeader = req.headers['x-tgg-offset'];
        const upload = await storage.appendUpload(id, chunk, {
          offset: offsetHeader == null ? undefined : Number(offsetHeader),
        });
        if (!upload) throw httpError(404, 'Upload not found.');
        sendJson(res, 200, { upload: { ...upload, part: undefined } });
        return;
      }
      if (method === 'GET') {
        const upload = await storage.getUpload(id);
        if (!upload) throw httpError(404, 'Upload not found.');
        sendJson(res, 200, { upload: { ...upload, part: undefined } });
        return;
      }
      throw httpError(405, 'Method not allowed.');
    }

    // Public asset endpoint: /assets/<key>, or an app's /apps/<id>/assets/...
    if (pathname.startsWith('/assets/') && (method === 'GET' || method === 'HEAD')) {
      const key = normalizeStorageKey(decodePathPart(pathname.slice('/assets/'.length)));
      const entry = await storage.stat(key);
      if (!entry) throw httpError(404, 'Asset not found.');
      const range = parseRange(req.headers.range, entry.size);
      const read = await storage.createReadStream(key, range && !range.invalid ? { start: range.start, end: range.end } : {});
      await serveStoredAsset(req, res, { entry: read.entry, stream: read.stream, range });
      return;
    }

    if (coop && await coop(req, res, pathname)) return;

    // Application hosting, with the deployment first and storage as fallback.
    const hosted = /^\/apps\/([a-z0-9][a-z0-9-]{1,63})(\/.*)?$/.exec(pathname);
    if (hosted && (method === 'GET' || method === 'HEAD')) {
      const appId = hosted[1];
      if (!deploy.getApp(appId)) throw httpError(404, `Unknown app "${appId}".`);
      if (hosted[2] === undefined) {
        // Without the trailing slash, relative `./assets/...` would resolve
        // against /apps instead of /apps/<id>. Keep the app URL canonical.
        res.writeHead(308, { ...baseHeaders(), location: `${pathname}/${url.search}` });
        res.end();
        return;
      }
      if (!DeploymentEngine.isAppFileSafe(pathname)) throw httpError(400, 'Unsafe path.');
      const urlPath = hosted[2] || '/';
      const found = await deploy.resolveFile(appId, urlPath);
      if (found) {
        await serveDeploymentFile(req, res, {
          file: found.file,
          stat: found.stat,
          relativePath: found.relativePath,
          manifest: appManifest(appId),
        });
        return;
      }
      const decodedUrlPath = decodePathPart(urlPath);
      if (decodedUrlPath === '/' || decodedUrlPath.endsWith('/')) {
        throw httpError(404, `No index file for ${urlPath}.`);
      }
      const assetKey = normalizeStorageKey(`${appId}/${decodedUrlPath.replace(/^\/+/, '')}`);
      const entry = await storage.stat(assetKey);
      if (entry) {
        counters.storageFallbacks += 1;
        const range = parseRange(req.headers.range, entry.size);
        const read = await storage.createReadStream(assetKey, range && !range.invalid ? { start: range.start, end: range.end } : {});
        await serveStoredAsset(req, res, { entry: read.entry, stream: read.stream, range });
        return;
      }
      throw httpError(404, `No file or asset for ${urlPath}.`);
    }

    if (pathname === '/admin' || pathname === '/admin/' || pathname === '/') {
      res.writeHead(200, {
        ...baseHeaders(),
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
        'x-frame-options': 'DENY',
      });
      res.end(panel);
      return;
    }

    throw httpError(404, 'Not found.');
  }

  const server = http.createServer(async (req, res) => {
    counters.requests += 1;
    const url = new URL(req.url || '/', `http://${host}`);
    res.setHeader('x-content-type-options', 'nosniff');
    try {
      await route(req, res, url);
    } catch (error) {
      const status = statusFor(error);
      if (status >= 500) counters.errors += 1;
      record(status >= 500 ? 'error' : 'warn', error.message, { path: url.pathname, status });
      if (!res.headersSent) {
        if (url.pathname.startsWith('/api/')) sendJson(res, status, {
          error: error.message, code: error.code || null, ...(error.details ? { details: error.details } : {}),
        });
        else {
          res.writeHead(status, { ...baseHeaders(), 'content-type': 'text/plain; charset=utf-8' });
          res.end(error.message);
        }
      } else {
        res.end();
      }
    }
  });

  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(port, host, () => {
      server.off('error', rejectListen);
      resolveListen();
    });
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  try {
    await writeServerConfig(dataDir, { host, port: actualPort, quotaBytes, serverVersion: SERVER_VERSION });
  } catch (error) {
    record('warn', 'server config was not written', { error: error.message });
  }
  record('info', 'server started', { host, port: actualPort, dataDir });

  return {
    server,
    dataDir,
    host,
    port: actualPort,
    controlHost: strictControlHost,
    appHost: strictAppHost,
    controlOrigin: strictControlOrigin,
    appOrigin: strictAppOrigin,
    strictPlanes,
    url: `http://${host.includes(':') ? `[${host}]` : host}:${actualPort}`,
    storage,
    deploy,
    auth,
    counters,
    logs,
    adminToken,
    async close() {
      record('info', 'server stopping');
      await new Promise((resolveClose) => {
        server.close(() => resolveClose());
        // Let in-flight requests finish; a stuck connection is cut after 2 s.
        setTimeout(() => {
          server.closeAllConnections?.();
          resolveClose();
        }, 2000).unref?.();
      });
    },
  };
}

export { SERVER_NAME, SERVER_VERSION, mimeType };
