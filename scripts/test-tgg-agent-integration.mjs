import { spawn } from 'node:child_process';

// Node 24 has global fetch. We target the installed Node (v24.22.1).

const SOURCE_PORT = 10030;
const PROJECTS_PORT = 10020;
const HIGGSFIELD_PORT = 10040;
const AGENT_PORT = 10051; // avoid clashing with a manually-run server

const SOURCE_URL = `http://127.0.0.1:${SOURCE_PORT}`;
const PROJECTS_URL = `http://127.0.0.1:${PROJECTS_PORT}`;
const HIGGSFIELD_URL = `http://127.0.0.1:${HIGGSFIELD_PORT}`;
const AGENT_URL = `http://127.0.0.1:${AGENT_PORT}`;
const PROJECTS_INTERNAL_TOKEN = 'tgg-agent-test-internal-token-0123456789abcdef';

const servers = [];
let failures = 0;

function log(msg){
  process.stdout.write(`[tgg-agent-test] ${msg}\n`);
}
function fail(msg){
  failures += 1;
  log(`FAIL: ${msg}`);
}
function assert(condition, msg){
  if(condition){ log(`ok: ${msg}`); return true; }
  fail(msg); return false;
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
  const { TggAgent } = await import('../tgg-agent/agent.mjs');
  const defaultAgent = new TggAgent();
  assert(defaultAgent.capabilities().agent_id === (process.env.TGG_KILON_AGENT_ID || 'kilo-code'),
    'agent without an explicit ID uses the configured or built-in ID');

  log('Starting existing TGG services (reused, not duplicated)…');

  const testRoot = process.env.TGG_AGENT_TEST_ROOT || '/tmp/tgg-agent-integration';
  startServer('tgg-projects/server.mjs', { TGG_PROJECTS_PORT: String(PROJECTS_PORT), TGG_PROJECTS_ROOT: `${testRoot}/projects`, TGG_PROJECTS_INTERNAL_TOKEN: PROJECTS_INTERNAL_TOKEN }, 'tgg-projects');
  startServer('tgg-source/server.mjs',   { TGG_SOURCE_PORT: String(SOURCE_PORT), TGG_SOURCE_ROOT: `${testRoot}/source` },   'tgg-source');
  startServer('tgg-higgsfield/server.mjs', { TGG_HIGGSFIELD_PORT: String(HIGGSFIELD_PORT), TGG_HIGGSFIELD_ROOT: `${testRoot}/higgsfield` }, 'tgg-higgsfield');

  const sourceOk = await waitForHealth(SOURCE_URL, 'TGG Source');
  const projectsOk = await waitForHealth(PROJECTS_URL, 'TGG Projects');
  const higgsOk = await waitForHealth(HIGGSFIELD_URL, 'TGG Higgsfield');

  assert(sourceOk, 'TGG Source /health responds');
  assert(projectsOk, 'TGG Projects /health responds');
  assert(higgsOk, 'TGG Higgsfield /health responds');

  if(!(sourceOk && projectsOk && higgsOk)){
    log('Cannot proceed without TGG services.');
    process.exitCode = 1;
    return;
  }

  // Unique branch name per run so the test is repeatable against persistent /data state.
  const branchName = 'kilo-agent-test-' + Date.now();
  const repoName = 'tgg-kilo-test';

  // Exercise the Kilo Code agent against live TGG services.
  const agent = new TggAgent({
    agentId: 'kilo-code-test',
    sourceUrl: SOURCE_URL,
    projectsUrl: PROJECTS_URL,
    higgsfieldUrl: HIGGSFIELD_URL,
    projectsInternalToken: PROJECTS_INTERNAL_TOKEN
  });

  const health = await agent.health();
  assert(health.ok === true, 'agent health: all three TGG services online');
  assert(health.status === 'online', 'agent status is online when services are up');

  const status = await agent.getStatus();
  assert(status.status === 'online', 'agent.getStatus() reports online');
  assert(Array.isArray(status.job_states) && status.job_states.includes('running'),
    'agent exposes explicit, recoverable job states');

  // Register agent in TGG Projects (asset + event).
  const registration = await agent.register();
  assert(registration.ok === true, 'agent registered in TGG Projects (event + asset)');
  assert(registration.status === 'online', 'agent status online after registration');

  // Create a Higgsfield job through the existing job foundation.
  const jobResult = await agent.createJob({
    projectId: 'tgg-kilo',
    mode: 'image',
    preset: 'tgg-cinematic-world',
    prompt: 'TGG Kilo Code phase 1 integration test build',
    sourceRepo: 'tggm803sc/tggm',
    sourceBranch: 'kilo/tgg-agent-integration-foundation'
  });
  assert(jobResult.ok === true, 'Higgsfield job created (reused job foundation)');
  const job = jobResult.job;
  assert(job && job.id && /^tgg-hf-/.test(job.id), 'job has a valid tgg-hf- id');
  // Honest job status: accepted jobs are 'queued', never falsely 'running'.
  assert(job && job.status === 'queued', 'new job status is queued (not falsely running)');

  // Read the job back and confirm status is preserved honestly.
  const fetched = await agent.getJob(job.id);
  assert(fetched.ok === true, 'job can be fetched by id');
  assert(fetched.data && fetched.data.job && fetched.data.job.status === 'queued',
    'fetched job status remains queued');

  // List jobs for the project.
  const listed = await agent.listJobs({ projectId: 'tgg-kilo' });
  assert(listed.ok === true, 'jobs listable by project');
  assert(Array.isArray(listed.data && listed.data.jobs), 'jobs list returns an array');

  // TGG Source operations: create repo, then branch, commit, check-run.
  const createdRepo = await agent.createSourceRepo({ repo: repoName });
  assert(createdRepo.ok === true || createdRepo.status === 409,
    'source repo created (or already exists)');

  const branch = await agent.createSourceBranch({
    repo: repoName,
    branch: branchName,
    from: 'HEAD'
  });
  assert(branch.ok === true, 'source branch created on existing repo');

  const commit = await agent.createSourceCommit({
    repo: repoName,
    branch: branchName,
    message: 'chore(tgg-agent): phase 1 integration test commit',
    files: [{ path: 'TEST.md', content: 'TGG Kilo Code integration test\n' }]
  });
  assert(commit.ok === true, 'source commit created on existing repo');
  const commitSha = commit.data && commit.data.result && commit.data.result.head
    ? String(commit.data.result.head)
    : null;
  assert(commitSha && /^[a-f0-9]{40}$/.test(commitSha), 'commit returned a real 40-char SHA');

  const check = await agent.createSourceCheckRun({
    repo: repoName,
    sha: commitSha,
    name: 'tgg-kilo',
    status: 'completed',
    conclusion: 'success',
    summary: 'Kilo Code phase 1 integration test check'
  });
  assert(check.ok === true, 'source check-run created on existing repo');

  // TGG Projects: checkpoint + event.
  const checkpoint = await agent.createCheckpoint({
    projectId: 'tgg-kilo',
    title: 'Kilo Code phase 1 checkpoint',
    notes: 'Integration test checkpoint against live TGG Projects.',
    metadata: { test: 'tgg-agent-integration', agent_id: 'kilo-code-test' }
  });
  assert(checkpoint.ok === true, 'TGG Projects checkpoint/snapshot created');

  const event = await agent.recordEvent({
    projectId: 'tgg-kilo',
    type: 'kilo-agent-integration-test',
    title: 'Kilo Code integration test event',
    status: 'saved',
    metadata: { test: 'tgg-agent-integration' }
  });
  assert(event.ok === true, 'TGG Projects event recorded');

  // Registry still readable.
  const registry = await agent.getRegistry();
  assert(registry.ok === true, 'TGG Projects registry readable');
  const kiloProject = (registry.data && registry.data.projects || []).find(p => p.id === 'tgg-kilo');
  assert(kiloProject && kiloProject.id === 'tgg-kilo', 'tgg-kilo project present in registry');

  // TGG Visual Intelligence: Project Lens reads the same authoritative services.
  const projectLens = await agent.getProjectLens();
  assert(projectLens.ok === true, 'Project Lens receives live registry, repository and health evidence');
  assert(projectLens.snapshot && projectLens.snapshot.mode === 'read-only', 'Project Lens is explicitly read-only');
  assert(projectLens.snapshot.projects.some(project => project.id === 'tgg-kilo'), 'Project Lens includes the registered TGG Kilo project');
  assert(projectLens.snapshot.services['tgg-source'].state === 'healthy', 'Project Lens reports healthy TGG Source from live health evidence');

  // Navigator search delegates to the existing literal TGG Source search API.
  const navigator = await agent.searchNavigator({repo:repoName, query:'integration test', ref:commitSha});
  assert(navigator.ok === true, 'Navigator search calls TGG Source read-only search');
  assert(Array.isArray(navigator.data.results), 'Navigator returns a structured results array');
  log('Navigator search evidence: '+JSON.stringify(navigator.data.results));
  assert(navigator.data.results.some(row => row.path === 'TEST.md' && row.line === 1), 'Navigator returns matching file and line evidence');
  // Navigator fuzzy path discovery ranks the authoritative Source tree without indexing or writes.
  const pathResults = await agent.searchNavigatorPaths({repo:repoName, query:'TEST.md', ref:commitSha});
  assert(pathResults.ok === true, 'Navigator fuzzy path search reads the TGG Source tree');
  assert(pathResults.mode === 'read-only-fuzzy-paths', 'Navigator path search declares its read-only mode');
  assert(pathResults.results.some(row => row.path === 'TEST.md'), 'Navigator fuzzy path search returns the matching repository file');
  // Code Doctor analyzes supplied build/test logs without executing commands.
  const doctor = agent.analyzeCodeDoctor({log:'src/main.ts(4,2): error TS2307: Cannot find module\nnot ok 2 - sample test'});
  assert(doctor.ok === true && doctor.mode === 'read-only-log-analysis', 'Code Doctor returns an explicitly read-only analysis');
  assert(doctor.summary.errors === 2, 'Code Doctor counts compiler and test errors');
  assert(doctor.diagnostics.some(row => row.hint.category === 'dependency_or_import'), 'Code Doctor provides a cautious missing-module hint');
  // Safe Refactor preview reads the exact TGG Source base and never writes a commit.
  const preview = await agent.previewPatch({
    repo:repoName,
    branch:branchName,
    baseSha:commitSha,
    files:[{path:'TEST.md',content:'TGG Kilo Code integration test\nUpdated by preview only.\n'}]
  });
  assert(preview.ok === true && preview.mode === 'read-only-patch-preview', 'Patch Preview is explicitly read-only');
  assert(preview.apply_state === 'not_applied' && preview.changed_files === 1, 'Patch Preview reports changes without applying them');
  assert(preview.files[0].status === 'modified' && preview.files[0].base_hash, 'Patch Preview includes the verified base file hash');
  assert(preview.files[0].additions === 1 && preview.files[0].deletions === 0, 'Patch Preview preserves trailing newline semantics in exact source content');
  const stalePreview = await agent.previewPatch({repo:repoName,branch:branchName,baseSha:'0'.repeat(40),files:[{path:'TEST.md',content:'stale'}]});
  assert(stalePreview.code === 'stale_base' && stalePreview.status === 409, 'Patch Preview rejects a stale base revision');
  const unchangedHead = await agent.searchNavigator({repo:repoName,query:'integration test',ref:commitSha});
  assert(unchangedHead.ok === true, 'Preview leaves the canonical source commit intact');




  // Existing services still respond after agent activity.
  const after = await fetch(SOURCE_URL + '/health');
  assert(after.ok, 'TGG Source still healthy after agent activity');
  const afterP = await fetch(PROJECTS_URL + '/health');
  assert(afterP.ok, 'TGG Projects still healthy after agent activity');
  const afterH = await fetch(HIGGSFIELD_URL + '/health');
  assert(afterH.ok, 'TGG Higgsfield still healthy after agent activity');

  log(`Integration test complete. Failures: ${failures}`);
  await stopAndExit(failures > 0 ? 1 : 0);
}

main().catch(error => {
  log(`UNCAUGHT: ${error && error.stack ? error.stack : error}`);
  stopAndExit(1);
});
