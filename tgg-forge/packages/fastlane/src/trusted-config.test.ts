import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile, chmod } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadTrustedProcessRunner } from './trusted-config.js';

const roots: string[] = [];
async function root() { const value = await mkdtemp(path.join(os.tmpdir(), 'tgg-fastlane-config-')); roots.push(value); return value; }
afterEach(async () => Promise.all(roots.splice(0).map((value) => rm(value, { recursive: true, force: true }))));

describe('trusted process config', () => {
  it('loads a versioned explicit allowlist', async () => {
    const dir = await root();
    const file = path.join(dir, 'commands.json');
    await writeFile(file, JSON.stringify({ version: 1, commands: [{ id: 'verify', executable: process.execPath, args: ['-e', 'process.exit(0)'], cwd: dir }] }));
    await chmod(file, 0o600);
    const runner = await loadTrustedProcessRunner(file);
    await expect(runner({ id: 'job-1', name: 'verify', status: 'queued', priority: 0, createdAt: new Date() })).resolves.toBeUndefined();
  });

  it('rejects unknown config keys rather than silently accepting policy drift', async () => {
    const dir = await root();
    const file = path.join(dir, 'commands.json');
    await writeFile(file, JSON.stringify({ version: 1, commands: [], shell: true }));
    await chmod(file, 0o600);
    await expect(loadTrustedProcessRunner(file)).rejects.toThrow(/unknown top-level keys/);
  });

  it('rejects group-readable POSIX config files', async () => {
    if (process.platform === 'win32') return;
    const dir = await root();
    const file = path.join(dir, 'commands.json');
    await writeFile(file, JSON.stringify({ version: 1, commands: [] }));
    await chmod(file, 0o644);
    await expect(loadTrustedProcessRunner(file)).rejects.toThrow(/owner-only/);
  });

  it('rejects unknown runner options rather than silently accepting policy drift', async () => {
    const dir = await root();
    const file = path.join(dir, 'commands.json');
    await writeFile(file, JSON.stringify({ version: 1, commands: [], options: { shell: true } }));
    await chmod(file, 0o600);
    await expect(loadTrustedProcessRunner(file)).rejects.toThrow(/options contain unknown keys/);
  });
});
