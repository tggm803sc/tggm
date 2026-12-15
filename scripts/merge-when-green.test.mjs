import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const gate = fileURLToPath(new URL('./merge-when-green.mjs',import.meta.url));
const approved = 'a'.repeat(40);
const fake = '#!' + process.execPath + '\n' + "const { readFileSync, appendFileSync } = require('node:fs');\nconst argv = process.argv.slice(2), scenario = process.env.CASE, log = process.env.CALLS;\nappendFileSync(log,JSON.stringify(argv)+'\\n');\nconst a='a'.repeat(40), b='b'.repeat(40);\nconst out = x=>process.stdout.write(JSON.stringify(x));\nif(argv[0]=='pr'&&argv[1]=='view'){\n  const f=argv[argv.length-1], final=f.includes('mergeable'), after=f.includes('mergeCommit');\n  const head=scenario==='wrong'||(scenario==='moved'&&final)?b:a;\n  out({number:283,headRefOid:head,state:after?(scenario==='unconfirmed'?'OPEN':'MERGED'):(scenario==='closed'?'CLOSED':'OPEN'),\n    baseRefName:scenario==='wrong-base'?'staging':'main',isDraft:scenario==='draft',mergedAt:after&&scenario!=='unconfirmed'?'2026-12-12T00:00:00Z':null,\n    reviewDecision:scenario==='review'?'REVIEW_REQUIRED':scenario==='changed-review'&&final?'CHANGES_REQUESTED':scenario==='unknown-review'?'UNKNOWN':'APPROVED',\n    mergeable:scenario==='unknown-merge'?'UNKNOWN':'MERGEABLE',\n    mergeStateStatus:scenario==='dirty'?'BLOCKED':'CLEAN',mergeCommit:after?{oid:b}:undefined});\n}else if(argv[0]==='api'){\n  if(!argv[argv.length-1].includes('/commits/'+a+'/')){process.exitCode=11;return;}\n  if(argv[argv.length-1].includes('/status?')){\n    out([{sha:scenario==='wrong-status-sha'?b:a,total_count:0,statuses:[]}]);\n  }else{\n    if(scenario==='malformed'){process.stdout.write('malformed-json');return;}\n    if(scenario==='api-refused'){process.stderr.write('private-provider-detail');process.exitCode=1;return;}\n    const conclusions={failure:'failure',skip:'skipped',unknown:'unexpected',pending:null};\n    const row={id:1,name:'Test, build and prove the bundle',head_sha:scenario==='stale-check'?b:a,\n      status:scenario==='pending'?'queued':'completed',conclusion:scenario in conclusions?conclusions[scenario]:'success'};\n    const first=scenario==='missing'?[]:[row];\n    out([{total_count:scenario==='partial'||scenario==='split'||scenario==='duplicate'?2:first.length,check_runs:first},\n      ...(scenario==='split'||scenario==='duplicate'?[{total_count:2,check_runs:[{...row,id:2,name:scenario==='split'?'Cinematic check':row.name}]}]:[])]);\n  }\n}else if(argv[0]==='pr'&&argv[1]==='merge'){\n  if(scenario==='race'){process.exitCode=1;return;}\n  if(!argv.includes('--match-head-commit')||argv[argv.indexOf('--match-head-commit')+1]!==a||\n     argv.includes('--admin')||argv.includes('--delete-branch')||argv.includes('--auto'))process.exitCode=19;\n}else process.exitCode=12;";
const allScenarios = ['wrong','moved','draft','closed','wrong-base','review','changed-review','unknown-review','unknown-merge','dirty',
  'malformed','api-refused','partial','duplicate','failure','skip','unknown','stale-check','wrong-status-sha','pending','missing'];

async function run(scenario,args) {
  const dir = await mkdtemp(join(tmpdir(),'tgg-fake-gh-'));
  try {
    const cmd=join(dir,'gh'), log=join(dir,'calls.jsonl');
    await writeFile(cmd,fake);
    await chmod(cmd,0o700);
    await writeFile(log,'');
    const res=spawnSync(process.execPath,[gate,...args],{encoding:'utf8',timeout:7000,
      env:{PATH:dir,CASE:scenario,CALLS:log}});
    assert.equal(res.error,undefined,basename(gate));
    const calls=(await readFile(log,'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);
    const merges=calls.filter(a=>a[0]==='pr'&&a[1]==='merge');
    return {res,merges,calls};
  } finally {await rm(dir,{recursive:true,force:true});}
}
const good=['283','--approved-head',approved,'--timeout','3'];
test('authorization must name an approved immutable SHA; no provider call on argument errors',async()=>{
  for (const args of [['283'],['283','--approved-head','bad'],['283','--approved-head',approved,'--admin','force']]) {
    const {res,calls}=await run('green',args);assert.equal(res.status,1);assert.deepEqual(calls,[]);
  }
});
test('GitHub receives one explicit conditional squash, with branch deletion and bypass flags absent',async()=>{
  for (const scenario of ['green','split']) {
    const {res,merges}=await run(scenario,good);
    assert.equal(res.status,0,res.stderr);
    assert.deepEqual(merges,[['pr','merge','283','--repo','tggm803sc/tggm','--squash','--match-head-commit',approved]]);
    assert.match(res.stdout,/MERGED #283 on approved head/);
  }
});
test('fail closed on unapproved data, malformed/incomplete/ambiguous checks, reviews, state and unknowns',async()=>{
  for (const scenario of allScenarios) {
    const {res,merges}=await run(scenario,[...good.slice(0,4),scenario==='pending'||scenario==='missing'?'1':'3']);
    assert.equal(res.status,1,scenario+res.stderr);
    assert.deepEqual(merges,[],scenario);
    assert.match(res.stderr,/MERGE BLOCKED/);
    assert.ok(!res.stderr.includes('private-provider-detail'));
  }
});
test('race at the conditional API and unconfirmed exact receipt never report success',async()=>{
  for (const scenario of ['race','unconfirmed']) {
    const {res,merges}=await run(scenario,good);
    assert.equal(res.status,1,res.stderr);
    assert.equal(merges.length,1);
    assert.ok(!res.stdout.includes('MERGED'));
  }
});

test('release desk audit is read-only, pins the head and never grants authorization',async()=>{
  const {res,merges,calls}=await run('green',[...good,'--report-only']);
  assert.equal(res.status,0,res.stderr);
  assert.deepEqual(merges,[]);
  assert.ok(calls.every(a=>a[0]==='pr'&&a[1]==='view'||a[0]==='api'&&a.includes('GET')));
  const receipt=JSON.parse(res.stdout);
  assert.equal(receipt.status,'github-gates-passed');
  assert.equal(receipt.head,approved);
  assert.equal(receipt.target,'main');
  assert.equal(receipt.authorizedToRelease,false);
  assert.equal(receipt.published,false);
  for(const scenario of ['moved','draft','review','stale-check','failure']){
    const blocked=await run(scenario,[...good,'--report-only']);
    assert.equal(blocked.res.status,1,scenario);
    assert.deepEqual(blocked.merges,[]);
    assert.equal(blocked.res.stdout,'');
  }
});
