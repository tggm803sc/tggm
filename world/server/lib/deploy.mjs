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
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';

import { DurableLocks, LOCK_BUSY } from './lock.mjs';

const APP_ID = /^[a-z0-9][a-z0-9-]{1,63}$/;
const VERSION_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const MAX_FILES = 5000;
const MAX_BYTES = 512 * 1024 * 1024;
const RETENTION_DEFAULT = 5;
const RETENTION_MAX = 1000;
const RETENTION_JOURNAL = 'retention.json';
const DEPLOY_JOURNAL = 'deploy.json';
const ROLLBACK_JOURNAL = 'rollback.json';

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

/** Measure a deployment directory without following symlinks. */
async function directoryStats(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  let files = 0;
  let bytes = 0;
  for (const entry of entries) {
    const file = join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('A deployment contains a symlink.');
    if (entry.isDirectory()) {
      const nested = await directoryStats(file);
      files += nested.files;
      bytes += nested.bytes;
    } else if (entry.isFile()) {
      const stat = await fs.stat(file);
      files += 1;
      bytes += stat.size;
    } else {
      throw new Error('A deployment contains a special file.');
    }
  }
  return { files, bytes };
}

export class DeploymentEngine {
  constructor({ dataDir, locks = null, lockWaitMs = Number(process.env.TGG_LOCK_WAIT_MS) || 30_000 } = {}) {
    if (!dataDir) throw new Error('DeploymentEngine needs a dataDir.');
    this.dataDir = dataDir;
    this.appsDir = join(dataDir, 'apps');
    this.registryFile = join(dataDir, 'apps.json');
    this.registry = { version: 1, apps: {} };
    this.registryStamp = null;
    this.queue = Promise.resolve();
    this.recovery = null;
    this.durable = locks || new DurableLocks({ dataDir, waitMs: lockWaitMs });
  }

  /**
   * Serialise registry mutations inside this process. Different apps share
   * `apps.json`, so a per-app queue would still lose a concurrent write. The
   * cross-process half of the same rule lives in DurableLocks.
   */
  serial(key, task) {
    const run = this.queue.then(task, task);
    this.queue = run.then(() => undefined, () => undefined);
    return run;
  }

  async init() {
    await fs.mkdir(this.appsDir, { recursive: true });
    await this.loadRegistry();
    return this;
  }

  async loadRegistry() {
    this.registry = await readJson(this.registryFile, { version: 1, apps: {} });
    if (!this.registry.apps) this.registry.apps = {};
    const stat = await fs.stat(this.registryFile).catch(() => null);
    this.registryStamp = stat ? `${stat.mtimeMs}:${stat.size}` : null;
    return this.registry;
  }

  /**
   * The registry is shared with every other process on this data directory. A
   * CLI cleanup, protection change or deployment must be visible here before
   * this process writes, or it would resurrect a snapshot that is already gone.
   */
  async refresh({ force = false } = {}) {
    const stat = await fs.stat(this.registryFile).catch(() => null);
    if (!stat) return false;
    const stamp = `${stat.mtimeMs}:${stat.size}`;
    if (!force && stamp === this.registryStamp) return false;
    await this.loadRegistry();
    return true;
  }

  /** Reload for a read route; queued so it cannot clobber an in-flight write. */
  async sync() {
    return this.serial('sync', () => this.refresh());
  }

  async lockStatus() {
    return this.durable.status();
  }

  /**
   * One cross-process operation: take the durable data lock, finish anything a
   * crashed process left half done, then run the mutation on a fresh registry.
   */
  async withOperation(operation, task) {
    return this.durable.withLock({ operation }, () => this.serial('operation', async () => {
      await this.recoverLocked();
      return task();
    }));
  }

  /**
   * Finish interrupted deploy, rollback and retention operations. Safe to call
   * from a startup path and before every mutation; a live lock holder makes it
   * skip rather than touch another process's work in progress.
   */
  async recover({ waitMs = 0 } = {}) {
    try {
      const report = await this.durable.withLock({ operation: 'recovery', waitMs }, () => this.serial('recovery', () => this.recoverLocked()));
      this.recovery = report;
      return report;
    } catch (error) {
      if (error.code !== LOCK_BUSY) throw error;
      const skipped = { deploy: [], rollback: [], retention: [], staging: [], skipped: error.message };
      this.recovery = skipped;
      return skipped;
    }
  }

  async recoverLocked() {
    await this.refresh({ force: true });
    const report = { deploy: [], rollback: [], retention: [], staging: [] };
    const entries = await fs.readdir(this.appsDir, { withFileTypes: true }).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    for (const entry of entries) {
      if (!entry.isDirectory() || !APP_ID.test(entry.name)) continue;
      report.deploy.push(...await this.recoverDeploy(entry.name));
      report.rollback.push(...await this.recoverRollback(entry.name));
      report.retention.push(...await this.recoverRetention(entry.name));
      const pruned = await this.clearStaging(entry.name);
      if (pruned) report.staging.push({ appId: entry.name, removed: pruned });
    }
    this.recovery = report;
    return report;
  }

  /**
   * A deploy journal is written before the snapshot is renamed into place and
   * removed after the registry save. Recovery therefore either registers a
   * snapshot that was fully copied, or discards a copy that never activated.
   */
  async recoverDeploy(appId) {
    const file = join(this.appsDir, appId, DEPLOY_JOURNAL);
    const journal = await readJson(file, null);
    if (!journal) return [];
    const action = async (name, extra = {}) => {
      await fs.rm(file, { force: true });
      return [{ appId, operation: 'deploy', action: name, ...extra }];
    };
    if (journal.appId !== appId || journal.schema !== 1
      || typeof journal.deployment !== 'string' || !VERSION_ID.test(journal.deployment)) {
      return action('discarded', { reason: 'invalid deploy journal' });
    }
    const app = this.getApp(appId);
    if (!app) return action('discarded', { reason: 'unknown app' });
    const deploymentsRoot = join(this.appsDir, appId, 'deployments');
    const target = join(deploymentsRoot, journal.deployment);
    if (dirname(target) !== deploymentsRoot) return action('discarded', { reason: 'snapshot path is outside the deployment directory' });
    if (app.deployments.some((deployment) => deployment.version === journal.deployment)) {
      return action('completed', { deployment: journal.deployment, reason: 'registry already recorded it' });
    }
    const stat = await fs.lstat(target).catch(() => null);
    if (!stat?.isDirectory() || stat.isSymbolicLink()) {
      if (typeof journal.staging === 'string' && dirname(journal.staging) === join(this.appsDir, appId, 'staging')) {
        await fs.rm(journal.staging, { recursive: true, force: true }).catch(() => {});
      }
      return action('discarded', { reason: 'snapshot was never activated' });
    }
    const entry = typeof journal.entry === 'string' && journal.entry ? journal.entry : 'index.html';
    const entryFile = join(target, entry);
    if (!isInside(target, entryFile)) return action('discarded', { reason: 'journal entry escapes the snapshot' });
    const entryStat = await fs.stat(entryFile).catch(() => null);
    if (!entryStat?.isFile()) {
      return [{ appId, operation: 'deploy', action: 'conflict', deployment: journal.deployment, reason: 'snapshot entry is missing' }];
    }
    app.deployments.push({
      version: journal.deployment,
      createdAt: journal.createdAt || new Date().toISOString(),
      entry,
      files: Number(journal.files) || 0,
      bytes: Number(journal.bytes) || 0,
      manifest: journal.manifest ?? null,
      ...(Array.isArray(journal.inventory) ? { inventory: journal.inventory } : {}),
      status: 'ready',
      recovered: true,
    });
    app.current = journal.deployment;
    app.updatedAt = new Date().toISOString();
    await this.save();
    await fs.rm(file, { force: true });
    return [{ appId, operation: 'deploy', action: 'completed', deployment: journal.deployment }];
  }

  /** A rollback only changes the current pointer, so recovery completes it. */
  async recoverRollback(appId) {
    const file = join(this.appsDir, appId, ROLLBACK_JOURNAL);
    const journal = await readJson(file, null);
    if (!journal) return [];
    const action = async (name, extra = {}) => {
      await fs.rm(file, { force: true });
      return [{ appId, operation: 'rollback', action: name, ...extra }];
    };
    if (journal.appId !== appId || journal.schema !== 1
      || typeof journal.deployment !== 'string' || !VERSION_ID.test(journal.deployment)) {
      return action('discarded', { reason: 'invalid rollback journal' });
    }
    const app = this.getApp(appId);
    if (!app) return action('discarded', { reason: 'unknown app' });
    if (app.current === journal.deployment) return action('completed', { deployment: journal.deployment });
    const record = app.deployments.find((deployment) => deployment.version === journal.deployment);
    if (!record) return action('discarded', { reason: 'deployment no longer exists' });
    const entryStat = await fs.stat(join(this.deploymentDir(appId, journal.deployment), record.entry)).catch(() => null);
    if (!entryStat?.isFile()) {
      return [{ appId, operation: 'rollback', action: 'conflict', deployment: journal.deployment, reason: 'snapshot entry is missing' }];
    }
    app.current = journal.deployment;
    app.updatedAt = new Date().toISOString();
    await this.save();
    await fs.rm(file, { force: true });
    return [{ appId, operation: 'rollback', action: 'completed', deployment: journal.deployment }];
  }

  /**
   * A retention journal is written before any snapshot is quarantined, so a
   * crash leaves the cleanup half done. Recovery finishes it on the same
   * ownership test a later retention run uses: snapshots the registry still
   * references are moved back, and snapshots it no longer owns are deleted.
   * Without a registry record there is no evidence of ownership, so the journal
   * is left for an operator rather than deleting data on a guess.
   */
  async recoverRetention(appId) {
    const app = this.getApp(appId);
    if (!app) {
      const file = join(this.appsDir, appId, RETENTION_JOURNAL);
      if (!await fs.stat(file).catch(() => null)) return [];
      return [{ appId, operation: 'retention', action: 'skipped', reason: 'app is not registered' }];
    }
    const result = await this.retentionRecovery(appId, app);
    if (!result.journal) return [];
    if (result.conflicts.length) {
      return [{ appId, operation: 'retention', action: 'conflict', conflicts: result.conflicts }];
    }
    return [{
      appId,
      operation: 'retention',
      action: result.restored ? 'restored' : 'completed',
      cleaned: result.cleaned,
    }];
  }

  /**
   * A process killed during the copy leaves its staging copy behind. Recovery
   * holds the data lock, so no deploy can be running: every remaining entry
   * under an app's staging directory is abandoned build output, never a
   * registered or served snapshot.
   */
  async clearStaging(appId) {
    const staging = join(this.appsDir, appId, 'staging');
    const entries = await fs.readdir(staging, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) await fs.rm(join(staging, entry.name), { recursive: true, force: true });
    return entries.length;
  }

  async save() {
    await writeJsonAtomic(this.registryFile, this.registry);
    const stat = await fs.stat(this.registryFile).catch(() => null);
    this.registryStamp = stat ? `${stat.mtimeMs}:${stat.size}` : null;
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
    return this.withOperation(`create app ${options.id}`, () => this.createAppUnlocked(options));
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
    return this.withOperation(`deploy ${options.appId}`, () => this.deployUnlocked(options));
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
    const journalFile = join(this.appsDir, appId, DEPLOY_JOURNAL);
    let renamed = false;
    try {
      await fs.mkdir(join(this.appsDir, appId, 'deployments'), { recursive: true });
      const budget = await copyTree(source, staging);
      const appManifest = manifest || await readJson(join(staging, 'tgg.app.json'), null);
      const entry = appManifest?.entry || 'index.html';
      const entryFile = join(staging, entry);
      if (!isInside(staging, entryFile)) throw new Error('The manifest entry escapes the deployment root.');
      const entryStat = await fs.stat(entryFile).catch(() => null);
      if (!entryStat?.isFile()) throw new Error(`The deployment entry "${entry}" is missing.`);
      // Written before the rename so a crash cannot leave an activated snapshot
      // that no registry record points at.
      const journal = {
        schema: 1,
        appId,
        deployment: nextVersion,
        entry,
        files: budget.files,
        bytes: budget.bytes,
        manifest: appManifest || null,
        ...(Array.isArray(inventory) ? { inventory } : {}),
        staging,
        createdAt: new Date().toISOString(),
      };
      await writeJsonAtomic(journalFile, journal);
      renamed = true;
      await fs.rename(staging, target);
      const record = {
        version: nextVersion,
        createdAt: journal.createdAt,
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
      await fs.rm(journalFile, { force: true });
      return record;
    } catch (error) {
      await fs.rm(staging, { recursive: true, force: true });
      // Before the rename nothing activated and the journal is noise; after it,
      // the snapshot is complete, so the next start registers it.
      if (!renamed) await fs.rm(journalFile, { force: true });
      throw error;
    }
  }

  async rollback(appId, version) {
    return this.withOperation(`rollback ${appId} ${version}`, () => this.rollbackUnlocked(appId, version));
  }

  async rollbackUnlocked(appId, version) {
    const app = this.getApp(appId);
    if (!app) throw new Error(`Unknown app "${appId}".`);
    const record = app.deployments.find((entry) => entry.version === version);
    if (!record) throw new Error(`App "${appId}" has no deployment "${version}".`);
    const dir = this.deploymentDir(appId, version);
    const entryStat = await fs.stat(join(dir, record.entry)).catch(() => null);
    if (!entryStat?.isFile()) throw new Error(`Deployment "${version}" is no longer complete on disk.`);
    const journalFile = join(this.appsDir, appId, ROLLBACK_JOURNAL);
    await writeJsonAtomic(journalFile, {
      schema: 1,
      operation: 'rollback',
      appId,
      deployment: version,
      previous: app.current || null,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    app.current = version;
    app.updatedAt = new Date().toISOString();
    await this.save();
    await fs.rm(journalFile, { force: true });
    return { ...record, current: true };
  }

  /**
   * Plan or apply retention for one app. Retention is opt-in: a dry run is the
   * default, and applying it removes only registry records that are neither
   * current, protected, nor among the newest `retain` snapshots. Directories are
   * moved to a quarantine first, then deleted, so a crash cannot remove data
   * that the registry still references.
   */
  async retention(appId, { retain = RETENTION_DEFAULT, apply = false, protect = [] } = {}) {
    return this.withOperation(
      `retention ${appId}${apply ? ' apply' : ' preview'}`,
      () => this.retentionUnlocked(appId, { retain, apply, protect }),
    );
  }

  async retentionUnlocked(appId, { retain, apply, protect }) {
    const app = this.getApp(appId);
    if (!app) {
      const error = new Error(`Unknown app "${appId}".`);
      error.code = 'TGG_APP_UNKNOWN';
      throw error;
    }
    const keepCount = Number(retain);
    if (!Number.isInteger(keepCount) || keepCount < 1 || keepCount > RETENTION_MAX) {
      const error = new Error(`retain must be an integer from 1 to ${RETENTION_MAX}.`);
      error.code = 'TGG_RETENTION_INVALID';
      throw error;
    }
    if (!Array.isArray(protect)) {
      const error = new Error('protect must be an array of deployment versions.');
      error.code = 'TGG_RETENTION_INVALID';
      throw error;
    }
    const explicitProtect = new Set();
    for (const version of protect) {
      try {
        this.validateVersion(version);
      } catch (error) {
        error.code = 'TGG_RETENTION_INVALID';
        throw error;
      }
      if (!app.deployments.some((deployment) => deployment.version === version)) {
        const error = new Error(`App "${appId}" has no deployment "${version}" to protect.`);
        error.code = 'TGG_RETENTION_INVALID';
        throw error;
      }
      explicitProtect.add(version);
    }

    const appRoot = join(this.appsDir, appId);
    const journalFile = join(appRoot, RETENTION_JOURNAL);
    // Recovery finished any healthy journal before this ran, so a journal still
    // on disk cannot be resolved safely. A new cleanup must not overwrite it.
    const recovery = await this.retentionRecovery(appId, app);
    if (recovery.conflicts.length) {
      const error = new Error('Retention needs manual recovery before another cleanup can run.');
      error.code = 'TGG_RETENTION_RECOVERY_REQUIRED';
      error.details = recovery;
      throw error;
    }

    // `deploy` appends to this array, so the tail is the authoritative newest
    // history even if the host clock moves backwards or two deploys share a time.
    const keep = new Set(app.deployments.slice(-keepCount).map((deployment) => deployment.version));
    const protectedVersions = new Set(explicitProtect);
    if (app.current) keep.add(app.current);
    for (const deployment of app.deployments) {
      if (deployment.protected) protectedVersions.add(deployment.version);
    }
    for (const version of protectedVersions) keep.add(version);

    const candidates = app.deployments.filter((deployment) => !keep.has(deployment.version));
    const deploymentsRoot = join(appRoot, 'deployments');
    const known = new Set(app.deployments.map((deployment) => deployment.version));
    const orphanDirectories = [];
    const deploymentEntries = await fs.readdir(deploymentsRoot, { withFileTypes: true }).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    for (const entry of deploymentEntries) {
      if (!entry.isDirectory() || known.has(entry.name)) continue;
      const directory = join(deploymentsRoot, entry.name);
      const stats = await directoryStats(directory).catch(() => null);
      orphanDirectories.push({ version: entry.name, bytes: stats?.bytes ?? null, files: stats?.files ?? null });
    }

    const remove = [];
    const unavailable = [];
    for (const deployment of candidates) {
      const directory = this.deploymentDir(appId, deployment.version);
      const stat = await fs.lstat(directory).catch(() => null);
      if (!stat?.isDirectory() || stat.isSymbolicLink()) {
        unavailable.push({ version: deployment.version, reason: 'snapshot directory is missing or not a directory' });
        continue;
      }
      try {
        const stats = await directoryStats(directory);
        remove.push({
          version: deployment.version,
          directory,
          bytes: stats.bytes,
          files: stats.files,
        });
      } catch (error) {
        unavailable.push({ version: deployment.version, reason: error.message });
      }
    }

    const plan = {
      appId,
      retain: keepCount,
      current: app.current || null,
      keep: [...keep],
      protected: [...protectedVersions],
      candidates: candidates.map((deployment) => deployment.version),
      remove: remove.map(({ version, bytes, files }) => ({ version, bytes, files })),
      unavailable,
      orphanDirectories,
      reclaimedBytes: remove.reduce((total, item) => total + item.bytes, 0),
      applied: false,
    };

    if (!apply || remove.length === 0) return plan;

    const trashRoot = join(appRoot, 'trash');
    const operation = {
      version: 1,
      appId,
      createdAt: new Date().toISOString(),
      status: 'staged',
      retain: keepCount,
      current: app.current || null,
      remove: remove.map((item) => ({
        version: item.version,
        directory: item.directory,
        trash: join(trashRoot, `${item.version}-${randomUUID().slice(0, 8)}`),
        bytes: item.bytes,
      })),
    };
    await fs.mkdir(appRoot, { recursive: true });
    await fs.mkdir(trashRoot, { recursive: true });
    await writeJsonAtomic(journalFile, operation);

    // Move every candidate to quarantine before touching the registry. If any
    // rename fails, put the already moved snapshots back and leave the registry
    // exactly as it was.
    const staged = [];
    const restoreStaged = async () => {
      const failures = [];
      for (const item of staged.reverse()) {
        try {
          await fs.rename(item.trash, item.directory);
        } catch (error) {
          failures.push({ version: item.version, error: error.message });
        }
      }
      return failures;
    };
    for (const item of operation.remove) {
      try {
        await fs.rename(item.directory, item.trash);
        staged.push(item);
      } catch (error) {
        const restoreFailures = await restoreStaged();
        if (restoreFailures.length === 0) await fs.rm(journalFile, { force: true });
        const failure = new Error(`Could not quarantine deployment "${item.version}": ${error.message}`);
        failure.code = 'TGG_RETENTION_FAILED';
        failure.details = { version: item.version, restoreFailures };
        throw failure;
      }
    }

    const removeSet = new Set(remove.map((item) => item.version));
    app.deployments = app.deployments.filter((deployment) => !removeSet.has(deployment.version));
    app.updatedAt = new Date().toISOString();
    try {
      await this.save();
    } catch (error) {
      const restoreFailures = await restoreStaged();
      if (restoreFailures.length === 0) await fs.rm(journalFile, { force: true });
      error.restoreFailures = restoreFailures;
      throw error;
    }
    operation.status = 'committed';
    try { await writeJsonAtomic(journalFile, operation); } catch { /* recovery treats absent records as committed */ }

    const removed = [];
    const failed = [];
    for (const item of operation.remove) {
      try {
        await fs.rm(item.trash, { recursive: true, force: true });
        removed.push({ version: item.version, bytes: item.bytes });
      } catch (error) {
        failed.push({ version: item.version, error: error.message, trash: item.trash });
      }
    }
    if (failed.length) {
      operation.failures = failed;
      operation.updatedAt = new Date().toISOString();
      await writeJsonAtomic(journalFile, operation);
    } else {
      await fs.rm(journalFile, { force: true });
      await fs.rmdir(trashRoot).catch(() => {});
    }

    return {
      ...plan,
      applied: true,
      removed,
      failed,
      reclaimedBytes: removed.reduce((total, item) => total + item.bytes, 0),
    };
  }

  /**
   * Finish a retention journal: snapshots the registry still owns return to
   * their deployment path, snapshots it no longer owns are deleted from both
   * paths. Only conflicts leave the journal behind.
   */
  async retentionRecovery(appId, app) {
    const appRoot = join(this.appsDir, appId);
    const journalFile = join(appRoot, RETENTION_JOURNAL);
    const journal = await readJson(journalFile, null);
    if (!journal) return { journal: null, cleaned: [], conflicts: [] };
    if (journal.appId !== appId || !Array.isArray(journal.remove)) {
      return { journal, cleaned: [], conflicts: [{ reason: 'invalid retention journal' }] };
    }
    const deploymentsRoot = join(appRoot, 'deployments');
    const trashRoot = join(appRoot, 'trash');
    const records = new Set(app.deployments.map((deployment) => deployment.version));
    const present = journal.remove.filter((item) => records.has(item.version));
    const conflicts = [];
    for (const item of journal.remove) {
      if (typeof item?.version !== 'string' || typeof item?.directory !== 'string' || typeof item?.trash !== 'string') {
        conflicts.push({ reason: 'invalid retention journal entry' });
        continue;
      }
      if (dirname(item.directory) !== deploymentsRoot || basename(item.directory) !== item.version) {
        conflicts.push({ version: item.version, reason: 'snapshot path is outside the deployment directory' });
      }
      if (dirname(item.trash) !== trashRoot) {
        conflicts.push({ version: item.version, reason: 'quarantine path is outside the trash directory' });
      }
    }
    if (conflicts.length) return { journal, cleaned: [], conflicts };

    // A registry save may have committed even if the journal still says
    // `staged`. If any record is gone, treat the operation as committed.
    const committed = present.length === 0;
    if (journal.status === 'committed' && present.length > 0) {
      return {
        journal, cleaned: [], conflicts: present.map((item) => ({
          version: item.version, reason: 'still referenced by the registry',
        })),
      };
    }
    const cleaned = [];
    if (!committed) {
      // The registry still owns these snapshots: put quarantined data back.
      for (const item of journal.remove) {
        const directoryExists = await fs.lstat(item.directory).catch(() => null);
        if (directoryExists) {
          if (!directoryExists.isDirectory() || directoryExists.isSymbolicLink()) {
            conflicts.push({ version: item.version, reason: 'deployment path is not a real directory' });
          }
          continue;
        }
        const trashExists = await fs.lstat(item.trash).catch(() => null);
        if (!trashExists) {
          conflicts.push({ version: item.version, reason: 'snapshot is missing from both deployment and quarantine' });
          continue;
        }
        if (!trashExists.isDirectory() || trashExists.isSymbolicLink()) {
          conflicts.push({ version: item.version, reason: 'refusing to restore a symlink or special file' });
          continue;
        }
        await fs.rename(item.trash, item.directory);
        cleaned.push(item.directory);
      }
    } else {
      // The registry no longer owns these snapshots: remove both possible paths.
      for (const item of journal.remove) {
        for (const target of [item.directory, item.trash]) {
          const stat = await fs.lstat(target).catch(() => null);
          if (!stat) continue;
          if (stat.isSymbolicLink()) {
            conflicts.push({ version: item.version, reason: 'refusing to delete a symlink' });
            continue;
          }
          await fs.rm(target, { recursive: true, force: true });
          cleaned.push(target);
        }
      }
    }
    if (conflicts.length === 0) {
      await fs.rm(journalFile, { force: true });
      await fs.rmdir(trashRoot).catch(() => {});
    }
    return { journal, cleaned, conflicts, restored: !committed };
  }

  /** Persistently protect a deployment from retention. */
  async setProtected(appId, version, protectedValue = true) {
    return this.withOperation(`protect ${appId} ${version}`, async () => {
      const app = this.getApp(appId);
      if (!app) {
        const error = new Error(`Unknown app "${appId}".`);
        error.code = 'TGG_APP_UNKNOWN';
        throw error;
      }
      const record = app.deployments.find((deployment) => deployment.version === version);
      if (!record) {
        const error = new Error(`App "${appId}" has no deployment "${version}".`);
        error.code = 'TGG_DEPLOY_UNKNOWN';
        throw error;
      }
      if (protectedValue) record.protected = true;
      else delete record.protected;
      app.updatedAt = new Date().toISOString();
      await this.save();
      return { ...record, protected: Boolean(record.protected) };
    });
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

export { APP_ID, MAX_FILES, RETENTION_DEFAULT };
