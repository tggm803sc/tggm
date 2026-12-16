import { createHash, randomBytes } from 'node:crypto';

// Disabled unless added to an existing authenticated private ingress.
// This component has no listener, deployment integration, input, or filesystem.
const ROOT = '/__tgg/team-view/';
const SCOPE = { host: 'team-view:host', watch: 'team-view:watch' };
const CODE_MS = 60_000;
const SESSION_MS = 600_000;
const FRAME_MS = 2000;
const WATCH_IDLE_MS = 8000;
const FRAME_LIMIT = 64 * 1024;
const MAX_ROOMS = 8;
const hex = (s, length) => typeof s === 'string' && s.length === length && /^[a-f0-9]+$/.test(s);
const digest = s => createHash('sha256').update(s).digest('hex');
const token = n => randomBytes(n).toString('hex');
const exact = (v, fields) => v && typeof v === 'object' && !Array.isArray(v)
  && Object.keys(v).length === fields.length && fields.every(f => Object.hasOwn(v, f));
const identity = v => typeof v === 'string' && v.length > 0 && v.length <= 200 && !/[\x00-\x1f\x7f]/.test(v);

function readJson(req) {
  if (req.headers['content-length'] !== undefined &&
    (!/^\d+$/.test(req.headers['content-length']) || Number(req.headers['content-length']) > FRAME_LIMIT * 2)) {
    req.resume(); return Promise.reject(new Error('size'));
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let n = 0;
    const finish = (error, value) => {
      clearTimeout(timer);
      req.off('data', read); req.off('end', done); req.off('error', failed); req.off('aborted', failed);
      if (error) { req.resume(); reject(error); } else resolve(value);
    };
    const read = chunk => {
      n += chunk.length;
      if (n > FRAME_LIMIT * 2) finish(new Error('size'));
      else chunks.push(chunk);
    };
    const done = () => {
      try { finish(null, JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { finish(new Error('json')); }
    };
    const failed = () => finish(new Error('incomplete'));
    const timer = setTimeout(failed, 2500);
    req.on('data', read); req.once('end', done); req.once('error', failed); req.once('aborted', failed);
  });
}

function imageBytes(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(FRAME_LIMIT / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length < 4 || bytes.length > FRAME_LIMIT || bytes.toString('base64') !== value ||
    bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return null;
  return bytes;
}

export function createPrivateTeamViewer({ appOrigin, authenticate, now = Date.now } = {}) {
  let origin;
  try {
    const url = new URL(appOrigin);
    if (url.origin === appOrigin && ((url.protocol === 'http:' && url.hostname === '127.0.0.1') ||
        (url.protocol === 'https:' && url.hostname.endsWith('.ts.net')))) origin = url;
  } catch {}
  const rooms = new Map();
  const routes = new Set(['offer', 'claim', 'frame', 'watch', 'revoke', 'status']);
  const watchOps = new Set(['claim', 'watch']);
  async function auth(req, scope) {
    const signal = AbortSignal.timeout(1500);
    let abort;
    try {
      const a = await Promise.race([
        authenticate(req, { signal, scope }),
        new Promise((_, reject) => { abort = () => reject(new Error('auth')); signal.addEventListener('abort', abort, { once: true }); }),
      ]);
      return !signal.aborted && a?.privateIngress === true && a?.active === true && a?.revoked === false &&
        identity(a.subject) && identity(a.sessionId) && Number.isSafeInteger(a.expiresAt) && a.expiresAt > now() &&
        Array.isArray(a.scopes) && a.scopes.includes(scope) ? a : null;
    } finally { if (abort) signal.removeEventListener('abort', abort); }
  }

  return async function handle(req, res, pathname) {
    if (typeof pathname !== 'string' || !pathname.startsWith(ROOT)) return false;
    const op = pathname.slice(ROOT.length);
    const send = (status, value) => {
      const image = Buffer.isBuffer(value);
      const payload = image ? value : typeof value === 'object' ? JSON.stringify(value) : '';
      res.writeHead(status, {
        'content-type': image ? 'image/jpeg' : 'application/json; charset=utf-8',
        'content-length': Buffer.byteLength(payload), 'cache-control': 'no-store',
        'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin',
        'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
      });
      res.end(payload); return true;
    };
    const deny = (status, error) => send(status, { ok: false, error });
    if (!routes.has(op) || !origin || typeof authenticate !== 'function') return deny(404, 'viewer_unavailable');
    if (req.method !== 'POST') return deny(405, 'viewer_method');
    if (req.url !== pathname || req.headers.host !== origin.host || req.headers.origin !== origin.origin ||
      req.headers['tailscale-funnel-request'] !== undefined ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return deny(403, 'viewer_origin');
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) return deny(415, 'viewer_json');
    let actor;
    try { actor = await auth(req, watchOps.has(op) ? SCOPE.watch : SCOPE.host); }
    catch { return deny(503, 'viewer_identity_unavailable'); }
    if (!actor) return deny(401, 'viewer_identity_required');
    let body;
    try { body = await readJson(req); } catch { return deny(400, 'viewer_invalid_body'); }
    const time = now();
    if (actor.expiresAt <= time) return deny(401, 'viewer_identity_required');
    for (const [id, room] of rooms) {
      if ((room.viewer ? Math.min(room.endAt, room.watchUntil) : room.claimAt) <= time) rooms.delete(id);
      else if (room.frame && room.frame.at + FRAME_MS <= time) room.frame = null;
    }

    if (op === 'offer') {
      if (!exact(body, [])) return deny(400, 'viewer_invalid_body');
      if (rooms.size >= MAX_ROOMS || [...rooms.values()].some(r => r.host === actor.sessionId && r.subject === actor.subject))
        return deny(409, 'viewer_offer_unavailable');
      const id = token(16), code = token(16), claimAt = Math.min(time + CODE_MS, actor.expiresAt);
      rooms.set(id, { subject: actor.subject, host: actor.sessionId, expiresAt: actor.expiresAt, claimAt, claim: digest(code) });
      return send(200, { ok: true, id, code, expiresAt: claimAt });
    }
    if (op === 'claim') {
      if (!exact(body, ['code']) || !hex(body.code, 32)) return deny(400, 'viewer_invalid_body');
      const claim = digest(body.code);
      const entry = [...rooms].find(([, r]) => r.claim === claim && r.subject === actor.subject && r.host !== actor.sessionId);
      if (!entry) return deny(409, 'viewer_not_paired');
      const [id, room] = entry;
      room.claim = null; room.viewer = actor.sessionId;
      room.endAt = Math.min(room.expiresAt, actor.expiresAt, time + SESSION_MS);
      room.sequence = 0;
      room.watchUntil = time + WATCH_IDLE_MS;
      return send(200, { ok: true, id, expiresAt: room.endAt });
    }
    if (!hex(body?.id, 32)) return deny(400, 'viewer_invalid_body');
    const room = rooms.get(body.id);
    if (!room || room.subject !== actor.subject || (op === 'watch' ? room.viewer : room.host) !== actor.sessionId)
      return deny(409, 'viewer_not_paired');
    if (op === 'status') {
      if (!exact(body, ['id'])) return deny(400, 'viewer_invalid_body');
      return send(200, { ok: true, paired: Boolean(room.viewer) });
    }
    if (op === 'revoke') {
      if (!exact(body, ['id'])) return deny(400, 'viewer_invalid_body');
      rooms.delete(body.id); return send(200, { ok: true, status: 'revoked' });
    }
    if (op === 'watch') {
      if (!exact(body, ['id'])) return deny(400, 'viewer_invalid_body');
      if (time - (room.lastView ?? -Infinity) < 200) return deny(429, 'viewer_rate');
      room.lastView = time;
      room.watchUntil = time + WATCH_IDLE_MS;
      return room.frame ? send(200, room.frame.bytes) : send(204);
    }
    if (!room.viewer || !exact(body, ['id', 'sequence', 'jpeg']) || !Number.isSafeInteger(body.sequence)
      || body.sequence <= room.sequence) return deny(409, 'viewer_frame_denied');
    if (time - (room.lastFrame ?? -Infinity) < 200) return deny(429, 'viewer_rate');
    const bytes = imageBytes(body.jpeg);
    if (!bytes) return deny(400, 'viewer_invalid_image');
    room.lastFrame = time;
    room.sequence = body.sequence;
    room.frame = { at: time, bytes };
    return send(200, { ok: true });
  };
}
