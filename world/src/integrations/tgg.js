/**
 * TGG systems bridge.
 *
 * This studio never overwrites another TGG project. It reuses compatible
 * assets through an explicit bridge: a manifest at /tgg-assets/manifest.json,
 * TGG game exports (GLB), or window.postMessage with the host game/DAW.
 */
import { importGLBFromUrl } from '../assets/io.js';
import { emit } from '../core/state.js';
import { storage } from '../core/storage.js';
import { flushSyncQueue, syncQueue } from '../assets/sync-queue.js';
import { exportStamp, resolveConflict } from '../assets/conflict.js';
import { BRIDGE_EVENT } from '../core/contracts.js';
import { acceptBridgeMessage, createBridgeHandshake } from './bridge-handshake.js';
import { bridgeExport, readBridgeMessage, readDeliveryAck } from './bridge-schema.js';
import { BRIDGE_ERROR_CODES, reportBridgeError } from './bridge-errors.js';

export { BRIDGE_EVENT };
export { readBridgeMessage };
export {
  freebuffAssetPickerRequest,
  freebuffCapabilityRequest,
  freebuffSaveOpenRequest,
  readFreebuffAssetPicker,
  readFreebuffCapabilities,
  readFreebuffSaveOpen,
} from './freebuff-contract.js';

const handshake = createBridgeHandshake({
  onChange: (status) => {
    emit('tgg:bridge-handshake', status);
    if (status.state === 'ready') {
      flushSyncQueue(syncQueue, { post: (item) => postToTargets(item.payload) }).then((result) => {
        if (result.sent) emit('tgg:sync-flushed', result);
      });
    }
    if (status.state === 'timeout' || status.state === 'unavailable') {
      reportBridgeError({
        code: status.state === 'timeout' ? BRIDGE_ERROR_CODES.HANDSHAKE_TIMEOUT : BRIDGE_ERROR_CODES.HANDSHAKE_UNAVAILABLE,
        message: status.error,
      });
    }
  },
});
let handshakeBound = false;

export function bridgeStatus() {
  const globals = [];
  if (typeof window === 'undefined') return { available: false, globals, handshake: handshake.status() };
  if (window.TGG) globals.push('TGG');
  if (window.__tgg) globals.push('__tgg');
  if (window.tggGame) globals.push('tggGame');
  if (window.FreeBuff) globals.push('FreeBuff');
  if (window.freebuff) globals.push('freebuff');
  if (window.__FREEBUFF__) globals.push('__FREEBUFF__');
  let bridge = null;
  try {
    bridge = storage.readJSON('tgg:assetBridge', null);
  } catch {
    bridge = null;
  }
  return {
    available: globals.length > 0 || !!bridge,
    globals,
    bridge,
    handshake: handshake.status(),
    manifestUrl: '/tgg-assets/manifest.json',
  };
}

/** Listen once for the host's acknowledgement; safe before or after a begin. */
export function initBridgeHandshake() {
  if (typeof window === 'undefined' || handshakeBound) return handshake.status();
  handshakeBound = true;
  window.addEventListener('message', (event) => {
    const delivery = readDeliveryAck(event.data);
    if (delivery.ok) {
      const ack = syncQueue.ack(delivery.deliveryId);
      if (!ack.removed) return;
      const stamp = ack.item?.meta;
      const conflict = stamp && delivery.revision != null
        ? resolveConflict({ local: stamp.revision, base: stamp.baseRevision, host: delivery.revision })
        : null;
      emit('tgg:sync-acked', { id: delivery.deliveryId, assetId: stamp?.assetId || null, conflict });
      return;
    }
    const result = acceptBridgeMessage(handshake, event);
    // Stray windows and late acks are expected; only a real host's bad ack is a
    // reportable failure.
    if (!result.accepted && result.code !== BRIDGE_ERROR_CODES.SOURCE && result.code !== BRIDGE_ERROR_CODES.IDLE) {
      reportBridgeError(result);
    }
  });
  return handshake.status();
}

/** Post the studio manifest to the hosting window/opener and await its ack. */
export function beginBridgeHandshake({ requestId } = {}) {
  const targets = typeof window === 'undefined'
    ? []
    : [window.parent, window.opener].filter((target) => target && target !== window);
  return handshake.begin({ targets, requestId });
}

export async function fetchTGGManifest() {
  try {
    const res = await fetch('/tgg-assets/manifest.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return data;
  } catch {
    return null;
  }
}

export async function importTGGAsset(entry) {
  if (!entry?.url) throw new Error('The TGG asset entry needs a url.');
  return importGLBFromUrl(entry.url, { name: entry.name || 'TGG Asset' });
}

export async function discoverTGGAssets() {
  const manifest = await fetchTGGManifest();
  if (manifest?.assets?.length) return manifest.assets;
  const status = bridgeStatus();
  if (status.bridge?.assets?.length) return status.bridge.assets;
  return [];
}

/**
 * Hand an asset back to a hosting TGG game, DAW or site. We dispatch a DOM
 * event and post to the opener/parent; nothing is written into their project.
 */
function bridgeTargets() {
  if (typeof window === 'undefined') return [];
  return [window.opener, window.parent].filter((target) => target && target !== window);
}

function postToTargets(detail) {
  const targets = bridgeTargets();
  targets.forEach((target) => {
    try {
      target.postMessage(detail, '*');
    } catch {
      // cross-origin hosts may refuse; the DOM event still fired
    }
  });
  return targets.length > 0;
}

/**
 * Hand an asset back to a hosting TGG game, DAW or site. We dispatch a DOM
 * event and post to the opener/parent; nothing is written into their project.
 * With no host listening, the export waits in the offline sync queue.
 */
export function sendAssetToTGG(payload, { revision = null } = {}) {
  if (typeof window === 'undefined') return { ok: false };
  const at = Date.now();
  const meta = exportStamp({ assetId: payload?.kind || 'asset', revision: revision ?? at, at });
  const detail = bridgeExport(payload, {
    at,
    id: `export-${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    meta,
  });
  const checked = readBridgeMessage(detail);
  if (!checked.ok) {
    reportBridgeError(checked);
    return { ok: false, code: checked.code, reason: checked.reason, targets: 0 };
  }
  window.dispatchEvent(new CustomEvent(BRIDGE_EVENT, { detail }));
  const targets = bridgeTargets().length;
  if (!postToTargets(detail)) {
    const queued = syncQueue.enqueue(detail, { kind: checked.kind || 'asset', id: detail.id, meta });
    emit('tgg:bridge-export', detail);
    return { ok: false, queued: true, id: queued.id, reason: 'No host bridge is listening; queued for delivery.' };
  }
  emit('tgg:bridge-export', detail);
  return { ok: true, targets };
}

/**
 * Reuse the TGG music stack: if the host exposes the DAW, offer the current
 * film title and cue markers as a hand-off payload (no audio is rewritten).
 */
export function buildDAWCueSheet(film) {
  if (!film?.shots) return null;
  let t = 0;
  return {
    title: film.title,
    fps: film.fps || 30,
    cues: film.shots.map((shot) => {
      const start = t;
      t += shot.duration || 3;
      return {
        name: shot.name,
        start: Number(start.toFixed(3)),
        end: Number(t.toFixed(3)),
        note: shot.prompt,
      };
    }),
    duration: Number(t.toFixed(3)),
  };
}
