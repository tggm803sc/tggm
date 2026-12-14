/**
 * Static-only hosted review of the OWNER-GATED specification. This suite
 * MUST NEVER start Docker, touch a port, exit Safe Recovery, or read secrets.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=path.dirname(fileURLToPath(import.meta.url));
const read=name=>fs.readFile(path.join(dir,name),'utf8');
test('manifest cannot accidentally run in default Compose profile',async()=>{
  const yaml=await read('compose.yaml');
  assert.match(yaml,/profiles:\s*\[owner-approved-proof\]/);
  assert.match(yaml,/restart:\s*"no"/);
  assert.match(yaml,/user:\s*"1000:1000"/);
  assert.match(yaml,/read_only:\s*true/);
  assert.match(yaml,/no-new-privileges:true/);
  assert.match(yaml,/cap_drop:\s*\[ALL\]/);
  assert.doesNotMatch(yaml,/privileged:\s*true|network_mode:\s*host/);
});
test('proof-only Docker network denies non-loopback host binding and public services',async()=>{
  const yaml=await read('compose.yaml');
  assert.match(yaml,/"127\.0\.0\.1:10050:10050"/);
  assert.match(yaml,/internal:\s*true/);
  assert.match(yaml,/attachable:\s*false/);
  assert.match(yaml,/connect-proof-isolated/);
  assert.doesNotMatch(yaml,/0\.0\.0\.0:10050:10050|\b80:80\b|\b443:443\b/);
  assert.doesNotMatch(yaml,/\/var\/run\/docker\.sock|:\/home\/|:\/workspace|:\/mnt\/data/);
  assert.doesNotMatch(yaml,/tgg-source-data|tgg-projects-data|tgg-deploy-data/);
});
test('startup allowances are explicit and confined to disposable container',async()=>{
  const yaml=await read('compose.yaml');
  assert.match(yaml,/TGG_CONNECT_CONTAINER_BRIDGE:\s*"1"/);
  assert.match(yaml,/TGG_SAFE_RECOVERY_MODE:\s*"false"/);
  assert.match(yaml,/TGG_CONNECT_ALLOW_NON_LOOPBACK:\s*"1"/);
  assert.match(yaml,/TGG_CONNECT_HOST:\s*"0\.0\.0\.0"/);
  assert.match(yaml,/TGG_CONNECT_PROOF_TOKEN:\?Owner-generated ephemeral proof token required/);
  assert.doesNotMatch(yaml,/\bTGG_CONNECT_GITHUB_VERIFY_TOKEN:\s*[^#\n]/);
  assert.doesNotMatch(yaml,/\bTGG_CONNECT_WORKFLOW_POLICY_FILE:\s*[^#\n]/);
});
test('24 all-UNVERIFIED proof gates and owner denial are machine-readable',async()=>{
  const p=JSON.parse(await read('proof-checklist.json'));
  assert.equal(p.status,'SPECIFICATION_ONLY_NOT_EXECUTED');
  assert.equal(p.ownerApproval.granted,false);
  assert.equal(p.studio.state,'SAFE_RECOVERY_OFFLINE');
  assert.equal(p.studio.touched,false);
  assert.equal(p.studio.exitAuthorized,false);
  assert.equal(p.environment.dockerExecuted,false);
  assert.equal(p.environment.githubPrivateProofAuthorized,false);
  assert.equal(p.steps.length,24);
  assert.ok(p.steps.every(x=>x.status==='UNVERIFIED'&&x.evidence===null));
  assert.equal(p.result.dockerPrivateSandboxProof,'NOT_RUN');
  assert.equal(p.result.securityApproval,'PENDING');
});
test('spec demands real SHA256 and master-only approval; never self-approves',async()=>{
  const md=await read('OWNER-PROOF-SPEC.md');
  for(const phrase of [
    'ddc3feee1a46715e35f8a19a5150ae93e429db0f',
    'generateMasterToken()','TGG_CONNECT_PROOF_TOKEN','tgg.connect.task.v1',
    'artifact.verify','tgg-relay','blocked','queued','claim_id','succeeded',
    'SHA-256','internal:true','127.0.0.1:10050',
    'scope','No task may push/merge/deploy',
    'owner-only','sandbox_target','repository_id',
    'The-Studio remains offline',
  ]) assert.ok(md.includes(phrase),'missing '+phrase);
  assert.ok(md.includes('NOT RUN'));
  assert.match(md,/No fallback to `tggm803sc\/tggm`/);
});
test('mutations to server/workflow policy are NOT required for the proof recipe',async()=>{
  const spec=await read('OWNER-PROOF-SPEC.md');
  const yaml=await read('compose.yaml');
  assert.ok(spec.includes('the existing'));
  assert.equal((yaml.match(/\bservices:/g)||[]).length,1);
  assert.equal((yaml.match(/^  connect-proof:/gm)||[]).length,1);
  assert.equal((yaml.match(/^  tgg-connect:/gm)||[]).length,0);
  assert.ok(!yaml.includes('secrets.GITHUB_TOKEN'));
});
