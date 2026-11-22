/**
 * Core milestone audit (W1-50). Each check is a small observable contract from
 * the core studios; the caller supplies probes so the same audit runs in Node
 * tests, the browser console and the release readiness report.
 */

export const CORE_AUDIT_CHECKS = Object.freeze([
  { id: 'project-format', label: 'Project format and migration', required: true },
  { id: 'project-roundtrip', label: 'Project save/load round trip', required: true },
  { id: 'asset-exchange', label: 'Shared asset pack exchange', required: true },
  { id: 'timeline-persistence', label: 'Timeline tracks persist with the project', required: true },
  { id: 'material-recovery', label: 'Materials and shader graphs recover', required: true },
  { id: 'rig-recovery', label: 'Character rigs and poses recover', required: true },
  { id: 'film-recovery', label: 'Film shots recover', required: true },
  { id: 'budget-guard', label: 'Render/draw budgets enforce', required: true },
]);

export function runCoreAudit(probes = {}) {
  const checks = CORE_AUDIT_CHECKS.map((check) => {
    let result;
    try {
      result = probes[check.id] ? probes[check.id]() : { ok: false, detail: 'No probe registered.' };
    } catch (err) {
      result = { ok: false, detail: err?.message || String(err) };
    }
    return {
      ...check,
      ok: result?.ok === true,
      detail: String(result?.detail || (result?.ok ? 'pass' : 'fail')).slice(0, 240),
    };
  });
  const failed = checks.filter((check) => !check.ok);
  return {
    ok: failed.length === 0,
    status: failed.length === 0 ? 'ready' : failed.some((check) => check.required) ? 'blocked' : 'attention',
    passed: checks.length - failed.length,
    total: checks.length,
    checks,
  };
}

export function auditSummary(report) {
  if (!report) return 'Core audit has not run.';
  if (report.ok) return `Core audit ready · ${report.passed}/${report.total} checks.`;
  const failed = report.checks.filter((check) => !check.ok);
  return `Core audit ${report.status} · ${report.passed}/${report.total} checks · ${failed[0]?.label}: ${failed[0]?.detail}`;
}
