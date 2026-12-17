import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const projectName = (value) => {
  const name = String(value || 'tgg-os').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  if (!name) throw new Error('Invalid TGG project name');
  return name;
};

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

export function createDeployRuntime({
  root = process.env.TGG_DEPLOY_DATA || path.join(process.cwd(), '.tgg-deploy-data'),
  defaultProject = process.env.TGG_DEPLOY_DEFAULT_PROJECT || 'tgg-os',
} = {}) {
  const data = path.resolve(root);
  const projectsRoot = path.join(data, 'projects');
  const legacyReleases = path.join(data, 'releases');
  const legacyCurrent = path.join(data, 'current.json');
  const fallbackProject = projectName(defaultProject);
  let mutationQueue = Promise.resolve();

  const projectRoot = (project) => path.join(projectsRoot, projectName(project));
  const projectReleases = (project) => path.join(projectRoot(project), 'releases');
  const projectCurrent = (project) => path.join(projectRoot(project), 'current.json');
  const projectJournal = (project) => path.join(projectRoot(project), 'journal.jsonl');

  function exclusive(operation) {
    const result = mutationQueue.then(operation);
    mutationQueue = result.catch(() => {});
    return result;
  }

  async function readCurrent(project) {
    const name = projectName(project);
    const current = await readJson(projectCurrent(name));
    if (current) return current;
    const legacy = await readJson(legacyCurrent);
    if (legacy && projectName(legacy.project || fallbackProject) === name) return legacy;
    return null;
  }

  async function releaseDirectory(project, releaseId) {
    if (!releaseId || path.basename(releaseId) !== releaseId) throw new Error('Invalid release identifier');
    const currentPath = path.join(projectReleases(project), releaseId);
    try { await fs.access(currentPath); return currentPath; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const legacyPath = path.join(legacyReleases, releaseId);
    const legacy = await readJson(path.join(legacyPath, 'release.json'));
    if (legacy && projectName(legacy.project || fallbackProject) === projectName(project)) return legacyPath;
    throw new Error('Release does not exist for this TGG project');
  }

  async function readEvents(project) {
    try {
      return (await fs.readFile(projectJournal(project), 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line));
    } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  }

  async function journal(project, event) {
    await fs.mkdir(projectRoot(project), { recursive: true });
    await fs.appendFile(projectJournal(project), JSON.stringify({ at: new Date().toISOString(), project: projectName(project), ...event }) + '\n', { mode: 0o600 });
  }

  async function list(project) {
    const name = projectName(project);
    const result = [];
    for (const rootPath of [projectReleases(name), legacyReleases]) {
      let entries;
      try { entries = await fs.readdir(rootPath, { withFileTypes: true }); }
      catch (error) { if (error.code === 'ENOENT') continue; throw error; }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const release = await readJson(path.join(rootPath, entry.name, 'release.json'));
        if (release && release.releaseId === entry.name && projectName(release.project || fallbackProject) === name && !result.some((item) => item.releaseId === release.releaseId)) result.push(release);
      }
    }
    return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async function listProjects() {
    const names = new Set([fallbackProject]);
    try {
      for (const entry of await fs.readdir(projectsRoot, { withFileTypes: true })) if (entry.isDirectory()) names.add(projectName(entry.name));
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    try {
      for (const entry of await fs.readdir(legacyReleases, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const release = await readJson(path.join(legacyReleases, entry.name, 'release.json'));
        if (release?.project) names.add(projectName(release.project));
      }
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    return Promise.all([...names].sort().map(async (project) => {
      const current = await readCurrent(project);
      return { project, current, releaseCount: (await list(project)).length };
    }));
  }

  async function status(project = fallbackProject) {
    const name = projectName(project);
    const [current, releases] = await Promise.all([readCurrent(name), list(name)]);
    let events = [];
    let auditJournalStatus = 'OK';
    try { events = await readEvents(name); }
    catch { auditJournalStatus = 'UNAVAILABLE'; }
    return {
      schema: 'tgg.deploy.runtime-status.v2',
      authority: 'TGG',
      engine: 'TGG Native Deploy',
      mode: 'self-hosted-filesystem',
      project: name,
      current,
      releaseCount: releases.length,
      lastEvent: events.at(-1) || null,
      auditJournalStatus,
    };
  }

  async function deploy({ artifactPath, project = fallbackProject, expectedSha256, label = 'production' } = {}) {
    return exclusive(async () => {
      if (!artifactPath) throw new Error('artifactPath is required');
      const name = projectName(project);
      const measured = await hashArtifact(path.resolve(artifactPath));
      if (expectedSha256 && measured.sha256 !== expectedSha256.toLowerCase()) throw new Error('Artifact digest mismatch');
      const releaseId = `${name}-${Date.now()}-${measured.sha256.slice(0, 12)}-${crypto.randomBytes(3).toString('hex')}`;
      const releasePath = path.join(projectReleases(name), releaseId);
      const sitePath = path.join(releasePath, 'site');
      await fs.mkdir(projectReleases(name), { recursive: true });
      await fs.mkdir(releasePath);
      let activated = false;
      try {
        await fs.cp(path.resolve(artifactPath), sitePath, { recursive: true, errorOnExist: true, dereference: false });
        const copied = await hashArtifact(sitePath);
        if (copied.sha256 !== measured.sha256) throw new Error('Copied release digest mismatch');
        const previous = await readCurrent(name);
        const release = {
          schema: 'tgg.deploy.release.v2',
          authority: 'TGG',
          project: name,
          releaseId,
          label: String(label || 'production').slice(0, 64),
          artifactSha256: measured.sha256,
          files: measured.files,
          bytes: measured.bytes,
          createdAt: new Date().toISOString(),
          previousReleaseId: previous?.releaseId || null,
          state: 'READY',
        };
        await atomicJson(path.join(releasePath, 'release.json'), release);
        await atomicJson(projectCurrent(name), release);
        activated = true;
        let warning;
        try { await journal(name, { type: 'release', releaseId, artifactSha256: measured.sha256, previousReleaseId: release.previousReleaseId }); }
        catch { warning = 'RELEASE_ACTIVE_BUT_AUDIT_JOURNAL_WRITE_FAILED'; }
        return { ok: true, release, ...(warning ? { warning } : {}) };
      } catch (error) {
        if (!activated) await fs.rm(releasePath, { recursive: true, force: true });
        throw error;
      }
    });
  }

  async function verifyRelease({ project = fallbackProject, releaseId } = {}) {
    const name = projectName(project);
    const current = releaseId ? null : await readCurrent(name);
    const id = releaseId || current?.releaseId;
    if (!id) throw new Error('No current release exists for this TGG project');
    const directory = await releaseDirectory(name, id);
    const release = await readJson(path.join(directory, 'release.json'));
    if (!release || release.releaseId !== id || projectName(release.project || fallbackProject) !== name) {
      throw new Error('Release metadata is missing or belongs to another project');
    }
    const measured = await hashArtifact(path.join(directory, 'site'));
    if (measured.sha256 !== release.artifactSha256 || (current && measured.sha256 !== current.artifactSha256)) {
      throw new Error('Release integrity check failed');
    }
    return { ok: true, project: name, releaseId: id, artifactSha256: measured.sha256 };
  }

  async function rollback({ project = fallbackProject, releaseId } = {}) {
    return exclusive(async () => {
      const name = projectName(project);
      const current = await readCurrent(name);
      if (!current) throw new Error('No current release exists for this TGG project');
      const targetId = releaseId || current.previousReleaseId;
      if (!targetId || targetId === current.releaseId || path.basename(targetId) !== targetId) throw new Error('No valid previous release is available');
      const targetPath = await releaseDirectory(name, targetId);
      const target = await readJson(path.join(targetPath, 'release.json'));
      if (!target || target.releaseId !== targetId || projectName(target.project || fallbackProject) !== name) throw new Error('Rollback target is missing or belongs to another project');
      const measured = await hashArtifact(path.join(targetPath, 'site'));
      if (measured.sha256 !== target.artifactSha256) throw new Error('Rollback target integrity check failed');
      await atomicJson(projectCurrent(name), { ...target, state: 'ROLLED_BACK', rolledBackAt: new Date().toISOString(), rollbackFrom: current.releaseId });
      let warning;
      try { await journal(name, { type: 'rollback', releaseId: targetId, fromReleaseId: current.releaseId, artifactSha256: target.artifactSha256 }); }
      catch { warning = 'ROLLBACK_ACTIVE_BUT_AUDIT_JOURNAL_WRITE_FAILED'; }
      return { ok: true, current: await readCurrent(name), ...(warning ? { warning } : {}) };
    });
  }

  async function site(project = fallbackProject) {
    const name = projectName(project);
    const current = await readCurrent(name);
    if (!current) return null;
    const directory = await releaseDirectory(name, current.releaseId);
    const measured = await hashArtifact(path.join(directory, 'site'));
    if (measured.sha256 !== current.artifactSha256) throw new Error('Active release integrity check failed');
    return path.join(directory, 'site');
  }

  return { root: data, defaultProject: fallbackProject, deploy, rollback, status, list, listProjects, site, verifyRelease };
}
