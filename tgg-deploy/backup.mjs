import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const SCHEMA = 'tgg.deploy.backup.v1';

function inside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

async function inventory(root, current = root, result = []) {
  const entries = await fs.readdir(current, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const absolute = path.join(current, entry.name);
    const stat = await fs.lstat(absolute);
    if (stat.isSymbolicLink()) throw new Error('TGG Deploy backups refuse symbolic links');
    if (stat.isDirectory()) await inventory(root, absolute, result);
    else if (stat.isFile()) {
      const relative = path.relative(root, absolute).split(path.sep).join('/');
      const bytes = await fs.readFile(absolute);
      result.push({ path: relative, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
    } else throw new Error('TGG Deploy backups refuse special filesystem entries');
  }
  return result;
}

function validateInventory(actual, expected) {
  if (!Array.isArray(expected) || actual.length !== expected.length) throw new Error('Backup inventory file count does not match');
  const byPath = new Map(expected.map((entry) => [entry.path, entry]));
  if (byPath.size !== expected.length) throw new Error('Backup inventory contains duplicate paths');
  for (const file of actual) {
    const expectedFile = byPath.get(file.path);
    if (!expectedFile || expectedFile.bytes !== file.bytes || expectedFile.sha256 !== file.sha256) {
      throw new Error('Backup integrity check failed: ' + file.path);
    }
    byPath.delete(file.path);
  }
  if (byPath.size) throw new Error('Backup inventory is incomplete');
}

export async function createDeployBackup({ dataDirectory, backupDirectory } = {}) {
  if (!dataDirectory || !backupDirectory) throw new Error('dataDirectory and backupDirectory are required');
  const source = path.resolve(dataDirectory);
  const destination = path.resolve(backupDirectory);
  if (inside(source, destination) || inside(destination, source)) throw new Error('Backup and live data directories must not contain one another');
  const sourceStat = await fs.stat(source);
  if (!sourceStat.isDirectory()) throw new Error('TGG Deploy data directory must be a directory');
  const manifestFiles = await inventory(source);
  if (!manifestFiles.length) throw new Error('TGG Deploy data directory is empty');
  await fs.mkdir(path.dirname(destination), { recursive: true });
  const temporary = destination + '.tmp-' + process.pid + '-' + crypto.randomBytes(5).toString('hex');
  try {
    await fs.mkdir(temporary);
    const payload = path.join(temporary, 'payload');
    await fs.cp(source, payload, { recursive: true, errorOnExist: true, dereference: false });
    const copied = await inventory(payload);
    validateInventory(copied, manifestFiles);
    const manifest = {
      schema: SCHEMA,
      authority: 'TGG',
      createdAt: new Date().toISOString(),
      fileCount: manifestFiles.length,
      totalBytes: manifestFiles.reduce((sum, file) => sum + file.bytes, 0),
      files: manifestFiles,
    };
    await fs.writeFile(path.join(temporary, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { mode: 0o600 });
    await fs.rename(temporary, destination);
    return { ok: true, backupDirectory: destination, fileCount: manifest.fileCount, totalBytes: manifest.totalBytes };
  } catch (error) {
    await fs.rm(temporary, { recursive: true, force: true });
    throw error;
  }
}

export async function verifyDeployBackup({ backupDirectory } = {}) {
  if (!backupDirectory) throw new Error('backupDirectory is required');
  const root = path.resolve(backupDirectory);
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'manifest.json'), 'utf8'));
  if (manifest.schema !== SCHEMA || manifest.authority !== 'TGG') throw new Error('Unsupported TGG Deploy backup manifest');
  const payload = path.join(root, 'payload');
  const actual = await inventory(payload);
  validateInventory(actual, manifest.files);
  const totalBytes = actual.reduce((sum, file) => sum + file.bytes, 0);
  if (manifest.fileCount !== actual.length || manifest.totalBytes !== totalBytes) throw new Error('Backup manifest totals do not match');
  return { ok: true, backupDirectory: root, fileCount: actual.length, totalBytes, createdAt: manifest.createdAt };
}

export async function restoreDeployBackup({ backupDirectory, destinationDirectory } = {}) {
  if (!backupDirectory || !destinationDirectory) throw new Error('backupDirectory and destinationDirectory are required');
  const backup = path.resolve(backupDirectory);
  const destination = path.resolve(destinationDirectory);
  if (inside(backup, destination) || inside(destination, backup)) throw new Error('Restore destination and backup directory must not contain one another');
  const verified = await verifyDeployBackup({ backupDirectory: backup });
  try {
    await fs.lstat(destination);
    throw new Error('Restore destination already exists; choose a new empty path');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.cp(path.join(backup, 'payload'), destination, { recursive: true, errorOnExist: true, dereference: false });
  try {
    const restored = await inventory(destination);
    const manifest = JSON.parse(await fs.readFile(path.join(backup, 'manifest.json'), 'utf8'));
    validateInventory(restored, manifest.files);
  } catch (error) {
    await fs.rm(destination, { recursive: true, force: true });
    throw error;
  }
  return { ok: true, destinationDirectory: destination, fileCount: verified.fileCount, totalBytes: verified.totalBytes };
}
