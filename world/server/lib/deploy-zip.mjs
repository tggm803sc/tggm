/**
 * ZIP application deployment.
 *
 * A ZIP is accepted only after its structure, paths, compression and CRCs pass
 * the strict reader in `zip.mjs`. It is then extracted into a private staging
 * directory, its entry and obvious asset references are validated, and only
 * after that does the existing DeploymentEngine copy it into an immutable
 * snapshot and atomically switch the current pointer.
 *
 * A failed archive never reaches the deployment engine, so the active build is
 * untouched. The staging directory is always removed.
 */
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { isAbsolute, join, posix, relative, resolve } from 'node:path';

import { extractZip, inspectZip, ZIP_LIMITS } from './zip.mjs';

const MANIFEST_FILE = 'tgg.app.json';
const STAGING_PREFIX = 'zip-';
const MIN_FREE_MARGIN = 16 * 1024 * 1024;

function deploymentError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function safeRelativePath(value, label = 'entry') {
  if (typeof value !== 'string' || !value.trim()) throw deploymentError('TGG_DEPLOY_MANIFEST', `The ${label} must be a file path.`);
  if (value.includes('\\') || value.startsWith('/') || /^[a-zA-Z]:/.test(value) || value.includes('\u0000')) {
    throw deploymentError('TGG_DEPLOY_MANIFEST', `The ${label} "${value}" is not a safe relative path.`);
  }
  const segments = value.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw deploymentError('TGG_DEPLOY_MANIFEST', `The ${label} "${value}" is not normalised.`);
  }
  return segments.join('/');
}

function inside(root, file) {
  const rel = relative(root, file);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

async function readManifest(root) {
  const file = join(root, MANIFEST_FILE);
  let raw = null;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (raw != null) {
    let manifest;
    try {
      manifest = JSON.parse(raw);
    } catch {
      throw deploymentError('TGG_DEPLOY_MANIFEST', `${MANIFEST_FILE} is not valid JSON.`);
    }
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      throw deploymentError('TGG_DEPLOY_MANIFEST', `${MANIFEST_FILE} must be a JSON object.`);
    }
    const entry = safeRelativePath(manifest.entry || 'index.html');
    return { manifest: { ...manifest, entry }, entry, generated: false };
  }
  for (const candidate of ['index.html', 'world.html']) {
    const stat = await fs.stat(join(root, candidate)).catch(() => null);
    if (stat?.isFile()) return { manifest: { entry: candidate, generated: true }, entry: candidate, generated: true };
  }
  throw deploymentError('TGG_DEPLOY_MANIFEST', 'The archive has no tgg.app.json, index.html or world.html entry.');
}

async function assertEntry(root, entry) {
  const file = resolve(root, entry);
  if (!inside(root, file)) throw deploymentError('TGG_DEPLOY_MANIFEST', `The entry "${entry}" escapes the deployment.`);
  const stat = await fs.stat(file).catch(() => null);
  if (!stat?.isFile()) throw deploymentError('TGG_DEPLOY_MANIFEST', `The deployment entry "${entry}" is missing.`);
}

async function assertDiskSpace(dataDir, requiredBytes) {
  let free;
  try {
    const stat = await fs.statfs(dataDir);
    free = Number(stat.bavail) * Number(stat.bsize);
  } catch {
    return; // A platform without statfs gets the real write error instead.
  }
  if (free < requiredBytes + MIN_FREE_MARGIN) {
    throw deploymentError(
      'TGG_DISK_SPACE',
      `Not enough disk space for the archive: need ${requiredBytes + MIN_FREE_MARGIN} bytes, ${free} free.`,
    );
  }
}

/**
 * Find obvious relative HTML references that are neither in the archive nor in
 * storage. These are warnings, not activation blockers: applications may build
 * paths dynamically. Manifest-required assets are checked separately by callers.
 */
async function assetWarnings(root, files, { appId, storage }) {
  const present = new Set(files.map((file) => file.path));
  const warnings = [];
  const html = files.filter((file) => file.path.endsWith('.html'));
  for (const file of html) {
    const text = await fs.readFile(join(root, file.path), 'utf8');
    const references = text.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi);
    for (const match of references) {
      const raw = match[1].trim();
      if (!raw || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw) || raw.startsWith('/')) continue;
      const clean = raw.split(/[?#]/)[0];
      if (!clean) continue;
      const target = posix.normalize(posix.join(posix.dirname(file.path), clean));
      if (target.startsWith('../') || target === '..') continue;
      if (present.has(target)) continue;
      const stored = storage ? await storage.stat(`${appId}/${target}`) : null;
      if (!stored) warnings.push({ file: file.path, reference: raw, path: target, reason: 'not in archive or storage' });
    }
  }
  return warnings;
}

async function readArchive(archive) {
  if (Buffer.isBuffer(archive)) return archive;
  const buffer = await fs.readFile(archive);
  if (buffer.length > ZIP_LIMITS.maxArchiveBytes) {
    throw deploymentError('TGG_ZIP_INVALID', `Archive exceeds ${ZIP_LIMITS.maxArchiveBytes} bytes.`);
  }
  return buffer;
}

/**
 * Inspect a ZIP without activating it. Returns the archive inventory, the
 * manifest that would be used, and non-fatal asset warnings.
 */
export async function inspectDeploymentZip({ dataDir, appId, archive, storage = null }) {
  const buffer = await readArchive(archive);
  let inspection;
  try {
    inspection = inspectZip(buffer);
  } catch (error) {
    throw deploymentError('TGG_ZIP_INVALID', error.message);
  }
  await assertDiskSpace(dataDir, inspection.uncompressedBytes + buffer.length);
  const root = join(dataDir, 'staging', `${STAGING_PREFIX}inspect-${randomUUID()}`);
  await fs.mkdir(root, { recursive: true });
  try {
    const extracted = await extractZip(buffer, root);
    const { manifest, entry, generated } = await readManifest(root);
    await assertEntry(root, entry);
    const warnings = await assetWarnings(root, extracted.files, { appId, storage });
    return {
      inspection,
      manifest,
      entry,
      generatedManifest: generated,
      inventory: extracted.files,
      warnings,
      activated: false,
    };
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

/**
 * Validate and deploy a ZIP. When `activate` is false the method returns the
 * validated inspection without touching the deployment registry.
 */
export async function deployZip({
  deploy,
  storage = null,
  dataDir,
  appId,
  archive,
  version = null,
  activate = true,
}) {
  if (!deploy?.getApp(appId)) throw deploymentError('TGG_DEPLOY_UNKNOWN_APP', `Unknown app "${appId}".`);
  const buffer = await readArchive(archive);
  let inspection;
  try {
    inspection = inspectZip(buffer);
  } catch (error) {
    throw deploymentError('TGG_ZIP_INVALID', error.message);
  }
  await assertDiskSpace(dataDir, inspection.uncompressedBytes * 2 + buffer.length);
  const root = join(dataDir, 'staging', `${STAGING_PREFIX}${randomUUID()}`);
  await fs.mkdir(root, { recursive: true });
  try {
    const extracted = await extractZip(buffer, root);
    const { manifest, entry, generated } = await readManifest(root);
    await assertEntry(root, entry);
    const warnings = await assetWarnings(root, extracted.files, { appId, storage });
    const inventory = extracted.files;
    if (!activate) {
      return { inspection, manifest, entry, generatedManifest: generated, inventory, warnings, activated: false };
    }
    const deployment = await deploy.deploy({
      appId,
      directory: root,
      version,
      manifest,
      inventory,
    });
    return { deployment, inspection, manifest, entry, generatedManifest: generated, inventory, warnings, activated: true };
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

export { MANIFEST_FILE, ZIP_LIMITS };
