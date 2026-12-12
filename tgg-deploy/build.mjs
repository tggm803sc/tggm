import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';

function inside(root, candidate) {
  const rel = path.relative(root, candidate);
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
}

function safeEnvironment(allowed = []) {
  const env = {};
  for (const key of ['PATH','HOME','USERPROFILE','SYSTEMROOT','WINDIR','TEMP','TMP']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  env.CI = 'true';
  env.NODE_ENV = 'production';
  env.npm_config_audit = 'false';
  for (const key of allowed) if (/^[A-Z0-9_]+$/.test(key) && process.env[key] !== undefined) env[key] = process.env[key];
  return env;
}

export function resolveBuildCommand(command, { platform = process.platform, npmExecPath = process.env.npm_execpath, nodePath = process.execPath } = {}) {
  let [executable, ...args] = command;
  if (platform === 'win32' && executable === 'npm') {
    if (!npmExecPath) throw new Error('On Windows, run TGG Deploy through npm so npm_execpath is available');
    args = [npmExecPath, ...args];
    executable = nodePath;
  }
  return { executable, args };
}

function runStep(command, cwd, timeoutMs, environmentAllowlist = []) {
  if (!Array.isArray(command) || !command.length || command.some((x) => typeof x !== 'string')) {
    throw new Error('Build commands must be non-empty argument arrays');
  }
  return new Promise((resolve, reject) => {
    let resolved;
    try { resolved = resolveBuildCommand(command); }
    catch (error) { return reject(error); }
    const child = spawn(resolved.executable, resolved.args, { cwd, env: safeEnvironment(environmentAllowlist), shell: false, windowsHide: true });
    let stdout = '', stderr = '', settled = false;
    const cap = (current, chunk) => (current + chunk.toString()).slice(-20000);
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      if (!settled) { settled = true; reject(new Error('Build step timed out: ' + resolved.executable)); }
    }, timeoutMs);
    child.stdout.on('data', (chunk) => { stdout = cap(stdout, chunk); });
    child.stderr.on('data', (chunk) => { stderr = cap(stderr, chunk); });
    child.on('error', (error) => {
      clearTimeout(timer);
      if (!settled) { settled = true; reject(error); }
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      if (code !== 0) return reject(new Error(`Build step failed (${code}): ${resolved.executable}\n${stderr || stdout}`));
      resolve({ command, exitCode: code, stdout, stderr });
    });
  });
}

function requiredArtifactPaths(artifact, entries = []) {
  if (!Array.isArray(entries)) throw new Error('Project requiredArtifacts must be an array');
  return entries.map((entry) => {
    if (typeof entry !== 'string' || !entry || entry.split('/').some((segment) => !segment || segment === '.' || segment === '..') ||
        entry.includes('\\') || entry.includes(':') || path.isAbsolute(entry)) {
      throw new Error('Project requiredArtifacts must contain relative artifact file paths');
    }
    return path.join(artifact, entry);
  });
}

export async function buildProject({ projectId, workspaceRoot = process.env.TGG_WORKSPACE_ROOT || path.resolve(process.cwd(), '..'), configPath = path.join(process.cwd(), 'tgg-deploy', 'projects.json'), projectsConfig, runtime } = {}) {
  if (!runtime) throw new Error('A TGG Deploy runtime is required');
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(projectId || '')) throw new Error('Invalid project id');
  const workspace = path.resolve(workspaceRoot);
  const config = projectsConfig || JSON.parse(await fs.readFile(configPath, 'utf8'));
  const project = config.projects?.[projectId];
  if (!project || project.enabled !== true) throw new Error('Project is not registered and enabled in TGG Deploy');
  const cwd = path.resolve(workspace, project.workingDirectory);
  const artifact = path.resolve(workspace, project.artifactDirectory);
  if (!inside(workspace, cwd) || !inside(workspace, artifact)) throw new Error('Project paths must remain inside TGG_WORKSPACE_ROOT');
  const stat = await fs.stat(cwd);
  if (!stat.isDirectory()) throw new Error('Project working directory is not a directory');
  const timeoutMs = Math.min(Math.max(Number(project.timeoutMs || 900000), 1000), 3600000);
  const environmentAllowlist = project.environmentAllowlist || [];
  if (!Array.isArray(environmentAllowlist) || environmentAllowlist.some((key) => typeof key !== 'string' || !/^[A-Z0-9_]+$/.test(key))) throw new Error('Project environmentAllowlist must contain valid environment variable names');
  const required = requiredArtifactPaths(artifact, project.requiredArtifacts);
  const steps = [];
  if (project.installCommand) steps.push(await runStep(project.installCommand, cwd, timeoutMs, environmentAllowlist));
  if (project.testCommand) steps.push(await runStep(project.testCommand, cwd, timeoutMs, environmentAllowlist));
  steps.push(await runStep(project.buildCommand, cwd, timeoutMs, environmentAllowlist));
  const artifactStat = await fs.stat(artifact);
  if (!artifactStat.isDirectory()) throw new Error('Configured build artifact directory does not exist');
  for (const file of required) {
    const entry = await fs.lstat(file).catch((error) => {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
      throw error;
    });
    if (!entry?.isFile() || entry.size === 0) {
      throw new Error('Required build artifact is missing, empty or not a file: ' + path.relative(artifact, file));
    }
  }
  const result = await runtime.deploy({ artifactPath: artifact, project: projectId, expectedSha256: project.expectedSha256 });
  return { ok: true, project: projectId, buildSteps: steps.map((s) => ({ command: s.command, exitCode: s.exitCode })), deployment: result.release };
}
