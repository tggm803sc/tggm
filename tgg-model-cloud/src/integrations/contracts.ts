export type IntegrationApp =
  | "tgg-world"
  | "graphics-studio"
  | "vfx-supervisor"
  | "sound-studio"
  | "tgg-os"
  | "connect"
  | "autopilot"
  | "film-production-supervisor"
  | "concept-designer-supervisor"
  | "game-production-supervisor"
  | "game-concept-designer-supervisor";

export interface IntegrationContract {
  app: IntegrationApp;
  name: string;
  contractVersion: string;
  description: string;
  requiredCapabilities: IntegrationCapability[];
  optionalCapabilities?: IntegrationCapability[];
  scopes: string[];
  endpoints: Array<{ method: string; path: string; purpose: string }>;
}

export type IntegrationCapability =
  | "text.generate"
  | "text.embed"
  | "text.classify"
  | "image.generate"
  | "audio.transcribe"
  | "audio.synthesize"
  | "multimodal.understand";

export const CONTRACTS: Record<IntegrationApp, IntegrationContract> = {
  "tgg-world": {
    app: "tgg-world",
    name: "TGG World",
    contractVersion: "1.0.0",
    description: "Missions, NPC dialogue and content classification for the city slice.",
    requiredCapabilities: ["text.generate", "text.classify", "text.embed"],
    scopes: ["inference:text", "inference:classification", "inference:embeddings", "registry:read"],
    endpoints: [
      { method: "POST", path: "/v1/text/generate", purpose: "Generate mission and dialogue text with a named local model." },
      { method: "POST", path: "/v1/classify", purpose: "Classify player-generated text against a labeled dataset." },
      { method: "POST", path: "/v1/embeddings", purpose: "Embed lore entries for local retrieval." },
    ],
  },
  "graphics-studio": {
    app: "graphics-studio",
    name: "Graphics Studio",
    contractVersion: "1.0.0",
    description: "Prompt tooling and asset tagging for the graphics pipeline.",
    requiredCapabilities: ["image.generate", "text.embed", "text.generate"],
    scopes: ["inference:image", "inference:embeddings", "inference:text", "registry:read"],
    endpoints: [
      { method: "POST", path: "/v1/images/generate", purpose: "Local image generation once a compatible runtime is installed." },
      { method: "POST", path: "/v1/embeddings", purpose: "Tag and cluster assets locally." },
    ],
  },
  "vfx-supervisor": {
    app: "vfx-supervisor",
    name: "VFX Supervisor",
    contractVersion: "1.0.0",
    description: "Shot review support: visual understanding, embeddings and image generation.",
    requiredCapabilities: ["multimodal.understand", "image.generate", "text.embed"],
    scopes: ["inference:multimodal", "inference:image", "inference:embeddings", "registry:read"],
    endpoints: [
      { method: "POST", path: "/v1/images/generate", purpose: "Concept frames from a local image runtime." },
      { method: "POST", path: "/v1/embeddings", purpose: "Group review notes locally." },
    ],
  },
  "sound-studio": {
    app: "sound-studio",
    name: "Sound Studio",
    contractVersion: "1.0.0",
    description: "Transcription and audio asset understanding.",
    requiredCapabilities: ["audio.transcribe", "text.embed"],
    scopes: ["inference:audio", "inference:embeddings"],
    endpoints: [
      { method: "POST", path: "/v1/audio/transcribe", purpose: "Local transcription once a compatible runtime is installed." },
      { method: "POST", path: "/v1/embeddings", purpose: "Embed transcript segments." },
    ],
  },
  "tgg-os": {
    app: "tgg-os",
    name: "TGG OS",
    contractVersion: "1.0.0",
    description: "Workspace assistant for the TGG operating surface.",
    requiredCapabilities: ["text.generate", "text.classify", "text.embed"],
    scopes: ["inference:text", "inference:classification", "inference:embeddings", "registry:read"],
    endpoints: [
      { method: "POST", path: "/v1/text/generate", purpose: "Local assistant responses." },
      { method: "POST", path: "/v1/classify", purpose: "Route requests against a labeled dataset." },
    ],
  },
  connect: {
    app: "connect",
    name: "CONNECT",
    contractVersion: "1.0.0",
    description: "Message drafting and semantic search for the team surface.",
    requiredCapabilities: ["text.generate", "text.embed"],
    scopes: ["inference:text", "inference:embeddings"],
    endpoints: [
      { method: "POST", path: "/v1/text/generate", purpose: "Draft messages with a local model." },
      { method: "POST", path: "/v1/embeddings", purpose: "Local semantic search." },
    ],
  },
  "film-production-supervisor": {
    app: "film-production-supervisor",
    name: "TGG Digital Production Supervisor",
    contractVersion: "1.0.0",
    description: "Feature-film planning, screenplay breakdown, department task planning and production-risk assistance.",
    requiredCapabilities: ["text.generate", "text.embed"],
    optionalCapabilities: ["text.classify"],
    scopes: ["inference:text", "inference:embeddings", "inference:classification", "registry:read"],
    endpoints: [
      { method: "POST", path: "/v1/text/generate", purpose: "Draft screenplay breakdowns, production plans and risk explanations with an available local model." },
      { method: "POST", path: "/v1/embeddings", purpose: "Index approved scripts, production notes and project references locally." },
      { method: "POST", path: "/v1/classify", purpose: "Optional classification of scene and production tags against an approved dataset." }
    ],
  },
  "concept-designer-supervisor": {
    app: "concept-designer-supervisor",
    name: "TGG Concept Designer Supervisor",
    contractVersion: "1.0.0",
    description: "Visual development briefs, storyboard and previs planning, design review and concept provenance.",
    requiredCapabilities: ["text.generate", "text.embed"],
    optionalCapabilities: ["image.generate", "multimodal.understand"],
    scopes: ["inference:text", "inference:embeddings", "inference:image", "inference:multimodal", "registry:read"],
    endpoints: [
      { method: "POST", path: "/v1/text/generate", purpose: "Draft visual briefs, design explorations, storyboard descriptions and previs notes." },
      { method: "POST", path: "/v1/embeddings", purpose: "Index approved visual references and design notes locally." },
      { method: "POST", path: "/v1/images/generate", purpose: "Optional local concept image generation only when a real image runtime is installed and healthy." }
    ],
  },
  "game-production-supervisor": {
    app: "game-production-supervisor",
    name: "TGG Game Production Supervisor",
    contractVersion: "1.0.0",
    description: "Game lifecycle planning, cross-department task decomposition, budget and risk support, QA and release readiness.",
    requiredCapabilities: ["text.generate", "text.embed"],
    optionalCapabilities: ["text.classify"],
    scopes: ["inference:text", "inference:embeddings", "inference:classification", "registry:read"],
    endpoints: [
      { method: "POST", path: "/v1/text/generate", purpose: "Draft game production plans, phase deliverables, task breakdowns and risk mitigations using an available local model." },
      { method: "POST", path: "/v1/embeddings", purpose: "Index approved game design documents, world canon and production notes for local retrieval." },
      { method: "POST", path: "/v1/classify", purpose: "Optional classification of risks, defects and production work items against an approved dataset." }
    ],
  },
  "game-concept-designer-supervisor": {
    app: "game-concept-designer-supervisor",
    name: "TGG Game Concept Designer Supervisor",
    contractVersion: "1.0.0",
    description: "Original game world, character, environment, vehicle, prop, gameplay-system, UI and level concept development.",
    requiredCapabilities: ["text.generate", "text.embed"],
    optionalCapabilities: ["image.generate", "multimodal.understand"],
    scopes: ["inference:text", "inference:embeddings", "inference:image", "inference:multimodal", "registry:read"],
    endpoints: [
      { method: "POST", path: "/v1/text/generate", purpose: "Draft original game concepts, level briefs, gameplay interactions and art-direction specifications." },
      { method: "POST", path: "/v1/embeddings", purpose: "Index approved TGG canon, reference descriptions and design decisions for continuity." },
      { method: "POST", path: "/v1/images/generate", purpose: "Optional concept image generation only when a real local image runtime is installed and healthy." }
    ],
  },
  autopilot: {
    app: "autopilot",
    name: "AUTOPILOT",
    contractVersion: "1.0.0",
    description: "Durable automation: classify inputs, then run evaluation and promotion workflows.",
    requiredCapabilities: ["text.classify", "text.generate"],
    scopes: ["inference:text", "inference:classification", "workflows:run", "deployments:read"],
    endpoints: [
      { method: "POST", path: "/v1/jobs", purpose: "Start a durable evaluation, comparison or promotion workflow." },
      { method: "GET", path: "/v1/jobs/{id}", purpose: "Follow job progress across restarts." },
      { method: "POST", path: "/v1/classify", purpose: "Route incoming work by label." },
    ],
  },
};

export const INTEGRATION_APPS = Object.keys(CONTRACTS) as IntegrationApp[];

export function isIntegrationApp(value: string): value is IntegrationApp {
  return Object.prototype.hasOwnProperty.call(CONTRACTS, value);
}
