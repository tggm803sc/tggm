/**
 * TGG Cloud product catalog.
 *
 * Every entry states what it would be and what currently exists. Nothing in
 * this file is a price or a service-level promise: the reference tiers come
 * from a competitor's published storage-compute model and are recorded as a
 * benchmark, not as a TGG commitment.
 */

/** The competitor benchmark, kept separate from anything TGG sells. */
export const SLICE_REFERENCE = Object.freeze({
  label: 'Storage compute reference slice',
  storageGb: 1000,
  memoryGb: 2,
  transferGb: 2000,
  benchmarkUsdPerMonth: 3,
  currency: 'USD',
  /** CPU per the published tiers: one core, then one more per two slices. */
  coresAt: Object.freeze({ 1: 1, 4: 2, 8: 4, 16: 8, 24: 12, 32: 16 }),
  network: Object.freeze({ sharedPortGbps: 10, dedicatedMbps: null }),
  source: 'competitor benchmark supplied with the product brief; not a TGG price or guarantee',
});

export const CLOUD_PRODUCTS = Object.freeze([
  Object.freeze({
    id: 'storage-compute',
    name: 'TGG Storage Compute',
    tagline: 'Capacity-first Linux servers with configurable storage slices.',
    status: 'simulated',
    planModel: 'slice',
    includes: Object.freeze([
      'Configurable 1–32 storage slices',
      'SSH and root administration when a real node exists',
      'Large backup and archive volumes',
      'File hosting and media storage',
    ]),
    limitation: 'No storage node is attached in this build; provisioning is simulated.',
  }),
  Object.freeze({
    id: 'linux-cloud',
    name: 'TGG Linux Cloud',
    tagline: 'General-purpose virtual servers for web, applications and databases.',
    status: 'designed',
    planModel: 'slice',
    includes: Object.freeze([
      'Web and application hosting',
      'Database instances',
      'Development and staging environments',
    ]),
    limitation: 'Designed only. There is no hypervisor, image pipeline or network fabric yet.',
  }),
  Object.freeze({
    id: 'windows-cloud',
    name: 'TGG Windows Cloud',
    tagline: 'Windows Server environments with remote desktop, properly licensed.',
    status: 'designed',
    planModel: 'slice',
    includes: Object.freeze([
      'Windows Server images',
      'Remote Desktop where licensing is verified',
      'Active Directory style management (planned)',
    ]),
    limitation: 'Designed only, and no Windows licence or image is available. Not orderable.',
  }),
  Object.freeze({
    id: 'app-marketplace',
    name: 'TGG App Marketplace',
    tagline: 'Application templates that can become one-click deployments.',
    status: 'designed',
    planModel: 'template',
    includes: Object.freeze([
      'WordPress, PostgreSQL, MySQL, Node.js, Python and PHP stacks',
      'Declarative template metadata',
      'One-click deployment once a provisioner exists',
    ]),
    limitation: 'Templates are catalog metadata. Nothing installs or boots a stack here.',
  }),
  Object.freeze({
    id: 'backup-vault',
    name: 'TGG Backup Vault',
    tagline: 'Scheduled backups, retention windows and tested restores.',
    status: 'locally_tested',
    planModel: 'slice',
    includes: Object.freeze([
      'Point-in-time volume snapshots',
      'Retention policy per backup',
      'Restore with digest verification',
    ]),
    limitation: 'Backups are real local snapshots of local objects, not off-site or replicated copies.',
  }),
  Object.freeze({
    id: 'media-storage',
    name: 'TGG Media Storage',
    tagline: 'Large audio, video, GLB/glTF and game project libraries.',
    status: 'locally_tested',
    planModel: 'slice',
    includes: Object.freeze([
      'Object storage with per-object digests',
      'utf8 and base64 payloads',
      'Volume-level snapshots for creative libraries',
    ]),
    limitation: 'The local demonstration store is capped well below real media-library sizes.',
  }),
  Object.freeze({
    id: 'devspaces-cloud',
    name: 'TGG DevSpaces Cloud',
    tagline: 'Secure developer workspaces and controlled execution environments.',
    status: 'designed',
    planModel: 'slice',
    includes: Object.freeze([
      'Build and test workspaces',
      'ProjectForge integration over its documented API',
      'Controlled execution environment boundaries',
    ]),
    limitation: 'Designed only. No container runtime, sandbox or scheduler is present.',
  }),
]);

export function productCatalog() {
  return CLOUD_PRODUCTS.map((product) => ({
    ...product,
    includes: [...product.includes],
  }));
}

export function getProduct(productId) {
  return CLOUD_PRODUCTS.find((product) => product.id === productId) || null;
}

/**
 * Application templates are metadata. `installs` is false for every entry on
 * purpose: no template in this build runs an installer.
 */
export const APP_TEMPLATES = Object.freeze([
  Object.freeze({ id: 'wordpress', name: 'WordPress', stack: 'PHP 8 · MariaDB · Apache', installs: false }),
  Object.freeze({ id: 'postgresql', name: 'PostgreSQL', stack: 'PostgreSQL 16', installs: false }),
  Object.freeze({ id: 'mysql', name: 'MySQL', stack: 'MySQL 8', installs: false }),
  Object.freeze({ id: 'nodejs', name: 'Node.js service', stack: 'Node.js 22 · systemd unit', installs: false }),
  Object.freeze({ id: 'python', name: 'Python service', stack: 'Python 3.12 · Gunicorn', installs: false }),
  Object.freeze({ id: 'php', name: 'PHP application', stack: 'PHP 8 · Nginx', installs: false }),
]);

export function appTemplates() {
  return APP_TEMPLATES.map((template) => ({ ...template }));
}

/**
 * The architecture the platform is being built against. `status` describes this
 * build, not ambition: only the components with real local code say
 * `locally_tested`.
 */
export const CLOUD_ARCHITECTURE = Object.freeze([
  Object.freeze({ id: 'portal', name: 'Customer portal', status: 'locally_tested', note: 'cloud.html dashboard over the local workspace' }),
  Object.freeze({ id: 'identity', name: 'Identity and authentication', status: 'designed', note: 'local owner policy only; no hosted account or session' }),
  Object.freeze({ id: 'control-plane', name: 'Provisioning control plane', status: 'locally_tested', note: 'provider-agnostic adapter contract with state machine' }),
  Object.freeze({ id: 'node-agents', name: 'Infrastructure node agents', status: 'designed', note: 'no agent protocol or node registration exists' }),
  Object.freeze({ id: 'storage', name: 'Storage management', status: 'locally_tested', note: 'volumes and digest-checked objects in the local store' }),
  Object.freeze({ id: 'volumes', name: 'Volume and filesystem management', status: 'locally_tested', note: 'namespaced volume keys; no real filesystem is mounted' }),
  Object.freeze({ id: 'backup', name: 'Backup and restore service', status: 'locally_tested', note: 'snapshot, retention and verified restore' }),
  Object.freeze({ id: 'marketplace', name: 'Image and template marketplace', status: 'designed', note: 'template metadata only; no image registry' }),
  Object.freeze({ id: 'metering', name: 'Usage metering', status: 'locally_tested', note: 'readings derived from stored bytes and allocation' }),
  Object.freeze({ id: 'billing', name: 'Billing and subscriptions', status: 'designed', note: 'estimates only; nothing is charged and no payment processor is connected' }),
  Object.freeze({ id: 'monitoring', name: 'Monitoring and alerts', status: 'designed', note: 'no metrics backend or alert transport' }),
  Object.freeze({ id: 'support', name: 'Customer support console', status: 'designed', note: 'not built' }),
  Object.freeze({ id: 'api', name: 'Public API', status: 'locally_tested', note: 'documented request/response shapes over the workspace service' }),
]);

export function architectureStatus() {
  return CLOUD_ARCHITECTURE.map((component) => ({ ...component }));
}

/** Where the platform can run. Only the local demonstration exists. */
export const CLOUD_REGIONS = Object.freeze([
  Object.freeze({
    id: 'local',
    label: 'Local demonstration',
    status: 'simulated',
    note: 'The browser workspace. No datacentre, network or machine is involved.',
  }),
]);

/**
 * Ecosystem links. These are interface descriptions, not live integrations:
 * `wired: false` means the contract is documented and nothing is connected yet.
 */
export const CLOUD_ECOSYSTEM_LINKS = Object.freeze([
  Object.freeze({ id: 'tgg-workbench', name: 'TGG Workbench', wired: false, direction: 'consumes', interface: 'Engineering projects, events and audit records; no governance state is copied' }),
  Object.freeze({ id: 'tgg-projectforge', name: 'TGG ProjectForge', wired: false, direction: 'produces', interface: 'A DevSpace may reference a ProjectForge project by id; the generation engine stays in ProjectForge' }),
  Object.freeze({ id: 'tgg-devspaces', name: 'TGG DevSpaces', wired: false, direction: 'produces', interface: 'Workspace lifecycle and execution boundaries' }),
  Object.freeze({ id: 'tgg-os', name: 'TGG OS', wired: false, direction: 'consumes', interface: 'Device and session identity for portal access' }),
  Object.freeze({ id: 'tgg-ai-labs', name: 'TGG AI Labs', wired: false, direction: 'consumes', interface: 'Job placement and model artefact storage' }),
  Object.freeze({ id: 'tgg-graphics-studio', name: 'TGG Graphics Studio', wired: false, direction: 'consumes', interface: 'GLB/glTF asset volumes and versioned snapshots' }),
  Object.freeze({ id: 'tgg-world', name: 'TGG World', wired: false, direction: 'consumes', interface: 'Game asset storage and restore points' }),
]);

export function ecosystemLinks() {
  return CLOUD_ECOSYSTEM_LINKS.map((link) => ({ ...link }));
}
