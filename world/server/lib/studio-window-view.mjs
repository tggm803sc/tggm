import { createHash, randomBytes } from 'node:crypto';

const ROOT = '/__tgg/window-view/';
const COOKIE = 'tgg_window_view';
const TOKEN = /^[a-f0-9]{32}$/;
const MAX_FRAME = 180 * 1024;
const MAX_AGE = 2500;
const SESSION_MS = 10 * 60 * 1000;
const ISSUE_MS = 2 * 60 * 1000;
const newSecret = () => randomBytes(16).toString('hex');
const digest = s => createHash('sha256').update(s).digest('hex');
const loopback = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket?.remoteAddress);
const gate = headers => ({
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
  'cross-origin-resource-policy': 'same-origin', ...headers,
});

async function readSized(req, limit) {
  const raw = req.headers['content-length'];
  if (typeof raw !== 'string' || !/^[0-9]{1,6}$/.test(raw)) return null;
  const length = Number(raw);
  if (length <= 0 || length > limit) return null;
  let size = 0;
  const parts = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > length) return null;
    parts.push(chunk);
  }
  return size === length ? Buffer.concat(parts) : null;
}

export function createStudioWindowView({ origin, now = Date.now } = {}) {
  const url = new URL(origin);
  const secure = url.protocol === 'https:' && url.hostname.endsWith('.ts.net');
  if (url.origin !== origin || (!secure && !(url.protocol === 'http:' && url.hostname === '127.0.0.1')))
    throw TypeError('Window View requires an exact private origin');
  let share = null;
  function revoke() { share = null; }
  function issue() {
    const owner = newSecret(), viewer = newSecret(), current = now();
    share = {
      expires: current + SESSION_MS, inviteEnds: current + ISSUE_MS, attempts: 0,
      codes: new Map([[digest(owner), 'owner'], [digest(viewer), 'viewer']]),
      sessions: new Map(), frame: null, lastSent: -Infinity, lastRead: -Infinity,
    };
    return { owner, viewer, expiresAt: share.expires };
  }
  function privateRequest(req) {
    return loopback(req) && req.headers.host === url.host && req.headers.origin === origin &&
      req.headers['sec-fetch-site'] === 'same-origin' && req.headers['tailscale-funnel-request'] === undefined;
  }
  const reply = (res, status, headers = {}, bytes = undefined) => {
    res.writeHead(status, gate(headers)); res.end(bytes);
  };
  async function handle(req, res) {
    const route = req.url?.startsWith(ROOT) ? req.url.slice(ROOT.length) : '';
    if (!['claim', 'push', 'pull', 'stop'].includes(route)) return reply(res, 404);
    if (!privateRequest(req)) return reply(res, 403);
    if (req.method !== 'POST') return reply(res, 405, { allow: 'POST' });
    if (!share || now() >= share.expires) { revoke(); return reply(res, 410); }
    const subject = share;
    if (route === 'claim') {
      if (now() >= subject.inviteEnds) return reply(res, 410);
      if (++subject.attempts > 24) return reply(res, 429);
      if (req.headers['content-type'] !== 'application/json') return reply(res, 415);
      const bytes = await readSized(req, 128);
      if (!bytes || share !== subject || now() >= subject.inviteEnds) return reply(res, 400, { connection: 'close' });
      let body;
      try { body = JSON.parse(bytes.toString('utf8')); } catch { return reply(res, 400); }
      if (!body || Object.keys(body).length !== 2 || !['owner', 'viewer'].includes(body.role) ||
          typeof body.code !== 'string' || !TOKEN.test(body.code)) return reply(res, 400);
      const key = digest(body.code);
      if (subject.codes.get(key) !== body.role) return reply(res, 403);
      subject.codes.delete(key);
      const token = newSecret();
      subject.sessions.set(digest(token), body.role);
      const maxAge = Math.floor((subject.expires - now()) / 1000);
      return reply(res, 204, { 'set-cookie': COOKIE + '=' + token + '; Path=' + ROOT +
        '; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (secure ? '; Secure' : '') });
    }
    const cookies = String(req.headers.cookie || '').split(';').map(x => x.trim()).filter(x => x.startsWith(COOKIE + '='));
    const token = cookies.length === 1 ? cookies[0].slice(COOKIE.length + 1) : '';
    const role = TOKEN.test(token) ? subject.sessions.get(digest(token)) : null;
    if (role !== (route === 'pull' ? 'viewer' : 'owner')) return reply(res, 403);
    if (route === 'stop') { revoke(); return reply(res, 204); }
    if (route === 'pull') {
      if (now() - subject.lastRead < 250) return reply(res, 429);
      subject.lastRead = now();
      if (!subject.frame || now() - subject.frame.at > MAX_AGE) {
        subject.frame = null;
        return reply(res, 204);
      }
      return reply(res, 200, { 'content-type': 'image/jpeg', 'content-length': subject.frame.bytes.length },
        subject.frame.bytes);
    }
    if (req.headers['content-type'] !== 'image/jpeg') return reply(res, 415);
    if (now() - subject.lastSent < 350) return reply(res, 429);
    subject.lastSent = now();
    const bytes = await readSized(req, MAX_FRAME);
    if (share !== subject || now() >= subject.expires) return reply(res, 410);
    if (!bytes || bytes.length < 5 || bytes[0] !== 255 || bytes[1] !== 216 ||
        bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return reply(res, 400, { connection: 'close' });
    subject.frame = { bytes, at: now() };
    return reply(res, 204);
  }
  return Object.freeze({ issue, revoke, handle });
}
