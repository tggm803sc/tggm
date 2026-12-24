/**
 * TGG Auto Suite 2027 - capability register.
 * Reads the real TGG service capability manifests and the framework module
 * manifest. No capability name is invented. The repository snapshot contains
 * no 76-entry capability registry, so the register reports measured counts and
 * lists unresolved framework slots as they are.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {ALLOWED_OPERATIONS} from '../tgg-autopilot/v1/policy.mjs';

const TOKEN_RE = /^[a-z0-9][a-z0-9._-]{1,79}$/i;

export const CAPABILITY_SOURCES = Object.freeze([
  {id: 'tgg-source', kind: 'server', path: 'tgg-source/server.mjs'},
  {id: 'tgg-projects', kind: 'server', path: 'tgg-projects/server.mjs'},
  {id: 'tgg-higgsfield', kind: 'server', path: 'tgg-higgsfield/server.mjs'},
  {id: 'tgg-video-ai', kind: 'server', path: 'tgg-video-ai/server.mjs'},
  {id: 'tgg-connect', kind: 'server', path: 'tgg-connect/server.mjs'},
  {id: 'tgg-flow', kind: 'manifest', path: 'tgg-flow/manifest.json'},
  {id: 'tgg-agent', kind: 'manifest', path: 'tgg-agent/manifest.json'},
  {id: 'tgg-auto', kind: 'manifest', path: 'tgg-auto/manifest.json'},
]);

function extractArrayStrings(text) {
  const out = [];
  for (const match of text.matchAll(/'([^']+)'|"([^"]+)"/g)) {
    const value = match[1] || match[2];
    if (value && TOKEN_RE.test(value)) out.push(value);
  }
  return out;
}

async function readSource(repoRoot, source) {
  const full = path.join(repoRoot, ...source.path.split('/'));
  const text = await fs.readFile(full, 'utf8');
  if (source.kind === 'manifest') {
    const doc = JSON.parse(text);
    const list = Array.isArray(doc.capabilities) ? doc.capabilities.map(String).filter((x) => TOKEN_RE.test(x)) : [];
    return [...new Set(list)];
  }
  const found = [];
  for (const match of text.matchAll(/capabilities\s*:\s*\[([\s\S]*?)\]/g)) {
    found.push(...extractArrayStrings(match[1]));
  }
  return [...new Set(found)];
}

export async function buildCapabilityRegister({repoRoot = process.env.TGG_AUTO_REPO_ROOT || process.cwd()} = {}) {
  const root = path.resolve(repoRoot);
  const sources = [];
  const unique = new Set();
  for (const source of CAPABILITY_SOURCES) {
    try {
      const capabilities = await readSource(root, source);
      capabilities.forEach((name) => unique.add(name));
      sources.push({id: source.id, path: source.path, capabilityCount: capabilities.length, capabilities});
    } catch (error) {
      sources.push({id: source.id, path: source.path, capabilityCount: 0, capabilities: [], error: String(error?.code || error?.message || error)});
    }
  }
  let framework = null;
  try {
    const manifest = JSON.parse(await fs.readFile(path.join(root, 'tgg-projects', 'framework-module-manifest-v1.json'), 'utf8'));
    const modules = Array.isArray(manifest.modules) ? manifest.modules : [];
    framework = {
      manifest: 'tgg-projects/framework-module-manifest-v1.json',
      targetModuleCount: Number(manifest.targetModuleCount) || 68,
      explicitlyIdentifiedCount: Number(manifest.explicitlyIdentifiedCount) || modules.length,
      materializedCount: modules.filter((row) => row.exactNamePresentOnMain === true).length,
      unresolvedModuleNumbers: Array.isArray(manifest.unresolvedModuleNumbers) ? manifest.unresolvedModuleNumbers : [],
      note: 'Framework slots are counted exactly as recorded in the manifest; missing names are not invented.',
    };
  } catch (error) {
    framework = {manifest: 'tgg-projects/framework-module-manifest-v1.json', error: String(error?.code || error?.message || error)};
  }
  const suiteManifest = JSON.parse(await fs.readFile(path.join(root, 'tgg-auto', 'manifest.json'), 'utf8'));
  const serviceUnique = [...unique].sort();
  return {
    schema: 'tgg.auto.capability-register.v1',
    owner: 'TGG',
    generatedFrom: 'repository manifests only',
    sources,
    serviceCapabilities: {
      sourceCount: sources.filter((s) => s.capabilityCount > 0).length,
      uniqueCount: serviceUnique.length,
      names: serviceUnique,
    },
    suite: {
      service: suiteManifest.service,
      capabilities: suiteManifest.capabilities,
      reusedAutopilotOperations: ALLOWED_OPERATIONS,
    },
    framework,
    architectureReference: {
      requestedCapabilityCount: 76,
      exact76EntryRegistryFound: false,
      measuredSourceCapabilityEntries: sources.reduce((sum, s) => sum + s.capabilityCount, 0),
      measuredUniqueServiceCapabilities: serviceUnique.length,
      note: 'No 76-entry capability registry exists in this repository snapshot. Counts are measured from real TGG service manifests, the framework module manifest and this suite manifest. Missing names are never invented.',
    },
  };
}
