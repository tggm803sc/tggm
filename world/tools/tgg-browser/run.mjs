#!/usr/bin/env node
/**
 * TGG Browser & Automation Engine — command line runner.
 *
 *   node tools/tgg-browser/run.mjs --suite living-city --only interiors
 *   node tools/tgg-browser/run.mjs --base http://127.0.0.1:8080 --only interiors
 *
 * The default base is the shipped GitHub Pages game, so the suite exercises the
 * live build unless a local one is named explicitly.
 *
 * Exit code 0 only when every executed task passed.
 */
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createEngine } from './src/engine.mjs';
import { TggBrowserAgent } from './src/agent.mjs';
import { EvidenceReport } from './src/report.mjs';
import { probeAdapters } from './src/adapters.mjs';
import { SUITES } from './suites/index.mjs';
import { chromiumExecutable } from './src/runtime.mjs';

function parseArgs(argv) {
  const args = { base: 'https://tggm803sc.github.io/tggm/world', suite: 'living-city', evidence: 'artifacts/browser-runs', only: null, headful: false, windowViewport: false, video: false, label: null };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--base') args.base = argv[++index];
    else if (arg === '--suite') args.suite = argv[++index];
    else if (arg === '--evidence') args.evidence = argv[++index];
    else if (arg === '--only') args.only = argv[++index].split(',').map((entry) => entry.trim()).filter(Boolean);
    else if (arg === '--label') args.label = argv[++index];
    else if (arg === '--headful') args.headful = true;
    else if (arg === '--window-viewport') args.windowViewport = true;
    else if (arg === '--video') args.video = true;
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: run.mjs [--base URL] [--suite name] [--evidence DIR] [--only task,task] [--label text] [--headful] [--window-viewport] [--video]');
      process.exit(0);
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const suite = SUITES[args.suite];
if (!suite) {
  console.error(`Unknown suite "${args.suite}". Available: ${Object.keys(SUITES).join(', ')}`);
  process.exit(2);
}

const runId = `${args.label || suite.id}-${new Date().toISOString().replace(/[:.]/g, '-')}`;
const evidenceDir = resolve(join(args.evidence, runId));
await mkdir(evidenceDir, { recursive: true });

const adapters = await probeAdapters();
const engine = await createEngine({ evidenceDir, headless: !args.headful, windowViewport: args.windowViewport });
const report = new EvidenceReport({
  title: suite.title,
  baseURL: args.base,
  evidenceDir,
  runId,
  environment: {
    chromium: chromiumExecutable(),
    node: process.version,
    suite: args.suite,
    viewportMode: args.windowViewport ? 'native-window (desktop sessions)' : 'fixed profiles',
    adapters: adapters.map((adapter) => `${adapter.id}:${adapter.available ? 'available' : 'absent'}`).join(','),
  },
});
const agent = new TggBrowserAgent({ baseURL: args.base, engine, evidenceDir });

const startedAt = Date.now();
try {
  await suite.run({ agent, report, baseURL: args.base, evidenceDir, only: args.only, video: args.video });
} finally {
  await engine.close();
}
const written = await report.write();
const summary = written.summary;
console.log(`\n${summary.failed === 0 ? 'PASS' : 'FAIL'} · ${summary.passed}/${summary.tasks} tasks · ${summary.passedSteps}/${summary.steps} steps · ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);
console.log(`evidence: ${written.markdownPath}`);
console.log(`report:   ${written.htmlPath}`);
for (const task of report.tasks) {
  console.log(` - ${task.status.toUpperCase().padEnd(6)} ${task.name}${task.failure ? ` — ${task.failure}` : ''}`);
}
process.exit(summary.failed === 0 ? 0 : 1);
