#!/usr/bin/env node
/**
 * TGG Auto Suite 2027 - live integration evidence.
 * Starts isolated instances of the real TGG services (Projects, Source,
 * CONNECT) on free loopback ports with temporary data directories, then
 * proves Mission Control integration, Auto Next, the worker process, the
 * Evidence Vault and the PowerShell dashboard against them.
 * No production data or running production services are used.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {startMissionControl} from '../mission-control.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const {port} = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitFor(url, child, label) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (child && child.exitCode !== null) throw new Error(label + '_exited_early');
    try {
      const response = await fetch(url + '/health', {signal: AbortSignal.timeout(800)});
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(label + '_health_timeout');
}

function stopChild(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null) return resolve();
    const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} resolve(); }, 3000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    try { child.kill(); } catch { clearTimeout(timer); resolve(); }
  });
}

function spawnService(file, env) {
  const child = spawn(process.execPath, [path.join(ROOT, file)], {
    cwd: ROOT,
    env: {...process.env, ...env},
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr = (stderr + chunk.toString('utf8')).slice(-4000); });
  return {child, stderr: () => stderr};
}

async function main() {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-auto-live-'));
  const token = crypto.randomBytes(24).toString('hex');
  const connectToken = crypto.randomBytes(24).toString('hex');
  const children = [];
  let mission;
  const checks = [];
  const check = (name, ok, detail = null) => checks.push({name, ok: Boolean(ok), detail});
  try {
    const [projectsPort, sourcePort, connectPort] = await Promise.all([freePort(), freePort(), freePort()]);
    const projectsUrl = 'http://127.0.0.1:' + projectsPort;
    const sourceUrl = 'http://127.0.0.1:' + sourcePort;
    const connectUrl = 'http://127.0.0.1:' + connectPort;

    const projects = spawnService('tgg-projects/server.mjs', {
      TGG_PROJECTS_HOST: '127.0.0.1', TGG_PROJECTS_PORT: String(projectsPort),
      TGG_PROJECTS_ROOT: path.join(tempRoot, 'projects-data'),
      TGG_SOURCE_URL: sourceUrl, TGG_HIGGSFIELD_URL: 'http://127.0.0.1:9',
    });
    children.push(projects);
    const source = spawnService('tgg-source/server.mjs', {
      TGG_SOURCE_HOST: '127.0.0.1', TGG_SOURCE_PORT: String(sourcePort),
      TGG_SOURCE_ROOT: path.join(tempRoot, 'source-data'),
      TGG_PROJECTS_URL: projectsUrl, TGG_HIGGSFIELD_URL: 'http://127.0.0.1:9',
    });
    children.push(source);
    const connect = spawnService('tgg-connect/server.mjs', {
      TGG_CONNECT_HOST: '127.0.0.1', TGG_CONNECT_PORT: String(connectPort),
      TGG_CONNECT_TOKEN: connectToken, TGG_CONNECT_DATA: path.join(tempRoot, 'connect-data'),
      TGG_SOURCE_URL: sourceUrl, TGG_PROJECTS_URL: projectsUrl,
    });
    children.push(connect);
    await Promise.all([
      waitFor(projectsUrl, projects.child, 'tgg-projects').catch((error) => { throw new Error(error.message + ' ' + projects.stderr()); }),
      waitFor(sourceUrl, source.child, 'tgg-source').catch((error) => { throw new Error(error.message + ' ' + source.stderr()); }),
      waitFor(connectUrl, connect.child, 'tgg-connect').catch((error) => { throw new Error(error.message + ' ' + connect.stderr()); }),
    ]);
    check('tgg_projects_health', true, projectsUrl);
    check('tgg_source_health', true, sourceUrl);
    check('tgg_connect_health', true, connectUrl);

    const connectAuth = {authorization: 'Bearer ' + connectToken, 'content-type': 'application/json'};
    const connectTaskId = crypto.randomUUID();
    const connectTask = await fetch(connectUrl + '/v1/tasks', {
      method: 'POST',
      headers: connectAuth,
      body: JSON.stringify({
        schema: 'tgg.connect.task.v1',
        task_id: connectTaskId,
        created_at: new Date().toISOString(),
        requested_by: 'tgg-auto-suite-2027',
        project_id: 'tgg-auto',
        operation: 'git.clone',
        target_adapter: 'tgg-source',
        idempotency_key: 'tgg-auto-live-integration-1',
        inputs: {},
        approval: {required: false, policy: 'read-only-integration-proof'},
      }),
    });
    const connectTaskBody = await connectTask.json();
    check('connect_task_created', connectTask.status === 201 && connectTaskBody.task?.status === 'queued', connectTaskBody.error || connectTaskBody.task?.status || null);

    const dataRoot = path.join(tempRoot, 'auto-data');
    mission = await startMissionControl({
      dataRoot, token, port: 0, repoRoot: ROOT, branch: 'freebuff/tgg-auto-suite-2027',
      env: {
        ...process.env,
        TGG_SOURCE_URL: sourceUrl, TGG_PROJECTS_URL: projectsUrl,
        TGG_HIGGSFIELD_URL: 'http://127.0.0.1:9', TGG_CONNECT_URL: connectUrl,
        TGG_CONNECT_TOKEN: connectToken, TGG_FLOW_URL: 'http://127.0.0.1:9', TGG_COORDINATION_URL: 'http://127.0.0.1:9',
      },
    });
    const auth = {authorization: 'Bearer ' + token, 'content-type': 'application/json'};

    const connectStatus = await (await fetch(mission.url + '/v1/connect/status')).json();
    check('mission_control_reads_connect', connectStatus.ok === true, {adapterCount: connectStatus.adapterCount, active: connectStatus.activeAdapterIds, tasks: connectStatus.taskSummary});
    check('connect_reports_source_and_projects_active', connectStatus.activeAdapterIds?.includes('tgg-source') && connectStatus.activeAdapterIds?.includes('tgg-projects'));
    check('connect_task_ledger_visible', connectStatus.taskSummary?.queued >= 1 && connectStatus.recentTaskIds?.includes(connectTaskId));

    const status = await (await fetch(mission.url + '/v1/status')).json();
    const connectorMap = Object.fromEntries(status.connectors.map((row) => [row.id, row.online]));
    const connectors = await (await fetch(mission.url + '/v1/connectors')).json();
    check('connectors_sourced_from_connect', connectors.ok === true && connectors.source === 'tgg-connect' && connectors.connectors.length === 7, {count: connectors.connectors?.length});
    check('connectors_show_active_and_external_adapters', connectorMap['tgg-source'] === true && connectorMap['tgg-projects'] === true && connectorMap['tgg-relay'] === true && connectorMap['kilo'] === false && connectorMap['freebuff'] === false, connectorMap);

    const create = async (id, extra = {}) => {
      const response = await fetch(mission.url + '/v1/tasks', {
        method: 'POST', headers: auth,
        body: JSON.stringify({id, title: 'Live ' + id, definitionId: 'echo', params: {text: id + '-ok'}, maxAttempts: 1, timeoutMs: 30000, ...extra}),
      });
      return {status: response.status, body: await response.json()};
    };
    await create('live-echo', {priority: 100});
    await create('live-child', {priority: 90, dependsOn: ['live-echo']});
    const first = await (await fetch(mission.url + '/v1/next', {method: 'POST', headers: auth, body: '{}'})).json();
    check('mission_control_next_runs_echo', first.ok === true && first.task?.id === 'live-echo' && first.run?.exitCode === 0, first.receipt?.id || null);
    const tasksMid = await (await fetch(mission.url + '/v1/tasks')).json();
    const childMid = tasksMid.tasks.find((task) => task.id === 'live-child');
    check('auto_next_child_waits_for_dependency', childMid?.state === 'queued');

    const worker = spawnSync(process.execPath, [path.join(ROOT, 'tgg-auto', 'worker.mjs'), '--once', '--no-seed', '--data', dataRoot, '--max', '3', '--root', ROOT], {cwd: ROOT, encoding: 'utf8', timeout: 60000, windowsHide: true});
    let workerJson = null;
    try { workerJson = JSON.parse(worker.stdout.trim()); } catch {}
    check('worker_once_runs_dependent', worker.status === 0 && workerJson?.ran?.some((row) => row.taskId === 'live-child' && row.ok === true), workerJson ? workerJson.ran : worker.stdout.slice(0, 300));

    const tasksAfter = await (await fetch(mission.url + '/v1/tasks')).json();
    const byId = Object.fromEntries(tasksAfter.tasks.map((task) => [task.id, task.state]));
    check('both_live_tasks_done', byId['live-echo'] === 'done' && byId['live-child'] === 'done', byId);
    const verify = await (await fetch(mission.url + '/v1/evidence/verify')).json();
    check('vault_verified_after_live_runs', verify.ok === true && verify.count === 2, {count: verify.count, head: verify.head});

    let powershell = {available: process.platform === 'win32'};
    if (process.platform === 'win32') {
      const script = path.join(ROOT, 'tgg-auto', 'TGG-Auto.ps1');
      // Async spawn keeps this process's Mission Control event loop responsive.
      const runPs = (args) => new Promise((resolve) => {
        const child = spawn('powershell.exe', ['-NoProfile', '-File', script, ...args], {cwd: ROOT, windowsHide: true});
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
        child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
        const timer = setTimeout(() => { try { child.kill(); } catch {} }, 45000);
        child.on('close', (code) => { clearTimeout(timer); resolve({status: code, stdout, stderr}); });
        child.on('error', (error) => { clearTimeout(timer); resolve({status: -1, stdout, stderr: String(error?.message || error)}); });
      });
      const psStatus = await runPs(['-Url', mission.url, '-Action', 'status', '-Json']);
      let parsed = null;
      try { parsed = JSON.parse(psStatus.stdout); } catch {}
      powershell.statusJson = parsed?.ok === true && parsed?.service === 'tgg-auto';
      const psText = await runPs(['-Url', mission.url, '-Action', 'status']);
      powershell.statusText = psText.stdout.includes('TGG AUTO - MISSION CONTROL DASHBOARD');
      const psCaps = await runPs(['-Url', mission.url, '-Action', 'capabilities']);
      powershell.capabilities = psCaps.stdout.includes('CAPABILITY REGISTER');
      await create('live-ps', {priority: 80});
      const runNext = await runPs(['-Url', mission.url, '-Action', 'run-next', '-Token', token]);
      powershell.runNext = runNext.status === 0 && runNext.stdout.includes('Task live-ps DONE');
      const noToken = await runPs(['-Url', mission.url, '-Action', 'run-next']);
      powershell.runNextNoTokenExit = noToken.status;
      const offline = await runPs(['-Url', 'http://127.0.0.1:9', '-Action', 'status']);
      powershell.offlineExit = offline.status;
      check('powershell_dashboard_live_status', powershell.statusJson === true && powershell.statusText === true, {exit: psStatus.status, sample: psText.stdout.split('\n').slice(0, 6).join(' | ')});
      check('powershell_dashboard_live_capabilities', powershell.capabilities === true);
      check('powershell_dashboard_live_run_next', powershell.runNext === true, {exit: runNext.status, stdout: runNext.stdout.trim().slice(0, 200), stderr: runNext.stderr.trim().slice(0, 200)});
      check('powershell_requires_token_and_fails_cleanly_offline', powershell.runNextNoTokenExit === 3 && powershell.offlineExit === 2, {noToken: powershell.runNextNoTokenExit, offline: powershell.offlineExit});
    }
    const finalVerify = await (await fetch(mission.url + '/v1/evidence/verify')).json();
    const expectedReceiptCount = process.platform === 'win32' ? 3 : 2;
    check('final_vault_verified', finalVerify.ok === true && finalVerify.count === expectedReceiptCount, {count: finalVerify.count, expectedReceiptCount});

    const ok = checks.every((row) => row.ok);
    process.stdout.write(JSON.stringify({
      ok,
      schema: 'tgg.auto.live-integration.v1',
      branch: process.env.GITHUB_REF_NAME || spawnSync('git',['branch','--show-current'],{cwd:ROOT,encoding:'utf8'}).stdout?.trim() || null,
      commit: spawnSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).stdout?.trim() || null,
      fixtureWriterBranch: 'freebuff/tgg-auto-suite-2027',
      isolatedPorts: {projects: projectsPort, source: sourcePort, connect: connectPort, missionControl: mission.port},
      connectStatus: {ok: connectStatus.ok, adapterCount: connectStatus.adapterCount, activeAdapterIds: connectStatus.activeAdapterIds, taskSummary: connectStatus.taskSummary},
      connectors: connectorMap,
      vault: {ok: finalVerify.ok, count: finalVerify.count, head: finalVerify.head},
      powershell,
      checks,
    }, null, 2) + '\n');
    return ok ? 0 : 1;
  } catch (error) {
    process.stdout.write(JSON.stringify({ok: false, error: String(error?.message || error), checks}) + '\n');
    return 1;
  } finally {
    await mission?.close().catch(() => {});
    for (const service of children) await stopChild(service.child);
    await fs.rm(tempRoot, {recursive: true, force: true}).catch(() => {});
  }
}

main().then((code) => { process.exitCode = code; });
