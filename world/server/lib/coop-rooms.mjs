import { randomBytes } from 'node:crypto';
import { sanitizeCoopProfile } from '../../src/world/game/coop-profile.mjs';

// Optional session-only presence. No access to saves, missions, inventory or
// the management API. Codes are private invitations, not public discovery.
const TTL = 15_000;
const MAX_ROOMS = 24;
const MAX_PLAYERS = 4;
const token = () => randomBytes(16).toString('hex');
const code = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const scene = value => typeof value === 'string' && /^scene-[a-z0-9-]{1,44}$/.test(value);
const number = (value, limit) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;

export function sanitizeCoopPose(v) {
  if (!v || !scene(v.scene) || !number(v.x, 20000) || !number(v.y, 300) ||
      !number(v.z, 20000) || !number(v.heading, 20) || !number(v.speed, 90)) return null;
  return { scene: v.scene, x: v.x, y: v.y, z: v.z, heading: v.heading,
    speed: Math.abs(v.speed), onFoot: v.onFoot === true };
}

export function createCoopRooms({ now = Date.now } = {}) {
  const rooms = new Map();
  function sweep(t) {
    for (const [key, members] of rooms) {
      for (const [secret, p] of members) if (t - p.seen > TTL) members.delete(secret);
      if (!members.size) rooms.delete(key);
    }
  }
  const failure = (status, error) => ({ status, body: { error } });
  return function dispatch(operation, body) {
    const t = now();
    sweep(t);
    if (operation === 'create' || operation === 'join') {
      const key = operation === 'create' ? token() : body?.room;
      if (operation === 'create' && rooms.size >= MAX_ROOMS) return failure(503, 'All private rooms are in use.');
      if (!code(key) || (operation === 'join' && !rooms.has(key))) return failure(404, 'Room not found or expired.');
      const members = rooms.get(key) ?? new Map();
      if (members.size >= MAX_PLAYERS) return failure(409, 'This room is full.');
      const profile = sanitizeCoopProfile(body?.profile);
      if (!profile) return failure(400, 'Choose a room name with letters, numbers, spaces, hyphens, or underscores, and a listed outfit.');
      const member = token();
      members.set(member, { id: token(), seen: t, state: null, lastPulse: -Infinity, profile });
      rooms.set(key, members);
      return { status: 200, body: { room: key, member } };
    }
    const members = code(body?.room) && rooms.get(body.room);
    const player = members && code(body?.member) && members.get(body.member);
    if (!player) return failure(404, 'Room not found or expired.');
    if (operation === 'leave') {
      members.delete(body.member);
      if (!members.size) rooms.delete(body.room);
      return { status: 200, body: {} };
    }
    if (operation !== 'pulse') return failure(404, 'Unknown room operation.');
    if (t - player.lastPulse < 100) return failure(429, 'Updates are limited.');
    const pose = sanitizeCoopPose(body.pose);
    if (!pose) return failure(400, 'Invalid player position.');
    player.lastPulse = player.seen = t;
    player.state = pose;
    const peers = [...members.values()].filter(p => p !== player && p.state?.scene === pose.scene && p.state.onFoot)
      .map(p => ({ id: p.id, ...p.state, profile: p.profile }));
    return { status: 200, body: { peers, count: members.size } };
  };
}

export function createCoopMiddleware() {
  const rooms = createCoopRooms();
  const admission = new Map();
  return async (req, res, next) => {
    const match = /^\/__tgg\/coop\/(create|join|pulse|leave)$/.exec(req.url || '');
    if (!match) return next();
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST') return send(405, { error: 'POST only.' });
    if (req.headers['sec-fetch-site'] === 'cross-site' ||
        req.headers.origin && ![`http://${req.headers.host}`, `https://${req.headers.host}`].includes(req.headers.origin)) {
      return send(403, { error: 'Open the game on this same host.' });
    }
    if (req.headers['content-type'] !== 'application/json') return send(415, { error: 'Expected JSON.' });
    if (match[1] === 'create' || match[1] === 'join') {
      const t = Date.now();
      for (const [key, limit] of admission) if (limit.until <= t) admission.delete(key);
      const key = req.socket.remoteAddress ?? '';
      const limit = admission.get(key) ?? { until: t + 60_000, count: 0 };
      if (limit.count >= 12 || (!admission.has(key) && admission.size >= 256)) return send(429, { error: 'Too many room attempts.' });
      limit.count += 1;
      admission.set(key, limit);
    }
    const chunks = [];
    let bytes = 0;
    try {
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 1024) return send(413, { error: 'Room message is too large.' });
        chunks.push(chunk);
      }
      const result = rooms(match[1], JSON.parse(Buffer.concat(chunks).toString('utf8')));
      send(result.status, result.body);
    } catch {
      if (!res.headersSent && !res.destroyed) send(400, { error: 'Invalid room message.' });
    }
  };
}
