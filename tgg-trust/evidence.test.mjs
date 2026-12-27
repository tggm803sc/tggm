import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {scanRepository,packageInventory,LIMITS} from './engine.mjs';
import {verifyEvidence,sha256,ARTIFACTS} from './evidence.mjs';

const head='a'.repeat(40),scan=(files,skipped=[])=>scanRepository({headSha:head,files,skipped});
const fixtureSecret='DO_NOT_EXPORT_SYNTHETIC_FIXTURE_ONLY_1234567890';
const file=(path,content)=>({path,content});
const lock=(packages)=>JSON.stringify({lockfileVersion:3,packages});
test('explicit dependency HOLD for malformed, unsupported, unknown, withheld and skipped data',()=>{
  const input=scan([
    file('package-lock.json',lock({
      'node_modules/known':{version:'1.2.3',license:'MIT',integrity:'sha512-abcdefghijklmnopqrstuv'},
      'node_modules/unknown':{version:'2.0.0',license:fixtureSecret,resolved:'https://user:'+fixtureSecret+'@registry.npmjs.org/file'},
      ['node_modules/ghp_'+fixtureSecret]:{version:'1.0.0',license:'MIT'},
      'node_modules/bad-version':{version:fixtureSecret,license:'MIT'},
    })),
    file('broken/package-lock.json','malformed'),
    file('unsupported/package-lock.json',JSON.stringify({lockfileVersion:1,dependencies:{}})),
    file('pnpm-lock.yaml','lockfileVersion: 9'),
    file('project/poetry.lock','[metadata]'),
  ],[{path:'big/yarn.lock',reason:'per_file_limit'}]);
  assert.equal(input.status,'REVIEW_INCOMPLETE');
  assert.equal(input.coverage.complete,false);
  const c=input.dependencies.coverage;
  assert.equal(c.status,'HOLD');assert.equal(c.lockfilesSeen,6);assert.equal(c.npmLockfilesParsed,1);
  assert.equal(c.unsupportedOrMalformed,4);assert.equal(c.skippedLockfiles,1);
  assert.equal(c.unknownLicense,1);assert.equal(c.unknownIntegrity,1);assert.equal(c.entriesSkipped,2);
  assert.equal(input.dependencies.total,2);
  assert.equal(input.dependencies.inventory.find(x=>x.name==='unknown').license,null);
  assert.ok(input.findings.some(x=>x.rule==='nonstandard-dependency-source'));
  assert.ok(!JSON.stringify(input).includes(fixtureSecret));
  assert.equal(c.artifactIntegrityVerified,false);assert.equal(c.legalLicenseValidated,false);
});
test('bounded npm declaration coverage never equals CVE or legal certification',()=>{
  const good=scan([file('package-lock.json',lock({'node_modules/pkg':{version:'1.0.0',license:'ISC',integrity:'sha512-abcdefghijklmnopqrstuv'}}))]);
  assert.equal(good.dependencies.coverage.status,'PARSED_DECLARATIONS');
  assert.equal(good.coverage.complete,true);
  assert.equal(good.dependencies.coverage.legalLicenseValidated,false);
  assert.equal(good.dependencies.coverage.artifactIntegrityVerified,false);
  assert.equal(good.dependencies.cveDatabaseConsulted,false);
  assert.equal(good.approval.readyToMerge,false);
  const noLock=scan([file('app.js','const safe=1;')]);
  assert.equal(noLock.dependencies.coverage.status,'NO_SUPPORTED_LOCK_EVIDENCE');
  const manifestOnly=scan([file('workspace/package.json','{"name":"fixture"}')]);
  assert.equal(manifestOnly.status,'REVIEW_INCOMPLETE');
  assert.equal(manifestOnly.dependencies.coverage.manifestsWithoutLocalLock,1);
});
test('truncated package rows and static line budgets are reported incomplete',()=>{
  const packages={};
  for(let i=0;i<LIMITS.maxComponents+1;i++)packages['node_modules/pkg-'+i]={version:'1.0.0',license:'MIT',integrity:'sha512-abcdefghijklmnopqrstuv'};
  const r=packageInventory('package-lock.json',lock(packages));
  assert.equal(r.coverage.status,'HOLD');assert.equal(r.coverage.entriesTruncated,1);
  assert.equal(r.components.length,LIMITS.maxComponents);
  const huge=scan([file('many.js','x\n'.repeat(8001))]);
  assert.equal(huge.status,'REVIEW_INCOMPLETE');assert.equal(huge.coverage.staticLineLimits,1);
});
test('actual CLI scans immutable commit bytes and verifies pinned redacted evidence offline',async()=>{
  const fixture=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-trust-immutable-'));
  try{
    const repo=path.join(fixture,'repo'),outputRoot=path.join(fixture,'output');
    await fs.mkdir(repo);await fs.mkdir(outputRoot);
    const env={...process.env,GITHUB_STEP_SUMMARY:'',TGG_TRUST_OUTPUT_ROOT:outputRoot,GIT_TERMINAL_PROMPT:'0'};
    const git=(...args)=>execFileSync('git',args,{cwd:repo,env,encoding:'utf8',stdio:['ignore','pipe','pipe']});
    const commit=message=>git('-c','user.name=TGG Synthetic Fixture','-c','user.email=synthetic@example.invalid','-c','core.hooksPath=/dev/null','commit','-m',message);
    git('init','-q');
    await fs.writeFile(path.join(repo,'app.js'),'export const safe=1;\n');
    git('add','app.js');commit('First synthetic fixture commit');
    const base=git('rev-parse','HEAD').trim();
    await fs.mkdir(path.join(repo,'.github','workflows'),{recursive:true});
    await fs.writeFile(path.join(repo,'.github','workflows','fixture.yml'),'name: fixture\npermissions: write-all\n');
    await fs.writeFile(path.join(repo,'package-lock.json'),lock({'node_modules/pkg':{version:'1.0.0',license:fixtureSecret}}));
    await fs.symlink('app.js',path.join(repo,'linked.js'));
    git('add','.');commit('Tracked advisory fixture only');
    const exact=git('rev-parse','HEAD').trim();
    const reviewScript=fileURLToPath(new URL('../tgg-review/cli.mjs',import.meta.url));
    const trustScript=fileURLToPath(new URL('./cli.mjs',import.meta.url));
    const verifyScript=fileURLToPath(new URL('./evidence.mjs',import.meta.url));
    const reviewDir=path.join(outputRoot,'review'),out=path.join(outputRoot,'trust');
    const run=(script,args)=>execFileSync(process.execPath,[script,...args],{cwd:repo,env,encoding:'utf8',stdio:['ignore','pipe','pipe']});
    run(reviewScript,['--base',base,'--head',exact,'--out',reviewDir]);
    // The index AND working tree deliberately no longer match HEAD. No dirty
    // bytes, symlink target content or untracked file may enter the report.
    await fs.writeFile(path.join(repo,'app.js'),'eval(untrustedDirtyFixture);\nconst password="'+fixtureSecret+'";\n');
    git('add','app.js');
    await fs.writeFile(path.join(repo,'app.js'),'eval(untrustedWorkingFixture);\n');
    await fs.writeFile(path.join(repo,'untracked.js'),'eval(untrustedUntrackedFixture);\n');
    assert.notEqual(git('status','--short').trim(),'');
    const expectedStatus=git('status','--short');
    const cli=run(trustScript,['--head',exact,'--review',path.join(reviewDir,'review.json'),'--out',out]);
    const report=JSON.parse(await fs.readFile(path.join(out,'security-report.json'),'utf8'));
    assert.equal(report.source.headSha,exact);assert.equal(report.source.snapshot,'immutable-git-head-blobs');
    assert.equal(report.source.workingTreeRead,false);assert.equal(report.status,'REVIEW_INCOMPLETE');
    assert.ok(report.findings.some(x=>x.rule==='workflow-write-all'));
    assert.ok(!report.findings.some(x=>x.path==='app.js'||x.path==='untracked.js'||x.path==='linked.js'));
    assert.ok(report.coverage.skippedFiles.some(x=>x.path==='linked.js'&&x.reason==='unsupported_git_tree_entry'));
    assert.ok(!JSON.stringify(report).includes(fixtureSecret));
    assert.equal(git('status','--short'),expectedStatus);
    const fixes=JSON.parse(await fs.readFile(path.join(out,'fix-previews.json'),'utf8'));
    assert.equal(fixes.fixes.length,1);assert.equal(fixes.changesApplied,0);assert.equal(fixes.ownerApproved,false);
    const manifestPath=path.join(out,'evidence-manifest.json'),manifestBytes=await fs.readFile(manifestPath),pin=sha256(manifestBytes);
    assert.ok(cli.includes(pin));
    const proof=await verifyEvidence(out,{headSha:exact,manifestSha256:pin});
    assert.equal(proof.integrity,'VERIFIED_BYTES_ONLY');assert.equal(proof.reportStatus,'REVIEW_INCOMPLETE');
    assert.equal(proof.releaseStatus,'HOLD_OWNER_REVIEW');assert.equal(proof.ownerApproved,false);
    assert.equal(proof.files,ARTIFACTS.length);
    assert.match(run(verifyScript,['--dir',out,'--head',exact,'--manifest-sha256',pin]),/VERIFIED_BYTES_ONLY/);
    // Ensure all emitted artifacts are redacted, not only the JSON scanner.
    for(const name of ARTIFACTS){
      const bytes=await fs.readFile(path.join(out,name));assert.ok(!bytes.toString('utf8').includes(fixtureSecret),name);
    }
    await assert.rejects(verifyEvidence(out,{headSha:base,manifestSha256:pin}));
    await assert.rejects(verifyEvidence(out,{headSha:exact,manifestSha256:'0'.repeat(64)}));
    const html=path.join(out,'index.html'),original=await fs.readFile(html);
    await fs.appendFile(html,'tampered synthetic evidence');
    await assert.rejects(verifyEvidence(out,{headSha:exact,manifestSha256:pin}));
    await fs.writeFile(html,original);
    // Rehashing an altered manifest is not the independently pinned receipt.
    await fs.appendFile(manifestPath,'\n');
    await assert.rejects(verifyEvidence(out,{headSha:exact,manifestSha256:pin}));
    await fs.writeFile(manifestPath,manifestBytes);
    await fs.writeFile(path.join(out,'unreviewed-extra.txt'),'fixture');
    await assert.rejects(verifyEvidence(out,{headSha:exact,manifestSha256:pin}));
    await fs.unlink(path.join(out,'unreviewed-extra.txt'));
    await fs.unlink(html);await fs.symlink('summary.md',html);
    await assert.rejects(verifyEvidence(out,{headSha:exact,manifestSha256:pin}));
    assert.equal(git('status','--short'),expectedStatus);
  }finally{await fs.rm(fixture,{recursive:true,force:true});}
});
