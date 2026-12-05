export type IntegrationApp =
  | "tgg-world"
  | "graphics-studio"
  | "vfx-supervisor"
  | "sound-studio"
  | "tgg-os"
  | "connect"
  | "autopilot";

export interface IntegrationContract {
  app: IntegrationApp;
  name: string;
  contractVersion: string;
  description: string;
  requiredCapabilities: IntegrationCapability[];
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
    scopes: ["inference:text", "inference:classification", "registry:read"],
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
    scopes: ["inference:image", "inference:embeddings", "registry:read"],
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
    scopes: ["inference:multimodal", "inference:image", "registry:read"],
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
    scopes: ["inference:text", "inference:classification", "registry:read"],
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
  autopilot: {
    app: "autopilot",
    name: "AUTOPILOT",
    contractVersion: "1.0.0",
    description: "Durable automation: classify inputs, then run evaluation and promotion workflows.",
    requiredCapabilities: ["text.classify", "text.generate"],
    scopes: ["inference:text", "workflows:run", "deployments:read"],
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
