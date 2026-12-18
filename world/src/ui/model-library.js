/**
 * Model Library: the visible surface of the TGG Model Registry. It is local
 * first, never asks for a key and reports Kimi K3 as planned/not connected.
 */
import { h, clear, btn } from './dom.js';
import { toast } from './toast.js';
import {
  DEFAULT_MODEL_ID,
  MODEL_CATALOG,
  MODEL_TASKS,
  auditModelCatalog,
  buildKimiRequest,
  catalogForDisplay,
  effectiveModelStatus,
  loadRegistry,
  registryManifest,
  resolveTaskModel,
  saveRegistry,
  setDefaultModel,
  setTaskModel,
} from '../ai/model-registry.js';
import { discoverLocalModels, normalizeLocalEndpoint } from '../ai/local-endpoint.js';
import { modelUsageSummary } from '../ai/model-usage.js';
import { setProvider } from '../ai/providers.js';

function badge(status) {
  return h('span', { class: `model-badge ${status}`, text: status.replace('-', ' ') });
}

function statusNote(model, registry, localModels) {
  if (model.id === DEFAULT_MODEL_ID) return 'Available now. No download, key or network request.';
  if (model.kind === 'external') {
    return 'External provider route is disabled by default. TGG does not request or store a provider key in this build.';
  }
  if (localModels.includes(model.id)) return 'Discovered at your local endpoint.';
  return 'Catalog only. Install it in a compatible local runtime before use.';
}

function useButton(model, registry, localModels, { onChange }) {
  const usable = model.id === DEFAULT_MODEL_ID || localModels.includes(model.id);
  if (model.kind === 'external') {
    return btn('Requires server adapter', () => {
      toast('Kimi K3 is registered but not connected. No external provider call was made.', 'info', 5200);
    }, { disabled: true, class: 'model-use' });
  }
  if (!usable) {
    return btn('Not installed', () => {
      toast('This model is in the catalog only. Install compatible weights and run a local OpenAI-compatible server first.', 'info', 5600);
    }, { disabled: true, class: 'model-use' });
  }
  return btn('Use for studio', () => {
    if (model.id === DEFAULT_MODEL_ID) {
      setProvider({ provider: 'local' });
    } else {
      const current = loadRegistry();
      saveRegistry({
        localModel: model.id,
        enabled: { ...current.enabled, [model.id]: true },
      });
      setProvider({ provider: 'local-endpoint', localModel: model.id });
    }
    onChange();
    toast(`${model.displayName} selected for the studio.`, 'success');
  }, { variant: 'primary', class: 'model-use' });
}

function modelCard(model, ctx) {
  return h(
    'div',
    { class: `model-card ${model.kind}` },
    h(
      'div',
      { class: 'model-card-head' },
      h('div', {}, h('strong', { text: model.displayName }), h('small', { text: `${model.provider} · ${model.servingProvider}` })),
      badge(model.status),
    ),
    h('p', { class: 'model-description', text: model.description }),
    h(
      'div',
      { class: 'model-specs' },
      h('span', {}, h('b', { text: 'Source: ' }), model.kind === 'local' ? 'Local' : 'External provider'),
      h('span', {}, h('b', { text: 'Credentials: ' }), model.credentialsRequired ? 'Required server-side' : 'None'),
      h('span', {}, h('b', { text: 'Context: ' }), model.capabilities?.contextTokens ? `${model.capabilities.contextTokens.toLocaleString()} tokens` : 'n/a'),
      h('span', {}, h('b', { text: 'Cost: ' }), model.cost?.label || 'unknown'),
      h('span', {}, h('b', { text: 'Text: ' }), model.capabilities?.text ? 'yes' : 'no'),
      h('span', {}, h('b', { text: 'Images: ' }), model.capabilities?.images ? 'yes' : 'no'),
      h('span', {}, h('b', { text: 'Tools: ' }), model.capabilities?.functionCalling ? 'yes' : 'no'),
      h('span', {}, h('b', { text: 'Streaming: ' }), model.capabilities?.streaming ? 'yes' : 'no'),
    ),
    h('p', { class: 'model-warning', text: model.hardware?.summary || 'Hardware requirements are not published.' }),
    model.id === 'kimi-k3'
      ? h(
          'div',
          { class: 'model-endpoints' },
          model.endpoints.map((endpoint) => h('span', { text: `${endpoint.label}: ${endpoint.path}` })),
        )
      : null,
    model.id === 'kimi-k3'
      ? h('p', {
          class: 'model-note',
          text: `Pricing configuration: $${model.pricing.input} input / $${model.pricing.cachedInput} cached input / $${model.pricing.output} output per million tokens. ${model.pricing.verified ? 'Verified.' : 'Unverified until checked against provider pricing.'}`,
        })
      : null,
    h('p', { class: 'model-note', text: statusNote(model, ctx.registry, ctx.localModels) }),
    h(
      'div',
      { class: 'model-card-actions' },
      useButton(model, ctx.registry, ctx.localModels, { onChange: ctx.refresh }),
      model.kind === 'local' && model.id !== DEFAULT_MODEL_ID
        ? btn('Copy local setup note', async () => {
            const text = `${model.displayName} (${model.license || 'check license'}) — ${model.hardware?.summary || ''}\nRun an OpenAI-compatible local server at http://127.0.0.1:11434/v1, then discover models in TGG. No API key is required by TGG.`;
            try {
              await navigator.clipboard.writeText(text);
              toast('Local setup note copied.', 'success');
            } catch {
              toast(text, 'info', 9000);
            }
          }, { class: 'model-use' })
        : null,
    ),
  );
}

function routingSection(ctx) {
  const rows = Object.entries(MODEL_TASKS).map(([task, label]) => {
    const select = h(
      'select',
      {
        class: 'select',
        'aria-label': `Model for ${label}`,
        onchange: (event) => {
          const result = setTaskModel(task, event.target.value);
          if (!result.ok) {
            toast(result.message, 'error');
            return;
          }
          ctx.registry = result.registry;
          ctx.refresh();
        },
      },
      MODEL_CATALOG.map((model) => h('option', {
        value: model.id,
        selected: (ctx.registry.taskRouting[task] || DEFAULT_MODEL_ID) === model.id,
        text: `${model.displayName} — ${effectiveModelStatus(model.id, { registry: ctx.registry, localModels: ctx.localModels })}`,
      })),
    );
    return h('div', { class: 'model-routing-row' }, h('span', { text: label }), select);
  });
  return h('div', { class: 'model-section' }, h('h3', { text: 'Task-based routing' }), h('p', { class: 'model-note', text: 'Unavailable selections fall back to the TGG Local Director. A planned or uninstalled model never receives a request.' }), h('div', { class: 'model-routing' }, rows));
}

function localEndpointSection(ctx) {
  const input = h('input', {
    class: 'input mono',
    type: 'url',
    value: ctx.registry.localEndpoint || '',
    placeholder: 'http://127.0.0.1:11434/v1',
    'aria-label': 'Local OpenAI-compatible endpoint',
    onchange: (event) => {
      const normalized = normalizeLocalEndpoint(event.target.value);
      if (!normalized.ok) {
        toast(normalized.message, 'error', 5200);
        return;
      }
      const saved = saveRegistry({ localEndpoint: normalized.baseUrl });
      if (!saved.ok) {
        toast(saved.message, 'error');
        return;
      }
      ctx.registry = saved.registry;
      setProvider({ localEndpoint: normalized.baseUrl });
      toast('Local endpoint saved on this device. No key was requested.', 'success');
      ctx.refresh();
    },
  });
  const status = h('p', { class: 'model-note', text: ctx.registry.localEndpoint ? `Saved endpoint: ${ctx.registry.localEndpoint}` : 'No local endpoint configured. The deterministic local director still works.' });
  const list = h('div', { class: 'model-usage-list' });
  const discover = btn('Discover local models', async () => {
    clear(list);
    list.append(h('span', { text: 'Checking the local endpoint…' }));
    const result = await discoverLocalModels({ baseUrl: ctx.registry.localEndpoint });
    clear(list);
    ctx.localModels = result.models.map((model) => model.id);
    list.append(
      h('span', { class: result.ok ? '' : 'error-text', text: result.message }),
      ...result.models.map((model) => h('span', { text: `${model.id}${model.ownedBy ? ` · ${model.ownedBy}` : ''}` })),
    );
    if (result.ok) toast(result.message, 'success');
    else toast(result.message, 'info', 5600);
    ctx.refresh();
  }, { icon: '◉' });
  return h(
    'div',
    { class: 'model-section' },
    h('h3', { text: 'Local inference endpoint' }),
    h('p', { class: 'model-note', text: 'TGG talks to an OpenAI-compatible server without an API key. Plain HTTP is accepted only on loopback. Nothing is downloaded or started by this page.' }),
    h('div', { class: 'row gap wrap' }, input, discover),
    status,
    list,
  );
}

function usageSection() {
  const summary = modelUsageSummary();
  return h(
    'div',
    { class: 'model-section' },
    h('h3', { text: 'Usage and cost' }),
    h(
      'div',
      { class: 'model-usage-grid' },
      h('div', { class: 'model-usage-stat' }, h('strong', { text: String(summary.totals.calls) }), h('span', { text: 'calls' })),
      h('div', { class: 'model-usage-stat' }, h('strong', { text: String(summary.totals.localCalls) }), h('span', { text: 'local' })),
      h('div', { class: 'model-usage-stat' }, h('strong', { text: `${summary.totals.inputTokens + summary.totals.outputTokens}` }), h('span', { text: 'tokens' })),
      h('div', { class: 'model-usage-stat' }, h('strong', { text: summary.totals.costUsd ? `$${summary.totals.costUsd.toFixed(4)}` : '—' }), h('span', { text: 'reported cost' })),
    ),
    h('p', { class: 'model-note', text: 'Only provider-reported tokens are stored. Unknown cost stays blank; prompts and responses are never kept in usage history.' }),
    h(
      'div',
      { class: 'model-usage-list' },
      summary.records.length
        ? summary.records.slice(0, 20).map((entry) => h('span', { text: `${new Date(entry.at).toLocaleString()} · ${entry.modelId} · ${entry.source} · ${entry.totalTokens ?? 'unknown'} tokens · ${entry.costUsd == null ? 'cost unknown' : `$${entry.costUsd}`}` }))
        : h('span', { text: 'No model calls recorded in this build.' }),
    ),
  );
}

function kimiContractSection() {
  const request = buildKimiRequest({ prompt: 'Summarise this scene.', images: [] });
  return h(
    'div',
    { class: 'model-section' },
    h('h3', { text: 'Kimi K3 request contract' }),
    h('p', { class: 'model-note', text: 'The standard, fast and US-only paths are registered. This preview is constructed locally and cannot send from the browser; there is no Authorization header and no key in the client.' }),
    h('pre', { class: 'model-usage-list', text: JSON.stringify(request.ok ? { url: request.url, model: request.body.model, headers: request.headers, sendableFromBrowser: request.sendableFromBrowser } : request, null, 2) }),
  );
}

export async function openModelLibrary() {
  let ctx = {
    registry: loadRegistry(),
    localModels: [],
    refresh: () => {},
  };
  const body = h('div', { class: 'model-registry' });
  const render = () => {
    ctx.registry = loadRegistry();
    clear(body);
    const display = catalogForDisplay({ registry: ctx.registry, localModels: ctx.localModels });
    const audit = auditModelCatalog();
    body.append(
      h('p', { class: 'model-registry-intro', text: 'TGG owns this catalog and its routing. Model weights belong to their providers. Local inference is the default; external providers stay disabled unless an administrator enables an actual server-side route. No API key is requested here.' }),
      h('div', { class: 'model-registry-banner' }, h('span', { text: 'LOCAL-FIRST' }), h('span', { text: 'No key required to use TGG.' }), h('span', { text: ctx.registry.externalProvidersEnabled ? 'External routes enabled by admin.' : 'External providers disabled.' })),
      h('p', { class: 'model-note', text: `Registry ${registryManifest().version} · ${display.filter((model) => model.status === 'available').length} available · ${display.filter((model) => model.status === 'not-installed').length} not installed · audit ${audit.ok ? 'clean' : `needs review (${audit.errors.join('; ')})`}` }),
      localEndpointSection(ctx),
      h('h3', { class: 'model-section', text: 'Model catalog' }),
      h('div', { class: 'model-registry-grid' }, display.map((model) => modelCard(model, ctx))),
      routingSection(ctx),
      h(
        'div',
        { class: 'model-section' },
        h('h3', { text: 'Default model' }),
        h(
          'div',
          { class: 'row gap wrap' },
          btn('Use TGG Local Director', () => {
            const result = setDefaultModel(DEFAULT_MODEL_ID);
            if (!result.ok) return toast(result.message, 'error');
            ctx.registry = result.registry;
            setProvider({ provider: 'local' });
            ctx.refresh();
            toast('Local director is the default.', 'success');
          }, { variant: 'primary' }),
          btn(ctx.registry.externalProvidersEnabled ? 'Disable external providers' : 'External providers disabled', () => {
            if (ctx.registry.externalProvidersEnabled) {
              const result = setExternalProvidersEnabled(false);
              if (result.ok) {
                ctx.registry = result.registry;
                ctx.refresh();
                toast('External provider routes disabled. Local models still work.', 'success');
              }
            } else {
              toast('External providers remain disabled. TGG does not request API keys; an administrator must add a real server-side adapter first.', 'info', 6000);
            }
          }, { icon: '⛨' }),
        ),
        h('p', { class: 'model-note', text: `Resolved default: ${display.find((model) => model.id === ctx.registry.defaultModel)?.displayName || 'TGG Local Director'}. Tasks without an available choice fall back to the local director.` }),
      ),
      kimiContractSection(),
      usageSection(),
      h('p', { class: 'model-note', text: 'Model availability and hardware limits are reported as catalog facts, not inferred from a successful page render. No Kimi K3 weights are present in this checkout.' }),
    );
  };
  ctx.refresh = render;
  render();
  const { openModal } = await import('./settings.js');
  openModal('TGG Model Registry', body, { wide: true, className: 'model-library-modal' });
  return body;
}

export function modelLibrarySummary() {
  const registry = loadRegistry();
  const display = catalogForDisplay({ registry });
  return {
    defaultModel: registry.defaultModel,
    available: display.filter((model) => model.status === 'available').map((model) => model.id),
    externalProvidersEnabled: registry.externalProvidersEnabled,
    kimiStatus: display.find((model) => model.id === 'kimi-k3')?.status || 'planned',
  };
}
