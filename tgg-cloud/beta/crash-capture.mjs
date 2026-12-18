// Import only on a trusted game origin that proxies the TGG Beta API same-origin.
// Construct once; call setEnabled only after a deliberate tester action.
export function createCrashCapture({ target = globalThis, request = globalThis.fetch?.bind(globalThis), release = null } = {}) {
  if (!request) throw new TypeError('Browser fetch is required.');
  let enabled = false;
  let sent = 0;
  let pending = false;
  let generation = 0;
  let consentQueue = Promise.resolve();
  const eventKinds = { error: 'runtime-error', unhandledrejection: 'unhandled-rejection', webglcontextlost: 'webgl-context-lost' };
  async function post(path, payload) {
    const response = await request('/api/beta/' + path, {
      method: 'POST', credentials: 'same-origin', redirect: 'error',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error('beta_crash_request_failed');
    return response;
  }
  function capture(event) {
    if (!enabled || sent >= 10 || pending || !Object.hasOwn(eventKinds, event.type)) return;
    if (event.type === 'error' && typeof ErrorEvent === 'function' && !(event instanceof ErrorEvent)) return;
    // Explicitly never inspect event.message, event.reason, filenames, targets, or stacks.
    pending = true;
    sent += 1;
    void post('crash', { kind: eventKinds[event.type], release }).catch(() => {}).finally(() => { pending = false; });
  }
  function apply(value) {
    enabled = value === true;
    for (const type of Object.keys(eventKinds)) {
      if (enabled) target.addEventListener(type, capture, true);
      else target.removeEventListener(type, capture, true);
    }
  }
  return {
    // Session consent is normally read first using the authenticated catalog endpoint.
    restore(value) { generation += 1; apply(value); },
    setEnabled(value) {
      const choice = value === true;
      const requested = ++generation;
      if (!choice) apply(false);
      const operation = consentQueue.then(async () => {
        const reply = await post('crash/consent', { enabled: choice });
        const confirmed = await reply.json();
        if (confirmed?.enabled !== choice) throw new Error('beta_crash_consent_unconfirmed');
        if (requested === generation) apply(choice);
      });
      consentQueue = operation.catch(() => {});
      return operation;
    },
    dispose() { generation += 1; apply(false); },
  };
}

// Safe entry point for a privately hosted game. This will not enable capture for
// anonymous Public Preview, an unreadable build, or a failed catalog request.
export async function connectAuthenticatedCrashCapture({ release, ...options } = {}) {
  if (typeof release !== 'string' || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(release)) return null;
  const request = options.request ?? globalThis.fetch?.bind(globalThis);
  if (!request) return null;
  try {
    const reply = await request('/api/beta/catalog', { credentials: 'same-origin', redirect: 'error' });
    if (!reply.ok) return null;
    const { tester, releases } = await reply.json();
    if (!tester || !Array.isArray(releases) || !releases.some((item) => item?.id === release)) return null;
    const capture = createCrashCapture({ ...options, request, release });
    capture.restore(tester.crashConsent === true);
    return capture;
  } catch { return null; }
}
