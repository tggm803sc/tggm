/**
 * TGG Auto Suite 2027 - default Auto Next plan for the suite itself.
 * Dependencies show the Auto Next contract: a dependent task only runs after
 * every dependency is done, and a failed dependency blocks its dependents.
 */
export const UNIT_TEST_FILES = [
  'tgg-auto/test/ownership.test.mjs',
  'tgg-auto/test/scheduler.test.mjs',
  'tgg-auto/test/vault.test.mjs',
  'tgg-auto/test/runner.test.mjs',
  'tgg-auto/test/github.test.mjs',
  'tgg-auto/test/connect.test.mjs',
  'tgg-auto/test/mission-control.test.mjs',
];

export const DEFAULT_TASKS = Object.freeze([
  {
    id: 'suite-unit',
    title: 'TGG Auto unit tests',
    description: 'Ownership, scheduler, vault, runner, GitHub, CONNECT and Mission Control tests.',
    command: {program: 'node', args: ['--test', ...UNIT_TEST_FILES], cwd: '.'},
    dependsOn: [],
    priority: 100,
    maxAttempts: 1,
    timeoutMs: 180000,
    source: 'seed',
  },
  {
    id: 'autopilot-v1',
    title: 'TGG AUTOPILOT V1 control tower tests',
    description: 'Reused Auto Next policy, benchmark gates, evidence filter and review bridge tests.',
    command: {
      program: 'node',
      args: [
        '--test',
        'tgg-autopilot/v1/control-tower.test.mjs',
        'tgg-autopilot/v1/test-failure-triage.test.mjs',
        'tgg-autopilot/v1/draft-evidence-filter.test.mjs',
        'tgg-autopilot/v1/draft-evidence-filter-review-bridge.test.mjs',
      ],
      cwd: '.',
    },
    dependsOn: [],
    priority: 90,
    maxAttempts: 1,
    timeoutMs: 120000,
    source: 'seed',
  },
  {
    id: 'evidence-verify',
    title: 'Verify Evidence Vault receipt chain',
    description: 'Recompute every receipt hash, chain link and evidence file hash.',
    command: {program: 'node', args: ['tgg-auto/cli.mjs', 'verify'], cwd: '.'},
    dependsOn: ['suite-unit'],
    priority: 80,
    maxAttempts: 1,
    timeoutMs: 60000,
    source: 'seed',
  },
  {
    id: 'browser-smoke',
    title: 'Browser-based Mission Control and mobile terminal test',
    description: 'Playwright chromium at 390x844: dashboard render, mobile terminal command, run next, receipt verify.',
    command: {program: 'node', args: ['tgg-auto/test/browser-smoke.mjs'], cwd: '.'},
    dependsOn: ['suite-unit'],
    priority: 70,
    maxAttempts: 1,
    timeoutMs: 240000,
    source: 'seed',
  },
  {
    id: 'auto-next-finalize',
    title: 'Auto Next final status report',
    description: 'Reports suite status after evidence verification and browser smoke complete.',
    command: {program: 'node', args: ['tgg-auto/cli.mjs', 'report'], cwd: '.'},
    dependsOn: ['evidence-verify', 'browser-smoke'],
    priority: 60,
    maxAttempts: 1,
    timeoutMs: 60000,
    source: 'seed',
  },
]);
