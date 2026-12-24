/**
 * TGG Auto Suite 2027 - TGG Mission Control HTTP service.
 * Read-only dashboard endpoints; mutating and terminal endpoints need a
 * bearer token. Binds to loopback by default. No arbitrary shell.
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import * as store from './store.mjs';
import {schedulerTick, runNext, runAuto, seedDefaultPlan, setSchedulerState, getSchedulerState, emergencyStop} from './scheduler.mjs';
import {listTaskDefinitions} from './registry.mjs';
import {listReceipts, verifyVault, appendReceipt, prepareEvidenceFile} from './vault.mjs';
import {buildCapabilityRegister} from './capabilities.mjs';
import {connectStatus, connectorStatus} from './connect.mjs';
import {githubStatus, branchOwnershipReport, DEFAULT_REPO} from './github.mjs';
import {buildStatus, runTerminalCommand} from './terminal.mjs';
import {renderMissionControl, renderTerminal, APP_JS, TERMINAL_JS, STYLES_CSS} from './ui.mjs';
import {loadOwnership} from './ownership.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = path.resolve(HERE, '..');
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function sendJson(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-tgg-owner': 'TGG',
    'x-tgg-service': 'tgg-auto',
    ...extraHeaders,
  });
  res.end(JSON.stringify(body, null, 2));
}

function sendText(res, status, body, contentType) {
  res.writeHead(status, {'content-type': contentType, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff'});
  res.end(body);
}

function sendHtml(res, status, body) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-security-policy': CSP,
    'referrer-policy': 'no-referrer',
  });
  res.end(body);
}

async function readBody(req, limit = 262144) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > limit) throw new Error('request_body_too_large');
    parts.push(part);
  }
  if (!parts.length) return {};
  const text = Buffer.concat(parts).toString('utf8');
  if (!text.trim()) return {};
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid_json');
    return parsed;
  } catch {
    throw new Error('invalid_json');
  }
}

function tokenDigest(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest();
}

export function createMissionControlServer(options = {}) {
  const env = options.env || process.env;
  const registry = loadOwnership();
  const repoRoot = path.resolve(options.repoRoot || env.TGG_AUTO_REPO_ROOT || DEFAULT_REPO_ROOT);
  const dataRoot = store.resolveDataRoot(options.dataRoot || env.TGG_AUTO_DATA);
  const token = String(options.token !== undefined ? options.token : (env.TGG_AUTO_TOKEN || '')).trim();
  const branch = String(options.branch || env.TGG_AUTO_BRANCH || registry.writerBranch);
  const host = String(options.host || env.TGG_AUTO_HOST || '127.0.0.1');
  const port = Number(options.port !== undefined ? options.port : (env.TGG_AUTO_PORT || 10080));
  const tokenHash = token ? tokenDigest(token) : null;
  const worker = 'tgg-auto-mission-control';
  const context = {repoRoot, dataRoot, branch, env, host, port};

  function authorize(req) {
    if (!tokenHash) return {ok: false, status: 503, error: 'tgg_auto_token_not_configured'};
    const header = String(req.headers.authorization || '');
    const match = header.match(/^Bearer (.+)$/);
    if (!match) return {ok: false, status: 401, error: 'token_required'};
    const provided = tokenDigest(match[1]);
    return crypto.timingSafeEqual(provided, tokenHash)
      ? {ok: true}
      : {ok: false, status: 403, error: 'token_invalid'};
  }

  let server;
  async function handle(req, res) {
    try {
      const url = new URL(req.url, 'http://localhost');
      const pathname = url.pathname;
      const method = req.method || 'GET';

      if (method === 'GET' && pathname === '/health') {
        return sendJson(res, 200, {
          ok: true,
          service: 'tgg-auto',
          owner: 'TGG',
          branch,
          terminal_enabled: Boolean(tokenHash),
          write_mode: tokenHash ? 'token_bearer' : 'read_only_token_not_set',
          host,
          port: server?.address()?.port ?? port,
        });
      }
      if (method === 'GET' && pathname === '/.well-known/tgg-auto.json') {
        const manifest = JSON.parse(await fs.readFile(path.join(HERE, 'manifest.json'), 'utf8'));
        return sendJson(res, 200, {...manifest, ok: true, branch, terminal_enabled: Boolean(tokenHash)});
      }
      if (method === 'GET' && pathname === '/openapi.json') {
        return sendJson(res, 200, JSON.parse(await fs.readFile(path.join(HERE, 'openapi.json'), 'utf8')));
      }
      if (method === 'GET' && pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
      if (method === 'GET' && pathname === '/') return sendHtml(res, 200, renderMissionControl());
      if (method === 'GET' && pathname === '/terminal') return sendHtml(res, 200, renderTerminal());
      if (method === 'GET' && pathname === '/app.js') return sendText(res, 200, APP_JS, 'text/javascript; charset=utf-8');
      if (method === 'GET' && pathname === '/terminal.js') return sendText(res, 200, TERMINAL_JS, 'text/javascript; charset=utf-8');
      if (method === 'GET' && pathname === '/styles.css') return sendText(res, 200, STYLES_CSS, 'text/css; charset=utf-8');

      if (method === 'GET' && pathname === '/v1/status') {
        const status = await buildStatus({dataRoot, repoRoot, branch, env});
        return sendJson(res, 200, status);
      }
      if (method === 'GET' && pathname === '/v1/tasks') {
        const tasks = await store.listTasks({dataRoot, state: url.searchParams.get('state') || null, limit: url.searchParams.get('limit') || 200});
        return sendJson(res, 200, {ok: true, tasks: tasks.map((task) => ({
          id: task.id, title: task.title, state: task.state, priority: task.priority, attempts: task.attempts,
          maxAttempts: task.maxAttempts, dependsOn: task.dependsOn, blockedReason: task.blockedReason || null, result: task.result || null,
        }))});
      }
      const taskMatch = pathname.match(/^\/v1\/tasks\/([a-z0-9][a-z0-9._-]{1,79})(?:\/(retry|cancel))?$/);
      if (method === 'GET' && taskMatch && !taskMatch[2]) {
        return sendJson(res, 200, {ok: true, task: await store.getTask(taskMatch[1], {dataRoot})});
      }
      if (method === 'GET' && pathname === '/v1/task-definitions') {
        return sendJson(res, 200, {ok: true, definitions: listTaskDefinitions()});
      }
      if (method === 'POST' && pathname === '/v1/tasks') {
        const auth = authorize(req);
        if (!auth.ok) return sendJson(res, auth.status, {ok: false, error: auth.error});
        const input = await readBody(req);
        const task = await store.createTask(input, {dataRoot, repoRoot});
        return sendJson(res, 201, {ok: true, task});
      }
      if (method === 'POST' && pathname === '/v1/emergency/stop') {
        const auth = authorize(req);
        if (!auth.ok) return sendJson(res, auth.status, {ok: false, error: auth.error});
        return sendJson(res, 200, await emergencyStop({dataRoot, actor: 'mission-control', reason: 'emergency_stop'}));
      }
      if (method === 'POST' && taskMatch && taskMatch[2] === 'retry') {
        const auth = authorize(req);
        if (!auth.ok) return sendJson(res, auth.status, {ok: false, error: auth.error});
        return sendJson(res, 200, {ok: true, task: await store.retryTask(taskMatch[1], {dataRoot})});
      }
      if (method === 'POST' && taskMatch && taskMatch[2] === 'cancel') {
        const auth = authorize(req);
        if (!auth.ok) return sendJson(res, auth.status, {ok: false, error: auth.error});
        return sendJson(res, 200, {ok: true, task: await store.cancelTask(taskMatch[1], {dataRoot})});
      }
      if (method === 'GET' && pathname === '/v1/scheduler') {
        return sendJson(res, 200, {ok: true, scheduler: await getSchedulerState({dataRoot})});
      }
      if (method === 'POST' && pathname === '/v1/scheduler/tick') {
        const auth = authorize(req);
        if (!auth.ok) return sendJson(res, auth.status, {ok: false, error: auth.error});
        return sendJson(res, 200, await schedulerTick({dataRoot}));
      }
      if (method === 'POST' && (pathname === '/v1/scheduler/pause' || pathname === '/v1/scheduler/resume')) {
        const auth = authorize(req);
        if (!auth.ok) return sendJson(res, auth.status, {ok: false, error: auth.error});
        const scheduler = await setSchedulerState({paused: pathname.endsWith('/pause')}, {dataRoot});
        return sendJson(res, 200, {ok: true, scheduler});
      }
      if (method === 'POST' && pathname === '/v1/next') {
        const auth = authorize(req);
        if (!auth.ok) return sendJson(res, auth.status, {ok: false, error: auth.error});
        const result = await runNext({dataRoot, repoRoot, worker});
        return sendJson(res, 200, result);
      }
      if (method === 'POST' && pathname === '/v1/next/auto') {
        const auth = authorize(req);
        if (!auth.ok) return sendJson(res, auth.status, {ok: false, error: auth.error});
        const body = await readBody(req);
        const result = await runAuto({dataRoot, repoRoot, maxTasks: body.maxTasks || 3, stopOnFailure: body.stopOnFailure !== false, worker});
        return sendJson(res, 200, result);
      }
      if (method === 'POST' && pathname === '/v1/seed') {
        const auth = authorize(req);
        if (!auth.ok) return sendJson(res, auth.status, {ok: false, error: auth.error});
        return sendJson(res, 200, {ok: true, ...(await seedDefaultPlan({dataRoot}))});
      }
      if (method === 'GET' && pathname === '/v1/evidence') {
        const rows = await listReceipts({dataRoot, limit: url.searchParams.get('limit') || 100});
        return sendJson(res, 200, {ok: true, receipts: rows.map(({receipt}) => receipt).filter(Boolean)});
      }
      if (method === 'GET' && pathname === '/v1/evidence/verify') {
        return sendJson(res, 200, await verifyVault({dataRoot}));
      }
      if (method === 'GET' && pathname === '/v1/capabilities') {
        return sendJson(res, 200, await buildCapabilityRegister({repoRoot}));
      }
      if (method === 'GET' && pathname === '/v1/connectors') {
        return sendJson(res, 200, await connectorStatus({env}));
      }
      if (method === 'GET' && pathname === '/v1/connect/status') {
        return sendJson(res, 200, await connectStatus({env}));
      }
      if (method === 'GET' && pathname === '/v1/github/status') {
        return sendJson(res, 200, await githubStatus({repo: env.TGG_GITHUB_REPO || DEFAULT_REPO}));
      }
      if (method === 'GET' && pathname === '/v1/github/branches') {
        return sendJson(res, 200, await branchOwnershipReport({repo: env.TGG_GITHUB_REPO || DEFAULT_REPO}));
      }
      if (method === 'POST' && pathname === '/v1/terminal/exec') {
        const auth = authorize(req);
        if (!auth.ok) return sendJson(res, auth.status, {ok: false, error: auth.error});
        const body = await readBody(req);
        const line = String(body.line || '');
        const result = await runTerminalCommand(line, context);
        await fs.mkdir(dataRoot, {recursive: true});
        await fs.appendFile(path.join(dataRoot, 'terminal-history.jsonl'), JSON.stringify({at: new Date().toISOString(), line: line.slice(0, 200), ok: result.ok === true}) + '\n', 'utf8');
        return sendJson(res, 200, {...result, line: line.slice(0, 200)});
      }
      if (method === 'POST' && pathname === '/v1/browser/smoke') {
        const auth = authorize(req);
        if (!auth.ok) return sendJson(res, auth.status, {ok: false, error: auth.error});
        const {runBrowserSmoke} = await import('./browser-test.mjs');
        const address = server.address();
        const baseUrl = 'http://127.0.0.1:' + address.port;
        const report = await runBrowserSmoke({baseUrl, token, headless: env.TGG_BROWSER_HEADLESS !== '0', interact: false});
        const evidence = await prepareEvidenceFile(dataRoot, 'runs/browser-' + Date.now() + '.json', JSON.stringify(report, null, 2) + '\n', 'browser-report');
        const receipt = await appendReceipt({
          kind: 'browser-test',
          status: report.ok ? 'passed' : 'failed',
          exitCode: report.ok ? 0 : 1,
          summary: 'Browser smoke ' + (report.ok ? 'passed' : 'failed') + (report.blocked ? ': ' + report.blocked : ''),
          evidence: [evidence],
        }, {dataRoot});
        return sendJson(res, 200, {ok: report.ok === true, report, receipt: {id: receipt.id, seq: receipt.seq, receiptSha256: receipt.receiptSha256}});
      }
      return sendJson(res, 404, {ok: false, error: 'not_found'});
    } catch (error) {
      const message = String(error?.message || error);
      if (message === 'invalid_json') return sendJson(res, 400, {ok: false, error: 'invalid_json'});
      if (message === 'request_body_too_large') return sendJson(res, 413, {ok: false, error: message});
      const status = /_not_found$/.test(message) || message === 'task_not_found' ? 404 : 400;
      return sendJson(res, status, {ok: false, error: message.slice(0, 300)});
    }
  }

  server = http.createServer((req, res) => { handle(req, res).catch((error) => sendJson(res, 500, {ok: false, error: String(error?.message || error)})); });
  return {server, context, get url() { const address = server.address(); return address ? 'http://' + host + ':' + address.port : null; }};
}

export async function startMissionControl(options = {}) {
  const instance = createMissionControlServer(options);
  const env = options.env || process.env;
  const host = instance.context.host;
  const requestedPort = Number(options.port !== undefined ? options.port : (env.TGG_AUTO_PORT || 10080));
  await new Promise((resolve, reject) => {
    instance.server.once('error', reject);
    instance.server.listen(requestedPort, host, resolve);
  });
  const address = instance.server.address();
  return {
    server: instance.server,
    host,
    port: address.port,
    url: 'http://' + host + ':' + address.port,
    tokenConfigured: Boolean(String(options.token !== undefined ? options.token : (env.TGG_AUTO_TOKEN || '')).trim()),
    close: () => new Promise((resolve) => instance.server.close(() => resolve())),
  };
}
