import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Node 24 has global fetch. We target the installed Node (v24.22.1).

const SOURCE_PORT = 10030;
const PROJECTS_PORT = 10020;
const HIGGSFIELD_PORT = 10040;
const DEAD_PORT = 19999; // no service here

const SOURCE_URL = `http://127.0.0.1:${SOURCE_PORT}`;
const PROJECTS_URL = `http://127.0.0.1:${PROJECTS_PORT}`;
const HIGGSFIELD_URL = `http://127.0.0.1:${HIGGSFIELD_PORT}`;
const DEAD_URL = `http://127.0.0.1:${DEAD_PORT}`;

const servers = [];
let failures = 0;
let testRoot;

function log(msg){
  process.stdout.write(`[tgg-agent-hardening-test] ${msg}\n`);
}
function fail(msg){
  failures += 1;
  log(`FAIL: ${msg}`);
}
function assert(condition, msg){
  if(condition){ log(`ok: ${msg}`); return true; }
  fail(msg); return false;
}
async function assertThrows(fn, msg){
  try{
    await fn();
    fail(msg); return false;
  }catch{
    log(`ok: ${msg}`); return true;
  }
}

async function waitForHealth(baseUrl, serviceName, retries = 40){
  for(let i = 0; i < retries; i += 1){
    try{
      const r = await fetch(baseUrl + '/health', { signal: AbortSignal.timeout(1500) });
      if(r.ok){ const j = await r.json(); log(`${serviceName} healthy (${j.service})`); return true; }
    }catch{}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  return false;
}

function startServer(script, env, name){
  const child = spawn('node', [script], {
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  servers.push({ child, name });
  child.stdout.on('data', d => log(`${name}: ${d.toString().trim()}`));
  child.stderr.on('data', d => log(`${name} stderr: ${d.toString().trim()}`));
  child.on('exit', (code, signal) => log(`${name} exited code=${code} signal=${signal}`));
  return child;
}

async function cleanup(){
  for(const { child } of servers){
    try{ child.kill('SIGTERM'); }catch{}
  }
  await Promise.all(servers.map(s => new Promise(resolve => {
    if(s.child.exitCode !== null || s.child.signal !== null){ resolve(); return; }
    s.child.on('exit', resolve);
    setTimeout(resolve, 3000);
  })));
  if(testRoot) await rm(testRoot, {recursive:true, force:true});
}

async function stopAndExit(code){
  await cleanup();
  process.exit(code);
}

process.on('uncaughtException', error => {
  log(`UNCAUGHT: ${error && error.stack ? error.stack : error}`);
  stopAndExit(1);
});

async function main(){
  log('Starting existing TGG services (reused, not duplicated)…');

  testRoot = await mkdtemp(join(tmpdir(), 'tgg-agent-hardening-'));
  const projectsToken = randomBytes(32).toString('hex');
  startServer('tgg-projects/server.mjs', {
    TGG_PROJECTS_PORT: String(PROJECTS_PORT), TGG_PROJECTS_ROOT: join(testRoot, 'projects'),
    TGG_PROJECTS_INTERNAL_TOKEN: projectsToken
  }, 'tgg-projects');
  startServer('tgg-source/server.mjs', {
    TGG_SOURCE_PORT: String(SOURCE_PORT), TGG_SOURCE_ROOT: join(testRoot, 'source')
  }, 'tgg-source');
  startServer('tgg-higgsfield/server.mjs', {
    TGG_HIGGSFIELD_PORT: String(HIGGSFIELD_PORT), TGG_HIGGSFIELD_ROOT: join(testRoot, 'higgsfield')
  }, 'tgg-higgsfield');

  const sourceOk = await waitForHealth(SOURCE_URL, 'TGG Source');
  const projectsOk = await waitForHealth(PROJECTS_URL, 'TGG Projects');
  const higgsOk = await waitForHealth(HIGGSFIELD_URL, 'TGG Higgsfield');

  assert(sourceOk, 'TGG Source /health responds');
  assert(projectsOk, 'TGG Projects /health responds');
  assert(higgsOk, 'TGG Higgsfield /health responds');

  if(!(sourceOk && projectsOk && higgsOk)){
    log('Cannot proceed without TGG services.');
    return stopAndExit(1);
  }

  const { TggAgent, validRepoName, validBranchName, validSha, validJobId,
          validAgentId, validProjectId, validJobStatus, validCheckStatus,
          validCheckConclusion, safeError } = await import('../tgg-agent/agent.mjs');

  /* ===== 1. Input validation (sync, no network) ===== */
  log('--- input validation ---');
  assert(validRepoName('tgg-kilo-test') === 'tgg-kilo-test', 'validRepoName accepts valid name');
  await assertThrows(() => { validRepoName('bad/name'); }, 'validRepoName rejects slash');
  await assertThrows(() => { validRepoName(''); }, 'validRepoName rejects empty');
  await assertThrows(() => { validRepoName('a'.repeat(101)); }, 'validRepoName rejects >100 chars');

  assert(validBranchName('kilo-branch') === 'kilo-branch', 'validBranchName accepts valid branch');
  assert(validBranchName('kilo/branch') === 'kilo/branch', 'validBranchName accepts a namespaced Git branch');
  await assertThrows(() => { validBranchName('kilo//branch'); }, 'validBranchName rejects an empty namespace segment');
  await assertThrows(() => { validBranchName('kilo/../branch'); }, 'validBranchName rejects a traversal segment');

  assert(validSha('a'.repeat(40)) === 'a'.repeat(40), 'validSha accepts 40 hex');
  await assertThrows(() => { validSha('HEAD'); }, 'validSha rejects HEAD');
  await assertThrows(() => { validSha('not-hex-!'); }, 'validSha rejects non-hex');

  assert(validJobId('tgg-hf-123-abc') === 'tgg-hf-123-abc', 'validJobId accepts valid id');
  await assertThrows(() => { validJobId('not-a-job-id'); }, 'validJobId rejects invalid id');

  assert(validAgentId('kilo-code') === 'kilo-code', 'validAgentId accepts valid id');
  await assertThrows(() => { validAgentId('bad/id'); }, 'validAgentId rejects slash');

  assert(validProjectId('tgg-kilo') === 'tgg-kilo', 'validProjectId accepts valid id');
  await assertThrows(() => { validProjectId('bad/id'); }, 'validProjectId rejects slash');

  assert(validJobStatus('running') === 'running', 'validJobStatus accepts running');
  await assertThrows(() => { validJobStatus('started'); }, 'validJobStatus rejects unknown');

  assert(validCheckStatus('completed') === 'completed', 'validCheckStatus accepts completed');
  assert(validCheckStatus(null) === 'completed', 'validCheckStatus defaults null to completed');
  await assertThrows(() => { validCheckStatus('weird'); }, 'validCheckStatus rejects unknown');

  assert(validCheckConclusion('success') === 'success', 'validCheckConclusion accepts success');
  assert(validCheckConclusion(null) === null, 'validCheckConclusion passes null through');
  await assertThrows(() => { validCheckConclusion('bogus'); }, 'validCheckConclusion rejects unknown');

  /* ===== 2. safeError redaction ===== */
  log('--- secret redaction ---');
  const fakeErr = new Error('connection failed token=abcdef1234567890abcdef1234567890 path=/home/user/.secret/key');
  const sanitized = safeError(fakeErr);
  assert(!sanitized.error.includes('abcdef1234567890abcdef1234567890'), 'safeError redacts long tokens');
  assert(!sanitized.error.includes('/home/user/'), 'safeError redacts file paths');
  assert(sanitized.error.includes('[redacted]') || sanitized.error.includes('[path]'), 'safeError uses redaction markers');

  /* ===== 3. Service unavailable handling ===== */
  log('--- service unavailable ---');
  const deadAgent = new TggAgent({
    agentId: 'kilo-code-dead',
    sourceUrl: SOURCE_URL,
    projectsUrl: PROJECTS_URL,
    higgsfieldUrl: DEAD_URL
  });
  const deadHealth = await deadAgent.health();
  assert(deadHealth.ok === false, 'health reports not-ok when higgsfield unreachable');
  assert(deadHealth.status === 'degraded', 'status is degraded when a service is down');
  assert(deadHealth.services.tgg_higgsfield.ok === false, 'higgsfield marked not-ok');
  assert(deadHealth.services.tgg_higgsfield.code === 'service_unreachable', 'higgsfield code is service_unreachable');
  assert(deadHealth.services.tgg_source.ok === true, 'source still ok');
  assert(deadHealth.services.tgg_projects.ok === true, 'projects still ok');
  assert(deadAgent.lastError && deadAgent.lastError.code === 'services_degraded', 'lastError populated on degradation');

  /* ===== 4. Agent against live services (happy path) ===== */
  log('--- live agent happy path ---');
  const agent = new TggAgent({
    agentId: 'kilo-code-hardening',
    sourceUrl: SOURCE_URL,
    projectsUrl: PROJECTS_URL,
    higgsfieldUrl: HIGGSFIELD_URL,
    projectsInternalToken: projectsToken
  });
  const health = await agent.health();
  assert(health.ok === true, 'live agent health ok');
  assert(health.status === 'online', 'live agent status online');

  const status = await agent.getStatus();
  assert(status.status === 'online', 'getStatus reports online');
  assert(status.health_failures === 0, 'no health failures on live services');

  const registration = await agent.register();
  assert(registration.ok === true, 'agent registers successfully');
  assert(registration.status === 'online', 'agent online after registration');
  assert(agent.registeredAt !== null, 'registeredAt set');

  /* ===== 5. Duplicate registration ===== */
  log('--- duplicate registration ---');
  const registration2 = await agent.register();
  assert(registration2.ok === true, 'duplicate registration succeeds (idempotent asset/event)');

  /* ===== 6. Job creation + honest status ===== */
  log('--- job lifecycle ---');
  const jobResult = await agent.createJob({
    projectId: 'tgg-kilo',
    mode: 'image',
    preset: 'tgg-cinematic-world',
    prompt: 'hardening test job',
    sourceRepo: 'tggm803sc/tggm',
    sourceBranch: 'kilo/tgg-agent-integration-foundation'
  });
  assert(jobResult.ok === true, 'job created');
  const job = jobResult.job;
  assert(job && job.status === 'queued', 'new job is queued (not falsely running)');

  const fetched = await agent.getJob(job.id);
  assert(fetched.ok === true, 'job fetchable by id');
  assert(fetched.data.job.status === 'queued', 'fetched job status stays queued');

  /* ===== 7. Cancellation ===== */
  log('--- cancellation ---');
  const cancelled = await agent.cancelJob(job.id);
  assert(cancelled.ok === true, 'job can be cancelled');
  assert(cancelled.data.job.status === 'cancelled', 'cancelled job status is cancelled');

  /* ===== 8. Retry on non-retryable job (failed/cancelled only) ===== */
  log('--- retry validation ---');
  // cancel again -> already cancelled, should return job unchanged (job-store returns job)
  const alreadyCancelled = await agent.cancelJob(job.id);
  assert(alreadyCancelled.ok === true, 're-cancel returns job unchanged');
  // retry a cancelled job -> should create new job
  const retried = await agent.retryJob(job.id);
  assert(retried.ok === true, 'retry of cancelled job creates new job');
  assert(retried.data.job && retried.data.job.id !== job.id, 'retry produces a new job id');
  assert(retried.data.job.status === 'queued', 'retried job starts queued');

  /* ===== 9. Invalid job id validation (throws before network) ===== */
  log('--- invalid input rejection ---');
  await assertThrows(() => agent.getJob('not-a-job-id'), 'getJob rejects invalid job id');
  await assertThrows(() => agent.cancelJob('not-a-job-id'), 'cancelJob rejects invalid job id');
  await assertThrows(() => agent.retryJob('not-a-job-id'), 'retryJob rejects invalid job id');

  /* ===== 10. Source operations with invalid input ===== */
  log('--- source input validation ---');
  await assertThrows(() => agent.createSourceRepo({repo: 'bad/name'}), 'createSourceRepo rejects bad name');
  await assertThrows(() => agent.createSourceBranch({repo: 'ok', branch: 'kilo/branch.lock'}), 'createSourceBranch rejects a reserved Git ref suffix');
  await assertThrows(() => agent.createSourceCommit({repo: 'ok', branch: 'b', message: 'm', files: []}), 'createSourceCommit rejects empty files');
  await assertThrows(() => agent.createSourceCheckRun({repo: 'ok', sha: 'HEAD'}), 'createSourceCheckRun rejects HEAD sha');

  const repoName = 'tgg-agent-hardening';
  const sourceRepo = await agent.createSourceRepo({repo: repoName});
  assert(sourceRepo.ok === true, 'Source created the branch test repository');
  const sourceBranch = await agent.createSourceBranch({repo: repoName, branch: 'kilo/branch'});
  assert(sourceBranch.ok === true && sourceBranch.data.branches.some(branch => branch.name === 'kilo/branch'),
    'Source created a namespaced Git branch through the Agent');

  /* ===== 11. Secret leakage: scan all response payloads for tokens ===== */
  log('--- secret leakage scan ---');
  const tokenPattern = /[A-Za-z0-9_\-]{32,}/;
  const scan = (label, value)=>{
    const s = JSON.stringify(value);
    if(tokenPattern.test(s)){
      fail(`possible secret-like string in ${label}`);
      return false;
    }
    return true;
  };
  // Register payload metadata should not contain raw tokens
  const regMeta = registration.metadata || {};
  scan('registration.metadata', regMeta);
  // Health services data should not contain raw tokens
  scan('health.services', health.services);

  /* ===== 12. Checkpoint + event + registry ===== */
  log('--- checkpoint/event/registry ---');
  const checkpoint = await agent.createCheckpoint({
    projectId: 'tgg-kilo',
    title: 'hardening checkpoint',
    notes: 'hardening test checkpoint',
    metadata: { test: 'hardening' }
  });
  assert(checkpoint.ok === true, 'checkpoint created');

  const event = await agent.recordEvent({
    projectId: 'tgg-kilo',
    type: 'kilo-agent-hardening-test',
    title: 'hardening event',
    status: 'saved'
  });
  assert(event.ok === true, 'event recorded');

  const unauthenticatedAgent = new TggAgent({
    agentId: 'kilo-code-registry-unauthenticated', projectsUrl: PROJECTS_URL, projectsInternalToken: ''
  });
  const deniedRegistry = await unauthenticatedAgent.getRegistry();
  assert(deniedRegistry.status === 401 && deniedRegistry.data.error === 'internal_authorization_required',
    'registry rejects an agent without the internal token');
  const registry = await agent.getRegistry();
  assert(registry.ok === true, 'registry readable');
  const kiloProject = (registry.data && registry.data.projects || []).find(p => p.id === 'tgg-kilo');
  assert(kiloProject && kiloProject.id === 'tgg-kilo', 'tgg-kilo in registry');

  /* ===== 13. Recovery detection ===== */
  log('--- recovery ---');
  const recovered = await agent.recover();
  assert(recovered.recovered === true, 'recovery succeeds when registered and healthy');
  assert(recovered.health.ok === true, 'recovery health ok');

  /* ===== 14. Existing services still healthy ===== */
  log('--- post-activity health ---');
  const after = await fetch(SOURCE_URL + '/health');
  assert(after.ok, 'TGG Source healthy after activity');
  const afterP = await fetch(PROJECTS_URL + '/health');
  assert(afterP.ok, 'TGG Projects healthy after activity');
  const afterH = await fetch(HIGGSFIELD_URL + '/health');
  assert(afterH.ok, 'TGG Higgsfield healthy after activity');

  log(`Hardening test complete. Failures: ${failures}`);
  await stopAndExit(failures > 0 ? 1 : 0);
}

main().catch(error => {
  log(`UNCAUGHT: ${error && error.stack ? error.stack : error}`);
  stopAndExit(1);
});
