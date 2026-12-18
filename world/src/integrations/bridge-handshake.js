/**
 * Bridge manifest handshake (W4-25).
 *
 * A host that embeds the studio receives one hello carrying the integration
 * summary it needs, and answers with its own identity. The exchange is
 * deliberately small and fully injectable, so the protocol can be tested
 * without a DOM, timers or a real host.
 *
 * Protocol 1 is an exact match: a newer or older host is rejected explicitly
 * rather than half-supported, matching the document-version rule.
 */
import { BRIDGE_ACK, BRIDGE_HELLO, BRIDGE_PROTOCOL_VERSION } from '../core/contracts.js';
import { BRIDGE_ERROR_CODES as CODE } from './bridge-errors.js';
import { readBridgeMessage } from './bridge-schema.js';
import { integrationSummary } from './manifest.js';

export const BRIDGE_HANDSHAKE_TIMEOUT_MS = 1500;

/** Studio → host: everything a host needs to decide it can talk to us. */
export function bridgeHello({ requestId, at = Date.now() } = {}) {
  return {
    type: BRIDGE_HELLO,
    protocol: BRIDGE_PROTOCOL_VERSION,
    requestId: requestId || `hello-${at.toString(36)}`,
    at,
    studio: integrationSummary(),
  };
}

/** Validate a host acknowledgement through the shared schema, then match it. */
export function readBridgeAck(data, { requestId = null } = {}) {
  if (!data || typeof data !== 'object') {
    return { ok: false, code: CODE.MALFORMED, reason: 'The bridge acknowledgement is not an object.' };
  }
  if (data.type !== BRIDGE_ACK) {
    return { ok: false, code: CODE.TYPE, reason: 'The message is not a bridge acknowledgement.' };
  }
  const message = readBridgeMessage(data);
  if (!message.ok) return message;
  if (requestId && message.requestId !== requestId) {
    return { ok: false, code: CODE.REQUEST, reason: 'The acknowledgement answers a different handshake.' };
  }
  return { ok: true, host: message.host };
}

/** Forward a window message event with its source, so only our targets count. */
export function acceptBridgeMessage(controller, event) {
  return controller.accept(event?.data, { source: event?.source ?? null });
}

/**
 * Handshake state machine: idle → pending → ready | timeout | unavailable.
 * `accept` never throws on host data; invalid acknowledgements stay pending and
 * record the reason so the UI can explain what the host got wrong.
 */
export function createBridgeHandshake({
  timeoutMs = BRIDGE_HANDSHAKE_TIMEOUT_MS,
  now = () => Date.now(),
  schedule = (fn, ms) => setTimeout(fn, ms),
  cancel = (handle) => clearTimeout(handle),
  onChange = null,
} = {}) {
  const idle = () => ({ state: 'idle', requestId: null, sentAt: null, host: null, error: null, attempts: 0 });
  let state = idle();
  let timer = null;
  // Only windows that actually received the hello may answer it.
  let posted = [];

  const status = () => ({
    ...state,
    host: state.host ? { ...state.host, capabilities: [...state.host.capabilities] } : null,
    elapsedMs: state.sentAt == null ? 0 : Math.max(0, now() - state.sentAt),
  });
  const update = (patch) => {
    state = { ...state, ...patch };
    const next = status();
    onChange?.(next);
    return next;
  };
  const clearTimer = () => {
    if (timer == null) return;
    cancel(timer);
    timer = null;
  };

  return {
    status,
    begin({ targets = [], requestId } = {}) {
      clearTimer();
      posted = [];
      const at = now();
      const hello = bridgeHello({ requestId, at });
      update({
        state: 'pending',
        requestId: hello.requestId,
        sentAt: at,
        host: null,
        error: null,
        attempts: state.attempts + 1,
      });
      let sent = 0;
      targets.forEach((target) => {
        try {
          target.postMessage(hello, '*');
          posted.push(target);
          sent += 1;
        } catch {
          // A host may refuse the message; the handshake stays pending.
        }
      });
      if (!sent) return update({ state: 'unavailable', error: 'No host bridge to handshake with.' });
      timer = schedule(() => {
        timer = null;
        if (state.state === 'pending') update({ state: 'timeout', error: `No acknowledgement within ${timeoutMs} ms.` });
      }, timeoutMs);
      return status();
    },
    accept(data, { source = null } = {}) {
      // Any window can post to us; ignore everything we did not send a hello to
      // so a stray frame cannot write into the handshake state. A missing source
      // fails too: an unverifiable caller is not a host.
      if (!posted.includes(source)) {
        return { ...status(), accepted: false, code: CODE.SOURCE, reason: 'The acknowledgement did not come from a host window.' };
      }
      // A host can answer after the deadline on a stalled main thread; the ack
      // still belongs to this handshake, so it upgrades timeout → ready.
      if (!state.requestId || state.state === 'ready') return { ...status(), accepted: false, code: CODE.IDLE, reason: 'No handshake is pending.' };
      const result = readBridgeAck(data, { requestId: state.requestId });
      if (!result.ok) return { ...update({ error: result.reason }), accepted: false, code: result.code, reason: result.reason };
      clearTimer();
      return { ...update({ state: 'ready', host: result.host, error: null }), accepted: true };
    },
    reset() {
      clearTimer();
      posted = [];
      state = idle();
      const next = status();
      onChange?.(next);
      return next;
    },
  };
}
