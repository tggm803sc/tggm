/**
 * TGG Model Registry.
 *
 * The catalog is owned by TGG; model weights are not. Local inference is the
 * default. Kimi K3 is registered with its real provider/serving details and
 * Fireworks endpoints, but it stays planned and disconnected until TGG-managed
 * infrastructure or an administrator-enabled external route exists. No API key
 * is requested or stored by this module.
 */
import { storage as defaultStorage } from '../core/storage.js';

export const MODEL_REGISTRY_VERSION = 1;
export const MODEL_REGISTRY_STORAGE_KEY = 'tggcu:model-registry:v1';
export const DEFAULT_MODEL_ID = 'tgg-local-director';
export const KIMI_K3_ID = 'kimi-k3';

export const MODEL_TASKS = Object.freeze({
  planning: 'Project planning and architecture',
  code: 'Code analysis and debugging',
  'long-context': 'Long-context document analysis',
  vision: 'Multimodal image understanding',
  agents: 'Agent orchestration',
  creative: 'Creative production workflows',
  research: 'Technical research',
});

export const DEFAULT_TASK_ROUTING = Object.freeze(
  Object.fromEntries(Object.keys(MODEL_TASKS).map((task) => [task, DEFAULT_MODEL_ID])),
);

const KIMI_ENDPOINTS = Object.freeze([
  {
    id: 'standard',
    label: 'Standard model path',
    path: 'accounts/fireworks/models/kimi-k3',
    url: 'https://api.fireworks.ai/inference/v1/chat/completions',
    default: true,
  },
  {
    id: 'fast',
    label: 'Fast router',
    path: 'accounts/fireworks/routers/kimi-k3-fast',
    url: 'https://api.fireworks.ai/inference/v1/chat/completions',
    default: false,
  },
  {
    id: 'us',
    label: 'US-only router',
    path: 'accounts/fireworks/routers/kimi-k3-us',
    url: 'https://api.fireworks.ai/inference/v1/chat/completions',
    default: false,
  },
]);

export const MODEL_CATALOG = Object.freeze([
  {
    id: DEFAULT_MODEL_ID,
    displayName: 'TGG Local Director',
    provider: 'TGG',
    servingProvider: 'This device',
    kind: 'local',
    source: 'local',
    status: 'available',
    enabledDefault: true,
    credentialsRequired: false,
    bundled: true,
    weightsBundled: true,
    license: 'TGG application code',
    description: 'Deterministic on-device director for scene planning, studio operations and fallbacks. It is not a large language model and does not claim to be one.',
    hardware: {
      summary: 'Runs in the browser with the studio. No GPU model or model download is required.',
      minimumRamGb: null,
      recommendedVramGb: null,
      accelerator: 'None beyond the browser',
    },
    capabilities: {
      text: true,
      images: false,
      functionCalling: false,
      streaming: false,
      contextTokens: null,
      fineTuning: 'Not applicable',
      deployment: 'On-device',
    },
    cost: { mode: 'free-local', label: 'Free · on-device', verified: true },
  },
  {
    id: KIMI_K3_ID,
    displayName: 'Kimi K3',
    provider: 'Moonshot AI',
    servingProvider: 'Fireworks AI',
    kind: 'external',
    source: 'external',
    status: 'planned',
    enabledDefault: false,
    credentialsRequired: true,
    weightsOwnedByTGG: false,
    description: 'A large multimodal model hosted by Fireworks AI. TGG owns the catalog, routing and experience, not the model weights. It is not connected or downloaded in this build.',
    endpoints: KIMI_ENDPOINTS,
    hardware: {
      summary: 'Provider-hosted. A model of this class cannot run on an ordinary phone or PC; no weights are bundled or downloaded.',
      minimumRamGb: null,
      recommendedVramGb: null,
      accelerator: 'Fireworks AI infrastructure',
    },
    capabilities: {
      text: true,
      images: true,
      functionCalling: true,
      streaming: true,
      contextTokens: 1_048_576,
      contextNote: 'Approximately 1.04 million tokens, subject to the actual endpoint limit.',
      fineTuning: 'Provider-supported, subject to current eligibility and licensing.',
      deployment: 'Serverless or dedicated, subject to provider availability.',
    },
    pricing: {
      currency: 'USD',
      unit: 'per million tokens',
      input: 3,
      cachedInput: 0.3,
      output: 15,
      verified: false,
      note: 'Supplier figures are unverified configuration until checked against current provider pricing.',
    },
    cost: { mode: 'external-paid', label: 'External paid provider · disabled', verified: false },
    requirements: [
      'An administrator-enabled external provider route',
      'Provider credentials held server-side; never in this browser',
      'A server adapter that records real provider usage',
    ],
  },
  {
    id: 'qwen2.5-7b-instruct',
    displayName: 'Qwen2.5 7B Instruct',
    provider: 'Alibaba Qwen',
    servingProvider: 'Local runtime',
    kind: 'local',
    source: 'local',
    status: 'not-installed',
    enabledDefault: false,
    credentialsRequired: false,
    bundled: false,
    weightsBundled: false,
    downloadRequired: true,
    license: 'Apache-2.0',
    description: 'A practical open-weight alternative for local coding and text work. Catalog entry only; no weights are included or downloaded.',
    hardware: {
      summary: 'Approximately 8 GB VRAM at 4-bit quantization; runtime and quality vary.',
      minimumRamGb: 16,
      recommendedVramGb: 8,
      accelerator: 'Local GPU recommended',
    },
    capabilities: {
      text: true,
      images: false,
      functionCalling: true,
      streaming: true,
      contextTokens: 32_768,
      fineTuning: 'Open weights; check the model card before fine-tuning.',
      deployment: 'Local runtime',
    },
    cost: { mode: 'local-powered', label: 'Locally powered · infrastructure cost only', verified: true },
  },
  {
    id: 'llama-3.2-3b-instruct',
    displayName: 'Llama 3.2 3B Instruct',
    provider: 'Meta',
    servingProvider: 'Local runtime',
    kind: 'local',
    source: 'local',
    status: 'not-installed',
    enabledDefault: false,
    credentialsRequired: false,
    bundled: false,
    weightsBundled: false,
    downloadRequired: true,
    license: 'Llama 3.2 Community License',
    description: 'A smaller local option for constrained hardware. Catalog entry only; licensing and weights must be obtained separately.',
    hardware: {
      summary: 'Approximately 6 GB VRAM at 4-bit quantization; a CPU path is slower.',
      minimumRamGb: 8,
      recommendedVramGb: 6,
      accelerator: 'Local GPU recommended',
    },
    capabilities: {
      text: true,
      images: true,
      functionCalling: true,
      streaming: true,
      contextTokens: 131_072,
      fineTuning: 'Check the Llama license before fine-tuning.',
      deployment: 'Local runtime',
    },
    cost: { mode: 'local-powered', label: 'Locally powered · infrastructure cost only', verified: true },
  },
  {
    id: 'phi-3.5-mini-instruct',
    displayName: 'Phi-3.5 Mini Instruct',
    provider: 'Microsoft',
    servingProvider: 'Local runtime',
    kind: 'local',
    source: 'local',
    status: 'not-installed',
    enabledDefault: false,
    credentialsRequired: false,
    bundled: false,
    weightsBundled: false,
    downloadRequired: true,
    license: 'MIT',
    description: 'A compact local model for lighter reasoning tasks. Catalog entry only; no weights are included or downloaded.',
    hardware: {
      summary: 'Approximately 6 GB VRAM at 4-bit quantization; performance depends on the runtime.',
      minimumRamGb: 8,
      recommendedVramGb: 6,
      accelerator: 'Local GPU recommended',
    },
    capabilities: {
      text: true,
      images: false,
      functionCalling: true,
      streaming: true,
      contextTokens: 128_000,
      fineTuning: 'Permissive license; verify the model card.',
      deployment: 'Local runtime',
    },
    cost: { mode: 'local-powered', label: 'Locally powered · infrastructure cost only', verified: true },
  },
]);

export function modelById(id) {
  return MODEL_CATALOG.find((model) => model.id === id) || null;
}

export function defaultRegistry() {
  return {
    version: MODEL_REGISTRY_VERSION,
    defaultModel: DEFAULT_MODEL_ID,
    taskRouting: { ...DEFAULT_TASK_ROUTING },
    enabled: Object.fromEntries(MODEL_CATALOG.map((model) => [model.id, model.enabledDefault === true])),
    externalProvidersEnabled: false,
    localEndpoint: '',
    localModel: '',
  };
}

/** Read registry preferences without ever reading or writing a credential. */
export function loadRegistry(store = defaultStorage) {
  const saved = store?.readJSON?.(MODEL_REGISTRY_STORAGE_KEY, null);
  if (!saved || typeof saved !== 'object') return defaultRegistry();
  const registry = defaultRegistry();
  if (modelById(saved.defaultModel)) registry.defaultModel = saved.defaultModel;
  Object.keys(MODEL_TASKS).forEach((task) => {
    const id = saved.taskRouting?.[task];
    if (modelById(id)) registry.taskRouting[task] = id;
  });
  MODEL_CATALOG.forEach((model) => {
    if (typeof saved.enabled?.[model.id] === 'boolean') registry.enabled[model.id] = saved.enabled[model.id];
  });
  registry.externalProvidersEnabled = saved.externalProvidersEnabled === true;
  registry.localEndpoint = typeof saved.localEndpoint === 'string' ? saved.localEndpoint.slice(0, 400) : '';
  registry.localModel = typeof saved.localModel === 'string' ? saved.localModel.slice(0, 160) : '';
  return registry;
}

export function saveRegistry(patch = {}, store = defaultStorage) {
  const next = { ...loadRegistry(store), ...patch };
  if (modelById(next.defaultModel) == null) next.defaultModel = DEFAULT_MODEL_ID;
  if (!store?.writeJSON?.(MODEL_REGISTRY_STORAGE_KEY, next)) {
    return { ok: false, registry: next, message: 'Model registry preferences could not be saved on this device.' };
  }
  return { ok: true, registry: next };
}

export function setDefaultModel(id, store = defaultStorage) {
  if (!modelById(id)) return { ok: false, message: `Unknown model “${id}”.` };
  return saveRegistry({ defaultModel: id }, store);
}

export function setTaskModel(task, id, store = defaultStorage) {
  if (!Object.hasOwn(MODEL_TASKS, task)) return { ok: false, message: `Unknown task “${task}”.` };
  if (!modelById(id)) return { ok: false, message: `Unknown model “${id}”.` };
  const registry = loadRegistry(store);
  return saveRegistry({ taskRouting: { ...registry.taskRouting, [task]: id } }, store);
}

export function setModelEnabled(id, enabled, store = defaultStorage) {
  const model = modelById(id);
  if (!model) return { ok: false, message: `Unknown model “${id}”.` };
  if (model.kind === 'external' && enabled && !loadRegistry(store).externalProvidersEnabled) {
    return { ok: false, message: 'External providers are disabled. An administrator must enable the route first.' };
  }
  const registry = loadRegistry(store);
  return saveRegistry({ enabled: { ...registry.enabled, [id]: enabled === true } }, store);
}

export function setExternalProvidersEnabled(enabled, store = defaultStorage) {
  return saveRegistry({ externalProvidersEnabled: enabled === true }, store);
}

/**
 * A model is usable only when it is enabled and actually available. Catalog
 * entries for local alternatives do not become "installed" because they exist
 * in the list.
 */
export function isModelUsable(id, { registry = loadRegistry(), localModels = [] } = {}) {
  const model = modelById(id);
  if (!model) return false;
  if (registry.enabled?.[id] !== true) return false;
  if (model.id === DEFAULT_MODEL_ID) return true;
  if (model.kind === 'local') {
    if (model.bundled && model.weightsBundled) return true;
    return Array.isArray(localModels) && localModels.includes(id);
  }
  if (model.kind === 'external') {
    // The registry has no connected external adapter in this build. Enabling a
    // route is necessary but not sufficient; availability must be real.
    return model.status === 'connected' && registry.externalProvidersEnabled === true;
  }
  return false;
}

export function effectiveModelStatus(id, { registry = loadRegistry(), localModels = [] } = {}) {
  const model = modelById(id);
  if (!model) return 'unknown';
  if (model.id === DEFAULT_MODEL_ID) return registry.enabled?.[id] === false ? 'disabled' : 'available';
  if (model.kind === 'external') {
    if (model.status === 'planned') return 'planned';
    if (!registry.externalProvidersEnabled) return 'disabled';
    return model.status === 'connected' ? 'connected' : model.status;
  }
  if (model.kind === 'local') {
    const installed = (model.bundled && model.weightsBundled) || localModels.includes(id);
    if (!installed) return 'not-installed';
    if (registry.enabled?.[id] !== true) return 'disabled';
    return 'available';
  }
  return model.status;
}

export function resolveTaskModel(task, { registry = loadRegistry(), localModels = [] } = {}) {
  const requested = registry.taskRouting?.[task] || registry.defaultModel || DEFAULT_MODEL_ID;
  if (isModelUsable(requested, { registry, localModels })) {
    return { modelId: requested, requestedModelId: requested, fallback: false, reason: 'Selected model is available.' };
  }
  const model = modelById(requested);
  return {
    modelId: DEFAULT_MODEL_ID,
    requestedModelId: requested,
    fallback: true,
    reason: model
      ? `${model.displayName} is ${effectiveModelStatus(requested, { registry, localModels })}. The local director will handle this task.`
      : 'The selected model is unknown. The local director will handle this task.',
  };
}

/**
 * Build the exact OpenAI-compatible request for a Kimi K3 endpoint. The result
 * is deliberately not sendable from the browser; a server-side adapter with
 * credentials and consent is required. No Authorization header is constructed.
 */
export function buildKimiRequest({
  modelId = KIMI_K3_ID,
  endpointId = 'standard',
  prompt = '',
  system = '',
  images = [],
  stream = false,
  tools = null,
  temperature = 0.7,
} = {}) {
  const model = modelById(modelId);
  if (!model || model.id !== KIMI_K3_ID) {
    return { ok: false, message: 'Only Kimi K3 has a registered external request contract.' };
  }
  const endpoint = model.endpoints.find((entry) => entry.id === endpointId) || model.endpoints.find((entry) => entry.default);
  if (!endpoint) return { ok: false, message: 'No Kimi K3 endpoint is configured.' };
  const userContent = images.length
    ? [{ type: 'text', text: prompt }, ...images.map((url) => ({ type: 'image_url', image_url: { url } }))]
    : prompt;
  const body = {
    model: endpoint.path,
    messages: [
      ...(system ? [{ role: 'system', content: system }] : []),
      { role: 'user', content: userContent },
    ],
    temperature,
    stream: stream === true,
  };
  if (Array.isArray(tools) && tools.length) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }
  return {
    ok: true,
    url: endpoint.url,
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body,
    endpointId: endpoint.id,
    credentialsRequired: true,
    sendableFromBrowser: false,
    note: 'A TGG server adapter must add provider authorization. No key belongs in the client.',
  };
}

export function catalogForDisplay({ registry = loadRegistry(), localModels = [] } = {}) {
  return MODEL_CATALOG.map((model) => ({
    id: model.id,
    displayName: model.displayName,
    provider: model.provider,
    servingProvider: model.servingProvider,
    kind: model.kind,
    source: model.source,
    status: effectiveModelStatus(model.id, { registry, localModels }),
    enabled: registry.enabled?.[model.id] === true,
    credentialsRequired: model.credentialsRequired === true,
    bundled: model.bundled === true,
    description: model.description,
    hardware: model.hardware,
    capabilities: model.capabilities,
    cost: model.cost,
    pricing: model.pricing || null,
    endpoints: model.endpoints || [],
    requirements: model.requirements || [],
    license: model.license || null,
  }));
}

/** A credential-free manifest for host TGG apps and integration tests. */
export function registryManifest({ store = defaultStorage, localModels = [] } = {}) {
  const registry = loadRegistry(store);
  return {
    format: 'tgg-model-registry',
    version: MODEL_REGISTRY_VERSION,
    policy: 'local-first',
    credentialsRequiredForLocal: false,
    externalProvidersEnabled: registry.externalProvidersEnabled,
    defaultModel: registry.defaultModel,
    taskRouting: { ...registry.taskRouting },
    tasks: { ...MODEL_TASKS },
    models: catalogForDisplay({ registry, localModels }),
  };
}

/** Structural checks run by tests and the Model Library. */
export function auditModelCatalog() {
  const errors = [];
  const ids = new Set();
  MODEL_CATALOG.forEach((model) => {
    if (!model.id) errors.push('A model has no id.');
    if (ids.has(model.id)) errors.push(`Duplicate model id: ${model.id}.`);
    ids.add(model.id);
    if (model.kind === 'external' && model.weightsOwnedByTGG === true) {
      errors.push(`${model.displayName} must not claim TGG-owned weights.`);
    }
    if (model.id === KIMI_K3_ID) {
      if (model.provider !== 'Moonshot AI') errors.push('Kimi K3 provider must be Moonshot AI.');
      if (model.servingProvider !== 'Fireworks AI') errors.push('Kimi K3 serving provider must be Fireworks AI.');
      ['accounts/fireworks/models/kimi-k3', 'accounts/fireworks/routers/kimi-k3-fast', 'accounts/fireworks/routers/kimi-k3-us']
        .forEach((path) => {
          if (!model.endpoints?.some((endpoint) => endpoint.path === path)) errors.push(`Missing Kimi endpoint ${path}.`);
        });
    }
    const secretKeys = ['apiKey', 'api_key', 'token', 'secret', 'password'];
    const scan = (value, path = model.id) => {
      if (!value || typeof value !== 'object') return;
      Object.entries(value).forEach(([key, child]) => {
        if (secretKeys.includes(key)) errors.push(`Credential-named field ${path}.${key}.`);
        scan(child, `${path}.${key}`);
      });
    };
    scan(model);
  });
  return { ok: errors.length === 0, errors };
}
