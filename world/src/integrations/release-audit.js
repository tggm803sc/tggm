/**
 * Release integration verification (W4-50). Probes are injected so the same
 * audit runs in Node, the browser diagnostics panel and the final report.
 */
export const RELEASE_CHECKS = Object.freeze([
  'manifest',
  'adapters',
  'bridge-schema',
  'handshake',
  'health',
  'freebuff-capabilities',
  'asset-picker',
  'save-open',
  'sync-queue',
]);

export function runReleaseIntegrationAudit(probes = {}) {
  const checks = RELEASE_CHECKS.map((id) => {
    let result;
    try {
      result = probes[id] ? probes[id]() : { ok: false, detail: 'No probe registered.' };
    } catch (error) {
      result = { ok: false, detail: error?.message || String(error) };
    }
    return { id, ok: result?.ok === true, detail: String(result?.detail || (result?.ok ? 'pass' : 'fail')).slice(0, 240) };
  });
  const failed = checks.filter((check) => !check.ok);
  return {
    ok: failed.length === 0,
    status: failed.length ? 'blocked' : 'ready',
    passed: checks.length - failed.length,
    total: checks.length,
    checks,
  };
}

export function releaseAuditSummary(report) {
  if (!report) return 'Release integration audit has not run.';
  if (report.ok) return `Integration release audit ready · ${report.passed}/${report.total}.`;
  return `Integration release audit blocked · ${report.passed}/${report.total} · ${report.checks.find((check) => !check.ok)?.id}`;
}
