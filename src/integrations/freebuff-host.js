/**
 * FreeBuff host detection (W4-45). Detection is deliberately passive: it reads
 * the bridge acknowledgement and a small set of host globals, never another
 * window's contents or storage.
 */
export const FREEBUFF_HOST_GLOBALS = Object.freeze(['FreeBuff', 'freebuff', '__FREEBUFF__']);

export function detectFreeBuffHost({ globals = [], host = null } = {}) {
  const names = (Array.isArray(globals) ? globals : []).filter(
    (name) => FREEBUFF_HOST_GLOBALS.includes(name) || /freebuff/i.test(String(name || '')),
  );
  const hostText = host ? `${host.id || ''} ${host.name || ''}` : '';
  const fromBridge = /freebuff/i.test(hostText);
  const detected = fromBridge || names.length > 0;
  return {
    detected,
    source: fromBridge ? 'bridge' : names.length ? 'global' : null,
    globals: names,
    id: host?.id || (detected ? 'freebuff' : null),
    name: host?.name || (detected ? 'FreeBuff' : null),
    version: host?.version || '',
    capabilities: Array.isArray(host?.capabilities) ? host.capabilities.length : 0,
  };
}

export function freeBuffHostLabel(result) {
  if (!result?.detected) return 'FreeBuff host: not detected';
  const name = result.name || result.id || 'FreeBuff';
  const version = result.version ? ` v${result.version}` : '';
  return `FreeBuff host: ${name}${version} (${result.source})`;
}
