/**
 * TGG 3D Forge / Gameplay Forge product catalog.
 *
 * Draft launch prices are configuration, not a checkout. No provider is
 * configured by this module and no price here is charged by the local build.
 */

export const FORGE_VERSION = '0.1.0';
export const FORGE_STORAGE_KEY = 'tgg-forge-v1';
export const FORGE_ASSET_DB = 'tgg-forge-assets-v1';

const iso = (value) => String(value || '');

export const PLANS = [
  {
    id: 'free',
    name: 'TGG Free',
    priceUsd: 0,
    cadence: 'month',
    credits: 200,
    assets: 50,
    concurrency: 1,
    storageMb: 100,
    tagline: 'Start creating',
    features: [
      '200 monthly credits',
      'Basic 3D creation tools',
      'Limited generation queue',
      '50 saved assets',
      'Basic GLB exports',
      'Community asset licensing where applicable',
    ],
    purchasable: false,
  },
  {
    id: 'creator',
    name: 'TGG Creator',
    priceUsd: 12,
    cadence: 'month',
    credits: 1200,
    assets: 200,
    concurrency: 3,
    storageMb: 1000,
    tagline: 'Individual creators',
    features: [
      '1,200 monthly credits',
      'Expanded generation options',
      '3D model downloads',
      'Image-to-relief and text-to-3D local workflows',
      'Motion capture tools via TGG MotionForge',
      '200 saved assets',
      'Commercial use where the model and asset licence permit',
    ],
    purchasable: false,
  },
  {
    id: 'studio',
    name: 'TGG Studio',
    priceUsd: 29,
    cadence: 'month',
    credits: 3600,
    assets: 500,
    concurrency: 15,
    storageMb: 5000,
    tagline: 'Most popular — proposed',
    features: [
      '3,600 monthly credits',
      'Advanced 3D creation workflows',
      'Multi-view generation where available',
      'Advanced rigging and animation tools',
      '15 concurrent tasks, subject to actual capacity',
      '500 saved assets',
      'Team project features',
      'Asset provenance and licence records',
    ],
    purchasable: false,
  },
  {
    id: 'enterprise',
    name: 'TGG Enterprise',
    priceUsd: null,
    cadence: 'custom',
    credits: null,
    assets: null,
    concurrency: 15,
    storageMb: null,
    tagline: 'Custom pricing',
    features: [
      'Usage-based billing',
      'Full API access where configured',
      'Batch asset generation',
      'Text, image and video inputs where supported',
      'Retopology and format conversion',
      'Dedicated processing options',
      'Team permissions and administration',
      'Enterprise support and service agreements',
    ],
    purchasable: false,
  },
];

export const CREDIT_PACKS = [
  { id: 'pack-500', credits: 500, priceUsd: 5 },
  { id: 'pack-1200', credits: 1200, priceUsd: 10 },
  { id: 'pack-3000', credits: 3000, priceUsd: 22 },
  { id: 'pack-8000', credits: 8000, priceUsd: 50 },
];

export const JOB_TYPES = {
  generate: {
    label: 'Text-to-3D (local procedural)',
    costCredits: 3,
    provider: 'tgg-local-procedural',
    description: 'A rule-based mesh, material and node-rig build. Not a generative AI model.',
  },
  relief: {
    label: 'Image-to-relief (local)',
    costCredits: 2,
    provider: 'tgg-local-relief',
    description: 'Luminance displacement from a supplied image. Not AI multiview reconstruction.',
  },
  playtest: {
    label: 'Gameplay playtest',
    costCredits: 0,
    provider: 'tgg-browser-runtime',
    description: 'Deterministic gameplay simulation against the staged scenario.',
  },
};

export const MODEL_REGISTRY = [
  {
    id: 'tgg-local-procedural',
    name: 'TGG Local Procedural',
    vendor: 'TGG',
    version: '1.0',
    status: 'available',
    capabilities: ['text-to-3d', 'character', 'prop', 'node-rig', 'animation', 'texture'],
    hardware: 'Browser WebGL / CPU',
    local: true,
    costCredits: 3,
    license: 'TGG procedural output. No third-party model weights or rights are involved.',
    integration: 'Built in',
    notes: 'Rule-based generator. It is not an AI model and does not claim generative AI fidelity.',
  },
  {
    id: 'tgg-local-relief',
    name: 'TGG Local Image Relief',
    vendor: 'TGG',
    version: '1.0',
    status: 'available',
    capabilities: ['image-to-3d-relief', 'prop', 'texture'],
    hardware: 'Browser WebGL / CPU',
    local: true,
    costCredits: 2,
    license: 'Output inherits the supplied image rights; verify before commercial use.',
    integration: 'Built in',
    notes: 'A displaced textured plane. It is not multiview reconstruction.',
  },
  {
    id: 'tgg-import',
    name: 'TGG Import & Validate',
    vendor: 'TGG',
    version: '1.0',
    status: 'available',
    capabilities: ['glb-import', 'gltf-import', 'validation', 'inspection', 'conversion'],
    hardware: 'Browser WebGL',
    local: true,
    costCredits: 0,
    license: 'User-supplied asset rights remain with the user or their licensor.',
    integration: 'Built in',
    notes: 'Self-contained GLB and glTF JSON. External texture/buffer URIs are not fetched.',
  },
  {
    id: 'ai-text-3d',
    name: 'External AI Text-to-3D',
    vendor: 'Not configured',
    version: '—',
    status: 'unavailable',
    capabilities: ['text-to-3d', 'ai-mesh'],
    hardware: 'Unknown',
    local: false,
    costCredits: null,
    license: 'Unknown until a provider is configured.',
    integration: 'Not connected',
    notes: 'No external model provider or API key is configured in this build. Use the local procedural tool or import a GLB.',
  },
  {
    id: 'ai-multiview',
    name: 'External Multi-view Reconstruction',
    vendor: 'Not configured',
    version: '—',
    status: 'unavailable',
    capabilities: ['multi-view', 'ai-mesh'],
    hardware: 'Unknown',
    local: false,
    costCredits: null,
    license: 'Unknown until a provider is configured.',
    integration: 'Not connected',
    notes: 'No multiview or photogrammetry model is connected. The existing Scanner Studio is a separate capture surface.',
  },
  {
    id: 'ai-motion',
    name: 'External Video Motion Capture',
    vendor: 'Not configured',
    version: '—',
    status: 'unavailable',
    capabilities: ['video-to-motion'],
    hardware: 'Unknown',
    local: false,
    costCredits: null,
    license: 'Unknown until a provider is configured.',
    integration: 'Not connected',
    notes: 'Use TGG Motion Studio for on-device webcam motion. No video model is bundled here.',
  },
  {
    id: 'ai-texturing',
    name: 'External AI Texturing',
    vendor: 'Not configured',
    version: '—',
    status: 'unavailable',
    capabilities: ['text-to-texture'],
    hardware: 'Unknown',
    local: false,
    costCredits: null,
    license: 'Unknown until a provider is configured.',
    integration: 'Not connected',
    notes: 'Local panel materials are procedural. No diffusion texture model is connected.',
  },
  {
    id: 'retopology',
    name: 'Automatic Retopology',
    vendor: 'Not configured',
    version: '—',
    status: 'unavailable',
    capabilities: ['retopology'],
    hardware: 'Unknown',
    local: false,
    costCredits: null,
    license: 'Not applicable',
    integration: 'Not connected',
    notes: 'Weld/optimise is available; automatic retopology is not implemented.',
  },
];

export const ENGINE_TARGETS = [
  {
    id: 'tgg-browser',
    name: 'TGG Browser Runtime',
    status: 'available',
    detail: 'Real Three.js runtime in this workspace. The exported GLB and scenario manifest run here.',
  },
  {
    id: 'unreal',
    name: 'Unreal Engine',
    status: 'unavailable',
    detail: 'No Unreal project, plugin or importer is configured. The game-ready manifest is generated, but Unreal import has not been verified.',
  },
  {
    id: 'unity',
    name: 'Unity',
    status: 'unavailable',
    detail: 'No Unity project or editor bridge is configured. The game-ready manifest is generated, but Unity import has not been verified.',
  },
  {
    id: 'tgg-world',
    name: 'TGG World (licensed runtime)',
    status: 'unavailable',
    detail: 'The World is a separate licensed runtime. Forge projects do not modify it; a dedicated bridge is not implemented.',
  },
];

export const CAPABILITY_MATRIX = [
  { id: 'text-3d', label: 'Text-to-3D', status: 'local', detail: 'TGG Local Procedural (rule-based, not AI).' },
  { id: 'image-3d', label: 'Image-to-3D', status: 'local', detail: 'Local luminance relief only.' },
  { id: 'multiview', label: 'Multi-view generation', status: 'unavailable', detail: 'No provider connected.' },
  { id: 'concept', label: 'AI concept image', status: 'unavailable', detail: 'No image model connected.' },
  { id: 'ai-animation', label: 'AI animation generation', status: 'local', detail: 'Authored procedural Idle/Walk clips on the local rig; no AI animation model.' },
  { id: 'mocap', label: 'Video motion capture', status: 'unavailable', detail: 'Not connected. TGG Motion Studio is the separate on-device path.' },
  { id: 'auto-rig', label: 'Auto-rigging', status: 'local', detail: 'Generated node hierarchy. Skinning/facial rigs are not authored by the local generator.' },
  { id: 'texturing', label: 'PBR texturing', status: 'local', detail: 'Procedural panel texture; PBR controls; no AI textures.' },
  { id: 'retopology', label: 'Retopology', status: 'unavailable', detail: 'Not implemented. Weld optimise is available.' },
  { id: 'scan', label: '3D scanning import', status: 'import', detail: 'GLB/glTF import. Live depth/phone capture is in Scanner Studio.' },
  { id: 'convert', label: 'Asset conversion', status: 'local', detail: 'Import GLB/glTF; export validated GLB or glTF JSON. FBX unavailable.' },
  { id: 'library', label: 'Asset library', status: 'local', detail: 'IndexedDB bytes, localStorage metadata, thumbnails and provenance.' },
  { id: 'unreal', label: 'Unreal integration', status: 'unavailable', detail: 'Manifest only; no verified Unreal import.' },
  { id: 'unity', label: 'Unity integration', status: 'unavailable', detail: 'Manifest only; no verified Unity import.' },
  { id: 'browser-game', label: 'Browser gameplay', status: 'local', detail: 'Real patrol/collect runtime and deterministic playtests.' },
  { id: 'api', label: 'Developer API', status: 'local', detail: 'window.TGGForge local JavaScript API. No hosted HTTP API or authentication.' },
];

export const DEPARTMENTS = [
  { id: 'universe', name: 'TGG Creative Universe', href: './index.html', role: 'parent hub' },
  { id: 'character', name: 'TGG Character Studio', href: './identity.html', role: 'cast, rig and identity' },
  { id: 'motion', name: 'TGG MotionForge', href: './index.html', role: 'webcam motion capture in Motion Studio' },
  { id: 'animators', name: 'TGG Animators Supervisor', href: './animators-supervisor/index.html', role: 'shot direction, character continuity and animation review' },
  { id: 'film-production', name: 'TGG Digital Production Supervisor', href: './film-studio/digital-production.html', role: 'feature film development through distribution and delivery' },
  { id: 'concept-design', name: 'TGG Concept Designer Supervisor', href: './film-studio/concept-designer.html', role: 'visual development, storyboards, previs and design approvals' },
  { id: 'game-production', name: 'TGG Game Production Supervisor', href: './game-studio/index.html', role: 'game lifecycle, specialist departments, budgets, risk, QA and release' },
  { id: 'game-concept-designer', name: 'TGG Game Concept Designer Supervisor', href: './game-studio/index.html#concepts', role: 'original worlds, characters, missions, vehicles, systems and visual development' },
  { id: 'vfx', name: 'TGG VFX Supervisor', href: './index.html', role: 'VFX Studio in the universe' },
  { id: 'world-builder', name: 'TGG World Builder', href: './builder.html', role: 'immersive world generation' },
  { id: 'destruction', name: 'TGG Destruction Lab', href: './index.html', role: 'VFX studio destruction tools' },
  { id: 'sound', name: 'TGG Sound FX', href: './index.html', role: 'sound tools in the universe' },
  { id: 'film', name: 'TGG Film Finishing', href: './index.html', role: 'Film Studio' },
  { id: 'asset-lab', name: 'TGG Asset Lab', href: './builder.html', role: 'asset bundles in Auto Builder' },
  { id: 'world', name: 'TGG World', href: './play.html', role: 'licensed game runtime' },
];

export function planById(id) {
  return PLANS.find((plan) => plan.id === id) || PLANS[0];
}

export function creditPackById(id) {
  return CREDIT_PACKS.find((pack) => pack.id === id) || null;
}

export function defaultPlanPrices() {
  return Object.fromEntries(PLANS.map((plan) => [plan.id, plan.priceUsd]));
}

export function defaultBillingSettings() {
  return {
    sandboxEnabled: true,
    sandboxLabel: 'Local sandbox — no money moves',
    providers: {
      stripe: {
        id: 'stripe',
        label: 'Stripe',
        configured: false,
        status: 'not_configured',
        detail: 'No server endpoint or restricted key is configured. Real checkout is disabled.',
      },
      paypal: {
        id: 'paypal',
        label: 'PayPal',
        configured: false,
        status: 'not_configured',
        detail: 'No PayPal client or webhook is configured. Real checkout is disabled.',
      },
    },
  };
}

export function forgeStatusLabel(status) {
  return {
    available: 'Available',
    local: 'Local',
    import: 'Import only',
    unavailable: 'Unavailable',
    simulated: 'Simulated',
    blocked: 'Blocked',
  }[status] || iso(status);
}
