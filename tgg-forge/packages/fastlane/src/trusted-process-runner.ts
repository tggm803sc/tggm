/**
 * Explicitly allowlisted Fastlane process runner.
 *
 * Jobs select a preconfigured command by exact job.name. Executable, argv,
 * working directory and environment are fixed by trusted application config;
 * no job-supplied string is interpreted by a shell.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import type { JobRunner } from './index.js';

export interface TrustedProcessCommand {
  /** Exact Job.name that is permitted to invoke this command. */
  id: string;
  /** Absolute executable path; PATH lookup is intentionally not used. */
  executable: string;
  /** Fixed argv; values are never interpolated from job input. */
  args: string[];
  /** Absolute, pre-approved working directory. */
  cwd: string;
  /** Complete child environment. The parent environment is not inherited. */
  env?: Record<string, string>;
}

export interface TrustedProcessRunnerOptions {
  /** Maximum combined stdout/stderr retained for an error message. */
  maxOutputBytes?: number;
  /** Grace period between SIGTERM and SIGKILL on POSIX. */
  killGraceMs?: number;
}

function assertEnv(env: Record<string, string> | undefined): void {
  for (const [key, value] of Object.entries(env ?? {})) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || key.includes('=') || value.includes('\0')) {
      throw new Error(`invalid trusted command environment entry: ${key}`);
    }
  }
}

async function validateCommand(command: TrustedProcessCommand): Promise<void> {
  if (!command.id.trim() || !path.isAbsolute(command.executable) || !path.isAbsolute(command.cwd)) {
    throw new Error('trusted commands require a non-empty id and absolute executable/cwd paths');
  }
  if (command.args.some((arg) => typeof arg !== 'string' || arg.includes('\0'))) {
    throw new Error(`trusted command ${command.id} contains an invalid argument`);
  }
  assertEnv(command.env);
  const [executable, cwd] = await Promise.all([stat(command.executable), stat(command.cwd)]);
  if (!executable.isFile()) throw new Error(`trusted executable is not a regular file: ${command.id}`);
  if (!cwd.isDirectory()) throw new Error(`trusted working directory is not a directory: ${command.id}`);
}

function terminateTree(child: ChildProcess, graceMs: number): void {
  if (!child.pid || child.exitCode !== null || child.killed) return;
  if (process.platform === 'win32') {
    // taskkill is invoked directly with fixed arguments and shell:false.
    // A bounded fallback still terminates the root process if taskkill is
    // missing, denied, or unexpectedly stalls.
    const root = process.env.SystemRoot ?? 'C:\\Windows';
    const killer = spawn(path.join(root, 'System32', 'taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'], {
      shell: false,
      windowsHide: true,
      stdio: 'ignore',
    });
    const fallback = (): void => {
      clearTimeout(fallbackTimer);
      if (child.exitCode === null && !child.killed) child.kill();
    };
    const fallbackTimer = setTimeout(fallback, Math.max(graceMs, 1_000));
    fallbackTimer.unref?.();
    killer.once('error', fallback);
    killer.once('close', (code) => {
      if (code !== 0) fallback();
      else clearTimeout(fallbackTimer);
    });
    child.once('close', () => clearTimeout(fallbackTimer));
    return;
  }
  try { process.kill(-child.pid, 'SIGTERM'); } catch { child.kill('SIGTERM'); }
  const timer = setTimeout(() => {
    if (child.exitCode !== null) return;
    try { process.kill(-child.pid!, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
  }, graceMs);
  timer.unref?.();
  child.once('close', () => clearTimeout(timer));
}

/**
 * Build a runner that can execute only the explicitly configured commands.
 * Configure this only in a trusted local/CI host after reviewing executable,
 * arguments, cwd and environment. It does not provide identity/authentication.
 */
export function createTrustedProcessRunner(
  commands: readonly TrustedProcessCommand[],
  options: TrustedProcessRunnerOptions = {},
): JobRunner {
  const maxOutputBytes = options.maxOutputBytes ?? 64 * 1024;
  const killGraceMs = options.killGraceMs ?? 1_000;
  if (!Number.isInteger(maxOutputBytes) || maxOutputBytes < 0) {
    throw new RangeError('maxOutputBytes must be a non-negative integer');
  }
  if (!Number.isInteger(killGraceMs) || killGraceMs < 1) {
    throw new RangeError('killGraceMs must be a positive integer');
  }
  const byId = new Map<string, TrustedProcessCommand>();
  for (const command of commands) {
    if (byId.has(command.id)) throw new Error(`duplicate trusted command id: ${command.id}`);
    byId.set(command.id, command);
  }

  return async (job, signal) => {
    const command = byId.get(job.name);
    if (!command) throw new Error(`no trusted process command configured for job: ${job.name}`);
    if (signal?.aborted) throw new Error('trusted process job was aborted before launch');
    await validateCommand(command);
    if (signal?.aborted) throw new Error('trusted process job was aborted before launch');

    await new Promise<void>((resolve, reject) => {
      let output = '';
      let outputBytes = 0;
      let spawnError: Error | undefined;
      const child = spawn(command.executable, command.args, {
        cwd: command.cwd,
        env: { ...(command.env ?? {}) },
        shell: false,
        detached: process.platform !== 'win32',
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      const collect = (chunk: Buffer): void => {
        if (outputBytes >= maxOutputBytes) return;
        const remaining = maxOutputBytes - outputBytes;
        const kept = chunk.subarray(0, remaining);
        output += kept.toString('utf8');
        outputBytes += kept.byteLength;
      };
      child.stdout?.on('data', collect);
      child.stderr?.on('data', collect);

      const onAbort = (): void => terminateTree(child, killGraceMs);
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) onAbort();

      child.once('error', (error) => { spawnError = error; });
      child.once('close', (code, closeSignal) => {
        signal?.removeEventListener('abort', onAbort);
        if (spawnError) reject(spawnError);
        else if (signal?.aborted) reject(new Error('trusted process was aborted'));
        else if (code !== 0) {
          const detail = output ? `: ${output.trim()}` : '';
          reject(new Error(`trusted process exited with code ${String(code)} signal ${String(closeSignal)}${detail}`));
        } else resolve();
      });
    });
  };
}
