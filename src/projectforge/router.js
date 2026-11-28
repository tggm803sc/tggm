/**
 * TGG ProjectForge model registry and resolution.
 *
 * The only generator this build can actually run is the deterministic template
 * engine. Language-model entries are listed as unavailable with the reason, so
 * a caller can see what is missing instead of receiving invented output.
 */
import { EngineeringContractError } from '../engineering/contracts.js';

export const PROJECTFORGE_MODELS = Object.freeze([
  Object.freeze({
    id: 'tgg-native-template',
    name: 'TGG Native Templates',
    provider: 'tgg',
    kind: 'deterministic',
    status: 'available',
    tasks: ['project-scaffold', 'file-regenerate'],
    reason: 'Deterministic TGG template engine; not a language model and reports no token usage.',
  }),
  Object.freeze({
    id: 'tgg-local-endpoint',
    name: 'TGG Local Endpoint',
    provider: 'tgg-local',
    kind: 'language-model',
    status: 'unavailable',
    tasks: ['file-edit', 'code-review'],
    reason: 'No local OpenAI-compatible inference endpoint is configured.',
  }),
  Object.freeze({
    id: 'google-ai-studio',
    name: 'Google AI Studio',
    provider: 'google',
    kind: 'language-model',
    status: 'unavailable',
    tasks: ['file-edit', 'code-review'],
    reason: 'Optional provider; no API key or adapter is connected.',
  }),
]);

export const DEFAULT_MODEL_ID = 'tgg-native-template';

export function listModels() {
  return PROJECTFORGE_MODELS.map((model) => ({ ...model }));
}

export function getModel(modelId) {
  return PROJECTFORGE_MODELS.find((model) => model.id === modelId) || null;
}

/**
 * Resolve the model a request asks for. Unknown ids and unavailable providers
 * throw with a stable code; nothing silently falls back to a different model.
 */
export function resolveModel(requestedId = null) {
  const id = requestedId || DEFAULT_MODEL_ID;
  const model = getModel(id);
  if (!model) {
    throw new EngineeringContractError('model_unknown', `Unknown ProjectForge model: ${id}.`);
  }
  if (model.status !== 'available') {
    throw new EngineeringContractError('model_unavailable', `${model.name} is unavailable: ${model.reason}`);
  }
  return model;
}
