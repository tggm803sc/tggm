/**
 * TGG Auto Suite 2027 - command policy (defense in depth).
 * Registered task definitions resolve to a command, then this policy checks
 * the resolved command again: fixed program allowlist, no shell, read-only
 * git/gh, PowerShell -File only, and no execution-policy override.
 */
import path from 'node:path';

const ALLOWED_BASENAMES = new Set(['node', 'node.exe', 'git', 'git.exe', 'gh', 'gh.exe', 'powershell', 'powershell.exe', 'pwsh', 'pwsh.exe']);
const GIT_READ_ONLY_SUBCOMMANDS = new Set(['status', 'rev-parse', 'log', 'diff', 'show', 'ls-files', 'describe', 'merge-base']);
const GIT_BRANCH_READ_FLAGS = new Set(['--show-current', '--list', '-a', '-r', '--contains', '--merged', '--no-merged']);
const GH_READ_SUBCOMMANDS = new Set(['view', 'list', 'status', 'checks', 'diff']);
const GH_WRITE_WORDS = /\b(merge|create|delete|edit|close|reopen|comment|review|approve|push|upload|rename|transfer|dispatch|rerun|cancel|enable|disable)\b/i;
const DENY_PATTERNS = [
  {re: /(^|\s)--force(-with-lease)?(\s|$)/i, reason: 'force_flag_forbidden'},
  {re: /(^|\s)--hard(\s|$)/i, reason: 'hard_flag_forbidden'},
  {re: /\b(rm\s+-rf|shutdown|restart-computer|stop-computer|invoke-expression)\b/i, reason: 'destructive_command_forbidden'},
  {re: /(^|\s)-(executionpolicy|ep|exec)(\s|$)/i, reason: 'execution_policy_override_forbidden'},
  {re: /(^|\s)(bypass|unrestricted)(\s|$)/i, reason: 'execution_policy_bypass_forbidden'},
];
const SECRET_ENV = /(TOKEN|SECRET|PASSWORD|PRIVATE_KEY|API_KEY|CREDENTIAL)/i;

export function repoRootFrom(repoRoot) {
  return path.resolve(repoRoot || process.env.TGG_AUTO_REPO_ROOT || path.resolve(process.cwd()));
}

export function inside(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function resolveProgram(program) {
  const raw = String(program || '').trim();
  if (!raw) throw new Error('command_not_allowed');
  const base = path.basename(raw).toLowerCase();
  if (!ALLOWED_BASENAMES.has(base)) throw new Error('command_not_allowed:' + base);
  const hasSeparator = raw.includes('/') || raw.includes('\\');
  if (hasSeparator) {
    const resolved = path.resolve(raw);
    if (base.startsWith('node') && resolved.toLowerCase() === path.resolve(process.execPath).toLowerCase()) return process.execPath;
    throw new Error('command_not_allowed:absolute_path');
  }
  if (base === 'node' || base === 'node.exe') return process.execPath;
  return raw;
}

export function assertCommandAllowed(command = {}, {repoRoot} = {}) {
  const root = repoRootFrom(repoRoot);
  if (!command || typeof command !== 'object') throw new Error('command_not_allowed');
  const program = resolveProgram(command.program);
  const args = Array.isArray(command.args) ? command.args.map((x) => String(x)) : [];
  if (args.length > 40 || args.some((x) => x.length > 600)) throw new Error('command_args_too_long');
  const cwdRaw = typeof command.cwd === 'string' && command.cwd.trim() ? command.cwd.trim() : '.';
  const cwd = path.resolve(root, cwdRaw);
  if (!inside(root, cwd)) throw new Error('cwd_outside_repo');
  const joined = args.join(' ');
  for (const rule of DENY_PATTERNS) {
    if (rule.re.test(joined)) throw new Error('command_denied:' + rule.reason);
  }
  const base = path.basename(program).toLowerCase();
  if (base === 'git' || base === 'git.exe') {
    const sub = args.find((x) => !x.startsWith('-'));
    if (!sub || !GIT_READ_ONLY_SUBCOMMANDS.has(sub)) {
      if (sub === 'branch') {
        if (args.some((x) => ['-D', '-d', '-m', '-M', '--delete', '--move', '--copy', '-C'].includes(x))) throw new Error('command_denied:git_branch_write');
      } else {
        throw new Error('command_denied:git_mutation_forbidden');
      }
    }
    if (sub === 'branch' && !args.some((x) => GIT_BRANCH_READ_FLAGS.has(x))) throw new Error('command_denied:git_branch_write');
  }
  if (base === 'gh' || base === 'gh.exe') {
    const [group, action] = args.filter((x) => !x.startsWith('-'));
    if (!group) throw new Error('command_denied:gh_action_required');
    if (group === 'api') {
      if (args.some((x) => ['-X', '--method', '-f', '--field', '-F', '--raw-field', '--input'].includes(x))) throw new Error('command_denied:gh_api_write_forbidden');
      if (GH_WRITE_WORDS.test(joined)) throw new Error('command_denied:gh_write_forbidden');
    } else if (group === 'repo' || group === 'run' || group === 'pr' || group === 'search' || group === 'auth' || group === 'status' || group === 'version') {
      if (action && !GH_READ_SUBCOMMANDS.has(action)) throw new Error('command_denied:gh_command_forbidden');
      if (GH_WRITE_WORDS.test(joined)) throw new Error('command_denied:gh_write_forbidden');
    } else {
      throw new Error('command_denied:gh_command_forbidden');
    }
  }
  if (base.startsWith('powershell') || base === 'pwsh' || base === 'pwsh.exe') {
    const lower = args.map((x) => x.toLowerCase());
    if (lower.includes('-command') || lower.includes('-encodedcommand') || lower.includes('-c')) {
      throw new Error('command_denied:powershell_command_forbidden');
    }
    const fileIndex = lower.indexOf('-file');
    if (fileIndex < 0) throw new Error('command_denied:powershell_file_only');
    for (let i = 0; i < args.length; i += 1) {
      if (i === fileIndex || i === fileIndex + 1) continue;
      if (!['-noprofile', '-noninteractive'].includes(lower[i])) throw new Error('command_denied:powershell_argument');
    }
    const script = args[fileIndex + 1];
    if (!script || !/\.ps1$/i.test(script)) throw new Error('command_denied:powershell_file_only');
    const scriptPath = path.resolve(cwd, script);
    if (!inside(root, scriptPath)) throw new Error('command_denied:powershell_script_outside_repo');
  }
  return {program, args, cwd};
}

export function sanitizedEnv(env = process.env, extra = {}) {
  const out = {};
  for (const [key, value] of Object.entries(env)) {
    if (SECRET_ENV.test(key)) continue;
    out[key] = value;
  }
  return {...out, ...extra, TGG_AUTO_CHILD: '1', GIT_TERMINAL_PROMPT: '0'};
}
