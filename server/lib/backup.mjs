/**
 * TGG Server backup — a verified snapshot of an entire installation.
 *
 * A backup contains the project registry, every deployment snapshot, the
 * server configuration, the storage index, every content-addressed object and
 * pending upload metadata. It deliberately does not contain `admin.token`:
 * credentials are transferred separately so a copied backup does not silently
 * become a copy of the administrator credential.
 *
 * The backup is built in a partial directory, every file is hashed, the
 * manifest is verified by re-reading what was written, and only then does the
 * directory get its final name. A failed backup leaves the previous ones intact.
 *
 * Restore always targets a new directory. It never writes into the live data
 * directory, and a target that already exists is refused rather than merged.
 */
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

import { DeploymentEngine } from './deploy.mjs';
import { LocalStorage } from './storage.mjs';

export const BACKUP_FORMAT = 'tgg-server-backup';
export const BACKUP_VERSION = 2;

const CONFIG_FORMAT = 'tgg-server-config';
const BACKUP_DIRECTORY = 'backups';
const PARTIAL_PREFIX = '.partial-';
const RETENTION_DEFAULT = 5;
const LOCK_FILE = '.backup.lock';
const LOCK_STALE_MS = 24 * 60 * 60 * 1000;

const readJson = async (file, fallback = null) => {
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

async function hashFile(file) {
  const hash = createHash('sha256');
  let size = 0;
  await new Promise((resolveHash, rejectHash) => {
    const stream = createReadStream(file);
    stream.on('data', (chunk) => {
      size += chunk.length;
      hash.update(chunk);
    });
    stream.on('end', resolveHash);
    stream.on('error', rejectHash);
  });
  return { sha256: hash.digest('hex'), size };
}

const isInside = (root, file) => {
  const rel = relative(root, file);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};

function safeRelative(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('A backup path is required.');
  if (value.includes('\\') || value.includes('\u0000')) throw new Error(`Unsafe backup path "${value}".`);
  const normalized = value.replace(/^\.\//, '');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error(`Backup path "${value}" must be relative.`);
  }
  const segments = normalized.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new Error(`Backup path "${value}" is not normalised.`);
  }
  return segments.join('/');
}

/**
 * Walk a source tree without following symlinks. A symlink could point at a
 * file outside the installation, so it is treated as a backup failure.
 */
async function walk(root, { skip = () => false } = {}) {
  const files = [];
  async function visit(directory, prefix) {
    let entries;
    try {
      entries = await fs.readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT') return;
      throw error;
    }
    for (const entry of entries) {
      const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (skip(relativePath, entry)) continue;
      const absolute = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Symlink "${relativePath}" is not allowed in a backup.`);
      if (entry.isDirectory()) {
        await visit(absolute, relativePath);
      } else if (entry.isFile()) {
        files.push({ absolute, relative: relativePath });
      } else {
        throw new Error(`"${relativePath}" is not a regular file.`);
      }
    }
  }
  await visit(root, '');
  return files;
}

function summarizeRegistry(registry) {
  const apps = Object.values(registry?.apps || {});
  return {
    apps: apps.length,
    deployments: apps.reduce((total, app) => total + (app.deployments?.length || 0), 0),
  };
}

function missingFromRegistry(registry, files) {
  const present = new Set(files.map((file) => file.path || file.relative));
  const missing = [];
  for (const app of Object.values(registry?.apps || {})) {
    for (const deployment of app.deployments || []) {
      const entry = deployment.entry || 'index.html';
      const relativePath = safeRelative(`apps/${app.id}/deployments/${deployment.version}/${entry}`);
      if (!present.has(relativePath)) {
        missing.push({ app: app.id, version: deployment.version, entry, path: relativePath });
      }
    }
  }
  return missing;
}

function missingFromIndex(index, files) {
  const present = new Set(files.map((file) => file.path || file.relative));
  const missing = [];
  for (const entry of Object.values(index?.files || {})) {
    const relativePath = `storage/objects/${entry.sha256}.blob`;
    if (!present.has(relativePath)) missing.push({ key: entry.key, sha256: entry.sha256, path: relativePath });
  }
  return missing;
}

/**
 * Persist the non-secret server settings used to rebuild an installation.
 * The administrator token is intentionally not written here.
 */
export async function writeServerConfig(dataDir, { host, port, quotaBytes, serverVersion = null }) {
  const file = join(dataDir, 'config.json');
  const previous = await readJson(file, null);
  const now = new Date().toISOString();
  const config = {
    format: CONFIG_FORMAT,
    version: 1,
    createdAt: previous?.createdAt || now,
    updatedAt: now,
    host,
    port,
    quotaBytes,
    serverVersion,
    adminTokenIncluded: false,
    adminTokenSource: 'TGG_ADMIN_TOKEN on restore',
  };
  await writeJsonAtomic(file, config);
  return config;
}

/** Inventory a backup directory without re-hashing every object. */
export async function listBackups(destinationRoot) {
  const root = resolve(destinationRoot);
  const entries = await fs.readdir(root, { withFileTypes: true }).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const backups = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(PARTIAL_PREFIX)) continue;
    const manifest = await readJson(join(root, entry.name, 'manifest.json'), null).catch(() => null);
    if (manifest?.format !== BACKUP_FORMAT) continue;
    backups.push({
      id: manifest.id || entry.name,
      path: join(root, entry.name),
      createdAt: manifest.createdAt,
      files: manifest.files?.length || 0,
      bytes: manifest.bytes || 0,
      apps: manifest.counts?.apps || 0,
      deployments: manifest.counts?.deployments || 0,
      storageFiles: manifest.counts?.storageFiles || 0,
      storageObjects: manifest.counts?.storageObjects || 0,
      warnings: manifest.warnings || { missingDeployments: [], missingObjects: [] },
    });
  }
  return backups.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

/** Verify every file in a backup and every registry/storage reference it carries. */
export async function verifyBackup(source) {
  const root = resolve(source);
  const manifest = await readJson(join(root, 'manifest.json'), null);
  if (!manifest) throw new Error('Backup has no manifest.json.');
  if (manifest.format !== BACKUP_FORMAT) throw new Error('This is not a TGG Server full backup.');
  if (manifest.version !== BACKUP_VERSION) throw new Error(`Unsupported backup version ${manifest.version}.`);
  if (!Array.isArray(manifest.files)) throw new Error('Backup manifest has no file list.');

  const missingFiles = [];
  const hashMismatches = [];
  const seen = new Set();
  for (const file of manifest.files) {
    const relativePath = safeRelative(file.path);
    if (relativePath !== file.path) throw new Error(`Backup path "${file.path}" is not normalised.`);
    if (seen.has(relativePath)) throw new Error(`Backup lists "${relativePath}" twice.`);
    seen.add(relativePath);
    const absolute = resolve(root, relativePath);
    if (!isInside(root, absolute)) throw new Error(`Backup path "${file.path}" escapes the backup.`);
    const stat = await fs.lstat(absolute).catch(() => null);
    if (!stat?.isFile()) {
      missingFiles.push({ path: relativePath, reason: 'missing' });
      continue;
    }
    if (stat.size !== file.size) {
      hashMismatches.push({ path: relativePath, expected: file.sha256, actual: null, reason: 'size' });
      continue;
    }
    const actual = await hashFile(absolute);
    if (actual.sha256 !== file.sha256) {
      hashMismatches.push({ path: relativePath, expected: file.sha256, actual: actual.sha256, reason: 'sha256' });
    }
  }

  const registry = await readJson(join(root, 'apps.json'), null);
  const index = await readJson(join(root, 'storage', 'index.json'), null);
  if (!registry) missingFiles.push({ path: 'apps.json', reason: 'registry missing' });
  if (!index) missingFiles.push({ path: 'storage/index.json', reason: 'storage index missing' });
  const missingDeployments = registry ? missingFromRegistry(registry, manifest.files) : [];
  const missingObjects = index ? missingFromIndex(index, manifest.files) : [];
  const ok = missingFiles.length === 0 && hashMismatches.length === 0
    && missingDeployments.length === 0 && missingObjects.length === 0;

  return {
    ok,
    path: root,
    manifest,
    filesChecked: manifest.files.length,
    missingFiles,
    hashMismatches,
    missingDeployments,
    missingObjects,
  };
}

async function acquireBackupLock(root) {
  const lock = join(root, LOCK_FILE);
  try {
    await fs.writeFile(lock, JSON.stringify({ pid: process.pid, createdAt: new Date().toISOString() }), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code === 'EEXIST') {
      let stale = false;
      const stat = await fs.stat(lock).catch(() => null);
      if (!stat) stale = true;
      else if (Date.now() - stat.mtimeMs > LOCK_STALE_MS) stale = true;
      else {
        let info = null;
        try { info = JSON.parse(await fs.readFile(lock, 'utf8')); } catch { /* unreadable lock stays authoritative */ }
        if (Number.isInteger(info?.pid) && info.pid > 0) {
          try {
            process.kill(info.pid, 0);
          } catch (killError) {
            if (killError.code === 'ESRCH') stale = true;
          }
        }
      }
      if (stale) {
        await fs.rm(lock, { force: true });
        return acquireBackupLock(root);
      }
      const busy = new Error('Another backup is already running for this destination.');
      busy.code = 'TGG_BACKUP_BUSY';
      throw busy;
    }
    throw error;
  }
  return async () => { await fs.rm(lock, { force: true }); };
}

async function prune(root, retain) {
  if (!Number.isInteger(retain) || retain < 1) return [];
  const backups = await listBackups(root);
  const remove = backups.slice(retain);
  for (const backup of remove) {
    await fs.rm(backup.path, { recursive: true, force: true });
  }
  return remove.map((backup) => backup.path);
}

/**
 * Create a verified full backup. `destinationRoot` defaults to
 * `<dataDir>/backups`. `retain` keeps the newest N complete backups.
 */
export async function createFullBackup({
  dataDir,
  destinationRoot = join(dataDir, BACKUP_DIRECTORY),
  retain = RETENTION_DEFAULT,
} = {}) {
  if (!dataDir) throw new Error('createFullBackup needs a dataDir.');
  const source = resolve(dataDir);
  const root = resolve(destinationRoot);
  await fs.mkdir(root, { recursive: true });
  const unlock = await acquireBackupLock(root);
  try {
    const entries = [];
    const addFile = async (relativePath, { required = false } = {}) => {
      const absolute = join(source, relativePath);
      const stat = await fs.lstat(absolute).catch(() => null);
      if (!stat?.isFile()) {
        if (required) throw new Error(`Backup source is missing ${relativePath}.`);
        return;
      }
      entries.push({ absolute, relative: safeRelative(relativePath) });
    };
    const addTree = async (relativePath, options = {}) => {
      const absolute = join(source, relativePath);
      const deeply = await walk(absolute, options);
      for (const file of deeply) entries.push({ absolute: file.absolute, relative: safeRelative(`${relativePath}/${file.relative}`) });
    };

    await addFile('config.json');
    await addFile('apps.json', { required: true });
    await addTree('apps', {
      skip: (relativePath) => {
        const segments = relativePath.split('/');
        // Only the app-level staging/trash directories and journal are
        // transient; a deployment version may legitimately be named "trash".
        return segments[1] === 'staging'
          || segments[1] === 'trash'
          || (segments.length === 2 && segments[1] === 'retention.json');
      },
    });
    await addFile('storage/index.json', { required: true });
    await addTree('storage/objects');
    await addTree('storage/uploads', { skip: (relativePath) => relativePath.endsWith('.tmp') });

    const unique = [...new Map(entries.map((entry) => [entry.relative, entry])).values()]
      .sort((a, b) => a.relative.localeCompare(b.relative));

    const id = `tgg-server-backup-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 6)}`;
    const partial = join(root, `${PARTIAL_PREFIX}${id}`);
    const target = join(root, id);
    try {
      await fs.mkdir(partial, { recursive: true });
      const files = [];
      let bytes = 0;
      for (const entry of unique) {
        const destination = join(partial, entry.relative);
        if (!isInside(partial, destination)) throw new Error(`Backup path "${entry.relative}" escapes its destination.`);
        await fs.mkdir(dirname(destination), { recursive: true });
        const digest = await hashFile(entry.absolute);
        await fs.copyFile(entry.absolute, destination);
        files.push({ path: entry.relative, size: digest.size, sha256: digest.sha256 });
        bytes += digest.size;
      }

      const registry = await readJson(join(source, 'apps.json'), { version: 1, apps: {} });
      const index = await readJson(join(source, 'storage/index.json'), { version: 1, files: {} });
      const missingDeployments = missingFromRegistry(registry, files);
      const missingObjects = missingFromIndex(index, files);
      const counts = {
        ...summarizeRegistry(registry),
        storageFiles: Object.keys(index.files || {}).length,
        storageObjects: new Set(Object.values(index.files || {}).map((entry) => entry.sha256)).size,
      };
      const manifest = {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        id,
        createdAt: new Date().toISOString(),
        bytes,
        files: files.length,
        counts,
        warnings: { missingDeployments, missingObjects },
        included: ['config.json', 'apps.json', 'apps/<id>/deployments', 'storage/index.json', 'storage/objects', 'storage/uploads'],
        excluded: ['admin.token', 'backups', 'apps/<id>/staging', 'apps/<id>/trash', 'apps/<id>/retention.json'],
        indexSha256: files.find((file) => file.path === 'storage/index.json')?.sha256 || null,
        files,
      };
      await writeJsonAtomic(join(partial, 'manifest.json'), manifest);
      const verification = await verifyBackup(partial);
      if (!verification.ok) {
        throw new Error(`Backup verification failed: ${JSON.stringify({
          missingFiles: verification.missingFiles,
          hashMismatches: verification.hashMismatches,
          missingDeployments: verification.missingDeployments,
          missingObjects: verification.missingObjects,
        })}`);
      }
      await fs.rename(partial, target);
      const removed = await prune(root, retain);
      return { destination: target, manifest, verification, removed, warnings: manifest.warnings };
    } catch (error) {
      await fs.rm(partial, { recursive: true, force: true });
      throw error;
    }
  } finally {
    await unlock();
  }
}

/**
 * Restore a verified backup into a brand-new directory. The live directory is
 * never a valid target, and an existing target is refused rather than merged.
 */
export async function restoreFullBackup({ source, target, liveDir = null } = {}) {
  if (!source || !target) throw new Error('restoreFullBackup needs a source and a target.');
  const backup = resolve(source);
  const destination = resolve(target);
  const verification = await verifyBackup(backup);
  if (!verification.ok) {
    const error = new Error('Backup verification failed; restore was not started.');
    error.code = 'TGG_BACKUP_INVALID';
    error.report = verification;
    throw error;
  }
  if (liveDir) {
    const live = resolve(liveDir);
    if (destination === live || isInside(live, destination) || isInside(destination, live)) {
      const error = new Error('Restore target must be a separate directory outside the live data directory.');
      error.code = 'TGG_RESTORE_TARGET';
      throw error;
    }
  }
  if (isInside(backup, destination) || isInside(destination, backup)) {
    const error = new Error('Restore target must not overlap the backup directory.');
    error.code = 'TGG_RESTORE_TARGET';
    throw error;
  }
  const existing = await fs.lstat(destination).catch(() => null);
  if (existing) {
    const error = new Error(`Restore target "${destination}" already exists; choose a new directory.`);
    error.code = 'TGG_RESTORE_TARGET';
    throw error;
  }
  await fs.mkdir(dirname(destination), { recursive: true });
  const staging = `${destination}.restore-${randomUUID().slice(0, 6)}`;
  try {
    await fs.mkdir(staging, { recursive: true });
    for (const file of verification.manifest.files) {
      const relativePath = safeRelative(file.path);
      const from = join(backup, relativePath);
      const to = join(staging, relativePath);
      if (!isInside(staging, to)) throw new Error(`Restore path "${relativePath}" escapes its target.`);
      await fs.mkdir(dirname(to), { recursive: true });
      await fs.copyFile(from, to);
    }
    await fs.copyFile(join(backup, 'manifest.json'), join(staging, 'manifest.json'));
    const staged = await verifyBackup(staging);
    if (!staged.ok) {
      const error = new Error('Restored files failed their own integrity check.');
      error.code = 'TGG_BACKUP_INVALID';
      error.report = staged;
      throw error;
    }

    // Upload session records store the part path. Rewrite it into the restored
    // tree so a later append can never touch the live installation's uploads.
    const uploadsDir = join(staging, 'storage', 'uploads');
    const uploadFiles = await fs.readdir(uploadsDir, { withFileTypes: true }).catch(() => []);
    for (const entry of uploadFiles) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const record = await readJson(join(uploadsDir, entry.name), null);
      if (!record?.id) continue;
      const part = join(uploadsDir, `${record.id}.part`);
      const partStat = await fs.stat(part).catch(() => null);
      record.part = part;
      if (partStat) record.offset = partStat.size;
      await writeJsonAtomic(join(uploadsDir, entry.name), record);
    }
    // The copied manifest describes the source paths; the restored tree has
    // path-normalised upload records, so do not leave a stale manifest behind.
    await fs.rm(join(staging, 'manifest.json'), { force: true });

    const config = await readJson(join(staging, 'config.json'), null);
    const storage = await new LocalStorage({
      dataDir: staging,
      quotaBytes: Number(config?.quotaBytes) || 10 * 1024 ** 3,
    }).init();
    const deploy = await new DeploymentEngine({ dataDir: staging }).init();
    const apps = [];
    for (const app of deploy.listApps()) {
      apps.push({ id: app.id, name: app.name, current: app.current, health: await deploy.health(app.id) });
    }
    const unhealthy = apps.filter((app) => !app.health.ok);
    if (unhealthy.length) {
      const error = new Error(`Restored applications failed health checks: ${unhealthy.map((app) => app.id).join(', ')}`);
      error.code = 'TGG_BACKUP_INVALID';
      throw error;
    }
    const usage = await storage.usage();
    const missingObjects = [];
    for (const entry of storage.list()) {
      if (!await storage.stat(entry.key)) missingObjects.push(entry.key);
    }
    if (missingObjects.length) {
      const error = new Error(`Restored storage is missing ${missingObjects.length} object(s).`);
      error.code = 'TGG_BACKUP_INVALID';
      throw error;
    }

    await fs.rename(staging, destination);
    return {
      restored: true,
      target: destination,
      backup: verification.manifest,
      apps,
      storage: usage,
      filesChecked: staged.filesChecked,
    };
  } catch (error) {
    await fs.rm(staging, { recursive: true, force: true });
    throw error;
  }
}

export { BACKUP_DIRECTORY, CONFIG_FORMAT, RETENTION_DEFAULT };
