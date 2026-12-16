import { createHash } from 'node:crypto';
import { fork } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const TASKS = Object.freeze([
  Object.freeze({ id: '018-richburg-north', script: 'accept-richburg-rest-parking.mjs', option: 'TGG_REST_DIRECTION', value: 'north' }),
  Object.freeze({ id: '018-richburg-south', script: 'accept-richburg-rest-parking.mjs', option: 'TGG_REST_DIRECTION', value: 'south' }),
  Object.freeze({ id: 'chester-market-keyboard', script: 'accept-chester-market.mjs', option: 'TGG_CHECKOUT_INPUT', value: 'keyboard' }),
]);

const stopped = signal => signal.reason?.message || 'cancelled';
const checkedOptions = options => {
  const match = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/world\.html$/.exec(options.url || '');
  if (!match || Number(match[1]) < 1024 || Number(match[1]) > 65535) {
    throw new Error('Use http://127.0.0.1:<port>/world.html with a dedicated, disposable World server.');
  }
  if (!/^[a-f0-9]{40}$/.test(options.sha || '')) throw new Error('Supply the full lowercase preview commit using --expect-sha.');
  return { ...options, url: new URL(options.url).href };
};

export function parseArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const key = ({ '--url': 'url', '--expect-sha': 'sha', '--dry-run': 'dryRun', '--show': 'show' })[argv[i]];
    if (!key || Object.hasOwn(options, key)) throw new Error('Unknown or repeated flag.');
    options[key] = ['dryRun', 'show'].includes(key) ? true : argv[++i];
  }
  return checkedOptions(options);
}

async function boundedGet(url, signal) {
  const result = await fetch(url, {
    redirect: 'error', cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(2400)]),
  });
  if (!result.ok || !result.body) throw new Error('Loopback preview unavailable.');
  const chunks = [];
  let size = 0;
  for await (const chunk of result.body) {
    size += chunk.byteLength;
    if (size > 256 * 1024) throw new Error('Loopback build evidence exceeds expected size.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function verifyBuild({ url, sha }, signal) {
  const manifest = JSON.parse((await boundedGet(new URL('/tgg-preview-build.json', url), signal)).toString());
  if (manifest.commit !== sha) throw new Error('Manifest commit does not match the pinned revision.');
  const entry = await boundedGet(url, signal);
  if (!entry.length) throw new Error('Empty game entry.');
  return createHash('sha256').update(entry).digest('hex');
}

export async function runBatch(options, {
  verify = verifyBuild, execute = launchTask, signal = new AbortController().signal,
  output = () => {}, intervalMs = 2000, attemptMs = 12 * 60 * 1000,
} = {}) {
  options = checkedOptions(options);
  const receipt = { schema: 'tgg-world-local-qa/v1', buildId: options.sha,
    input: 'isolated-desktop-chromium-keyboard', browserMode: options.show ? 'headed' : 'headless', outcome: options.dryRun ? 'dry-run' : 'pass',
    entrySha256: null, reason: null,
    tasks: TASKS.map(({ id }) => ({ id, outcome: options.dryRun ? 'planned' : 'not-run' })) };
  if (options.dryRun) return receipt;
  const verifyPinned = async activeSignal => {
    activeSignal.throwIfAborted();
    const hash = await verify(options, activeSignal);
    activeSignal.throwIfAborted();
    if (receipt.entrySha256 && hash !== receipt.entrySha256) throw new Error('Game entry changed during the batch.');
    receipt.entrySha256 = hash;
  };

  for (let i = 0; i < TASKS.length; i++) {
    const row = receipt.tasks[i];
    let why;
    const attempt = new AbortController();
    const watch = new AbortController();
    const active = AbortSignal.any([signal, attempt.signal]);
    let watcher;
    let deadline;
    try {
      await verifyPinned(active);
      row.startedAt = new Date().toISOString();
      output(row.id);
      deadline = setTimeout(() => attempt.abort(new Error('Isolated task exceeded its time limit.')), attemptMs);
      watcher = (async () => {
        const watching = AbortSignal.any([watch.signal, active]);
        try {
          while (!watching.aborted) {
            await delay(intervalMs, null, { signal: watching });
            await verifyPinned(watching);
          }
        } catch (err) {
          if (!watching.aborted) attempt.abort(err);
        }
      })();
      const result = await execute(TASKS[i], options, active);
      active.throwIfAborted();
      watch.abort();
      await watcher;
      active.throwIfAborted();
      await verifyPinned(active);
      row.outcome = result.code === 0 ? 'pass' : 'fail';
      row.exitCode = result.code;
      if (row.outcome === 'fail') receipt.outcome = 'fail';
    } catch (err) {
      why = signal.aborted ? stopped(signal) : err.message;
      if (row.startedAt) row.outcome = 'interrupted';
      receipt.outcome = 'stopped';
      receipt.reason = why;
    } finally {
      clearTimeout(deadline);
      watch.abort();
      await watcher;
      if (row.startedAt) row.finishedAt = new Date().toISOString();
    }
    if (why) break;
  }
  return receipt;
}

export function batchBrowserEnvironment(show) {
  return { TGG_QA_LOCAL_BATCH: '1', ...(show === true ? { TGG_QA_SHOW: '1' } : {}) };
}

async function launchTask(task, options, signal) {
  const directory = join(options.evidence, task.id);
  await mkdir(directory);
  signal.throwIfAborted();
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|TEMP|TMP|TMPDIR|HOME|USERPROFILE|LOCALAPPDATA|APPDATA|DISPLAY|XAUTHORITY|XDG_CACHE_HOME|XDG_RUNTIME_DIR|PLAYWRIGHT_BROWSERS_PATH|LANG)$/i.test(name)));
  Object.assign(env, { TGG_EVIDENCE_DIR: directory, ...batchBrowserEnvironment(options.show), [task.option]: task.value });
  return await new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(new URL(task.script, import.meta.url)), [options.url], {
      execArgv: [], env, stdio: ['ignore', 'inherit', 'inherit', 'ipc'], windowsHide: true,
    });
    let killTimer;
    const cancel = () => {
      if (child.connected) child.send({ tggQaCancel: true }, () => {});
      killTimer = setTimeout(() => child.kill(), 4000);
    };
    signal.addEventListener('abort', cancel, { once: true });
    if (signal.aborted) cancel();
    const cleanup = () => {
      clearTimeout(killTimer);
      signal.removeEventListener('abort', cancel);
    };
    child.once('error', error => { cleanup(); reject(error); });
    child.once('close', (code, killedBy) => {
      cleanup();
      if (signal.aborted) reject(signal.reason);
      else if (killedBy || code == null) reject(new Error('An isolated browser task terminated unexpectedly.'));
      else resolve({ code });
    });
  });
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const controller = new AbortController();
  const cancel = () => controller.abort(new Error('User cancelled the local batch.'));
  process.once('SIGINT', cancel);
  process.once('SIGTERM', cancel);
  try {
    if (!options.dryRun) options.evidence = await mkdtemp(join(tmpdir(), 'tgg-world-qa-'));
    const receipt = await runBatch(options, { signal: controller.signal, output: id => console.log('Running', id) });
    const json = JSON.stringify(receipt, null, 2) + '\n';
    if (options.evidence) {
      const filename = join(options.evidence, 'receipt.json');
      await writeFile(filename, json, { flag: 'wx', mode: 0o600 });
      console.log('Local receipt:', filename);
    }
    console.log(json);
    process.exitCode = ['pass', 'dry-run'].includes(receipt.outcome) ? 0 : receipt.outcome === 'stopped' ? 2 : 1;
  } finally {
    process.removeListener('SIGINT', cancel);
    process.removeListener('SIGTERM', cancel);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main().catch(error => { console.error(error.message); process.exitCode = 2; });
}
