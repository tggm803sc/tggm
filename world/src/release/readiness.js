/**
 * Release candidate and readiness report (W5-48/W5-49/W5-50). It combines the
 * core and integration audits with explicit desktop/mobile evidence, keeping
 * release-ready distinct from merely built.
 */
export const RELEASE_FORMAT = 'tgg-release-readiness';
export const RELEASE_VERSION = 1;

export function releaseCandidateManifest({ version = '0.1.0', build = null, coreAudit = null, integrationAudit = null, target = 'preview' } = {}) {
  return {
    format: RELEASE_FORMAT,
    version: RELEASE_VERSION,
    createdAt: Date.now(),
    studio: version,
    target,
    build: build ? { ...build } : null,
    audits: {
      core: coreAudit ? { ok: coreAudit.ok, status: coreAudit.status, passed: coreAudit.passed, total: coreAudit.total } : null,
      integration: integrationAudit ? { ok: integrationAudit.ok, status: integrationAudit.status, passed: integrationAudit.passed, total: integrationAudit.total } : null,
    },
  };
}

export function desktopMobileMatrix({ desktop = null, mobile = null } = {}) {
  const rows = [
    { id: 'desktop', label: 'Desktop browser', result: desktop },
    { id: 'mobile', label: 'Mobile viewport/touch', result: mobile },
  ].map((row) => ({
    ...row,
    ok: row.result?.ok === true,
    detail: row.result?.detail || (row.result?.ok ? 'pass' : 'not verified'),
  }));
  return { ok: rows.every((row) => row.ok), rows };
}

export function releaseReadiness({ coreAudit = null, integrationAudit = null, matrix = null, build = null, limitations = [] } = {}) {
  const blockers = [];
  if (!build?.ok) blockers.push('Production build has not passed.');
  if (!coreAudit?.ok) blockers.push('Core audit is not ready.');
  if (!integrationAudit?.ok) blockers.push('Integration audit is not ready.');
  if (!matrix?.ok) blockers.push('Desktop and mobile workflows are not both verified.');
  const status = blockers.length ? 'blocked' : 'release-ready';
  return {
    status,
    releaseReady: status === 'release-ready',
    blockers,
    limitations: [...limitations],
    checks: {
      build: Boolean(build?.ok),
      core: Boolean(coreAudit?.ok),
      integration: Boolean(integrationAudit?.ok),
      desktopMobile: Boolean(matrix?.ok),
    },
  };
}

export function readinessSummary(report) {
  if (!report) return 'Release readiness has not run.';
  return report.releaseReady
    ? `Release ready · build/core/integration/desktop+mobile verified${report.limitations.length ? ` · ${report.limitations.length} limitation(s)` : ''}.`
    : `Release blocked · ${report.blockers[0] || 'missing evidence'}.`;
}
