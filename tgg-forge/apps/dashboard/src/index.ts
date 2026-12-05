/**
 * TGG FORGE Dashboard (headless)
 * Renders real platform state to HTML. No mock data.
 */

import type { Environment, Snapshot } from '@tgg/sandbox-manager';
import type { Job, TestReport } from '@tgg/fastlane';
import type { Release } from '@tgg/release-guard';

export interface DashboardState {
  environments: Environment[];
  snapshots: Snapshot[];
  jobs: Job[];
  report?: TestReport;
  releases: Release[];
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)
  );
}

export function renderDashboard(state: DashboardState): string {
  const envRows = state.environments
    .map((e) => `<tr><td>${esc(e.id)}</td><td>${esc(e.name)}</td><td>${esc(e.type)}</td><td>${esc(e.status)}</td></tr>`)
    .join('');
  const snapRows = state.snapshots
    .map((s) => `<tr><td>${esc(s.id)}</td><td>${esc(s.name)}</td><td>${s.size}</td><td>${esc(s.checksum || '—')}</td></tr>`)
    .join('');
  const jobRows = state.jobs
    .map((j) => `<tr><td>${esc(j.id)}</td><td>${esc(j.name)}</td><td>${esc(j.status)}</td><td>${j.duration ?? '—'}</td></tr>`)
    .join('');
  const relRows = state.releases
    .map((r) => `<tr><td>${esc(r.id)}</td><td>${esc(r.project)}</td><td>${esc(r.version)}</td><td>${esc(r.status)}</td><td>${r.approvals.length}</td></tr>`)
    .join('');
  const report = state.report
    ? `<p>Tests: ${state.report.passed}/${state.report.total} passed, ${state.report.failed} failed, ${state.report.skipped} skipped</p>`
    : '<p>No test report</p>';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TGG FORGE</title>
<style>
  :root { color-scheme: dark; }
  body { font-family: system-ui, sans-serif; margin: 0; background: #0b0d10; color: #e6e6e6; }
  header { padding: 1rem 1.25rem; background: #12151a; border-bottom: 1px solid #222; }
  h1 { margin: 0; font-size: 1.25rem; }
  main { padding: 1.25rem; display: grid; gap: 1.5rem; }
  section { background: #12151a; border: 1px solid #222; border-radius: 8px; padding: 1rem; }
  h2 { margin: 0 0 .75rem; font-size: 1rem; }
  table { width: 100%; border-collapse: collapse; font-size: .875rem; }
  th, td { text-align: left; padding: .5rem; border-bottom: 1px solid #1c1f24; }
  th { color: #9aa4b2; font-weight: 600; }
  @media (max-width: 480px) { th, td { padding: .375rem; font-size: .8rem; } }
</style>
</head>
<body>
<header><h1>TGG FORGE</h1></header>
<main>
  <section><h2>Environments</h2><table>
    <thead><tr><th>ID</th><th>Name</th><th>Type</th><th>Status</th></tr></thead>
    <tbody>${envRows || '<tr><td colspan="4">None</td></tr>'}</tbody>
  </table></section>
  <section><h2>Snapshots</h2><table>
    <thead><tr><th>ID</th><th>Name</th><th>Size</th><th>Checksum</th></tr></thead>
    <tbody>${snapRows || '<tr><td colspan="4">None</td></tr>'}</tbody>
  </table></section>
  <section><h2>Jobs</h2><table>
    <thead><tr><th>ID</th><th>Name</th><th>Status</th><th>Duration (ms)</th></tr></thead>
    <tbody>${jobRows || '<tr><td colspan="4">None</td></tr>'}</tbody>
  </table></section>
  <section><h2>Releases</h2><table>
    <thead><tr><th>ID</th><th>Project</th><th>Version</th><th>Status</th><th>Approvals</th></tr></thead>
    <tbody>${relRows || '<tr><td colspan="5">None</td></tr>'}</tbody>
  </table></section>
  <section><h2>Test Report</h2>${report}</section>
</main>
</body>
</html>`;
}