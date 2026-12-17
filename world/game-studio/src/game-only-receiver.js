/**
 * In-process proof of a named, game-only QA receiver. No endpoint or native
 * host is registered by this module. The isolated host supplies the port and
 * the game callbacks, and must clear the grant on room/transport teardown.
 */
import { normalizeGameOnlyCommand } from './game-only-commands.js';

const TICKET_MS = 5000;
const FEED_MS = 1800;
const NAME = /^[A-Za-z0-9_-]{1,48}$/;
const SCOPE = 'tgg-disposable-game-control-v1';

export function createGameReceiver({ disposable = false, clientId, port, game,
  now = () => performance.now(), random = () => crypto.randomUUID(), leaseMs = TICKET_MS } = {}) {
  if (disposable !== true || !NAME.test(clientId ?? '') ||
      !port || !['postMessage','addEventListener','removeEventListener','start'].every(k => typeof port[k] === 'function') ||
      !game || !['offer','stepForward','revoke'].every(k => typeof game[k] === 'function')) {
    throw new TypeError('A named receiver and a disposable game are required.');
  }
  if (typeof leaseMs !== 'number' || !(leaseMs > 0)) {
    throw new TypeError('A positive lease time is required.');
  }

  let room = null, beat = -Infinity, grant = null, closed = false;
  const send = (kind, details = {}) => {
    try { port.postMessage({ scope:SCOPE, kind, clientId, ...details }); }
    catch { takeBack('receiver-unavailable'); }
  };
  const live = () => room !== null && now() - beat < FEED_MS;
  function takeBack(reason = 'take-back') {
    const old = grant;
    grant = null;
    if (!old) return false;
    try { game.revoke(old.id); }
    finally {
      try { port.postMessage({ scope:SCOPE, kind:'revoked', clientId, reason }); }
      catch { /* Revocation is local and must not depend on delivery. */ }
    }
    return true;
  }
  function check() {
    if (grant && (!live() || now() >= grant.expires || grant.room !== room)) {
      takeBack('expired-or-feed-lost');
    }
    return !closed && grant !== null;
  }
  function connected() { return check() && grant.receiver && grant.game; }
  function roomFeed(roomId) {
    if (closed || !NAME.test(roomId ?? '')) return false;
    if (room !== roomId || !live()) takeBack('fresh-room-required');
    room = roomId;
    beat = now();
    return true;
  }
  function offer() {
    if (closed || !live()) return false;
    takeBack('replaced');
    grant = { id:random(), room, expires:now() + leaseMs,
      receiver:false, game:false, stepped:false, commandSequence:0 };
    const current = grant;
    send('offered', { grantId:current.id, roomId:current.room });
    if (grant !== current) return false;
    try {
      if (game.offer(current.id, current.room) === false) throw new Error('Offer not confirmed.');
    } catch { takeBack('game-unavailable'); return false; }
    return true;
  }
  function maybeReady() {
    if (connected()) send('ready', { grantId:grant.id, roomId:grant.room });
  }
  // Called only by the host's verified game-to-Studio acknowledgement handler.
  function confirmGame(grantId, roomId) {
    if (!check() || grant.id !== grantId || grant.room !== roomId || grant.game) return false;
    grant.game = true;
    maybeReady();
    return true;
  }
  function receive(event) {
    const data = event.data;
    if (!check() || !data || data.scope !== SCOPE || data.clientId !== clientId ||
        data.grantId !== grant.id || data.roomId !== grant.room) return;
    if (data.kind === 'accept' && !grant.receiver) {
      grant.receiver = true;
      maybeReady();
    } else if (data.kind === 'step-forward' && data.sequence === 1 && connected() && !grant.stepped) {
      grant.stepped = true; // Consume before crossing the game boundary.
      const id = grant.id;
      try {
        if (game.stepForward(id) === false) throw new Error('Step not confirmed.');
      } catch { takeBack('step-not-confirmed'); return; }
      send('step-forwarded', { grantId:id, sequence:1 });
    } else if (data.kind === 'command' && connected()) {
      if (!Number.isSafeInteger(data.sequence) || data.sequence !== grant.commandSequence + 1) return;
      const command = normalizeGameOnlyCommand(data.command);
      if (!command || typeof game.command !== 'function') return;
      grant.commandSequence = data.sequence; // Consume before crossing the game boundary.
      const id = grant.id;
      try {
        if (game.command(id, command) === false) throw new Error('Command not confirmed.');
      } catch { takeBack('command-not-confirmed'); return; }
    }
  }
  const portClosed = () => close();
  function close() {
    if (closed) return;
    closed = true;
    try { takeBack('receiver-closed'); }
    finally {
      port.removeEventListener('message', receive);
      port.removeEventListener('messageerror', portClosed);
      port.removeEventListener('close', portClosed);
      port.close?.();
    }
  }
  port.addEventListener('message', receive);
  port.addEventListener('messageerror', portClosed);
  port.addEventListener('close', portClosed);
  port.start();
  return Object.freeze({ roomFeed, offer, confirmGame, takeBack, close,
    status: () => ({ connected: Boolean(connected()), awaitingAcknowledgement: grant !== null && !connected() }) });
}

