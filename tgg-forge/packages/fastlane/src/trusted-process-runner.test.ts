import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { submitJob } from './index.js';
import { createTrustedProcessRunner } from './trusted-process-runner.js';

describe('createTrustedProcessRunner', () => {
  it('runs only a preconfigured command without invoking a shell', async () => {
    const job = await submitJob('smoke');
    const runner = createTrustedProcessRunner([{
      id: 'smoke',
      executable: process.execPath,
      args: ['-e', 'process.stdout.write("trusted-ok")'],
      cwd: process.cwd(),
    }]);
    await expect(runner(job)).resolves.toBeUndefined();
  });

  it('rejects unknown job names and duplicate command identifiers', async () => {
    const runner = createTrustedProcessRunner([]);
    await expect(runner(await submitJob('unlisted'))).rejects.toThrow(/no trusted process command/);
    expect(() => createTrustedProcessRunner([
      { id: 'same', executable: process.execPath, args: [], cwd: process.cwd() },
      { id: 'same', executable: process.execPath, args: [], cwd: process.cwd() },
    ])).toThrow(/duplicate trusted command/);
  });

  it('rejects invalid paths and environment keys before launch', async () => {
    const badPath = createTrustedProcessRunner([{
      id: 'bad', executable: 'node', args: [], cwd: process.cwd(),
    }]);
    await expect(badPath(await submitJob('bad'))).rejects.toThrow(/absolute executable/);
    const badEnv = createTrustedProcessRunner([{
      id: 'bad-env', executable: process.execPath, args: [], cwd: process.cwd(),
      env: { 'BAD=KEY': 'value' },
    }]);
    await expect(badEnv(await submitJob('bad-env'))).rejects.toThrow(/invalid trusted command environment/);
  });

  it('reports non-zero exit codes and bounds captured output', async () => {
    const job = await submitJob('fail');
    const runner = createTrustedProcessRunner([{
      id: 'fail',
      executable: process.execPath,
      args: ['-e', 'process.stderr.write("x".repeat(200)); process.exit(7)'],
      cwd: process.cwd(),
    }], { maxOutputBytes: 32 });
    await expect(runner(job)).rejects.toThrow(/code 7/);
  });

  it.skipIf(process.platform !== 'win32')('terminates the Windows process tree when aborted', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'tgg-fastlane-windows-tree-'));
    const pidFile = path.join(root, 'child.pid');
    try {
      const job = await submitJob('windows-tree');
      const script = [
        "const { spawn } = require('node:child_process');",
        "const { writeFileSync } = require('node:fs');",
        "const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true });",
        "writeFileSync(process.argv[1], String(child.pid));",
        "setInterval(() => {}, 1000);",
      ].join('');
      const runner = createTrustedProcessRunner([{
        id: 'windows-tree', executable: process.execPath, args: ['-e', script, pidFile], cwd: root,
      }], { killGraceMs: 100 });
      const controller = new AbortController();
      const execution = runner(job, controller.signal);
      const started = Date.now();
      while (Date.now() - started < 2_000) {
        try { await readFile(pidFile, 'utf8'); break; } catch { await new Promise((resolve) => setTimeout(resolve, 10)); }
      }
      const childPid = Number(await readFile(pidFile, 'utf8'));
      controller.abort();
      await expect(execution).rejects.toThrow(/aborted/);
      let alive = true;
      const deadline = Date.now() + 2_000;
      while (alive && Date.now() < deadline) {
        try { process.kill(childPid, 0); await new Promise((resolve) => setTimeout(resolve, 25)); }
        catch { alive = false; }
      }
      expect(alive).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it.skipIf(process.platform === 'win32')('terminates the process group when aborted', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'tgg-fastlane-runner-'));
    const pidFile = path.join(root, 'child.pid');
    try {
      const job = await submitJob('tree');
      const script = [
        "import { spawn } from 'node:child_process';",
        "import { writeFileSync } from 'node:fs';",
        "const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });",
        "writeFileSync(process.argv[1], String(child.pid));",
        "setInterval(() => {}, 1000);",
      ].join('');
      const runner = createTrustedProcessRunner([{
        id: 'tree', executable: process.execPath, args: ['--input-type=module', '-e', script, pidFile], cwd: root,
      }], { killGraceMs: 100 });
      const controller = new AbortController();
      const execution = runner(job, controller.signal);
      const started = Date.now();
      while (Date.now() - started < 2_000) {
        try { await readFile(pidFile, 'utf8'); break; } catch { await new Promise((resolve) => setTimeout(resolve, 10)); }
      }
      const childPid = Number(await readFile(pidFile, 'utf8'));
      controller.abort();
      await expect(execution).rejects.toThrow(/aborted/);
      expect(() => process.kill(childPid, 0)).toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
