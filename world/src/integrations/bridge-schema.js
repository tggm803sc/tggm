/**
 * Bridge postMessage schema (W4-26, versioned in W4-27).
 *
 * One module decides whether a message on the TGG bridge is well formed, in
 * both directions: the studio's hello and export event, and the host's
 * acknowledgement. Every field is bounded before it reaches application state,
 * so an untrusted window cannot grow the UI, the diagnostics report or the
 * export payload with unbounded strings or capability lists. Failures carry a
 * `code` (`bridge-errors.js`) beside the human `reason`.
 *
 * Readers return a normalised copy and never mutate the input. Unknown fields
 * are dropped, known strings are trimmed and clamped, and lists are capped.
 */
import {
  BRIDGE_ACK,
  BRIDGE_DELIVERY_ACK,
  BRIDGE_EVENT,
  BRIDGE_EVENT_VERSION,
  BRIDGE_HELLO,
  BRIDGE_PROTOCOL_VERSION,
} from '../core/contracts.js';
import { BRIDGE_ERROR_CODES as CODE } from './bridge-errors.js';

export const BRIDGE_LIMITS = Object.freeze({
  requestId: 128,
  studioId: 64,
  hostId: 64,
  name: 64,
  version: 32,
  capabilities: 16,
  capability: 32,
  studioList: 32,
  kind: 48,
  assetId: 64,
  payloadChars: 256 * 1024,
});

const fail = (code, reason) => ({ ok: false, code, reason });
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const bounded = (value, max) => text(value).slice(0, max);
const isTimestamp = (value) => Number.isFinite(value) && value >= 0;

function stringList(value, max, itemMax) {
  if (!Array.isArray(value)) return null;
  return value
    .map((item) => bounded(item, itemMax))
    .filter(Boolean)
    .slice(0, max);
}

function readProtocol(data, label) {
  if (data.protocol === undefined || data.protocol === null) {
    return fail(CODE.PROTOCOL, `The ${label} has no bridge protocol version.`);
  }
  const protocol = Number(data.protocol);
  if (!Number.isInteger(protocol)) {
    return fail(CODE.PROTOCOL, `The ${label} has no bridge protocol version.`);
  }
  if (protocol !== BRIDGE_PROTOCOL_VERSION) {
    return fail(
      CODE.PROTOCOL,
      `${label === 'acknowledgement' ? 'Host' : 'Bridge'} bridge protocol ${protocol} is not supported; this studio speaks ${BRIDGE_PROTOCOL_VERSION}.`,
    );
  }
  return { ok: true, protocol };
}

function readHello(data) {
  const protocol = readProtocol(data, 'hello');
  if (!protocol.ok) return protocol;
  const requestId = bounded(data.requestId, BRIDGE_LIMITS.requestId);
  if (!requestId) return fail(CODE.HELLO, 'The hello has no request id.');
  if (!isTimestamp(data.at)) return fail(CODE.HELLO, 'The hello has no timestamp.');
  const studio = data.studio;
  if (!studio || typeof studio !== 'object') return fail(CODE.HELLO, 'The hello has no studio manifest.');
  const id = bounded(studio.id, BRIDGE_LIMITS.studioId);
  const bridgeEvent = bounded(studio.bridgeEvent, BRIDGE_LIMITS.studioId);
  const formats = stringList(studio.formats, BRIDGE_LIMITS.studioList, BRIDGE_LIMITS.name);
  const services = stringList(studio.services, BRIDGE_LIMITS.studioList, BRIDGE_LIMITS.name);
  const bridgeVersion = studio.bridgeVersion === undefined ? BRIDGE_EVENT_VERSION : Number(studio.bridgeVersion);
  if (!id || !bridgeEvent || !formats || !services || !Number.isInteger(bridgeVersion) || bridgeVersion < 1) {
    return fail(CODE.HELLO, 'The hello studio manifest is incomplete.');
  }
  return {
    ok: true,
    type: BRIDGE_HELLO,
    protocol: protocol.protocol,
    requestId,
    at: data.at,
    studio: {
      id,
      version: bounded(studio.version, BRIDGE_LIMITS.version),
      formats,
      services,
      bridgeEvent,
      bridgeVersion,
    },
  };
}

function readAck(data) {
  const protocol = readProtocol(data, 'acknowledgement');
  if (!protocol.ok) return protocol;
  let requestId = null;
  if (data.requestId !== undefined && data.requestId !== null) {
    requestId = bounded(data.requestId, BRIDGE_LIMITS.requestId);
    if (!requestId) return fail(CODE.ACK, 'The acknowledgement has a malformed request id.');
  }
  const host = data.host;
  if (!host || typeof host !== 'object') return fail(CODE.ACK, 'The acknowledgement has no host identity.');
  const id = bounded(host.id, BRIDGE_LIMITS.hostId);
  if (!id) return fail(CODE.ACK, 'The host identity needs an id.');
  const capabilities = stringList(host.capabilities, BRIDGE_LIMITS.capabilities, BRIDGE_LIMITS.capability) || [];
  return {
    ok: true,
    type: BRIDGE_ACK,
    protocol: protocol.protocol,
    requestId,
    host: {
      id,
      name: bounded(host.name, BRIDGE_LIMITS.name) || id,
      version: bounded(host.version, BRIDGE_LIMITS.version),
      capabilities: [...new Set(capabilities)],
    },
  };
}

/** Optional per-export conflict metadata; invalid stamps are dropped, not fatal. */
function readExportMeta(meta) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
  const assetId = bounded(meta.assetId, BRIDGE_LIMITS.assetId);
  const revision = Number(meta.revision);
  if (!assetId || !Number.isFinite(revision) || revision < 0) return null;
  const base = meta.baseRevision == null ? null : Number(meta.baseRevision);
  return {
    assetId,
    revision,
    baseRevision: Number.isFinite(base) && base >= 0 ? base : null,
    at: isTimestamp(meta.at) ? meta.at : null,
  };
}

/** Studio → host: one versioned export event. */
export function bridgeExport(payload, { at = Date.now(), id = null, meta = null } = {}) {
  return {
    type: BRIDGE_EVENT,
    version: BRIDGE_EVENT_VERSION,
    direction: 'export',
    ...(id ? { id: bounded(id, BRIDGE_LIMITS.requestId) } : {}),
    ...(meta ? { meta: readExportMeta(meta) } : {}),
    payload,
    at,
  };
}

/** Host → studio: the export id it received, and the revision it now holds. */
export function readDeliveryAck(data) {
  if (!data || typeof data !== 'object' || data.type !== BRIDGE_DELIVERY_ACK) {
    return fail(CODE.TYPE, 'The message is not a bridge delivery acknowledgement.');
  }
  const protocol = readProtocol(data, 'acknowledgement');
  if (!protocol.ok) return protocol;
  const deliveryId = bounded(data.deliveryId, BRIDGE_LIMITS.requestId);
  if (!deliveryId) return fail(CODE.ACK, 'The delivery acknowledgement has no export id.');
  const revision = Number(data.revision);
  return {
    ok: true,
    type: BRIDGE_DELIVERY_ACK,
    protocol: protocol.protocol,
    deliveryId,
    revision: Number.isFinite(revision) && revision >= 0 ? revision : null,
  };
}

function readExport(data) {
  if (data.direction !== 'export') return fail(CODE.EXPORT, 'The bridge event is not an export.');
  // Events written before W4-27 carried no version and are version 1.
  const version = data.version === undefined ? BRIDGE_EVENT_VERSION : Number(data.version);
  if (!Number.isInteger(version) || version < 1) {
    return fail(CODE.EXPORT_VERSION, 'The bridge event has no usable version.');
  }
  if (version > BRIDGE_EVENT_VERSION) {
    return fail(CODE.EXPORT_VERSION, `Bridge event version ${version} is not supported; this studio speaks ${BRIDGE_EVENT_VERSION}.`);
  }
  const payload = data.payload;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return fail(CODE.EXPORT_PAYLOAD, 'The bridge export has no payload object.');
  }
  let size = 0;
  try {
    size = JSON.stringify(payload).length;
  } catch {
    return fail(CODE.EXPORT_PAYLOAD, 'The bridge export payload is not serialisable.');
  }
  if (size > BRIDGE_LIMITS.payloadChars) {
    return fail(CODE.EXPORT_PAYLOAD, `The bridge export payload is ${size} characters; the limit is ${BRIDGE_LIMITS.payloadChars}.`);
  }
  if (!isTimestamp(data.at)) return fail(CODE.EXPORT, 'The bridge export has no timestamp.');
  return {
    ok: true,
    type: BRIDGE_EVENT,
    version,
    direction: 'export',
    id: bounded(data.id, BRIDGE_LIMITS.requestId) || null,
    kind: bounded(payload.kind, BRIDGE_LIMITS.kind),
    meta: readExportMeta(data.meta),
    payload,
    at: data.at,
  };
}

/** Validate any bridge message; returns a normalised copy or a coded reason. */
export function readBridgeMessage(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return fail(CODE.MALFORMED, 'The bridge message is not an object.');
  }
  switch (data.type) {
    case BRIDGE_HELLO:
      return readHello(data);
    case BRIDGE_ACK:
      return readAck(data);
    case BRIDGE_EVENT:
      return readExport(data);
    case BRIDGE_DELIVERY_ACK:
      return readDeliveryAck(data);
    default:
      return fail(CODE.TYPE, `${bounded(data.type, 48) || 'Unknown'} is not a bridge message type.`);
  }
}
