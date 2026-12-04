/**
 * Load an explicitly reviewed Fastlane command allowlist from a private JSON file.
 * This is configuration plumbing, not a CLI auto-discovery mechanism.
 */
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { createTrustedProcessRunner, type TrustedProcessCommand, type TrustedProcessRunnerOptions } from './trusted-process-runner.js';

interface TrustedCommandConfig {
  version: 1;
  commands: TrustedProcessCommand[];
  options?: TrustedProcessRunnerOptions;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Fail closed on symlinks, permissive POSIX modes, unknown keys and malformed commands. */
export async function loadTrustedProcessRunner(configPath: string) {
  if (!configPath.trim()) throw new Error('trusted command config path is required');
  const resolved = path.resolve(configPath);
  const info = await lstat(resolved);
  if (info.isSymbolicLink() || !info.isFile()) throw new Error('trusted command config must be a regular, non-symlink file');
  if (process.platform !== 'win32' && (info.mode & 0o077) !== 0) {
    throw new Error('trusted command config permissions must be owner-only (0600 or stricter)');
  }
  const parsed: unknown = JSON.parse(await readFile(resolved, 'utf8'));
  if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.commands)) {
    throw new Error('trusted command config must contain version: 1 and a commands array');
  }
  const allowedRootKeys = new Set(['version', 'commands', 'options']);
  if (Object.keys(parsed).some((key) => !allowedRootKeys.has(key))) throw new Error('trusted command config contains unknown top-level keys');
  const commands: TrustedProcessCommand[] = parsed.commands.map((entry, index) => {
    if (!isRecord(entry)) throw new Error(`trusted command at index ${index} must be an object`);
    const allowed = new Set(['id', 'executable', 'args', 'cwd', 'env']);
    if (Object.keys(entry).some((key) => !allowed.has(key))) throw new Error(`trusted command at index ${index} contains unknown keys`);
    if (typeof entry.id !== 'string' || typeof entry.executable !== 'string' ||
        typeof entry.cwd !== 'string' || !Array.isArray(entry.args) ||
        !entry.args.every((arg) => typeof arg === 'string') ||
        (entry.env !== undefined && (!isRecord(entry.env) || Object.values(entry.env).some((value) => typeof value !== 'string')))) {
      throw new Error(`trusted command at index ${index} has invalid fields`);
    }
    return {
      id: entry.id,
      executable: entry.executable,
      cwd: entry.cwd,
      args: entry.args as string[],
      ...(entry.env === undefined ? {} : { env: entry.env as Record<string, string> }),
    };
  });
  if (parsed.options !== undefined && !isRecord(parsed.options)) throw new Error('trusted command options must be an object');
  if (isRecord(parsed.options)) {
    const allowedOptions = new Set(['maxOutputBytes', 'killGraceMs']);
    if (Object.keys(parsed.options).some((key) => !allowedOptions.has(key))) {
      throw new Error('trusted command options contain unknown keys');
    }
  }
  const options = parsed.options as TrustedProcessRunnerOptions | undefined;
  return createTrustedProcessRunner(commands, options);
}
