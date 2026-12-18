/**
 * Bridge error reporting (W4-28).
 *
 * Bridge failures already carry a human reason; this module gives them a stable
 * code and sends the actionable ones to the bounded diagnostics log. Stray
 * windows are deliberately not reported: only a failure of a handshake we
 * started, a host we posted to, or an export we tried to send is worth a log
 * line.
 */
import { recordDiagnostic } from '../core/diagnostics.js';

export const BRIDGE_ERROR_CODES = Object.freeze({
  MALFORMED: 'bridge.malformed',
  TYPE: 'bridge.type',
  PROTOCOL: 'bridge.protocol',
  HELLO: 'bridge.hello',
  ACK: 'bridge.ack',
  REQUEST: 'bridge.request',
  SOURCE: 'bridge.source',
  IDLE: 'bridge.idle',
  EXPORT: 'bridge.export',
  EXPORT_VERSION: 'bridge.export-version',
  EXPORT_PAYLOAD: 'bridge.export-payload',
  HANDSHAKE_TIMEOUT: 'bridge.handshake-timeout',
  HANDSHAKE_UNAVAILABLE: 'bridge.handshake-unavailable',
});

const DEFAULT_MESSAGES = Object.freeze({
  [BRIDGE_ERROR_CODES.MALFORMED]: 'The bridge message is not an object.',
  [BRIDGE_ERROR_CODES.TYPE]: 'The message is not a bridge message type.',
  [BRIDGE_ERROR_CODES.PROTOCOL]: 'The bridge protocol version is not supported.',
  [BRIDGE_ERROR_CODES.HELLO]: 'The bridge hello is incomplete.',
  [BRIDGE_ERROR_CODES.ACK]: 'The bridge acknowledgement is invalid.',
  [BRIDGE_ERROR_CODES.REQUEST]: 'The acknowledgement answers a different handshake.',
  [BRIDGE_ERROR_CODES.SOURCE]: 'The acknowledgement did not come from a host window.',
  [BRIDGE_ERROR_CODES.IDLE]: 'No handshake is pending.',
  [BRIDGE_ERROR_CODES.EXPORT]: 'The bridge export is invalid.',
  [BRIDGE_ERROR_CODES.EXPORT_VERSION]: 'The bridge event version is not supported.',
  [BRIDGE_ERROR_CODES.EXPORT_PAYLOAD]: 'The bridge export payload is invalid.',
  [BRIDGE_ERROR_CODES.HANDSHAKE_TIMEOUT]: 'The host did not acknowledge the handshake.',
  [BRIDGE_ERROR_CODES.HANDSHAKE_UNAVAILABLE]: 'No host bridge is available.',
});

/**
 * Record an actionable bridge failure once and return it with a code.
 * `record` is injectable so tests never touch the real log.
 */
export function reportBridgeError(input, { record = recordDiagnostic } = {}) {
  const source = input && typeof input === 'object' ? input : { message: input };
  const code = source.code || 'bridge.error';
  const message = String(source.reason || source.message || DEFAULT_MESSAGES[code] || 'Bridge error.');
  record('bridge', `${code}: ${message}`);
  return { ok: false, code, message };
}
