/**
 * Optional AI operator adapters.
 *
 * Browser Use and Stagehand are *optional*. They are never installed by this
 * engine and never required to run a task; when a project has already installed
 * one locally, it is loaded through a lazy dynamic import. If it is absent the
 * adapter reports `available: false` with the reason instead of failing the run.
 */
const ADAPTERS = [
  { id: 'browser-use', packageName: 'browser-use', description: 'Local AI browser operator (Python package bridge / JS build)' },
  { id: 'stagehand', packageName: '@browserbasehq/stagehand', description: 'Optional AI action layer over Playwright' },
];

export async function probeAdapters() {
  const probed = [];
  for (const adapter of ADAPTERS) {
    try {
      const resolved = import.meta.resolve(adapter.packageName);
      probed.push({ ...adapter, available: true, resolved });
    } catch (error) {
      probed.push({ ...adapter, available: false, reason: `not installed locally (${String(error?.code || error?.message || error).split('\n')[0]})` });
    }
  }
  return probed;
}

export async function loadAdapter(id) {
  const adapter = ADAPTERS.find((entry) => entry.id === id);
  if (!adapter) throw new Error(`Unknown adapter "${id}". Known: ${ADAPTERS.map((entry) => entry.id).join(', ')}`);
  try {
    return await import(adapter.packageName);
  } catch (error) {
    throw new Error(`${adapter.id} is optional and not installed; the Playwright engine does not need it. (${String(error?.message || error).split('\n')[0]})`);
  }
}

export const adapterContract = {
  /** A conforming adapter plans actions but delegates every browser call to the engine session. */
  required: ['plan'],
  optional: ['act', 'observe'],
};
