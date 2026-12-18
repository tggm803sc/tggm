/**
 * TGG Cloud provider adapters.
 *
 * The customer platform talks to infrastructure through this interface and
 * nothing else, so a compute or storage provider can be added or replaced
 * without rewriting the portal, the store or the calculators.
 *
 * The interface is deliberately pessimistic. An adapter reports what it can
 * *observe*. The one adapter in this build has no machine, so it reports
 * `connected: false` and refuses to make a service live; the placeholder
 * adapters for real providers are unconfigured and say why. No adapter here can
 * turn "we wrote an interface" into "a server is running".
 */
import { requiredString } from '../engineering/contracts.js';
import { CLOUD_LOCAL_PROVIDER_ID, CloudContractError } from './contracts.js';

export const PROVIDER_CAPABILITY_STATES = Object.freeze(['none', 'simulated', 'available']);

const CAPABILITY_KINDS = Object.freeze(['compute', 'storage', 'backup', 'network', 'images', 'remoteDesktop']);

function normalizeCapabilities(input) {
  const capabilities = {};
  for (const kind of CAPABILITY_KINDS) {
    const value = input?.[kind] ?? 'none';
    if (!PROVIDER_CAPABILITY_STATES.includes(value)) {
      throw new CloudContractError(
        'invalid_capability',
        `capability ${kind} must be one of ${PROVIDER_CAPABILITY_STATES.join(', ')}.`,
      );
    }
    capabilities[kind] = value;
  }
  return capabilities;
}

/**
 * A provider adapter: identity, declared capabilities, and probes that state
 * what was observed. `provision` may return a simulated result; it may not
 * return a live one unless the adapter really has a machine.
 */
export function createProviderAdapter({
  id,
  label,
  kind = 'external',
  capabilities = {},
  documentationUrl = null,
  connected = false,
  reason = null,
  provision,
  probeService,
  probeNode,
} = {}) {
  const adapter = {
    id: requiredString(id, 'provider.id'),
    label: requiredString(label, 'provider.label'),
    kind,
    capabilities: normalizeCapabilities(capabilities),
    documentationUrl: documentationUrl ? String(documentationUrl) : null,
    connected: Boolean(connected),
    reason: reason ? String(reason) : null,
    provision: typeof provision === 'function' ? provision : null,
    probeService: typeof probeService === 'function' ? probeService : null,
    probeNode: typeof probeNode === 'function' ? probeNode : null,
  };
  if (adapter.connected && adapter.kind !== 'local' && !adapter.provision) {
    throw new CloudContractError(
      'invalid_provider',
      `Provider ${adapter.id} claims to be connected without a provision function.`,
    );
  }
  return adapter;
}

/**
 * The only provisioner in this build. It records a simulated service and says
 * so every time it is asked; it never reports a node, an address or a state
 * above `simulated`.
 */
export const LOCAL_DEMO_PROVIDER = createProviderAdapter({
  id: CLOUD_LOCAL_PROVIDER_ID,
  label: 'Local demonstration node',
  kind: 'local',
  capabilities: {
    compute: 'simulated',
    storage: 'simulated',
    backup: 'simulated',
    network: 'none',
    images: 'none',
    remoteDesktop: 'none',
  },
  connected: true,
  reason: 'Simulation only: no hypervisor, machine or network is attached.',
  provision({ plan }) {
    return {
      simulated: true,
      provisioned: false,
      state: 'simulated',
      nodeId: null,
      address: null,
      reason: `Recorded a simulated ${plan.slices}-slice plan. No machine was created and no address was assigned.`,
    };
  },
  probeService() {
    return {
      observed: false,
      providerId: CLOUD_LOCAL_PROVIDER_ID,
      state: null,
      reason: 'The local demonstration provider has no machine to observe.',
    };
  },
  probeNode() {
    return { observed: false, providerId: CLOUD_LOCAL_PROVIDER_ID, nodes: [], reason: 'No node agent or compute node exists.' };
  },
});

/**
 * A real provider that is designed for but not connected. It exists so the
 * adapter boundary is concrete and testable, not so the portal can imply a
 * partnership that does not exist.
 */
export function createUnconnectedProvider({
  id,
  label,
  capabilities = {},
  reason = 'No API credentials, contract or node are configured for this provider.',
} = {}) {
  return createProviderAdapter({
    id,
    label,
    kind: 'external',
    capabilities,
    connected: false,
    reason,
    provision() {
      return {
        simulated: false,
        provisioned: false,
        state: null,
        nodeId: null,
        reason: `${label} is not connected: ${reason}`,
      };
    },
    probeService() {
      return { observed: false, providerId: id, state: null, reason: `${label} is not connected.` };
    },
    probeNode() {
      return { observed: false, providerId: id, nodes: [], reason: `${label} is not connected.` };
    },
  });
}

export class ProviderRegistry {
  constructor(adapters = []) {
    this.adapters = new Map();
    adapters.forEach((adapter) => this.register(adapter));
  }

  register(adapter) {
    const normalized = adapter?.capabilities && adapter?.label ? adapter : createProviderAdapter(adapter);
    if (this.adapters.has(normalized.id)) {
      throw new CloudContractError('provider_exists', `Provider ${normalized.id} is already registered.`);
    }
    this.adapters.set(normalized.id, normalized);
    return normalized;
  }

  has(id) {
    return this.adapters.has(id);
  }

  get(id) {
    return this.adapters.get(id) || null;
  }

  /** Public shape for the portal: capabilities and whether it is actually connected. */
  list() {
    return [...this.adapters.values()].map((adapter) => ({
      id: adapter.id,
      label: adapter.label,
      kind: adapter.kind,
      connected: adapter.connected,
      reason: adapter.reason,
      documentationUrl: adapter.documentationUrl,
      capabilities: { ...adapter.capabilities },
      canProvision: Boolean(adapter.provision),
    }));
  }

  /** True only when an adapter reports it can act on real infrastructure. */
  connectedIds() {
    return [...this.adapters.values()]
      .filter((adapter) => adapter.connected && adapter.kind !== 'local')
      .map((adapter) => adapter.id);
  }

  provision(providerId, request) {
    const adapter = this.adapters.get(providerId);
    if (!adapter) throw new CloudContractError('provider_unknown', `Unknown provider: ${providerId}.`);
    if (!adapter.provision) {
      return { simulated: false, provisioned: false, state: null, reason: `${adapter.label} cannot provision.` };
    }
    const result = adapter.provision(request) || {};
    // The adapter proposes; the platform refuses to invent a live state.
    if ((result.state === 'running' || result.state === 'verified') && !adapter.connected) {
      throw new CloudContractError(
        'capability_not_observed',
        `${adapter.label} reported a live state while disconnected.`,
      );
    }
    if (result.provisioned === true && adapter.kind === 'local') {
      throw new CloudContractError(
        'capability_not_observed',
        'A local demonstration adapter cannot report a provisioned machine.',
      );
    }
    return result;
  }

  probeService(providerId, service) {
    const adapter = this.adapters.get(providerId);
    if (!adapter?.probeService) {
      return { observed: false, providerId, state: null, reason: 'This provider has no service probe.' };
    }
    return adapter.probeService(service) || { observed: false, providerId, state: null, reason: 'No probe result.' };
  }
}

/** The registry this build ships with: one simulation, no connected infrastructure. */
export function createDefaultProviderRegistry() {
  return new ProviderRegistry([
    LOCAL_DEMO_PROVIDER,
    createUnconnectedProvider({
      id: 'kvm-cluster',
      label: 'Own KVM cluster (planned)',
      capabilities: { compute: 'none', storage: 'none', network: 'none', images: 'none' },
      reason: 'No hypervisor host, image pipeline or network fabric has been purchased or configured.',
    }),
    createUnconnectedProvider({
      id: 'object-storage',
      label: 'Object storage endpoint (planned)',
      capabilities: { storage: 'none', backup: 'none' },
      reason: 'No bucket, credentials or redundancy policy is configured.',
    }),
  ]);
}
