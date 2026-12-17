/**
 * TGG Builder — Automated build/test verification and failure classification.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function classifyFailureOutput(output = '') {
  const issues = [];
  if (/<<<<<<<|=======|>>>>>>>/.test(output)) {
    issues.push({ type: 'merge_conflict', action: 'Resolve git conflict markers before re-running tests.' });
  }
  if (/SyntaxError|Unexpected token/.test(output)) {
    issues.push({ type: 'syntax_error', action: 'Fix JavaScript/ESM syntax error reported in stack trace.' });
  }
  if (/ERR_MODULE_NOT_FOUND|Cannot find module/.test(output)) {
    issues.push({ type: 'missing_module', action: 'Verify relative import paths or install workspace dependencies.' });
  }
  if (/AssertionError|not ok \d+/.test(output)) {
    issues.push({ type: 'test_assertion', action: 'Inspect failing test assertion and align implementation or test.' });
  }
  if (issues.length === 0 && output.trim().length > 0) {
    issues.push({ type: 'runtime_error', action: 'Inspect stderr/stdout logs for non-zero exit cause.' });
  }
  return issues;
}

export function runVerificationCommand() {
  const source = fileURLToPath(new URL('./release-engine.mjs', import.meta.url));
  const startedAt = Date.now();
  const res = spawnSync(process.execPath, ['--check', source], { encoding: 'utf8', timeout: 5000 });
  const combinedOutput = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
  const ok = res.status === 0;

  return {
    ok,
    exitCode: res.status ?? 1,
    durationMs: Date.now() - startedAt,
    output: combinedOutput,
    diagnostics: ok ? [] : classifyFailureOutput(combinedOutput),
    verifiedAt: new Date().toISOString(),
  };
}
