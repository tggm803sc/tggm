/**
 * TGG ProjectForge contracts.
 *
 * Additive Engineering product namespace. Nothing here imports or mutates the
 * Flow runtime, the Forge store or any existing product's state.
 */
import {
  EngineeringContractError,
  clonePlain,
  isPlainObject,
  makeId,
  optionalString,
  requiredString,
  toIso,
} from '../engineering/contracts.js';

export const PROJECTFORGE_WORKSPACE_FORMAT = 'tgg-projectforge-workspace';
export const PROJECTFORGE_WORKSPACE_VERSION = 1;
export const PROJECTFORGE_STORAGE_KEY = 'tgg-projectforge:v1';

export const PROJECTFORGE_PROJECT_FORMAT = 'tgg-projectforge-project';
export const PROJECTFORGE_FILE_FORMAT = 'tgg-projectforge-file';
export const PROJECTFORGE_RECEIPT_FORMAT = 'tgg-projectforge-receipt';
export const PROJECTFORGE_RECORD_VERSION = 1;

export const PROJECTFORGE_SOURCE = Object.freeze({
  system: 'tgg-projectforge',
  product: 'engineering.projectforge',
  version: '0.1.0',
});

export const PROJECTFORGE_ENVIRONMENT = Object.freeze({
  id: 'tgg-projectforge-local',
  name: 'TGG ProjectForge local workspace',
});

export const PROJECTFORGE_EVENT_TYPES = Object.freeze({
  projectGenerated: 'projectforge.project.generated',
  fileRebuilt: 'projectforge.file.rebuilt',
  fileReverted: 'projectforge.file.reverted',
  projectExported: 'projectforge.project.exported',
});

/** Deterministic template, a human edit, or a version restore. No AI modes. */
export const PROJECTFORGE_GENERATION_MODES = Object.freeze(['template', 'manual', 'revert']);

export const PROJECTFORGE_MAX_FILE_CHARS = 200000;
export const PROJECTFORGE_PATH_MAX = 200;

const SECRET_BASENAMES = new Set([
  '.env',
  '.npmrc',
  'id_rsa',
  'id_dsa',
  'id_ecdsa',
  'id_ed25519',
  'credentials.json',
  'secrets.json',
]);
const SECRET_EXTENSIONS = new Set(['pem', 'key', 'p12', 'pfx', 'keystore', 'jks']);

function slug(value) {
  const normalized = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return normalized || 'project';
}

/** Stable Engineering project identity for a native ProjectForge project. */
export function projectForgeProjectId(projectId) {
  return `engineering-tgg-projectforge-${slug(projectId)}`;
}

export function isSecretPath(path) {
  const name = String(path).split('/').pop().toLowerCase();
  if (SECRET_BASENAMES.has(name)) return true;
  if (name.startsWith('.env.')) return true;
  const extension = name.includes('.') ? name.split('.').pop() : '';
  return SECRET_EXTENSIONS.has(extension);
}

/**
 * Project file paths are relative, portable and never secret-bearing. A path
 * that could escape the project root is refused rather than normalised.
 */
export function normalizePath(value) {
  const path = requiredString(value, 'file.path');
  if (path.length > PROJECTFORGE_PATH_MAX) {
    throw new EngineeringContractError('invalid_path', `file.path must be at most ${PROJECTFORGE_PATH_MAX} characters.`);
  }
  if (path.startsWith('/') || path.startsWith('\\') || path.includes('\\')) {
    throw new EngineeringContractError('invalid_path', 'file.path must be a relative POSIX path.');
  }
  if (path.includes('\0')) throw new EngineeringContractError('invalid_path', 'file.path cannot contain a null byte.');
  const segments = path.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new EngineeringContractError('invalid_path', 'file.path cannot contain empty, "." or ".." segments.');
  }
  if (segments.some((segment) => !/^[A-Za-z0-9._@-]+$/.test(segment))) {
    throw new EngineeringContractError('invalid_path', 'file.path segments may only use letters, digits, dot, dash, underscore and @.');
  }
  if (isSecretPath(path)) {
    throw new EngineeringContractError('secret_path', `Refusing to store a credential-shaped path: ${path}.`);
  }
  return path;
}

export function assertContent(value) {
  const content = requiredString(value, 'file.content');
  if (content.length > PROJECTFORGE_MAX_FILE_CHARS) {
    throw new EngineeringContractError(
      'content_too_large',
      `file.content must be at most ${PROJECTFORGE_MAX_FILE_CHARS} characters.`,
    );
  }
  return content;
}

export function languageOf(path) {
  const extension = String(path).includes('.') ? String(path).split('.').pop().toLowerCase() : '';
  return {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    css: 'css',
    html: 'html',
    json: 'json',
    md: 'markdown',
    txt: 'text',
  }[extension] || 'text';
}

export function createProjectRecord({
  id = null,
  name,
  summary = '',
  template,
  generationId = null,
  status = 'ready',
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'project.at');
  if (!['draft', 'ready'].includes(status)) {
    throw new EngineeringContractError('invalid_project_status', `Unknown project status: ${status}.`);
  }
  return {
    format: PROJECTFORGE_PROJECT_FORMAT,
    version: PROJECTFORGE_RECORD_VERSION,
    id: id ? requiredString(id, 'project.id') : makeId('project'),
    name: requiredString(name, 'project.name').slice(0, 120),
    summary: String(summary ?? '').slice(0, 2000),
    template: requiredString(template, 'project.template'),
    generationId: optionalString(generationId),
    status,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function normalizeUsage(usage) {
  if (usage == null) return null;
  if (!isPlainObject(usage)) throw new EngineeringContractError('invalid_usage', 'receipt.usage must be an object or null.');
  const inputTokens = usage.inputTokens == null ? null : Number(usage.inputTokens);
  const outputTokens = usage.outputTokens == null ? null : Number(usage.outputTokens);
  const costUsd = usage.costUsd == null ? null : Number(usage.costUsd);
  for (const [field, amount] of [['inputTokens', inputTokens], ['outputTokens', outputTokens], ['costUsd', costUsd]]) {
    if (amount != null && !Number.isFinite(amount)) {
      throw new EngineeringContractError('invalid_usage', `receipt.usage.${field} must be a number or null.`);
    }
  }
  return { inputTokens, outputTokens, costUsd };
}

/**
 * A file receipt records only what actually happened. Template generation has
 * no model, provider, tokens or cost; those stay null rather than invented.
 */
export function createReceipt({
  id = null,
  projectId,
  path,
  fileVersion,
  generationId,
  generationMode,
  model = null,
  provider = null,
  usage = null,
  instructions = null,
  previousVersion = null,
  contentHash,
  contentLength,
  validation = { ok: true, issues: [] },
  dependencies = [],
  at = null,
} = {}) {
  if (!PROJECTFORGE_GENERATION_MODES.includes(generationMode)) {
    throw new EngineeringContractError('invalid_generation_mode', `Unknown generation mode: ${generationMode}.`);
  }
  if (model != null && (typeof model !== 'string' || !model.trim())) {
    throw new EngineeringContractError('invalid_model', 'receipt.model must be a non-empty string or null.');
  }
  if (generationMode !== 'manual' && model != null) {
    throw new EngineeringContractError('invalid_model', 'Only a manual edit is attributed to a caller-supplied model.');
  }
  if (!Number.isInteger(fileVersion) || fileVersion < 1) {
    throw new EngineeringContractError('invalid_file_version', 'receipt.fileVersion must be a positive integer.');
  }
  if (!isPlainObject(validation) || typeof validation.ok !== 'boolean' || !Array.isArray(validation.issues)) {
    throw new EngineeringContractError('invalid_validation', 'receipt.validation must be { ok, issues[] }.');
  }
  return {
    format: PROJECTFORGE_RECEIPT_FORMAT,
    version: PROJECTFORGE_RECORD_VERSION,
    id: id ? requiredString(id, 'receipt.id') : makeId('receipt'),
    projectId: requiredString(projectId, 'receipt.projectId'),
    path: normalizePath(path),
    fileVersion,
    generationId: requiredString(generationId, 'receipt.generationId'),
    generationMode,
    model: model ? model.trim() : null,
    provider: provider ? requiredString(provider, 'receipt.provider') : null,
    usage: normalizeUsage(usage),
    instructions: optionalString(instructions),
    previousVersion: previousVersion == null ? null : Number(previousVersion),
    contentHash: requiredString(contentHash, 'receipt.contentHash'),
    contentLength: Number(contentLength),
    validation: clonePlain(validation),
    dependencies: Array.isArray(dependencies) ? [...dependencies] : [],
    createdAt: toIso(at || Date.now(), 'receipt.at'),
  };
}

export function validateReceipt(receipt) {
  const issues = [];
  if (!isPlainObject(receipt)) return { ok: false, issues: ['Receipt must be an object.'] };
  if (receipt.format !== PROJECTFORGE_RECEIPT_FORMAT) issues.push('format is unknown.');
  if (Number(receipt.version) !== PROJECTFORGE_RECORD_VERSION) issues.push('version is unsupported.');
  if (typeof receipt.id !== 'string' || !receipt.id.trim()) issues.push('id is required.');
  if (typeof receipt.projectId !== 'string' || !receipt.projectId.trim()) issues.push('projectId is required.');
  if (typeof receipt.path !== 'string' || !receipt.path.trim()) issues.push('path is required.');
  if (!PROJECTFORGE_GENERATION_MODES.includes(receipt.generationMode)) issues.push('generationMode is unknown.');
  if (!isPlainObject(receipt.validation)) issues.push('validation is required.');
  if (typeof receipt.contentHash !== 'string' || !/^[a-f0-9]{64}$/.test(receipt.contentHash)) {
    issues.push('contentHash must be a SHA-256 hex digest.');
  }
  return { ok: issues.length === 0, issues };
}

export function assertReceipt(receipt) {
  const result = validateReceipt(receipt);
  if (!result.ok) throw new EngineeringContractError('invalid_receipt', result.issues.join(' '), result.issues);
  return receipt;
}

/** Compare caller-controlled project content, ignoring timestamps. */
export function sameProjectContent(left, right) {
  return left.name === right.name
    && left.summary === right.summary
    && left.template === right.template;
}
