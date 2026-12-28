import { randomBytes } from 'node:crypto';
import { sanitizeCoopProfile } from '../../src/world/game/coop-profile.mjs';
import { studioState, studioView, studioMemberLeft, studioPresenceChanged, dispatchStudioRecording } from './studio-coop-recording.mjs';

// Room state and rewards are disposable. This module does not import any
// career datastore, account service, game editor, or management interface.
const TTL = 15_000;
const MAX_ROOMS = 24;
const MAX_CLIENTS = 32;
const CAPACITIES = new Set([2, 4]);
const TYPES = new Set(['city', 'jam', 'recording']);
const CUES = new Set(['count-in', 'ready', 'encore', 'pad-low', 'pad-mid', 'pad-high']);
const isPad = value => value.startsWith('pad-');
const BEATS = [650, 1300, 1950, 2600];
const token = () => randomBytes(16).toString('hex');
const code = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const scene = value => typeof value === 'string' && /^scene-[a-z0-9-]{1,44}$/.test(value);
const number = (value, limit) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
export const COOP_ROUTE = /^\/__tgg\/coop\/(create|join|pulse|leave|resume|moderate|jam|round|action|studio|studio-audio)$/;

export function sanitizeCoopPose(v) {
  if (!v || !scene(v.scene) || !number(v.x, 20000) || !number(v.y, 300) ||
      !number(v.z, 20000) || !number(v.heading, 20) || !number(v.speed, 90)) return null;
  return { scene: v.scene, x:v.x, y:v.y, z:v.z, heading:v.heading,
    speed: Math.abs(v.speed), onFoot: v.onFoot === true };
}

/** Optional trusted in-process review authority. Never passed by HTTP middleware. */
export function createCoopRooms({ now = Date.now, reviewAuthority = null } = {}) {
  const rooms = new Map();
  let clients = 0;
  function remove(room, member) {
    const leaving = room.members.get(member);
    if (!leaving) return;
    reviewAuthority?.onRemove?.(room,leaving.id);
    studioMemberLeft(room,leaving.id);
    room.members.delete(member);
    clients--;
    for (const p of room.members.values()) {
      p.mute.delete(leaving.id);
      p.block.delete(leaving.id);
    }
    if (room.host === leaving.id) room.host = room.members.values().next().value?.id;
    if (!room.members.size) rooms.delete(room.key);
  }
  function sweep(t) {
    for (const room of rooms.values()) {
      for (const [member, p] of room.members) if (t - p.seen >= TTL) remove(room, member);
      if (room.round && !room.round.receipt && t >= room.round.endsAt) {
        const round = room.round;
        const rows = [...round.players.values()].sort((a, b) =>
          b.score - a.score || (a.finish ?? Infinity) - (b.finish ?? Infinity) || a.id.localeCompare(b.id));
        round.receipt = rows.map((p, i) => ({ id: p.id, alias: p.alias,
          score: p.score, place: i + 1, elapsedMs: p.finish === null ? null : p.finish - round.startsAt }));
      }
    }
  }
  const fail = (status, error) => ({ status, body:{ error } });
  const ok = body => ({ status:200, body });
  const blocked = (a, b) => a.block.has(b.id) || b.block.has(a.id);
  const credentials = (room,p,member) => ({ room:room.key, member, resume:p.resume,
    capacity:room.capacity, kind:room.kind });
  function roundView(room, player, t) {
    const r = room.round;
    if (!r) return null;
    const entry = r.players.get(player.id);
    // Freeze the visibility of any departed participant and never disclose a
    // blocked player's results to the requester.
    const visible = new Set([...room.members.values()].filter(p => !blocked(player,p)).map(p => p.id));
    const nextBeatIndex = r.kind === 'show' && entry ? BEATS.findIndex((offset, i) =>
      i >= entry.progress && t <= r.startsAt + offset + 190) : -1;
    return { id:r.id, kind:r.kind, untilStartMs:Math.max(0,r.startsAt-t),
      timeLeftMs:Math.max(0,r.endsAt-t), active:!r.receipt && t>=r.startsAt,
      joined:Boolean(entry), progress:entry?.progress ?? 0, score:entry?.score ?? 0,
      beatStep:nextBeatIndex<0 ? null : nextBeatIndex+1,
      nextBeatMs:nextBeatIndex<0 ? null : r.startsAt+BEATS[nextBeatIndex]-t,
      receipt:r.receipt?.filter(row => visible.has(row.id)) ?? null };
  }
  return function dispatch(operation, body) {
    const t = now();
    sweep(t);
    if (operation === 'create' || operation === 'join') {
      const create = operation === 'create';
      const key = create ? token() : body?.room;
      const capacity = body?.capacity ?? 4;
      const kind = body?.kind ?? 'city';
      if (create && (!CAPACITIES.has(capacity) || !TYPES.has(kind))) return fail(400,'Choose a listed room and capacity.');
      if (!code(key) || (!create && !rooms.has(key))) return fail(404,'Room not found or expired.');
      if (clients >= MAX_CLIENTS || (create && rooms.size >= MAX_ROOMS)) return fail(503,'The staged lobby is full.');
      const room = rooms.get(key) ?? { key, capacity, kind, members:new Map(), host:null, round:null, studio:kind==='recording'?studioState():null };
      if (room.members.size >= room.capacity) return fail(409,'This room is full.');
      const profile = sanitizeCoopProfile(body?.profile);
      if (!profile) return fail(400,'Choose a room name with letters, numbers, spaces, hyphens, or underscores, and a listed outfit.');
      const member = token();
      const p = { id:token(), resume:token(), seen:t, state:null, lastPulse:-Infinity, lastJam:-Infinity, lastPad:-Infinity,
        cues:[], profile, mute:new Set(), block:new Set() };
      room.members.set(member,p);
      room.host ??= p.id;
      rooms.set(key,room);
      clients++;
      return ok(credentials(room,p,member));
    }
    const room = code(body?.room) && rooms.get(body.room);
    if (operation === 'resume') {
      const previous = room && code(body?.resume) &&
        [...room.members].find(([,p]) => p.resume === body.resume);
      if (!previous) return fail(404,'Room not found or expired.');
      const [old,p] = previous;
      room.members.delete(old);
      const member = token();
      p.resume = token();
      p.seen = t;
      p.state = null;
      studioPresenceChanged(room,p,t);
      p.lastPulse = -Infinity;
      room.members.set(member,p);
      return ok(credentials(room,p,member));
    }
    const player = room && code(body?.member) && room.members.get(body.member);
    if (!player) return fail(404,'Room not found or expired.');
    // No review operation is present in COOP_ROUTE. Only an explicit in-process
    // test/review host can install an authority; default game/network stays unchanged.
    if (/^review-(start|view|grant|edit|close|export)$/.test(operation)) {
      if (!reviewAuthority?.dispatch) return fail(404,'Unknown room operation.');
      return reviewAuthority.dispatch(operation,body,{room,player});
    }
    if (operation === 'leave') {
      remove(room,body.member);
      return ok({});
    }
    if (operation === 'moderate') {
      const peer = [...room.members.values()].find(p => p !== player && p.id === body.peer);
      const set = body.mode === 'mute' ? player.mute : body.mode === 'block' ? player.block : null;
      if (!peer || !set || typeof body.enabled !== 'boolean') return fail(400,'Choose a room participant and moderation tool.');
      if (body.enabled) {set.add(peer.id);if(body.mode==='block')reviewAuthority?.onBlock?.(room,player.id,peer.id);}
      else set.delete(peer.id);
      return ok({});
    }
    if (operation === 'studio' || operation === 'studio-audio') {
      return dispatchStudioRecording(room,player,operation,body,{t,token});
    }
    if (operation === 'jam') {
      if (room.kind !== 'jam' || !CUES.has(body.cue)) return fail(400,'Choose a studio jam cue.');
      const clock = isPad(body.cue) ? 'lastPad' : 'lastJam';
      if (t - player[clock] < (isPad(body.cue) ? 315 : 900)) return fail(429,'Wait before sending another cue.');
      player[clock] = t;
      const cue = { id:token(), type:body.cue, sentAt:t };
      player.cues = [...player.cues.slice(-5),cue];
      return ok({ cue:{ id:cue.id,type:cue.type,ageMs:0 } });
    }
    if (operation === 'round') {
      if(room.kind==='recording')return fail(409,'Use the recording room transport.');
      if (player.id !== room.host) return fail(403,'Only the room host can start a round.');
      if (room.members.size < 2) return fail(409,'Invite another player first.');
      if (room.round && !room.round.receipt) return fail(409,'A round is already running.');
      const kind = room.kind === 'jam' ? 'show' : 'race';
      const startsAt = t + 1000;
      const entries = [...room.members.values()].map(p => [p.id,{ id:p.id, alias:p.profile.alias,
        score:0, progress:0, finish:null, last:-Infinity }]);
      room.round = { id:token(), kind, startsAt, endsAt: startsAt+(kind==='race' ? 7000 : 3400),
        players:new Map(entries), receipt:null };
      return ok({ round:roundView(room,player,t) });
    }
    if (operation === 'action') {
      const r = room.round;
      const entry = r?.players.get(player.id);
      if (!entry || r.id !== body.round || r.receipt || t < r.startsAt || entry.finish !== null) {
        return fail(409,'This round does not accept input right now.');
      }
      if (r.kind === 'race') {
        // Each player gets three ordered, server-timed checkpoints. There are
        // no client lap time, position, score, reward or wallet arguments.
        if (body.input !== 'checkpoint' || body.step !== entry.progress+1 ||
            t < r.startsAt+entry.progress*550 || t-entry.last<550) return fail(409,'Checkpoint not ready.');
        entry.last=t;
        entry.score=++entry.progress;
        if (entry.progress===3) entry.finish=t;
      } else {
        if (body.input !== 'beat' || !Number.isSafeInteger(body.step) ||
            body.step<=entry.progress || body.step>BEATS.length) return fail(409,'Beat already passed.');
        const drift = Math.abs(t-r.startsAt-BEATS[body.step-1]);
        if (drift > 190 || t-entry.last < 230) return fail(409,'Wait for the beat.');
        entry.last=t;
        entry.progress=body.step;
        entry.score += drift<=75 ? 2 : 1;
        if (entry.progress===BEATS.length) entry.finish=t;
      }
      return ok({ round:roundView(room,player,t) });
    }
    if (operation !== 'pulse') return fail(404,'Unknown room operation.');
    if (t-player.lastPulse<100) return fail(429,'Updates are limited.');
    const pose = sanitizeCoopPose(body.pose);
    if (!pose) return fail(400,'Invalid player position.');
    player.lastPulse = player.seen = t;
    player.state = pose;
    studioPresenceChanged(room,player,t);
    const others = [...room.members.values()].filter(p => p!==player);
    const visible = others.filter(p => !blocked(player,p));
    const peers = visible.filter(p => p.state?.scene === pose.scene && p.state.onFoot)
      .map(p => ({ id:p.id, ...p.state, profile:p.profile }));
    const roster = others.filter(p => !p.block.has(player.id) || player.block.has(p.id))
      .map(p => ({ id:p.id, profile:p.profile, blocked:player.block.has(p.id), muted:player.mute.has(p.id) }));
    const cues = visible.filter(p => !player.mute.has(p.id)).flatMap(p =>
      p.cues.filter(c=>t-c.sentAt<(isPad(c.type)?800:2600)).map(c=>({
        id:c.id, alias:p.profile.alias, type:c.type, ageMs:t-c.sentAt,
      })));
    return ok({ peers, roster, cues, count:room.members.size, capacity:room.capacity,
      kind:room.kind, host:room.host===player.id, round:roundView(room,player,t),
      ...(room.studio?{studio:studioView(room,player,t)}:{}) });
  };
}

export function createCoopMiddleware() {
  const rooms = createCoopRooms();
  const admission = new Map();
  return async (req, res, next) => {
    const match = COOP_ROUTE.exec(req.url || '');
    if (!match) return next();
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type':'application/json', 'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff' });
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST') return send(405,{ error:'POST only.' });
    if (req.headers['sec-fetch-site'] === 'cross-site' ||
        req.headers.origin && ![`http://${req.headers.host}`,`https://${req.headers.host}`].includes(req.headers.origin)) {
      return send(403,{ error:'Open the game on this same host.' });
    }
    if (req.headers['content-type'] !== 'application/json') return send(415,{ error:'Expected JSON.' });
    if (['create','join','resume'].includes(match[1])) {
      const t = Date.now();
      for (const [key, limit] of admission) if (limit.until<=t) admission.delete(key);
      const key = req.socket.remoteAddress ?? '';
      const limit = admission.get(key) ?? { until:t+60_000, count:0 };
      if (limit.count >= 64 || (!admission.has(key) && admission.size>=256)) return send(429,{ error:'Too many room attempts.' });
      limit.count++;
      admission.set(key,limit);
    }
    const chunks = [];
    let bytes = 0;
    try {
      for await (const chunk of req) {
        bytes += chunk.length;
        const limit=match[1]==='studio-audio'?20*1024:1024;
        if (bytes > limit) return send(413,{ error:'Room message is too large.' });
        chunks.push(chunk);
      }
      const result = rooms(match[1],JSON.parse(Buffer.concat(chunks).toString('utf8')));
      send(result.status,result.body);
    } catch {
      if (!res.headersSent && !res.destroyed) send(400,{ error:'Invalid room message.' });
    }
  };
}

