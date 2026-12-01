import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const digest = (value) => crypto.createHash('sha256').update(value).digest('hex');

async function walkFiles(root, current = root, result = []) {
  const entries = await fs.readdir(current, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const absolute = path.join(current, entry.name);
    const stat = await fs.lstat(absolute);
    if (stat.isSymbolicLink()) throw new Error('Symbolic links are forbidden in deploy artifacts');
    if (stat.isDirectory()) await walkFiles(root, absolute, result);
    else if (stat.isFile()) result.push({ absolute, relative: path.relative(root, absolute).split(path.sep).join('/') });
    else throw new Error('Unsupported deploy artifact entry');
  }
  return result;
}

export async function hashArtifact(directory) {
  const root = path.resolve(directory);
  const stat = await fs.stat(root);
  if (!stat.isDirectory()) throw new Error('Deploy artifact must be a directory');
  const files = await walkFiles(root);
  if (!files.length) throw new Error('Artifact is empty');
  const hash = crypto.createHash('sha256');
  let bytes = 0;
  for (const file of files) {
    const content = await fs.readFile(file.absolute);
    hash.update(file.relative).update('\0').update(String(content.length)).update('\0').update(content).update('\0');
    bytes += content.length;
  }
  return { sha256: hash.digest('hex'), files: files.length, bytes };
}

async function readJson(file, fallback = null) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}

async function atomicJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${crypto.randomBytes(5).toString('hex')}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  await fs.rename(temporary, file);
}

export function createDeployRuntime({ root = process.env.TGG_DEPLOY_DATA || path.join(process.cwd(), '.tgg-deploy-data') } = {}) {
  const data = path.resolve(root);
  const releases = path.join(data, 'releases');
  const currentFile = path.join(data, 'current.json');
  const journalFile = path.join(data, 'journal.jsonl');
  let mutationQueue = Promise.resolve();

  function exclusive(operation) {
    const result = mutationQueue.then(operation);
    mutationQueue = result.catch(() => {});
    return result;
  }

  async function readEvents() {
    try {
      return (await fs.readFile(journalFile, 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  async function journal(event) {
    await fs.mkdir(data, { recursive: true });
    await fs.appendFile(journalFile, JSON.stringify({ at: new Date().toISOString(), ...event }) + '\n', { mode: 0o600 });
  }

  async function list() {
    let entries;
    try { entries = await fs.readdir(releases, { withFileTypes: true }); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; }
    const result = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const release = await readJson(path.join(releases, entry.name, 'release.json'));
      if (release && release.releaseId === entry.name) result.push(release);
    }
    return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async function status() {
    const [current, releaseList] = await Promise.all([readJson(currentFile), list()]);
    let events = [];
    let auditJournalStatus = 'OK';
    try { events = await readEvents(); }
    catch { auditJournalStatus = 'UNAVAILABLE'; }
    return {
      schema: 'tgg.deploy.runtime-status.v1',
      authority: 'TGG',
      engine: 'TGG Native Deploy',
      mode: 'self-hosted-filesystem',
      current,
      releaseCount: releaseList.length,
      lastEvent: events.at(-1) || null,
      auditJournalStatus,
    };
  }

  async function deploy({ artifactPath, project = 'tgg-site', expectedSha256, label = 'production' } = {}) {
    return exclusive(async () => {
      if (!artifactPath) throw new Error('artifactPath is required');
      const source = path.resolve(artifactPath);
      const measured = await hashArtifact(source);
      if (expectedSha256 && measured.sha256 !== expectedSha256.toLowerCase()) throw new Error('Artifact digest mismatch');
      const projectName = String(project || 'tgg-site').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'tgg-site';
      const releaseId = `${projectName}-${Date.now()}-${measured.sha256.slice(0, 12)}-${crypto.randomBytes(3).toString('hex')}`;
      const releasePath = path.join(releases, releaseId);
      const sitePath = path.join(releasePath, 'site');
      await fs.mkdir(releases, { recursive: true });
      await fs.mkdir(releasePath);
      let activated = false;
      try {
        await fs.cp(source, sitePath, { recursive: true, errorOnExist: true, dereference: false });
        const copied = await hashArtifact(sitePath);
        if (copied.sha256 !== measured.sha256) throw new Error('Copied release digest mismatch');
        const previous = await readJson(currentFile);
        const release = {
          schema: 'tgg.deploy.release.v1',
          authority: 'TGG',
          releaseId,
          project: projectName,
          label: String(label || 'production').slice(0, 64),
          artifactSha256: measured.sha256,
          files: measured.files,
          bytes: measured.bytes,
          createdAt: new Date().toISOString(),
          previousReleaseId: previous?.releaseId || null,
          state: 'READY',
        };
        await atomicJson(path.join(releasePath, 'release.json'), release);
        await atomicJson(currentFile, release);
        activated = true;
        let auditWarning;
        try {
          await journal({ type: 'release', releaseId, project: projectName, artifactSha256: measured.sha256, previousReleaseId: release.previousReleaseId });
        } catch {
          auditWarning = 'RELEASE_ACTIVE_BUT_AUDIT_JOURNAL_WRITE_FAILED';
        }
        return { ok: true, release, ...(auditWarning ? { warning: auditWarning } : {}) };
      } catch (error) {
        if (!activated) await fs.rm(releasePath, { recursive: true, force: true });
        throw error;
      }
    });
  }

  async function rollback({ releaseId } = {}) {
    return exclusive(async () => {
      const current = await readJson(currentFile);
      if (!current) throw new Error('No current release exists; rollback is unavailable');
      const targetId = releaseId || current.previousReleaseId;
      if (!targetId || targetId === current.releaseId || path.basename(targetId) !== targetId) {
        throw new Error('No valid previous release is available');
      }
      const targetDirectory = path.join(releases, targetId);
      const target = await readJson(path.join(targetDirectory, 'release.json'));
      if (!target || target.releaseId !== targetId) throw new Error('Rollback target is missing or invalid');
      const measured = await hashArtifact(path.join(targetDirectory, 'site'));
      if (measured.sha256 !== target.artifactSha256) throw new Error('Rollback target integrity check failed');
      await atomicJson(currentFile, {
        ...target,
        state: 'ROLLED_BACK',
        rolledBackAt: new Date().toISOString(),
        rollbackFrom: current.releaseId,
      });
      let auditWarning;
      try { await journal({ type: 'rollback', releaseId: targetId, fromReleaseId: current.releaseId, artifactSha256: target.artifactSha256 }); }
      catch { auditWarning = 'ROLLBACK_ACTIVE_BUT_AUDIT_JOURNAL_WRITE_FAILED'; }
      return { ok: true, current: await readJson(currentFile), ...(auditWarning ? { warning: auditWarning } : {}) };
    });
  }

  async function site() {
    const current = await readJson(currentFile);
    if (!current) return null;
    const directory = path.join(releases, current.releaseId, 'site');
    const measured = await hashArtifact(directory);
    if (measured.sha256 !== current.artifactSha256) throw new Error('Active release integrity check failed');
    return directory;
  }

  return { root: data, deploy, rollback, status, list, site };
}
