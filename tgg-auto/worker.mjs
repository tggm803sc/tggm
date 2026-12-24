#!/usr/bin/env node
/**
 * TGG Auto Suite 2027 - persistent scheduler worker.
 * Mode: --once runs one bounded cycle. Default mode loops until SIGINT.
 * On restart, stale leases are recovered; a stale task is never marked done.
 */
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as store from './store.mjs';
import {seedDefaultPlan, schedulerTick, runAuto} from './scheduler.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, '..');

function option(name, fallback) {
  const argv = process.argv.slice(2);
  const index = argv.indexOf('--' + name);
  if (index >= 0 && argv[index + 1] !== undefined && !argv[index + 1].startsWith('--')) return argv[index + 1];
  return fallback;
}

const once = process.argv.includes('--once');
const seed = !process.argv.includes('--no-seed');
const dataRoot = store.resolveDataRoot(option('data', process.env.TGG_AUTO_DATA));
const repoRoot = path.resolve(option('root', process.env.TGG_AUTO_REPO_ROOT || DEFAULT_ROOT));
const intervalMs = Math.max(500, Number(option('interval', process.env.TGG_AUTO_INTERVAL_MS || 5000)) || 5000);
const maxPerCycle = Math.max(1, Math.min(25, Number(option('max', process.env.TGG_AUTO_MAX_PER_CYCLE || 1)) || 1));
const worker = String(option('worker', 'tgg-auto-worker')).slice(0, 80);

async function cycle() {
  if (seed) await seedDefaultPlan({dataRoot, repoRoot});
  const tick = await schedulerTick({dataRoot});
  if (tick.paused) return {at: new Date().toISOString(), paused: true, ran: [], stopReason: 'scheduler_paused', counts: tick.counts};
  const leaseMs = Number(option('lease', process.env.TGG_AUTO_LEASE_MS || '')) || undefined;
  const result = await runAuto({dataRoot, repoRoot, maxTasks: maxPerCycle, stopOnFailure: true, worker, leaseMs});
  return {at: new Date().toISOString(), paused: false, ...result, counts: tick.counts};
}

if (once) {
  try {
    const result = await cycle();
    process.stdout.write(JSON.stringify({ok: result.ran ? result.ran.every((r) => r.ok) : true, once: true, ...result}, null, 2) + '\n');
    process.exitCode = Array.isArray(result.ran) && result.ran.some((r) => !r.ok) ? 1 : 0;
  } catch (error) {
    process.stdout.write(JSON.stringify({ok: false, error: String(error?.message || error)}) + '\n');
    process.exitCode = 1;
  }
} else {
  let running = true;
  const stop = () => { running = false; };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  process.stdout.write(JSON.stringify({ok: true, service: 'tgg-auto-worker', dataRoot, repoRoot, worker, intervalMs, maxPerCycle, seed}) + '\n');
  while (running) {
    try {
      const result = await cycle();
      process.stdout.write(JSON.stringify(result) + '\n');
    } catch (error) {
      process.stdout.write(JSON.stringify({ok: false, at: new Date().toISOString(), error: String(error?.message || error)}) + '\n');
    }
    if (!running) break;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
