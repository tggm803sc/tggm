/**
 * Read-only integration surface for host TGG apps (ProjectForge, MotionForge,
 * VFX Supervisor, Creative Universe, Character Studio, Virtual Production,
 * World tools, Graphics Studio, Sound Studio).
 *
 * The manifest contains catalog metadata and routing only. It never contains
 * credentials, prompts, responses or per-user data. Hosts that need inference
 * must use their own server-side adapter and the person's AI-processing choice.
 */
import { registryManifest } from '../ai/model-registry.js';

export const MODEL_REGISTRY_MESSAGE = 'tgg:model-registry';

export function modelRegistryEnvelope(store) {
  return {
    type: MODEL_REGISTRY_MESSAGE,
    version: 1,
    manifest: registryManifest({ store }),
  };
}

export function installModelRegistryBridge(target = typeof window !== 'undefined' ? window : null) {
  if (!target) return { ok: false, message: 'No host window is available.' };
  const api = Object.freeze({
    version: 1,
    manifest: () => registryManifest(),
    envelope: () => modelRegistryEnvelope(),
  });
  target.TGGModelRegistry = api;
  try {
    target.dispatchEvent(new CustomEvent(MODEL_REGISTRY_MESSAGE, { detail: api.envelope() }));
  } catch {
    // A host without CustomEvent still gets the global API.
  }
  return { ok: true, api };
}
