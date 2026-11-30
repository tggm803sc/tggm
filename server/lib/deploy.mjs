/**
 * TGG Deploy — project registry, immutable deployment snapshots and an atomic
 * `current` pointer.
 *
 * A deployment is a copied build directory under its own version name. The
 * registry is written only after the copy and the entry validation succeed, in
 * one atomic rename, so a failed update leaves the previous working deployment
 * untouched. A rollback is a registry change to an existing snapshot, never a
 * rebuild.
 */
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';

const APP_ID = /^[a-z0-9][a-z0-9-]{1,63}$/;
const VERSION_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const MAX_FILES = 5000;
const MAX_BYTES = 512 * 1024 * 1024;

const readJson = async (file, fallback) => {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
};

const writeJsonAtomic = async (file, value) => {
  const temporary = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(value, null, 2));
  await fs.rename(temporary, file);
};

const isInside = (root, file) => {
  const rel = relative(root, file);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};

/**
 * Copy a build directory without following symbolic links. A symlink could
 * point outside the build and smuggle a server file into the deployment, so it
 * is refused rather than dereferenced.
 */
async function copyTree(source, destination, budget = { files: 0, bytes: 0 }) {
  const entries = await fs.readdir(source, { withFileTypes: true });
  await fs.mkdir(destination, { recursive: true });
  for (const entry of entries) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const from = join(source, entry.name);
    const to = join(destination, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symlink "${entry.name}" is not allowed in a deployment.`);
    if (entry.isDirectory()) {
      await copyTree(from, to, budget);
      continue;
    }
    if (!entry.isFile()) throw new Error(`"${entry.name}" is not a regular file.`);
    const stat = await fs.stat(from);
    budget.files += 1;
    budget.bytes += stat.size;
    if (budget.files > MAX_FILES) throw new Error(`Deployment has more than ${MAX_FILES} files.`);
    if (budget.bytes > MAX_BYTES) throw new Error(`Deployment is larger than ${MAX_BYTES} bytes.`);
    await fs.copyFile(from, to);
  }
  return budget;
}

export class DeploymentEngine {
  constructor({ dataDir } = {}) {
    if (!dataDir) throw new Error('DeploymentEngine needs a dataDir.');
    this.dataDir = dataDir;
    this.appsDir = join(dataDir, 'apps');
    this.registryFile = join(dataDir, 'apps.json');
    this.registry = { version: 1, apps: {} };
    this.locks = new Map();
  }

  /** Serialise mutations for one app; a second deployment waits, then sees the first. */
  serial(key, task) {
    const previous = this.locks.get(key) || Promise.resolve();
    const run = previous.then(task, task);
    this.locks.set(key, run.then(() => undefined, () => undefined));
    return run;
  }

  async init() {
    await fs.mkdir(this.appsDir, { recursive: true });
    this.registry = await readJson(this.registryFile, { version: 1, apps: {} });
    if (!this.registry.apps) this.registry.apps = {};
    return this;
  }

  async save() {
    await writeJsonAtomic(this.registryFile, this.registry);
  }

  listApps() {
    return Object.values(this.registry.apps).map((app) => ({
      id: app.id,
      name: app.name,
      createdAt: app.createdAt,
      current: app.current,
      deployments: app.deployments.length,
      updatedAt: app.updatedAt,
    }));
  }

  getApp(id) {
    return this.registry.apps[id] || null;
  }

  async createApp(options) {
    return this.serial('registry', () => this.createAppUnlocked(options));
  }

  async createAppUnlocked({ id, name }) {
    if (!APP_ID.test(id || '')) throw new Error('An app id must be 2-64 lowercase letters, digits or dashes.');
    if (this.registry.apps[id]) {
      const error = new Error(`App "${id}" already exists.`);
      error.code = 'TGG_APP_EXISTS';
      throw error;
    }
    const now = new Date().toISOString();
    const app = { id, name: name || id, createdAt: now, updatedAt: now, current: null, deployments: [] };
    this.registry.apps[id] = app;
    await this.save();
    return app;
  }

  deployments(id) {
    const app = this.getApp(id);
    if (!app) return null;
    return app.deployments.slice().reverse();
  }

  deploymentDir(id, version) {
    return join(this.appsDir, id, 'deployments', version);
  }

  currentDir(id) {
    const app = this.getApp(id);
    if (!app?.current) return null;
    return this.deploymentDir(id, app.current);
  }

  validateVersion(version) {
    if (!VERSION_ID.test(version || '') || version === '.' || version === '..') {
      throw new Error('A deployment version must be 1-128 letters, digits, dots, dashes or underscores.');
    }
  }

  /**
   * Copy and validate a build, then switch `current`. Any failure removes the
   * partial snapshot and leaves the registry (and the old deployment) alone.
   */
  async deploy(options) {
    return this.serial(`app:${options.appId}`, () => this.deployUnlocked(options));
  }

  async deployUnlocked({ appId, directory, version = null, manifest = null, inventory = null }) {
    const app = this.getApp(appId);
    if (!app) throw new Error(`Unknown app "${appId}".`);
    if (typeof directory !== 'string' || !directory.trim()) throw new Error('A build directory is required.');
    const source = resolve(directory);
    const sourceStat = await fs.stat(source).catch(() => null);
    if (!sourceStat?.isDirectory()) throw new Error(`Build directory "${source}" does not exist.`);
    const nextVersion = version || `v-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}-${randomUUID().slice(0, 6)}`;
    this.validateVersion(nextVersion);
    if (app.deployments.some((entry) => entry.version === nextVersion)) {
      throw new Error(`Deployment version "${nextVersion}" already exists.`);
    }

    const staging = join(this.appsDir, appId, 'staging', `${nextVersion}-${randomUUID().slice(0, 6)}`);
    const target = this.deploymentDir(appId, nextVersion);
    try {
      await fs.mkdir(join(this.appsDir, appId, 'deployments'), { recursive: true });
      const budget = await copyTree(source, staging);
      const appManifest = manifest || await readJson(join(staging, 'tgg.app.json'), null);
      const entry = appManifest?.entry || 'index.html';
      const entryFile = join(staging, entry);
      if (!isInside(staging, entryFile)) throw new Error('The manifest entry escapes the deployment root.');
      const entryStat = await fs.stat(entryFile).catch(() => null);
      if (!entryStat?.isFile()) throw new Error(`The deployment entry "${entry}" is missing.`);
      await fs.rename(staging, target);
      const record = {
        version: nextVersion,
        createdAt: new Date().toISOString(),
        entry,
        files: budget.files,
        bytes: budget.bytes,
        manifest: appManifest || null,
        ...(Array.isArray(inventory) ? { inventory } : {}),
        status: 'ready',
      };
      app.deployments.push(record);
      app.current = nextVersion;
      app.updatedAt = record.createdAt;
      await this.save();
      return record;
    } catch (error) {
      await fs.rm(staging, { recursive: true, force: true });
      throw error;
    }
  }

  async rollback(appId, version) {
    return this.serial(`app:${appId}`, () => this.rollbackUnlocked(appId, version));
  }

  async rollbackUnlocked(appId, version) {
    const app = this.getApp(appId);
    if (!app) throw new Error(`Unknown app "${appId}".`);
    const record = app.deployments.find((entry) => entry.version === version);
    if (!record) throw new Error(`App "${appId}" has no deployment "${version}".`);
    const dir = this.deploymentDir(appId, version);
    const entryStat = await fs.stat(join(dir, record.entry)).catch(() => null);
    if (!entryStat?.isFile()) throw new Error(`Deployment "${version}" is no longer complete on disk.`);
    app.current = version;
    app.updatedAt = new Date().toISOString();
    await this.save();
    return { ...record, current: true };
  }

  async health(appId) {
    const app = this.getApp(appId);
    if (!app?.current) return { ok: false, reason: 'no deployment' };
    const dir = this.currentDir(appId);
    const record = app.deployments.find((entry) => entry.version === app.current);
    const entryStat = await fs.stat(join(dir, record.entry)).catch(() => null);
    if (!entryStat?.isFile()) return { ok: false, reason: 'entry missing' };
    const usage = await fs.stat(dir).catch(() => null);
    return { ok: Boolean(usage), current: app.current, entry: record.entry, files: record.files, bytes: record.bytes };
  }

  /**
   * Resolve a URL path inside the current deployment. Returns null for a
   * missing file, and refuses anything that escapes the deployment root.
   */
  async resolveFile(appId, urlPath = '/') {
    const dir = this.currentDir(appId);
    if (!dir) return null;
    let decoded;
    try {
      decoded = decodeURIComponent(urlPath);
    } catch {
      return null;
    }
    const clean = decoded.split('?')[0];
    const relativePath = clean.replace(/^\/+/, '');
    const candidate = resolve(dir, relativePath || 'index.html');
    if (!isInside(dir, candidate)) return null;
    const stat = await fs.stat(candidate).catch(() => null);
    if (stat?.isFile()) return { file: candidate, stat, relativePath: relativePath || 'index.html' };
    if (stat?.isDirectory()) {
      const index = join(candidate, 'index.html');
      const indexStat = await fs.stat(index).catch(() => null);
      if (indexStat?.isFile()) return { file: index, stat: indexStat, relativePath: `${relativePath}/index.html` };
    }
    return null;
  }

  static appIdFromPath(pathname) {
    const match = /^\/apps\/([a-z0-9][a-z0-9-]{1,63})(?:\/|$)/.exec(pathname || '');
    return match ? match[1] : null;
  }

  static isAppFileSafe(pathname) {
    try {
      const decoded = decodeURIComponent(pathname || '');
      return !decoded.split('/').some((segment) => segment === '..' || segment === '.')
        && !decoded.includes('\\')
        && !decoded.includes('\u0000');
    } catch {
      return false;
    }
  }
}

export { APP_ID, MAX_FILES };
