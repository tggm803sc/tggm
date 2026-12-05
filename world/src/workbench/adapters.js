/**
 * TGG Workbench tool adapter catalog and health probes.
 *
 * Declarations, not connections. Each entry states what an adapter would do,
 * which permissions it needs and whether its operations require human approval.
 *
 * The probes are the only health checks this build actually runs. Each one looks
 * for the host bridge that would supply the capability and reports exactly what
 * it found — it never opens a socket, reads a credential or starts a process.
 * In a build with no bridges, every probe reports `unavailable` for a stated
 * reason. A passing probe records that an adapter answered; it does not make
 * execution available, because that gate is separate and still closed.
 *
 * Nothing here imports the store, the contracts or a runtime, so there is no
 * cycle between the catalog and the records that reference it.
 */

export const ADAPTER_CONNECTION_STATES = Object.freeze([
  'not-connected',
  'configured',
  'tested',
  'unavailable',
]);

export const ADAPTER_CONNECTION_LABELS = Object.freeze({
  'not-connected': 'Not connected',
  configured: 'Configured',
  tested: 'Tested',
  unavailable: 'Unavailable',
});

export const ADAPTER_STATUSES = Object.freeze(['enabled', 'disabled', 'retired']);

export const ADAPTER_STATUS_LABELS = Object.freeze({
  enabled: 'Enabled',
  disabled: 'Disabled',
  retired: 'Retired',
});

/** Enable and disable are reversible; retiring is not. */
export const ADAPTER_TRANSITIONS = Object.freeze({
  enabled: Object.freeze(['disabled', 'retired']),
  disabled: Object.freeze(['enabled', 'retired']),
  retired: Object.freeze([]),
});

export const ADAPTER_APPROVAL_POLICIES = Object.freeze(['none', 'required']);

export const ADAPTER_APPROVAL_LABELS = Object.freeze({
  none: 'No approval needed',
  required: 'Human approval required',
});

/**
 * `bridge` is the global this build would need before the adapter could do
 * anything. `requiresAuthorization` adds a second, separate check: a bridge that
 * exists but has no authorized session still reports unavailable.
 */
export const ADAPTER_CATALOG = Object.freeze([
  Object.freeze({
    id: 'projectforge',
    provider: 'tgg',
    label: 'TGG ProjectForge',
    adapterVersion: 'console-1',
    description:
      'Reads project references, receipts and structural validation from the existing ProjectForge Console.',
    bridge: 'TGG_PROJECTFORGE_CONSOLE',
    requiresAuthorization: false,
    capabilities: Object.freeze(['project-reference', 'receipt-read', 'structural-validation']),
    operations: Object.freeze(['project.read', 'receipt.verify']),
    requiredPermissions: Object.freeze(['workbench.read']),
    approvalPolicy: 'none',
  }),
  Object.freeze({
    id: 'devspaces',
    provider: 'tgg',
    label: 'TGG DevSpaces',
    adapterVersion: 'control-plane-0',
    description:
      'Would provision and run an isolated workspace: filesystem, process, snapshot. No control plane is deployed.',
    bridge: 'TGG_DEVSPACES',
    requiresAuthorization: true,
    capabilities: Object.freeze(['isolated-workspace', 'process', 'files']),
    operations: Object.freeze(['workspace.create', 'workspace.exec', 'workspace.snapshot']),
    requiredPermissions: Object.freeze(['workbench.manage']),
    approvalPolicy: 'required',
  }),
  Object.freeze({
    id: 'github',
    provider: 'github',
    label: 'GitHub',
    adapterVersion: 'rest-2022-11-28',
    description:
      'Reads repositories, branches and diffs. Pushes, merges and deployments stay approval-controlled and are not implemented.',
    bridge: 'TGG_GITHUB',
    requiresAuthorization: true,
    capabilities: Object.freeze(['repository-read', 'branch-read', 'diff-read', 'pull-request-propose']),
    operations: Object.freeze(['repository.read', 'branch.read', 'diff.read', 'pull-request.propose']),
    requiredPermissions: Object.freeze(['workbench.read']),
    approvalPolicy: 'required',
  }),
  Object.freeze({
    id: 'local-execution',
    provider: 'local',
    label: 'Local development execution',
    adapterVersion: 'host-0',
    description:
      'Would run a command inside an operator-controlled local sandbox. Needs a host runner this build does not ship.',
    bridge: 'TGG_LOCAL_RUNNER',
    requiresAuthorization: false,
    capabilities: Object.freeze(['process', 'files', 'test-run']),
    operations: Object.freeze(['command.run', 'test.run']),
    requiredPermissions: Object.freeze(['workbench.manage']),
    approvalPolicy: 'required',
  }),
  Object.freeze({
    id: 'build-test',
    provider: 'local',
    label: 'Build and test services',
    adapterVersion: 'host-0',
    description:
      'Would run a project build, collect structured results and checksum the artifacts. Needs the same host runner.',
    bridge: 'TGG_BUILD_SERVICE',
    requiresAuthorization: false,
    capabilities: Object.freeze(['build', 'test-report', 'artifact-checksum']),
    operations: Object.freeze(['build.run', 'report.export']),
    requiredPermissions: Object.freeze(['workbench.manage']),
    approvalPolicy: 'required',
  }),
]);

export const ADAPTER_CATALOG_IDS = Object.freeze(ADAPTER_CATALOG.map((entry) => entry.id));

export function findAdapterCatalogEntry(catalogId) {
  return ADAPTER_CATALOG.find((entry) => entry.id === catalogId) || null;
}

export function isAdapterConnectionState(value) {
  return ADAPTER_CONNECTION_STATES.includes(value);
}

export function isAdapterStatus(value) {
  return ADAPTER_STATUSES.includes(value);
}

export function allowedAdapterStatuses(from) {
  const allowed = ADAPTER_TRANSITIONS[from];
  return allowed ? [...allowed] : [];
}

function probe(ok, code, message) {
  return { ok, code, message };
}

function bridgeFor(name) {
  try {
    const value = globalThis[name];
    return value && (typeof value === 'object' || typeof value === 'function') ? value : null;
  } catch {
    // A locked-down host may throw on an unexpected global; that is a failed probe.
    return null;
  }
}

/**
 * The real health check. `bridge` overrides the lookup so a test can supply a
 * host without touching a global; omitted, it looks the declared name up.
 */
export function probeAdapter(catalogId, { bridge } = {}) {
  const entry = findAdapterCatalogEntry(catalogId);
  if (!entry) {
    return probe(false, 'unknown_adapter', `No adapter is declared for ${catalogId || 'an empty id'}.`);
  }
  const host = bridge === undefined ? bridgeFor(entry.bridge) : bridge;
  if (!host) {
    return probe(
      false,
      'host_bridge_missing',
      `${entry.label} is unavailable: this build has no ${entry.bridge} host bridge, so it cannot supply ${entry.capabilities.join(', ')}.`,
    );
  }
  if (entry.requiresAuthorization && host.authorized !== true) {
    return probe(
      false,
      'authorization_required',
      `${entry.label} answered but holds no authorized session; nothing is sent without one.`,
    );
  }
  let report = null;
  try {
    report = typeof host.health === 'function' ? host.health() : host.health;
  } catch (error) {
    return probe(false, 'probe_failed', `${entry.label} health check threw: ${error.message}`);
  }
  if (report && report.ok === false) {
    return probe(
      false,
      report.code || 'adapter_reported_unhealthy',
      report.message || `${entry.label} reported that it is not healthy.`,
    );
  }
  return probe(true, 'adapter_ok', `${entry.label} answered its health check.`);
}
