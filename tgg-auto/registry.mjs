/**
 * TGG Auto Suite 2027 - registered, approved task definitions.
 * A task stores only a definition id and bounded parameters. The program and
 * argument vector always come from the registry file, never from the caller.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {assertCommandAllowed} from './command-policy.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REGISTRY_PATH = path.join(HERE, 'task-registry.json');
export const REGISTRY_SCHEMA = 'tgg.auto.task-registry.v1';
const DEF_ID_RE = /^[a-z0-9][a-z0-9._-]{1,79}$/;
const PARAM_KEY_RE = /^[a-z][a-z0-9_]{0,39}$/;

let cached = null;

export function loadTaskRegistry({registryPath = DEFAULT_REGISTRY_PATH, fresh = false} = {}) {
  const file = path.resolve(registryPath);
  if (!fresh && cached && cached.file === file) return cached.registry;
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!parsed || parsed.schema !== REGISTRY_SCHEMA || !Array.isArray(parsed.definitions)) throw new Error('invalid_task_registry');
  const seen = new Set();
  for (const def of parsed.definitions) {
    if (!def || typeof def.id !== 'string' || !DEF_ID_RE.test(def.id)) throw new Error('invalid_task_definition_id');
    if (seen.has(def.id)) throw new Error('duplicate_task_definition:' + def.id);
    seen.add(def.id);
  }
  cached = {file, registry: parsed};
  return parsed;
}

export function listTaskDefinitions(options = {}) {
  const registry = loadTaskRegistry(options);
  return registry.definitions.map((def) => ({
    id: def.id,
    title: def.title,
    description: def.description || '',
    category: def.category || 'suite',
    program: def.program,
    timeoutMs: def.timeoutMs || 120000,
    params: Object.fromEntries(Object.entries(def.params || {}).map(([key, spec]) => [key, {
      type: 'string',
      ...(spec.enum ? {enum: [...spec.enum]} : {}),
      ...(spec.pattern ? {pattern: spec.pattern} : {}),
      ...(spec.default !== undefined ? {default: spec.default} : {}),
    }])),
  }));
}

export function getTaskDefinition(definitionId, options = {}) {
  const id = String(definitionId || '').trim();
  if (!DEF_ID_RE.test(id)) throw new Error('invalid_task_definition_id');
  const registry = loadTaskRegistry(options);
  const def = registry.definitions.find((row) => row.id === id);
  if (!def) throw new Error('unknown_task_definition:' + id);
  return def;
}

export function validateTaskParams(def, params = {}) {
  if (params === null || typeof params !== 'object' || Array.isArray(params)) throw new Error('invalid_task_params');
  const specs = def.params || {};
  const keys = Object.keys(params);
  if (keys.length > 20) throw new Error('too_many_task_params');
  for (const key of keys) {
    if (!PARAM_KEY_RE.test(key) || !Object.hasOwn(specs, key)) throw new Error('unknown_task_param:' + key);
  }
  const out = {};
  for (const [key, spec] of Object.entries(specs)) {
    const raw = Object.hasOwn(params, key) && params[key] !== undefined && params[key] !== null ? params[key] : spec.default;
    if (raw === undefined) throw new Error('missing_task_param:' + key);
    if (!['string', 'number', 'boolean'].includes(typeof raw)) throw new Error('invalid_task_param:' + key);
    const value = String(raw);
    if (value.length > 120) throw new Error('task_param_too_long:' + key);
    if (Array.isArray(spec.enum) && !spec.enum.includes(value)) throw new Error('invalid_task_param:' + key);
    if (spec.pattern && !new RegExp(spec.pattern).test(value)) throw new Error('invalid_task_param:' + key);
    out[key] = value;
  }
  return out;
}

export function resolveTaskDefinition(definitionId, params = {}, {repoRoot, registryPath} = {}) {
  const def = getTaskDefinition(definitionId, {registryPath});
  const resolvedParams = validateTaskParams(def, params);
  const command = assertCommandAllowed({
    program: def.program,
    args: Array.isArray(def.args) ? [...def.args] : [],
    cwd: def.cwd || '.',
  }, {repoRoot});
  const envParams = {};
  for (const [key, value] of Object.entries(resolvedParams)) {
    envParams['TGG_TASK_PARAM_' + key.toUpperCase()] = value;
  }
  return {
    definitionId: def.id,
    title: def.title,
    description: def.description || '',
    category: def.category || 'suite',
    params: resolvedParams,
    command,
    envParams,
    timeoutMs: def.timeoutMs || 120000,
  };
}
