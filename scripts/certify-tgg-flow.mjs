#!/usr/bin/env node
// TGG FLOW independent certification runner.
//
// One command, fixed categories, timestamped evidence:
//   A. Kilo-only suites (opt-in)
//   B. Independent FreeBuff verification (F1-F16)
//   C. Joint-lock integration (original probe)
//   D. Real L1 + L2 shared execution  <- BLOCKED until the real mutex exists
//
// Nothing here needs root-owned /data: roots default to a fresh temp directory.
// A test-double L1 pass is reported as contract self-check, never as category D.
//
// Usage:
//   node scripts/certify-tgg-flow.mjs
//   node scripts/certify-tgg-flow.mjs --with-verifier --with-probe \
//     --flow-dir artifacts/kilo48full/tgg-flow --commit 7255641
//   node scripts/certify-tgg-flow.mjs --kilo-dir artifacts/kilo48full --with-kilo-suite
//
// Exit codes: 0 all required categories pass, 1 a check failed, 2 blocked.

import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createL1Adapter, selfCheckL1Contract, checkConcurrentAcquire } from './tgg-flow-l1-adapter.mjs';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function parseArgs(argv) {
  const out = { withVerifier: false, withProbe: false, withObjective: false, withKiloSuite: false, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--with-verifier') out.withVerifier = true;
    else if (a === '--with-probe') out.withProbe = true;
    else if (a === '--with-objective') out.withObjective = true;
    else if (a === '--baseline-diff') out.baselineDiff = true;
    else if (a === '--baseline') out.baselinePath = argv[++i];
    else if (a === '--with-kilo-suite') out.withKiloSuite = true;
    else if (a === '--json') out.json = true;
    else if (a === '--flow-dir') out.flowDir = argv[++i];
    else if (a === '--kilo-dir') out.kiloDir = argv[++i];
    else if (a === '--tmp') out.tmp = argv[++i];
    else if (a === '--out') out.outDir = argv[++i];
    else if (a === '--commit') out.commit = argv[++i];
    else if (a === '--help') out.help = true;
  }
  return out;
}

function run(command, args, { cwd = ROOT_DIR, env = {}, timeoutMs = 300000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout, stderr, timedOut }); });
  });
}

async function commitOf(dir, fallback) {
  if (!dir) return fallback || 'unknown';
  const r = await run('git', ['-C', dir, 'rev-parse', 'HEAD'], { timeoutMs: 10000 });
  const hash = r.stdout.trim();
  return r.code === 0 && /^[0-9a-f]{40}$/.test(hash) ? hash : (fallback || 'unknown (extracted tree, no git)');
}

function scoreOf(text, pattern) {
  const m = text.match(pattern);
  return m ? m[0] : null;
}

async function previousCertification(outDir, currentPath) {
  try {
    const files = (await fs.readdir(outDir)).filter((f) => /^certification-.*\.txt$/.test(f)).sort();
    const prior = files.map((f) => path.join(outDir, f)).filter((p) => p !== currentPath).pop();
    return prior || null;
  } catch { return null; }
}

// Parses the summary block of a prior run. Restricting to that block keeps
// this run's own "BASELINE DIFF" lines (which also start with a category and a
// status) from being mistaken for categories.
function parseStages(text) {
  const out = {};
  const start = text.indexOf('=== SUMMARY ===');
  const end = text.indexOf('=== BASELINE DIFF', start === -1 ? 0 : start);
  const block = start === -1 ? text : text.slice(start, end === -1 ? undefined : end);
  for (const line of block.split('\n')) {
    const m = line.match(/^\s{2}(\S+)\s+(PASS|FAIL|BLOCKED|SKIP|NOT RUN)\s+(.+)$/);
    if (m && m[1] !== '=>') out[m[1]] = { status: m[2], detail: m[3].trim() };
  }
  return out;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write('See header of scripts/certify-tgg-flow.mjs for usage.\n');
    return 0;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const tmpRoot = opts.tmp || await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-cert-'));
  await fs.mkdir(tmpRoot, { recursive: true });
  const outDir = path.resolve(opts.outDir || path.join(ROOT_DIR, 'docs/tgg-flow/evidence'));
  await fs.mkdir(outDir, { recursive: true });
  const evidencePath = path.join(outDir, `certification-${stamp}.txt`);

  const flowDir = opts.flowDir ? path.resolve(opts.flowDir) : (process.env.TGG_FLOW_DIR ? path.resolve(process.env.TGG_FLOW_DIR) : null);
  const kiloDir = opts.kiloDir ? path.resolve(opts.kiloDir) : null;
  // An explicit --commit wins: the tree under test is often extracted inside
  // this repository, so `git -C <tree>` would report the auditor's HEAD instead.
  const commit = opts.commit || await commitOf(kiloDir || flowDir);

  const stages = [];
  const lines = [];
  const say = (s = '') => { lines.push(s); if (!opts.json) process.stdout.write(s + '\n'); };

  say('=== TGG FLOW independent certification ===');
  say(`commit: ${commit}`);
  say(`flow dir: ${flowDir || '(not set)'}`);
  say(`kilo dir: ${kiloDir || '(not set)'}`);
  say(`temp root: ${tmpRoot}`);
  say(`evidence: ${evidencePath}`);
  say('');

  // --- L1 contract self-check (test double; never category D) ---------------
  say('--- L1 contract self-check (test double, not integration) ---');
  const l1 = await selfCheckL1Contract({ root: path.join(tmpRoot, 'l1-selfcheck') });
  for (const c of l1.checks) say(`  ${c.ok ? 'PASS' : 'FAIL'}  ${c.name}`);
  const race = await checkConcurrentAcquire({ root: path.join(tmpRoot, 'l1-race'), rounds: 3 });
  for (const r of race.detail) say(`  ${r.winners === 1 ? 'PASS' : 'FAIL'}  two-process race round ${r.round}: winners=${r.winners} ${JSON.stringify(r.statuses)}`);
  const l1Result = l1.failed === 0 && race.exactlyOneWinnerPerRound ? 'PASS' : 'FAIL';
  say(`  => ${l1Result}  (${l1.passed}/${l1.checks.length} contract, race ${race.rounds - race.failedRounds}/${race.rounds} rounds)  provider=test-double production=false`);
  say('');
  stages.push({ category: 'L1-contract', status: l1Result,
    detail: `${l1.passed}/${l1.checks.length} contract assertions + ${race.rounds - race.failedRounds}/${race.rounds} two-process race rounds, test-double only` });

  // --- A. Kilo-only suites --------------------------------------------------
  let aStatus = 'NOT RUN';
  if (opts.withKiloSuite) {
    if (!kiloDir) {
      aStatus = 'BLOCKED';
      say('--- A. Kilo-only suites ---');
      say('  BLOCKED: --with-kilo-suite needs --kilo-dir');
    } else {
      say('--- A. Kilo-only suites ---');
      const suite = await run(process.execPath, ['scripts/test-tgg-flow-phase4.mjs'],
        { cwd: kiloDir, env: { TGG_FLOW_ROOT: path.join(tmpRoot, 'kilo-suite') } });
      const summary = scoreOf(suite.stdout, /Passes: \d+, Failures: \d+/);
      aStatus = suite.code === 0 && /Failures: 0/.test(summary || '') ? 'PASS' : 'FAIL';
      say(`  ${aStatus}  ${summary || 'no summary line'}  exit=${suite.code}`);
      await fs.writeFile(path.join(tmpRoot, 'kilo-suite.log'), suite.stdout + suite.stderr);
    }
  } else {
    say('--- A. Kilo-only suites ---');
    say('  NOT RUN (add --kilo-dir <tree> --with-kilo-suite)');
  }
  say('');
  stages.push({ category: 'A-kilol-only', status: aStatus, detail: 'Kilo Phase 4 suite; never treated as joint certification' });

  // --- B. Independent verification ----------------------------------------
  let bStatus = 'SKIP';
  let bDetail = 'not requested';
  if (opts.withVerifier) {
    if (!flowDir) {
      bStatus = 'BLOCKED'; bDetail = 'no --flow-dir';
      say('--- B. Independent F1-F16 verifier ---');
      say('  BLOCKED: no --flow-dir');
    } else {
      say('--- B. Independent F1-F16 verifier ---');
      const v = await run(process.execPath, ['scripts/verify-kilo-remediation.mjs'],
        { env: { TGG_FLOW_DIR: flowDir, TGG_FLOW_PORT: '10210' } });
      const score = scoreOf(v.stdout, /\d+\/\d+ checks passed/);
      const failed = (v.stdout.match(/^FAIL/gm) || []).length;
      bStatus = v.code === 0 ? 'PASS' : 'FAIL';
      bDetail = `${score || 'no score line'}, ${failed} failing`;
      say(`  ${bStatus}  ${bDetail}  exit=${v.code}`);
      await fs.writeFile(path.join(tmpRoot, 'verifier.log'), v.stdout + v.stderr);
    }
  } else {
    say('--- B. Independent F1-F16 verifier ---');
    say('  SKIP (add --with-verifier --flow-dir <tree>/tgg-flow)');
  }
  say('');
  stages.push({ category: 'B-independent', status: bStatus, detail: bDetail });

  // --- C. Joint-lock probe -------------------------------------------------
  let cStatus = 'SKIP';
  let cDetail = 'not requested';
  if (opts.withProbe) {
    if (!flowDir) {
      cStatus = 'BLOCKED'; cDetail = 'no --flow-dir';
      say('--- C. Joint-lock probe ---');
      say('  BLOCKED: no --flow-dir');
    } else {
      say('--- C. Joint-lock probe ---');
      const p = await run(process.execPath, ['scripts/verify-joint-locks.mjs'],
        { env: { TGG_FLOW_DIR: flowDir, TGG_FLOW_PORT: '10211' } });
      const score = scoreOf(p.stdout, /core \d+\/\d+ · extended \d+\/\d+/);
      cStatus = p.code === 0 ? 'PASS' : 'FAIL';
      cDetail = score || 'no score line';
      say(`  ${cStatus}  ${cDetail}  exit=${p.code}`);
      await fs.writeFile(path.join(tmpRoot, 'probe.log'), p.stdout + p.stderr);
    }
  } else {
    say('--- C. Joint-lock probe ---');
    say('  SKIP (add --with-probe --flow-dir <tree>/tgg-flow)');
  }
  say('');
  stages.push({ category: 'C-joint-lock', status: cStatus, detail: cDetail });

  // --- E. Shared-objective harness (local steps; production L1 steps BLOCKED)
  let eStatus = 'SKIP';
  let eDetail = 'not requested';
  if (opts.withObjective) {
    if (!flowDir) {
      eStatus = 'BLOCKED'; eDetail = 'no --flow-dir';
      say('--- D-local. Shared-objective harness ---');
      say('  BLOCKED: no --flow-dir');
    } else {
      say('--- D-local. Shared-objective harness ---');
      const e = await run(process.execPath, ['scripts/tgg-flow-shared-objective.mjs',
        '--flow-dir', flowDir, '--commit', commit, '--out', outDir], { timeoutMs: 240000 });
      const summary = scoreOf(e.stdout, /passed=\d+ failed=\d+ blocked=\d+/);
      eStatus = e.code === 0 ? 'PASS' : (e.code === 2 ? 'BLOCKED' : 'FAIL');
      eDetail = summary || `exit=${e.code}`;
      say(`  ${eStatus}  ${eDetail}`);
      await fs.writeFile(path.join(tmpRoot, 'objective.log'), e.stdout + e.stderr);
    }
  } else {
    say('--- D-local. Shared-objective harness ---');
    say('  SKIP (add --with-objective --flow-dir <tree>/tgg-flow)');
  }
  say('');
  stages.push({ category: 'D-local-objective', status: eStatus, detail: eDetail });

  // --- D. Real L1 + L2 shared execution ------------------------------------
  const adapter = await createL1Adapter({ provider: process.env.TGG_L1_PROVIDER || 'unavailable', root: path.join(tmpRoot, 'l1') });
  const l1Status = await adapter.status({ resource: 'freebuff:install:certification' });
  say('--- D. Real FreeBuff L1 + L2 shared execution ---');
  const realReady = l1Status.provider.production === true && l1Status.state !== 'unavailable';
  const dStatus = realReady ? 'NOT RUN' : 'BLOCKED';
  say(`  ${dStatus}: provider=${l1Status.provider.kind} production=${l1Status.provider.production} state=${l1Status.state}`);
  if (!realReady) say('  reason: the FreeBuff installation mutex is not published/implemented; no shared objective can be certified');
  say('');
  stages.push({ category: 'D-real-joint', status: dStatus, detail: `provider=${l1Status.provider.kind}, production=${l1Status.provider.production}` });

  // --- Summary -------------------------------------------------------------
  const failed = stages.filter((s) => s.status === 'FAIL').length;
  const blocked = stages.filter((s) => s.status === 'BLOCKED').length;
  say('=== SUMMARY ===');
  for (const s of stages) say(`  ${s.category.padEnd(18)}  ${s.status.padEnd(9)} ${s.detail}`);
  say(`  failures=${failed} blocked=${blocked}`);
  say(`  Phase 5: ${failed === 0 && blocked === 0 ? 'ELIGIBLE (still requires one real shared objective)' : 'NO-GO'}`);

  // --- Baseline diff against the previous certification run --------------
  let baseline = null;
  if (opts.baselineDiff) {
    say('=== BASELINE DIFF ===');
    const priorPath = opts.baselinePath ? path.resolve(opts.baselinePath) : await previousCertification(outDir, evidencePath);
    if (!priorPath) {
      say('  no previous certification run in ' + outDir);
    } else {
      const before = parseStages(await fs.readFile(priorPath, 'utf8'));
      const after = Object.fromEntries(stages.map((s) => [s.category, { status: s.status, detail: s.detail }]));
      const changed = [];
      for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        const b = before[key];
        const a = after[key];
        const was = b?.status || 'ABSENT';
        const now = a?.status || 'ABSENT';
        if (was !== now) {
          changed.push(`${key}: ${was} -> ${now}`);
        } else if (a && b && b.detail !== a.detail) {
          changed.push(`${key}: ${now} (${b.detail} -> ${a.detail})`);
        }
      }
      baseline = { path: priorPath, changed };
      say('  previous: ' + path.basename(priorPath));
      if (changed.length === 0) say('  no category changed (same statuses)');
      else for (const c of changed) say('  ' + c);
    }
    say('');
  }

  const evidence = [
    '# TGG FLOW independent certification run',
    `recorded: ${new Date().toISOString()}`,
    `commit: ${commit}`,
    `host: ${os.type()} ${os.release()}, node ${process.version}, uid ${typeof process.getuid === 'function' ? process.getuid() : 'n/a'}`,
    `temp root: ${tmpRoot}`,
    '',
    ...lines,
    '',
    'raw logs:',
    `  verifier: ${path.join(tmpRoot, 'verifier.log')}`,
    `  probe: ${path.join(tmpRoot, 'probe.log')}`,
    `  kilo suite: ${path.join(tmpRoot, 'kilo-suite.log')}`,
    '',
  ].join('\n');
  await fs.writeFile(evidencePath, evidence);

  if (opts.json) {
    process.stdout.write(JSON.stringify({ commit, evidencePath, stages, failures: failed, blocked, baseline }, null, 2) + '\n');
  }
  process.stdout.write(`evidence written: ${evidencePath}\n`);
  if (failed > 0) return 1;
  if (blocked > 0) return 2;
  return 0;
}

main().then((code) => process.exit(code)).catch((e) => {
  process.stderr.write('certification runner error: ' + (e.stack || e.message) + '\n');
  process.exit(1);
});
