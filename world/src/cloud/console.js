/**
 * TGG Cloud — customer portal.
 *
 * A working dashboard over CloudWorkspace: catalog, slice calculator, service
 * records, volumes, objects, backups with verified restores, meter readings and
 * billing estimates. Every write goes through the workspace service, so the
 * shared audit policy and the capability ladder still apply.
 *
 * Deliberate limits, stated on the page rather than hidden:
 * - no compute node, hypervisor, network, image, licence or payment processor;
 * - services stop at `simulated` or `locally_tested` because the only provider
 *   in this build is a local demonstration that has no machine to observe;
 * - "estimated" money is arithmetic over unverified assumptions, never a charge;
 * - the workspace is one browser-local JSON document, not a hosted database.
 */
import './console.css';
import { CloudWorkspace } from './service.js';
import { CLOUD_STATES, CLOUD_STATE_ORDER } from './contracts.js';
import { buildStoragePlan, estimateOperatingCost, compareBenchmark } from './calculator.js';

const workspace = new CloudWorkspace({});
const root = document.getElementById('cloud-root');

const state = {
  view: 'overview',
  slices: 4,
  busy: false,
  message: null,
  serviceId: null,
  volumeId: null,
  probes: {},
  lastRestore: null,
  form: { name: 'Archive node', productId: 'storage-compute', slices: 4, providerId: 'local-demo' },
  volumeForm: { name: 'vault' },
  objectForm: { path: 'assets/forecourt.glb', content: 'TGG-Cloud demonstration payload', encoding: 'utf8' },
  backupForm: { retentionDays: 30 },
};

const VIEWS = [
  { id: 'overview', glyph: '◈', label: 'Overview', note: 'state of the platform' },
  { id: 'catalog', glyph: '▤', label: 'Catalog', note: 'seven products' },
  { id: 'calculator', glyph: '∑', label: 'Slice calculator', note: '1–32 slices' },
  { id: 'services', glyph: '▣', label: 'Services', note: 'lifecycle ladder' },
  { id: 'storage', glyph: '◫', label: 'Storage', note: 'volumes and objects' },
  { id: 'backups', glyph: '⟲', label: 'Backups', note: 'verify and restore' },
  { id: 'metering', glyph: '⧗', label: 'Metering', note: 'usage and estimates' },
  { id: 'limits', glyph: '⚑', label: 'Limits', note: 'honest capability ledger' },
];

/* ------------------------------------------------------------------------- */
/* DOM helpers                                                               */
/* ------------------------------------------------------------------------- */

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'value') node.value = value;
    else if (key === 'dataset' && typeof value === 'object') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function button(label, { onClick, variant = null, disabled = false, submit = false } = {}) {
  return el('button', {
    class: 'cl-button',
    type: submit ? 'submit' : 'button',
    'data-variant': variant,
    disabled: disabled || state.busy,
    onClick,
  }, label);
}

function badge(value) {
  return el('span', { class: 'cl-badge', 'data-state': value, text: String(value).replace(/_/g, ' ') });
}

function panel(title, description, ...children) {
  return el('section', { class: 'cl-panel' },
    el('h2', { text: title }),
    description ? el('p', { text: description }) : null,
    ...children);
}

function stat(label, value, note = null) {
  return el('div', { class: 'cl-stat' },
    el('span', { text: label }),
    el('strong', { text: String(value) }),
    note ? el('em', { text: note }) : null);
}

function field(label, control, hint = null) {
  return el('label', { class: 'cl-field' },
    el('span', { text: label }),
    control,
    hint ? el('em', { class: 'cl-hint', text: hint }) : null);
}

function table(headers, rows, { empty = 'Nothing here yet.' } = {}) {
  if (!rows.length) return el('p', { class: 'cl-hint', text: empty });
  return el('div', { class: 'cl-table-wrap' },
    el('table', { class: 'cl-table' },
      el('thead', {}, el('tr', {}, ...headers.map((header) => el('th', { text: header })))),
      el('tbody', {}, ...rows)));
}

function money(value) {
  return `$${Number(value).toFixed(2)}`;
}

function shortId(value) {
  return String(value).slice(0, 10);
}

function bytes(value) {
  const size = Number(value || 0);
  if (size < 1000) return `${size} B`;
  if (size < 1e6) return `${(size / 1000).toFixed(1)} kB`;
  return `${(size / 1e6).toFixed(2)} MB`;
}

function when(value) {
  return value ? new Date(value).toLocaleString() : '—';
}

async function run(text, fn) {
  if (state.busy) return;
  state.busy = true;
  state.message = null;
  render();
  try {
    const result = await fn();
    state.message = { tone: 'ok', text: typeof result === 'string' ? result : text };
  } catch (error) {
    state.message = { tone: 'error', text: error?.message || String(error) };
  } finally {
    state.busy = false;
    render();
  }
}

/* ------------------------------------------------------------------------- */
/* Views                                                                     */
/* ------------------------------------------------------------------------- */

function currentService() {
  const services = workspace.store.listServices();
  if (!services.length) return null;
  return services.find((service) => service.id === state.serviceId) || services[0];
}

function currentVolume() {
  const volumes = workspace.store.listVolumes();
  if (!volumes.length) return null;
  return volumes.find((volume) => volume.id === state.volumeId) || volumes[0];
}

function viewOverview() {
  const snapshot = workspace.snapshot();
  const usage = snapshot.counts;
  return el('div', { class: 'cl-grid' },
    el('div', { class: 'cl-panel' },
      el('h2', { text: 'Platform state' }),
      el('p', { text: 'Read from the local workspace. A service can only appear live when a connected provider reports it.' }),
      el('div', { class: 'cl-stats' },
        stat('Services', usage.serviceCount, `${snapshot.liveServices} live`),
        stat('Volumes', usage.volumeCount),
        stat('Objects', usage.objectCount),
        stat('Backups', usage.backupCount),
        stat('Meter readings', usage.meterCount),
        stat('Estimates', usage.receiptCount))),

    panel('Providers', 'Capability is declared per provider and never inferred from a catalogue entry.',
      el('ul', { class: 'cl-list' }, ...snapshot.providers.map((provider) => el('li', {},
        el('strong', { text: provider.label }),
        ' ',
        badge(provider.connected ? (provider.kind === 'local' ? 'simulated' : 'provider_connected') : 'designed'),
        el('p', { text: `${provider.id} · compute ${provider.capabilities.compute} · storage ${provider.capabilities.storage}` }),
        el('p', { class: 'cl-limitation', text: provider.reason || 'No reason reported.' }))))),

    panel('Architecture', 'What exists in this build, component by component.',
      table(['Component', 'Status', 'Note'], workspace.architecture().map((component) => el('tr', {},
        el('td', { text: component.name }),
        el('td', {}, badge(component.status)),
        el('td', { text: component.note }))))),

    panel('What is real right now', null,
      el('ul', { class: 'cl-list' },
        el('li', {}, el('strong', { text: 'Real' }), el('p', { text: 'Volumes, objects, SHA-256 digests, backups, verified restores, meter readings and the audit chain are stored and reloadable.' })),
        el('li', {}, el('strong', { text: 'Simulated' }), el('p', { text: 'Service creation records a plan and an intent. No machine, address, image or network is created.' })),
        el('li', {}, el('strong', { text: 'Not built' }), el('p', { text: 'Hosted accounts, a hypervisor, node agents, an image registry, monitoring, support tooling and payments.' })))));
}

function viewCatalog() {
  const catalog = workspace.catalog();
  return el('div', { class: 'cl-grid' },
    el('div', { class: 'cl-panel' },
      el('h2', { text: 'Product catalog' }),
      el('p', { text: 'Seven products. Status describes this build, not the ambition: nothing can be ordered while no infrastructure is provisioned.' }),
      el('div', { class: 'cl-cards' }, ...catalog.products.map((product) => el('article', { class: 'cl-card' },
        el('header', {}, el('h3', { text: product.name }), badge(product.status)),
        el('p', { text: product.tagline }),
        el('ul', {}, ...product.includes.map((item) => el('li', { text: item }))),
        el('footer', { text: product.limitation }),
        product.planModel === 'slice'
          ? button('Model a plan', { variant: 'ghost', onClick: () => { state.view = 'calculator'; render(); } })
          : null)))),
    panel('Application templates', 'Metadata only: no template installs anything in this build.',
      table(['Template', 'Stack', 'Installs'], catalog.templates.map((template) => el('tr', {},
        el('td', { text: template.name }),
        el('td', { text: template.stack }),
        el('td', { text: template.installs ? 'yes' : 'no' }))))));
}

function viewCalculator() {
  const plan = buildStoragePlan(state.slices);
  const estimate = estimateOperatingCost({ slices: state.slices });
  const comparison = compareBenchmark({ slices: state.slices });
  const tiers = [1, 4, 8, 16, 24, 32].map((slices) => buildStoragePlan(slices));

  return el('div', { class: 'cl-grid' },
    panel('Storage-slice calculator', 'The reference model supplied with the product brief. These are comparison figures, not TGG prices.',
      el('div', { class: 'cl-form' },
        field(`Slices — ${state.slices}`, el('input', {
          type: 'range', min: '1', max: '32', value: String(state.slices),
          onInput: (event) => { state.slices = Number(event.target.value); render(); },
        })),
        el('div', { class: 'cl-stats' },
          stat('Storage', `${plan.storageTb} TB`, `${plan.storageGb} GB`),
          stat('Memory', `${plan.memoryGb} GB`),
          stat('CPU', `${plan.cpuCores} cores`, 'reference tier'),
          stat('Transfer', `${plan.transferTb} TB/mo`, 'shared, not dedicated'))),
      el('p', { class: 'cl-hint', text: 'Network: shared 10 Gbps port. No dedicated throughput is included.' })),

    panel('Reference tiers', 'The published comparison points, recomputed from the slice model.',
      table(['Slices', 'Storage', 'Memory', 'Cores', 'Transfer', 'Benchmark'], tiers.map((tier) => el('tr', {},
        el('td', { text: tier.slices }),
        el('td', { text: `${tier.storageTb} TB` }),
        el('td', { text: `${tier.memoryGb} GB` }),
        el('td', { text: tier.cpuCores }),
        el('td', { text: `${tier.transferTb} TB` }),
        el('td', { class: 'cl-num', text: `${money(tier.benchmark.monthlyUsd)}/mo` }))))),

    panel('Estimated operating cost', 'Arithmetic over explicit assumptions, not measured cost.',
      el('div', { class: 'cl-stats' },
        stat('Assumed monthly cost', money(estimate.monthlyCostUsd)),
        stat('Break-even floor', money(estimate.recommendedFloorUsd), `${estimate.targetMarginPercent}% target margin`),
        stat('Benchmark', money(estimate.benchmarkUsd), 'competitor reference'),
        stat('Benchmark − cost', money(estimate.benchmarkDeltaUsd), comparison.verdict.replace(/-/g, ' '))),
      table(['Line', 'Assumption', 'USD/mo'], Object.entries(estimate.lines).map(([line, value]) => el('tr', {},
        el('td', { text: line }),
        el('td', {}, el('code', { text: String(estimate.assumptions[`${line}CostPerTbMonth`] ?? estimate.assumptions[`${line}CostPerCoreMonth`] ?? estimate.assumptions[`${line}CostPerGbMonth`] ?? estimate.assumptions[`${line}CostPerTb`] ?? estimate.assumptions[`${line}PerServiceMonth`] ?? 'derived') })),
        el('td', { class: 'cl-num', text: money(value) })))),
      el('p', { class: 'cl-hint', text: estimate.disclaimer }),
      el('p', { class: 'cl-hint', text: comparison.note }),

      button('Record a simulated service with this plan', {
        disabled: state.busy,
        onClick: () => run('Simulated service recorded.', async () => {
          await workspace.createService({
            name: state.form.name || 'New storage node',
            productId: state.form.productId,
            slices: state.slices,
            providerId: state.form.providerId,
          });
          state.view = 'services';
        }),
      })));
}

function viewServices() {
  const services = workspace.store.listServices();
  const products = workspace.catalog().products.filter((product) => product.planModel === 'slice');
  const selected = currentService();

  const createForm = el('form', {
    class: 'cl-form',
    onSubmit: (event) => {
      event.preventDefault();
      run('Service recorded as simulated.', async () => {
        const created = await workspace.createService({
          name: state.form.name,
          productId: state.form.productId,
          slices: Number(state.form.slices),
          providerId: state.form.providerId,
        });
        state.serviceId = created.service.id;
      });
    },
  },
  el('div', { class: 'cl-row' },
    field('Name', el('input', {
      value: state.form.name,
      onInput: (event) => { state.form.name = event.target.value; },
    })),
    field('Product', el('select', {
      onChange: (event) => { state.form.productId = event.target.value; },
    }, ...products.map((product) => el('option', {
      value: product.id,
      selected: product.id === state.form.productId,
      text: product.name,
    })))),
    field('Slices', el('input', {
      type: 'number', min: '1', max: '32', value: String(state.form.slices),
      onInput: (event) => { state.form.slices = event.target.value; },
    }))),
  el('div', { class: 'cl-row' },
    field('Provider', el('select', {
      onChange: (event) => { state.form.providerId = event.target.value; },
    }, ...workspace.providerList().map((provider) => el('option', {
      value: provider.id,
      selected: provider.id === state.form.providerId,
      text: `${provider.label}${provider.connected ? '' : ' — not connected'}`,
    })))),
    el('div', { class: 'cl-field' },
      el('span', { text: '\u00A0' }),
      button('Create simulated service', { submit: true, disabled: state.busy }))),
  el('p', { class: 'cl-hint', text: 'This records a plan and an intent. No machine is created, no address is assigned and nothing is billed.' }));

  return el('div', { class: 'cl-grid' },
    panel('Create a service', 'Only products with a slice plan model are offered; the app marketplace is metadata.', createForm),
    panel('Services', 'The ladder runs designed → simulated → locally tested → provider connected → provisioned → running → verified.',
      table(['Service', 'Product', 'Slices', 'State', 'Provider', 'Actions'], services.map((service) => el('tr', {},
        el('td', {}, el('strong', { text: service.name }), el('br'), el('code', { text: shortId(service.id) })),
        el('td', { text: service.productId }),
        el('td', { class: 'cl-num', text: service.plan.slices }),
        el('td', {}, badge(service.state)),
        el('td', { text: service.providerId }),
        el('td', {},
          button('Probe', {
            variant: 'ghost',
            onClick: () => {
              try {
                state.probes[service.id] = workspace.probe(service.id);
                state.message = { tone: 'ok', text: `Probe: ${state.probes[service.id].reason}` };
              } catch (error) {
                state.message = { tone: 'error', text: error.message };
              }
              render();
            },
          }),
          ' ',
          button('Promote', {
            variant: 'ghost',
            onClick: () => run('State moved one step.', async () => {
              const index = CLOUD_STATE_ORDER[service.state] + 1;
              const next = CLOUD_STATES[index];
              if (!next) throw new Error('A verified service has no further state.');
              await workspace.transitionService(service.id, next);
            }),
          }),
          ' ',
          button('Storage', {
            variant: 'ghost',
            onClick: () => { state.serviceId = service.id; state.view = 'storage'; render(); },
          }))))),
      selected && state.probes[selected.id]
        ? el('p', { class: 'cl-hint', text: `Last probe of ${selected.name}: observed ${String(state.probes[selected.id].observed)}, recorded ${state.probes[selected.id].recordedState}, observed state ${state.probes[selected.id].observedState || 'none'}.` })
        : null,

      selected
        ? el('div', {},
          el('h3', { text: 'Lifecycle history' }),
          el('div', { class: 'cl-progress' }, ...CLOUD_STATES.map((step) => el('span', {
            class: 'cl-step',
            'data-reached': String(CLOUD_STATE_ORDER[step] <= CLOUD_STATE_ORDER[selected.state]),
            'data-current': String(step === selected.state),
            text: step.replace(/_/g, ' '),
          }))),
          table(['State', 'At', 'Note'], selected.history.map((entry) => el('tr', {},
            el('td', {}, badge(entry.state)),
            el('td', { text: when(entry.at) }),
            el('td', { text: entry.note || (entry.evidence ? `observed by ${entry.evidence.providerId || 'provider'}` : '—') })))))
        : null));
}

function viewStorage() {
  const services = workspace.store.listServices();
  const service = currentService();
  const volumes = service ? workspace.store.listVolumes(service.id) : [];
  const volume = currentVolume();
  const objects = volume ? workspace.store.listObjects(volume.id) : [];
  const usage = service ? workspace.usage(service.id) : null;

  const createVolume = el('form', {
    class: 'cl-form',
    onSubmit: (event) => {
      event.preventDefault();
      run('Volume created.', async () => {
        const created = await workspace.createVolume({ serviceId: service.id, name: state.volumeForm.name });
        state.volumeId = created.volume.id;
      });
    },
  },
  el('div', { class: 'cl-row' },
    field('Volume name', el('input', {
      value: state.volumeForm.name,
      onInput: (event) => { state.volumeForm.name = event.target.value; },
    })),
    el('div', { class: 'cl-field' }, el('span', { text: '\u00A0' }),
      button('Create volume', { submit: true, disabled: state.busy || !service }))));

  const writeObject = el('form', {
    class: 'cl-form',
    onSubmit: (event) => {
      event.preventDefault();
      run('Object stored and hashed.', async () => {
        await workspace.writeObject({
          volumeId: volume.id,
          path: state.objectForm.path,
          content: state.objectForm.content,
          encoding: state.objectForm.encoding,
        });
      });
    },
  },
  field('Path', el('input', {
    value: state.objectForm.path,
    onInput: (event) => { state.objectForm.path = event.target.value; },
  }), 'Relative to the volume. "../" is refused.'),
  field('Content', el('textarea', {
    value: state.objectForm.content,
    onInput: (event) => { state.objectForm.content = event.target.value; },
  })),
  el('div', { class: 'cl-row' },
    field('Encoding', el('select', {
      onChange: (event) => { state.objectForm.encoding = event.target.value; },
    }, el('option', { value: 'utf8', selected: state.objectForm.encoding === 'utf8', text: 'utf8' }),
    el('option', { value: 'base64', selected: state.objectForm.encoding === 'base64', text: 'base64' }))),
    el('div', { class: 'cl-field' }, el('span', { text: '\u00A0' }),
      button('Store object', { submit: true, disabled: state.busy || !volume }))));

  return el('div', { class: 'cl-grid' },
    panel('Storage', 'Volumes and objects live in the local workspace. The digest is computed over the stored representation.',
      !services.length
        ? el('p', { class: 'cl-hint', text: 'Create a simulated service first.' })
        : el('div', { class: 'cl-form' },
          el('div', { class: 'cl-row' },
            field('Service', el('select', {
              onChange: (event) => { state.serviceId = event.target.value; state.volumeId = null; render(); },
            }, ...services.map((item) => el('option', { value: item.id, selected: item.id === service.id, text: item.name }))),
            ),
            field('Volume', el('select', {
              onChange: (event) => { state.volumeId = event.target.value; render(); },
            }, ...volumes.map((item) => el('option', { value: item.id, selected: volume && item.id === volume.id, text: item.name })))),
          ),
          createVolume,
          usage
            ? el('div', { class: 'cl-stats' },
              stat('Allocated', `${usage.allocatedStorageGb} GB`),
              stat('Stored', bytes(usage.storedBytes)),
              stat('Objects', usage.objectCount),
              stat('Backups', usage.backups))
            : null)),

    service
      ? panel('Objects', volume ? `Volume “${volume.name}”. ${objects.length} object(s).` : 'No volume yet.',
        volume ? writeObject : el('p', { class: 'cl-hint', text: 'Create a volume to store objects.' }),
        volume
          ? table(['Path', 'Bytes', 'Encoding', 'SHA-256', ''], objects.map((object) => el('tr', {},
            el('td', {}, el('code', { text: object.path })),
            el('td', { class: 'cl-num', text: object.bytes }),
            el('td', { text: object.encoding }),
            el('td', {}, el('code', { text: `${object.sha256.slice(0, 16)}…` })),
            el('td', {}, button('Delete', {
              variant: 'ghost',
              onClick: () => run('Object deleted.', () => workspace.deleteObject({ volumeId: volume.id, path: object.path })),
            })))))
          : null)
      : null);
}

function viewBackups() {
  const volumes = workspace.store.listVolumes();
  const volume = currentVolume();
  const backups = workspace.store.listBackups();
  const services = workspace.store.listServices();

  const create = el('form', {
    class: 'cl-form',
    onSubmit: (event) => {
      event.preventDefault();
      run('Snapshot stored. Verify it to prove the digests.', () => workspace.createBackup({
        volumeId: volume.id,
        retentionDays: Number(state.backupForm.retentionDays),
      }));
    },
  },
  el('div', { class: 'cl-row' },
    field('Volume', el('select', {
      onChange: (event) => { state.volumeId = event.target.value; render(); },
    }, ...volumes.map((item) => el('option', { value: item.id, selected: volume && item.id === volume.id, text: item.name })))),
    field('Retention (days)', el('input', {
      type: 'number', min: '1', max: '365', value: String(state.backupForm.retentionDays),
      onInput: (event) => { state.backupForm.retentionDays = event.target.value; },
    }))),
  el('div', {},
    button('Create snapshot', { submit: true, disabled: state.busy || !volume })),
  el('p', { class: 'cl-hint', text: 'A snapshot copies objects and their digests. It is not verified until you run Verify, and it lives in the same browser workspace — not off-site.' }));

  return el('div', { class: 'cl-grid' },
    panel('Backup Vault', 'Snapshots, retention and restores over the local volumes.',
      volumes.length ? create : el('p', { class: 'cl-hint', text: 'No volumes exist yet. Create a service and a volume first.' })),
    panel('Snapshots', 'Verify recomputes every digest. Restore verifies before writing and again after.',
      table(['Snapshot', 'Volume', 'Objects', 'Bytes', 'Created', 'Expires', 'Verified', 'Actions'], backups.map((backup) => el('tr', {},
        el('td', {}, el('code', { text: shortId(backup.id) })),
        el('td', { text: volumes.find((item) => item.id === backup.volumeId)?.name || shortId(backup.volumeId) }),
        el('td', { class: 'cl-num', text: backup.objectCount }),
        el('td', { class: 'cl-num', text: bytes(backup.byteCount) }),
        el('td', { text: when(backup.createdAt) }),
        el('td', { text: when(backup.expireAt) }),
        el('td', { text: backup.verifiedAt ? when(backup.verifiedAt) : 'not verified' }),
        el('td', {},
          button('Verify', {
            variant: 'ghost',
            onClick: () => run('Backup verified.', async () => {
              const result = await workspace.verifyBackup(backup.id);
              if (!result.ok) throw new Error(`Verification found ${result.mismatches.length} mismatched object(s).`);
            }),
          }),
          ' ',
          button('Restore to new volume', {
            variant: 'ghost',
            disabled: state.busy || !services.length,
            onClick: () => run('Restored into a new volume.', async () => {
              const host = services.find((service) => service.id === backup.serviceId);
              const created = await workspace.createVolume({
                serviceId: backup.serviceId,
                name: `restore-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}`,
              });
              const restored = await workspace.restoreBackup({ backupId: backup.id, targetVolumeId: created.volume.id });
              state.lastRestore = { backupId: backup.id, volume: created.volume.name, ...restored, service: host?.name || null };
              if (!restored.ok) throw new Error(`Restore verification failed at ${restored.mismatches[0]?.path || 'an object'}.`);
            }),
          }))))),
      state.lastRestore
        ? el('p', { class: 'cl-hint', text: `Last restore: ${state.lastRestore.restored} object(s) into “${state.lastRestore.volume}”, ${state.lastRestore.checked} digest(s) checked, ${state.lastRestore.mismatches.length} mismatch(es).` })
        : null));
}

function viewMetering() {
  const services = workspace.store.listServices();
  const service = currentService();
  const usage = service ? workspace.usage(service.id) : null;
  const receipts = workspace.store.listReceipts(service ? service.id : null);

  return el('div', { class: 'cl-grid' },
    panel('Usage', 'Readings are derived from stored bytes and the allocated plan, not from a monitoring agent.',
      !service
        ? el('p', { class: 'cl-hint', text: 'Create a service first.' })
        : el('div', {},
          el('div', { class: 'cl-row' },
            field('Service', el('select', {
              onChange: (event) => { state.serviceId = event.target.value; render(); },
            }, ...services.map((item) => el('option', { value: item.id, selected: item.id === service.id, text: item.name })))),
            el('div', { class: 'cl-field' }, el('span', { text: '\u00A0' }),
              button('Record readings', {
                disabled: state.busy,
                onClick: () => run('Meter readings recorded.', () => workspace.recordMeterReadings({ serviceId: service.id })),
              })),
            el('div', { class: 'cl-field' }, el('span', { text: '\u00A0' }),
              button('Estimate invoice', {
                disabled: state.busy,
                onClick: () => run('Estimate issued. Nothing was charged.', () => workspace.estimateInvoice({ serviceId: service.id })),
              }))),
          el('div', { class: 'cl-stats' },
            stat('Allocated', `${usage.allocatedStorageGb} GB`),
            stat('Stored', bytes(usage.storedBytes)),
            stat('Objects', usage.objectCount),
            stat('Backups', usage.backups)),
          el('p', { class: 'cl-hint', text: 'No payment processor is connected. An estimate is a projection over the same unverified assumptions as the calculator.' }))),

    panel('Estimates', 'Stored receipts. `charged` is false for every one of them.',
      table(['Issued', 'Slices', 'Monthly estimate', 'Break-even floor', 'Charged'], receipts.map((receipt) => el('tr', {},
        el('td', { text: when(receipt.createdAt) }),
        el('td', { class: 'cl-num', text: receipt.slices }),
        el('td', { class: 'cl-num', text: money(receipt.monthlyEstimateUsd) }),
        el('td', { class: 'cl-num', text: money(receipt.recommendedFloorUsd) }),
        el('td', { text: receipt.charged ? 'yes' : 'no' })))),
      el('p', { class: 'cl-hint', text: 'These figures are estimates from assumptions. Publishing or charging any price requires verified infrastructure cost.' })));
}

function viewLimits() {
  const snapshot = workspace.snapshot();
  return el('div', { class: 'cl-grid' },
    panel('Honest capability ledger', 'Every claim this build cannot make, in one place.',
      el('ul', { class: 'cl-list' },
        el('li', {}, el('strong', { text: 'No machine is running' }), el('p', { text: 'TGG Cloud has no hypervisor, no node agent, no network fabric and no image registry. A service record is an intention, not a server.' })),
        el('li', {}, el('strong', { text: 'Nothing is charged' }), el('p', { text: 'No subscription, payment processor or invoice exists. Estimates are arithmetic over assumptions.' })),
        el('li', {}, el('strong', { text: 'Backups are local' }), el('p', { text: 'Snapshots live in the same browser workspace as the objects. There is no replication, off-site copy or disaster-recovery guarantee.' })),
        el('li', {}, el('strong', { text: 'Prices are unverified' }), el('p', { text: 'The per-slice figure is a competitor benchmark. TGG has not measured hardware, bandwidth, redundancy, support or payment costs.' })),
        el('li', {}, el('strong', { text: 'One writer, one browser' }), el('p', { text: 'The workspace is a single JSON document in localStorage. There is no hosted account, lock, replica or multi-user access.' })))),
    panel('Ecosystem interfaces', 'Documented contracts. `wired: false` means nothing is connected yet.',
      table(['Product', 'Direction', 'Interface', 'Wired'], snapshot.engineeringProjects
        ? workspace.ecosystem().map((link) => el('tr', {},
          el('td', { text: link.name }),
          el('td', { text: link.direction }),
          el('td', { text: link.interface }),
          el('td', { text: link.wired ? 'yes' : 'no' })))
        : [])),
      el('p', { class: 'cl-hint', text: 'ProjectForge keeps its generation engine and Workbench keeps governance. TGG Cloud references them; it does not reimplement them.' })),
    panel('Providers', 'An adapter can be added without rewriting the portal.',
      table(['Provider', 'Kind', 'Connected', 'Compute', 'Storage', 'Reason'], snapshot.providers.map((provider) => el('tr', {},
        el('td', {}, el('code', { text: provider.id })),
        el('td', { text: provider.kind }),
        el('td', { text: provider.connected ? 'yes' : 'no' }),
        el('td', { text: provider.capabilities.compute }),
        el('td', { text: provider.capabilities.storage }),
        el('td', { text: provider.reason || '—' })))));
}

/* ------------------------------------------------------------------------- */
/* Shell                                                                     */
/* ------------------------------------------------------------------------- */

const VIEW_RENDERERS = {
  overview: viewOverview,
  catalog: viewCatalog,
  calculator: viewCalculator,
  services: viewServices,
  storage: viewStorage,
  backups: viewBackups,
  metering: viewMetering,
  limits: viewLimits,
};

function renderShell() {
  const view = VIEWS.find((item) => item.id === state.view) || VIEWS[0];
  const snapshot = workspace.snapshot();

  const rail = el('aside', { class: 'cl-rail' },
    el('div', { class: 'cl-brand' },
      el('div', { class: 'cl-brand-mark', text: 'TC' }),
      el('div', {},
        el('strong', { text: 'TGG Cloud' }),
        el('span', { text: 'Infrastructure' }))),
    el('nav', { class: 'cl-nav' }, ...VIEWS.map((item) => el('button', {
      type: 'button',
      'aria-current': String(item.id === view.id),
      onClick: () => { state.view = item.id; state.message = null; render(); },
    },
    el('span', { class: 'cl-glyph', text: item.glyph }),
    el('span', {}, item.label, el('small', { text: item.note }))))),
    el('div', { class: 'cl-rail-foot' },
      el('strong', { text: 'Mode' }),
      `${snapshot.liveServices} live · ${snapshot.services.length} recorded`,
      el('br'),
      `${snapshot.connectedProviders.length} connected provider(s)`));

  const main = el('main', { class: 'cl-main' },
    el('div', { class: 'cl-head' },
      el('div', {},
        el('p', { class: 'cl-eyebrow', text: 'TGG Cloud' }),
        el('h1', { text: view.label }),
        el('p', { text: view.id === 'overview'
          ? 'Compute, storage, hosting, backup and developer infrastructure — designed, metered and audited by TGG.'
          : view.note === 'honest capability ledger'
            ? 'What this build does, cannot do, and will not pretend.'
            : view.note })),
      el('div', {},
        button('Simulate 4 slices', {
          variant: 'ghost',
          onClick: () => run('Simulated service recorded.', async () => {
            await workspace.createService({ name: 'Archive node', productId: 'storage-compute', slices: 4 });
            state.view = 'services';
          }),
        }))),

    el('div', { class: 'cl-banner' },
      el('strong', { text: 'Simulation mode.' }),
      'No compute node is attached, so no service can be running. Nothing is ordered, charged or deployed.'),

    state.message
      ? el('div', { class: 'cl-toast', 'data-tone': state.message.tone },
        el('span', { text: state.message.text }),
        button('Dismiss', { variant: 'ghost', onClick: () => { state.message = null; render(); } }))
      : null,

    snapshot.storageError
      ? el('div', { class: 'cl-toast', 'data-tone': 'error' },
        el('span', { text: `Workspace error: ${snapshot.storageError.message}` }))
      : null,

    (VIEW_RENDERERS[view.id] || viewOverview)());

  return el('div', { class: 'cl-shell' }, rail, main);
}

function render() {
  root.replaceChildren(renderShell());
}

render();
