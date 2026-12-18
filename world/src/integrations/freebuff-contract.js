/**
 * FreeBuff host contracts (W4-46/W4-47/W4-48). The studio only exchanges
 * bounded messages; it never reads the host's storage or project directly.
 */
export const FREEBUFF_PROTOCOL_VERSION = 1;
export const FREEBUFF_MESSAGES = Object.freeze({
  capabilities: 'tgg:freebuff-capabilities',
  capabilitiesAck: 'tgg:freebuff-capabilities-ack',
  assetPicker: 'tgg:freebuff-asset-picker',
  assetPickerResult: 'tgg:freebuff-asset-picker-result',
  saveOpen: 'tgg:freebuff-save-open',
  saveOpenResult: 'tgg:freebuff-save-open-result',
});

const CAPABILITIES = new Set(['asset-picker', 'save', 'open', 'project', 'assets', 'render', 'audio']);
const KINDS = new Set(['project', 'character', 'clip', 'film', 'material', 'shader', 'effect', 'light-rig', 'image', 'video', 'model', 'audio']);

function text(value, max = 120) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function requestId(value) {
  return text(value, 128);
}

export function freebuffCapabilityRequest({ requestId: id, capabilities = [] } = {}) {
  return {
    type: FREEBUFF_MESSAGES.capabilities,
    version: FREEBUFF_PROTOCOL_VERSION,
    requestId: requestId(id),
    capabilities: [...new Set((Array.isArray(capabilities) ? capabilities : []).filter((entry) => CAPABILITIES.has(entry)))],
  };
}

export function readFreebuffCapabilities(message, { requestId: expected } = {}) {
  if (!message || message.type !== FREEBUFF_MESSAGES.capabilitiesAck) return { ok: false, message: 'Not a FreeBuff capability acknowledgement.' };
  if (Number(message.version ?? 0) !== FREEBUFF_PROTOCOL_VERSION) return { ok: false, message: 'The FreeBuff protocol version is not supported.' };
  if (!requestId(message.requestId) || (expected && message.requestId !== expected)) return { ok: false, message: 'The capability acknowledgement answers a different request.' };
  const host = message.host || {};
  if (!text(host.id, 64) || !text(host.name, 64)) return { ok: false, message: 'The capability acknowledgement has no host identity.' };
  const capabilities = [...new Set((Array.isArray(host.capabilities) ? host.capabilities : []).filter((entry) => CAPABILITIES.has(entry)))];
  return {
    ok: true,
    requestId: message.requestId,
    host: { id: text(host.id, 64), name: text(host.name, 64), version: text(host.version, 32), capabilities },
    supported: Object.fromEntries([...CAPABILITIES].map((entry) => [entry, capabilities.includes(entry)])),
  };
}

export function freebuffAssetPickerRequest({ requestId: id, kind = '', query = '', multiple = false } = {}) {
  return {
    type: FREEBUFF_MESSAGES.assetPicker,
    version: FREEBUFF_PROTOCOL_VERSION,
    requestId: requestId(id),
    filters: { kind: KINDS.has(kind) ? kind : '', query: text(query, 120) },
    multiple: Boolean(multiple),
  };
}

export function readFreebuffAssetPicker(message, { requestId: expected } = {}) {
  if (!message || message.type !== FREEBUFF_MESSAGES.assetPickerResult) return { ok: false, message: 'Not a FreeBuff asset-picker result.' };
  if (expected && message.requestId !== expected) return { ok: false, message: 'The asset result answers a different request.' };
  const assets = (Array.isArray(message.assets) ? message.assets : [])
    .slice(0, 32)
    .map((asset) => ({
      id: text(asset?.id, 64),
      kind: KINDS.has(asset?.kind) ? asset.kind : '',
      name: text(asset?.name, 120),
      url: text(asset?.url, 1024),
    }))
    .filter((asset) => asset.id && asset.name);
  if (!assets.length) return { ok: false, message: 'The host returned no usable assets.' };
  return { ok: true, assets, multiple: Boolean(message.multiple) };
}

export function freebuffSaveOpenRequest({ action, requestId: id, project = {} } = {}) {
  if (!['save', 'open'].includes(action)) return { ok: false, message: 'Save/open action must be “save” or “open”.' };
  const document = {
    type: FREEBUFF_MESSAGES.saveOpen,
    version: FREEBUFF_PROTOCOL_VERSION,
    action,
    requestId: requestId(id),
  };
  if (action === 'save') {
    if (!text(project.name, 120)) return { ok: false, message: 'A save request needs a project name.' };
    document.project = {
      name: text(project.name, 120),
      format: text(project.format, 64),
      version: Number(project.version) || null,
      bytes: Number(project.bytes) || 0,
    };
  }
  return { ok: true, request: document };
}

export function readFreebuffSaveOpen(message, { requestId: expected } = {}) {
  if (!message || message.type !== FREEBUFF_MESSAGES.saveOpenResult) return { ok: false, message: 'Not a FreeBuff save/open result.' };
  if (expected && message.requestId !== expected) return { ok: false, message: 'The save/open result answers a different request.' };
  if (message.ok !== true) return { ok: false, message: text(message.error, 240) || 'The host refused the request.' };
  return {
    ok: true,
    id: text(message.id, 64),
    url: text(message.url, 1024),
    revision: Number(message.revision) || null,
  };
}
