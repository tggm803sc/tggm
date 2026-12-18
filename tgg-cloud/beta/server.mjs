import { createServer } from 'node:http';
import { constants } from 'node:fs';
import { lstat, open, readFile, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createPrivateKey, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

import {
  TRACKS, MAX_TESTERS, MAX_CRASHES, CRASH_TTL_MS, SESSION_TTL_MS, CRASH_KINDS, sha256,
  hasTrack, validTesterName, validPassword, validInvite, validRelease, hashPassword, checkPassword,
  equalDigest, normalizeConfig, readableRelease,
} from './portal-policy.mjs';
import { createPortalStore } from './portal-store.mjs';
import { MAX_BETA_BODY_BYTES, sealBetaReport } from './reports.mjs';

const COOKIE = 'tgg_beta_session';
const COOKIE_FORMAT = /^[A-Za-z0-9_-]{43}$/;
const MAX_FORM_BYTES = 4096;
const MAX_SESSIONS = 1500;
const MAX_DOWNLOADS = 3;
const MAX_CRASHES_PER_SESSION = 10;
const MAX_SEALS_PER_SESSION = 10;
const MAX_AUTH_PER_WINDOW = 60;
const AUTH_WINDOW = 10 * 60 * 1000;
const MAX_REDEEMED_INVITES = 5000;
const STORE_TICK = 60 * 60 * 1000;
const TOKEN_INFLIGHT_CAP = 4;
const BASE_HEADERS = {
  'cache-control': 'private, no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};
const UI = {
  '/beta': ['portal.html', 'text/html; charset=utf-8'],
  '/beta/portal.css': ['portal.css', 'text/css; charset=utf-8'],
  '/beta/portal.js': ['portal.js', 'text/javascript; charset=utf-8'],
  '/beta/crash-capture.mjs': ['crash-capture.mjs', 'text/javascript; charset=utf-8'],
};
const statusError = (status, code) => Object.assign(new Error(code), { status });
const fieldsAre = (obj, fields) => Object.keys(obj).length === fields.length && fields.every((key) => Object.hasOwn(obj, key));

function respond(res, status, content, headers = {}) {
  if (res.destroyed || res.headersSent) return;
  res.writeHead(status, { ...BASE_HEADERS, ...headers });
  res.end(content);
}
function json(res, status, data, headers = {}) {
  respond(res, status, JSON.stringify(data), { 'content-type': 'application/json; charset=utf-8', ...headers });
}
function formCookie(value, secure, maxAge) {
  return COOKIE + '=' + value + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + maxAge + (secure ? '; Secure' : '');
}
function inputCookie(req) {
  const entries = String(req.headers.cookie ?? '').split(';').map((item) => item.trim()).filter((item) => item.startsWith(COOKIE + '='));
  const token = entries.length === 1 ? entries[0].slice(COOKIE.length + 1) : '';
  return COOKIE_FORMAT.test(token) ? sha256(token) : null;
}
async function readJson(req, limit) {
  if (String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase() !== 'application/json' ||
      req.headers['content-encoding']) {
    req.resume();
    throw statusError(415, 'json_required');
  }
  const declared = req.headers['content-length'];
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > limit)) {
    req.resume();
    throw statusError(413, 'body_too_large');
  }
  const bytes = await new Promise((accept, reject) => {
    const chunks = [];
    let length = 0;
    req.on('data', (chunk) => {
      length += chunk.length;
      if (length > limit) { chunks.length = 0; reject(statusError(413, 'body_too_large')); }
      else chunks.push(chunk);
    });
    req.once('error', () => reject(statusError(400, 'request_aborted')));
    req.once('end', () => { if (length <= limit) accept(Buffer.concat(chunks, length)); });
  });
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw statusError(400, 'invalid_json'); }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw statusError(400, 'json_object_required');
  return value;
}

function checkedOrigin(origin) {
  if (!origin) return null;
  const parsed = new URL(origin);
  if (parsed.origin !== origin ||
      (parsed.protocol !== 'https:' && (parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1')))
    throw new Error('TGG_BETA_ORIGIN must be an exact HTTPS origin or a 127.0.0.1 HTTP origin.');
  return parsed;
}

async function artifactBytes(root, artifact) {
  const filename = artifact.id + '.zip';
  const candidate = join(root, filename);
  const stat = await lstat(candidate);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== artifact.bytes || await realpath(candidate) !== candidate)
    throw statusError(503, 'build_unavailable');
  const file = await open(candidate, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const pinned = await file.stat();
    if (!pinned.isFile() || pinned.size !== artifact.bytes) throw statusError(503, 'build_unavailable');
    const data = Buffer.alloc(artifact.bytes);
    for (let offset = 0; offset < data.length;) {
      const { bytesRead } = await file.read(data, offset, data.length - offset, offset);
      if (!bytesRead) throw statusError(503, 'build_unavailable');
      offset += bytesRead;
    }
    if (!equalDigest(sha256(data), artifact.sha256)) throw statusError(503, 'build_unavailable');
    return data;
  } finally { await file.close(); }
}

export async function createBetaPortal({
  manifest, stateDirectory, artifactDirectory, origin, signKeyId, signPrivateKey,
  clock = Date.now,
} = {}) {
  const config = normalizeConfig(manifest, clock());
  const configuredOrigin = checkedOrigin(origin);
  if (!artifactDirectory) throw new Error('Operator staging directory required.');
  const artifactRoot = await realpath(resolve(artifactDirectory));
  const signingKey = signPrivateKey == null ? null : createPrivateKey(signPrivateKey);
  if ((signingKey || signKeyId) && (signingKey?.asymmetricKeyType !== 'ed25519' || !/^[A-Za-z0-9._-]{1,64}$/.test(signKeyId ?? '')))
    throw new Error('A valid Ed25519 key and key ID must both be configured.');
  const dummyPassword = await hashPassword(randomBytes(32).toString('base64url'));
  const ui = Object.fromEntries(await Promise.all(Object.entries(UI).map(async ([route, [file, type]]) =>
    [route, { bytes: await readFile(new URL(file, import.meta.url)), type }])));
  const store = await createPortalStore(stateDirectory);
  await store.prune(clock()).catch(async (error) => { await store.close(); throw error; });
  const sessions = new Map();
  let downloads = 0;
  let activeDownloadBytes = 0;
  const maxActiveDownloadBytes = 80 * 1024 * 1024;
  let seals = 0;
  let auth = { hits: 0, expires: 0, pending: 0 };
  function expireSessions(now) {
    for (const [token, session] of sessions) if (session.expires <= now) sessions.delete(token);
  }
  function cleanup() {
    expireSessions(clock());
    store.prune(clock()).catch(() => { /* Retention retries on next fixed sweep; no raw content is logged. */ });
  }
  const timer = setInterval(cleanup, STORE_TICK);
  timer.unref();

  const server = createServer({ maxHeaderSize: 8 * 1024, headersTimeout: 6_000, requestTimeout: 12_000 }, async (req, res) => {
    try {
      // Enforce exact host even for GET, guarding the localhost service against DNS rebinding.
      const current = configuredOrigin ?? new URL('http://127.0.0.1:' + server.address().port);
      if (req.headers.host !== current.host) throw statusError(421, 'host_not_allowed');
      if (!req.url?.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\')) throw statusError(400, 'invalid_url');
      const { pathname } = new URL(req.url, current.origin);
      const method = req.method;
      if (method !== 'GET' && method !== 'HEAD') {
        if (method !== 'POST') throw statusError(405, 'method_not_allowed');
        // Same-origin JSON writes only. Never reflect Origin or use forwarded request headers for trust.
        if (req.headers.origin !== current.origin) throw statusError(403, 'origin_not_allowed');
      }
      if (method === 'GET' && pathname === '/') return respond(res, 303, '', { location: '/beta' });
      if (method === 'GET' && Object.hasOwn(ui, pathname))
        return respond(res, 200, ui[pathname].bytes, { 'content-type': ui[pathname].type });

      const now = clock();
      expireSessions(now);
      const requester = inputCookie(req);
      const session = requester && sessions.get(requester);
      const secure = current.protocol === 'https:';
      if (method === 'GET' && pathname === '/api/beta/catalog') {
        const releases = [...config.releases.values()].filter((item) => readableRelease(item, session)).map((item) => ({
          id: item.id, track: item.track, title: item.title, commit: item.commit, changelog: item.changelog,
          filename: item.artifact.filename, sha256: item.artifact.sha256, bytes: item.artifact.bytes,
        }));
        return json(res, 200, {
          tracks: TRACKS, releases, reportSigning: Boolean(signingKey && session),
          tester: session ? { track: session.track, handle: session.handle, crashConsent: session.crashConsent } : null,
        });
      }
      if ((method === 'GET' || method === 'HEAD') && pathname.startsWith('/api/beta/download/')) {
        const releaseId = pathname.slice('/api/beta/download/'.length);
        const item = validRelease(releaseId) && config.releases.get(releaseId);
        if (!readableRelease(item, session)) throw statusError(404, 'build_not_found');
        if (downloads >= MAX_DOWNLOADS || activeDownloadBytes + item.artifact.bytes > maxActiveDownloadBytes)
          throw statusError(429, 'download_busy');
        downloads += 1;
        activeDownloadBytes += item.artifact.bytes;
        let released = false;
        const release = () => {
          if (released) return;
          released = true;
          downloads -= 1;
          activeDownloadBytes -= item.artifact.bytes;
        };
        try {
          const data = await artifactBytes(artifactRoot, item.artifact).catch(() => {
            throw statusError(503, 'build_unavailable');
          });
          if (res.destroyed) { release(); return; }
          // Hold the memory budget until the archive has been sent or the connection closes.
          res.once('close', release);
          // Signing/download/admission stay independent of the existing artifact upload service.
          return respond(res, 200, method === 'HEAD' ? undefined : data, {
            'content-type': 'application/zip', 'content-length': data.length,
            'content-disposition': 'attachment; filename="' + item.artifact.filename + '"',
            'x-tgg-sha256': item.artifact.sha256,
          });
        } catch (error) { release(); throw error; }
      }

      if (method === 'POST' && ['/api/beta/signup', '/api/beta/login'].includes(pathname)) {
        if (auth.expires <= now) auth = { hits: 0, expires: now + AUTH_WINDOW, pending: auth.pending };
        if (auth.hits >= MAX_AUTH_PER_WINDOW || auth.pending >= TOKEN_INFLIGHT_CAP) throw statusError(429, 'auth_busy');
        if (sessions.size >= MAX_SESSIONS) throw statusError(503, 'session_capacity');
        auth.hits += 1; auth.pending += 1;
        const signup = pathname.endsWith('/signup');
        try {
          const body = await readJson(req, MAX_FORM_BYTES);
          const { track, handle, password, trackPassword, invite } = body;
          const restricted = track !== 'public-preview';
          if (!fieldsAre(body, signup && restricted ? ['track', 'handle', 'password', 'trackPassword', 'invite'] : ['track', 'handle', 'password']) ||
              !hasTrack(track) || !validTesterName(handle) || !validPassword(password)) throw statusError(400, 'invalid_credentials');
          if (restricted && !Object.hasOwn(config.hashes, track)) throw statusError(401, 'access_denied');
          const name = handle.toLowerCase();
          if (signup) {
            let digest;
            if (restricted) {
              const passwordOk = await checkPassword(trackPassword, config.hashes[track]);
              digest = validInvite(invite) ? sha256(invite) : null;
              const invitation = config.invites.get(digest);
              if (!passwordOk || invitation?.track !== track || invitation.exp <= clock() || store.redeemed(digest))
                throw statusError(401, 'access_denied');
            }
            const encrypted = await hashPassword(password);
            await store.transact((draft) => {
              if (draft.accounts.length >= MAX_TESTERS || (digest && draft.redeemedInvites.length >= MAX_REDEEMED_INVITES))
                throw statusError(503, 'signup_capacity');
              if (digest && (draft.redeemedInvites.some((i) => i.digest === digest) || config.invites.get(digest).exp <= clock()))
                throw statusError(401, 'access_denied');
              if (draft.accounts.some((i) => i.track === track && i.handle === name)) throw statusError(409, 'tester_name_unavailable');
              draft.accounts.push({ track, handle: name, password: encrypted });
              if (digest) draft.redeemedInvites.push({ digest });
            });
          } else {
            const account = store.account(track, name);
            const allowed = await checkPassword(password, account?.password ?? dummyPassword);
            if (!account || !allowed) throw statusError(401, 'access_denied');
          }
          const token = randomBytes(32).toString('base64url');
          if (requester) sessions.delete(requester);
          sessions.set(sha256(token), { track, handle: name, expires: clock() + SESSION_TTL_MS, crashConsent: false, crashes: 0, seals: 0 });
          return json(res, signup ? 201 : 200, { ok: true }, { 'set-cookie': formCookie(token, secure, SESSION_TTL_MS / 1000) });
        } finally { auth.pending -= 1; }
      }
      if (method === 'POST' && pathname === '/api/beta/logout') {
        if (requester) sessions.delete(requester);
        req.resume();
        return json(res, 200, { ok: true }, { 'set-cookie': formCookie('', secure, 0) });
      }
      if (method === 'POST' && ['/api/beta/crash/consent', '/api/beta/crash', '/api/beta/report/seal'].includes(pathname)) {
        if (!session) throw statusError(401, 'sign_in_required');
        if (pathname === '/api/beta/crash/consent') {
          const body = await readJson(req, MAX_FORM_BYTES);
          if (!fieldsAre(body, ['enabled']) || typeof body.enabled !== 'boolean') throw statusError(400, 'invalid_consent');
          session.crashConsent = body.enabled;
          return json(res, 200, { ok: true, enabled: session.crashConsent });
        }
        if (pathname === '/api/beta/report/seal') {
          if (!signingKey) throw statusError(503, 'report_signing_unavailable');
          if (session.seals >= MAX_SEALS_PER_SESSION) throw statusError(429, 'report_signing_budget');
          if (seals >= 3) throw statusError(429, 'report_signing_busy');
          seals += 1;
          try {
            const body = await readJson(req, MAX_BETA_BODY_BYTES);
            if (!fieldsAre(body, ['consent', 'envelope']) || body.consent !== true) throw statusError(400, 'explicit_consent_required');
            if (!sessions.has(requester) || session.expires <= clock()) throw statusError(401, 'sign_in_required');
            if (session.seals >= MAX_SEALS_PER_SESSION) throw statusError(429, 'report_signing_budget');
            session.seals += 1;
            let envelope;
            try { envelope = await sealBetaReport(body.envelope, { keyId: signKeyId, privateKey: signingKey }); }
            catch { throw statusError(400, 'invalid_beta_report'); }
            return json(res, 200, { envelope });
          } finally { seals -= 1; }
        }
        if (!session.crashConsent) throw statusError(403, 'crash_consent_required');
        if (session.crashes >= MAX_CRASHES_PER_SESSION) throw statusError(429, 'crash_budget');
        const body = await readJson(req, MAX_FORM_BYTES);
        if (!fieldsAre(body, ['kind', 'release']) || !CRASH_KINDS.includes(body.kind) || !(body.release === null || validRelease(body.release)))
          throw statusError(400, 'invalid_crash');
        if (body.release !== null && !readableRelease(config.releases.get(body.release), session)) throw statusError(404, 'build_not_found');
        if (!session.crashConsent || !sessions.has(requester)) throw statusError(403, 'crash_consent_required');
        if (session.crashes >= MAX_CRASHES_PER_SESSION) throw statusError(429, 'crash_budget');
        session.crashes += 1;
        await store.transact((draft) => {
          draft.crashes = draft.crashes.filter((event) => now - event.at < CRASH_TTL_MS);
          if (draft.crashes.length >= MAX_CRASHES) throw statusError(503, 'crash_capacity');
          // No arbitrary text, identifiers, device fingerprint, browser URL, error message or stack.
          draft.crashes.push({ kind: body.kind, ...(body.release ? { release: body.release } : {}), at: now });
        });
        return json(res, 201, { ok: true });
      }
      throw statusError(404, 'not_found');
    } catch (error) {
      if (!req.complete) req.resume();
      return json(res, error.status ?? 503, { ok: false, error: error.status ? error.message : 'beta_portal_unavailable' });
    }
  });
  server.maxConnections = 64;
  server.setTimeout(15_000, (socket) => socket.destroy());
  return {
    async listen(port = 8795) {
      if (!Number.isSafeInteger(port) || port < 0 || port > 65535) throw new Error('Invalid beta portal port.');
      await new Promise((accept, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => { server.off('error', reject); accept(); });
      });
      return 'http://127.0.0.1:' + server.address().port;
    },
    async close() {
      clearInterval(timer);
      if (server.listening) await new Promise((accept) => { server.close(accept); server.closeAllConnections(); });
      await store.close();
    },
  };
}

async function start() {
  const env = process.env;
  if (!env.TGG_BETA_MANIFEST) throw new Error('TGG_BETA_MANIFEST required. See tgg-cloud/beta/README.md.');
  const manifest = JSON.parse(await readFile(env.TGG_BETA_MANIFEST, 'utf8'));
  const portal = await createBetaPortal({
    manifest, stateDirectory: env.TGG_BETA_STATE_DIRECTORY,
    artifactDirectory: env.TGG_BETA_ARTIFACT_DIRECTORY, origin: env.TGG_BETA_ORIGIN,
    signKeyId: env.TGG_BETA_REPORT_KEY_ID,
    signPrivateKey: env.TGG_BETA_REPORT_KEY_FILE ? await readFile(env.TGG_BETA_REPORT_KEY_FILE) : undefined,
  });
  try { console.log('TGG Beta portal ready: ' + await portal.listen(Number(env.TGG_BETA_PORT ?? 8795)) + '/beta'); }
  catch (error) { await portal.close(); throw error; }
  process.once('SIGINT', () => { void portal.close(); });
  process.once('SIGTERM', () => { void portal.close(); });
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  start().catch(() => {
    console.error('TGG Beta portal did not start. Check the dedicated directories, manifest, signing key, listener, and state lock.');
    process.exitCode = 1;
  });
}
