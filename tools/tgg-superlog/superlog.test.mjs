import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inspectBuffer, inspectFile, MAX_BYTES } from './superlog.mjs';
const a = 'a'.repeat(40);
const b = 'b'.repeat(40);
const ci = {kind:'ci', expectedRevision:a, observedRevision:a};
const run = (value, options=ci) => inspectBuffer(Buffer.from(value),options);
test('distinguishes setup, assertion, and artifact signals', () => {
  assert.equal(run('Failed to install browsers').verdict,'setup_signals');
  assert.equal(run('AssertionError: expected fixture').verdict,'assertion_signals');
  assert.equal(run('Artifact storage quota has been hit').verdict,'artifact_signals');
  assert.equal(run('Failed to install browsers\nAssertionError: expected fixture').verdict,'mixed_signals');
});
test('never calls empty, clean-looking, stale, or changing logs a pass', () => {
  assert.equal(run('').verdict,'no_evidence');
  assert.equal(run('PASS everything').verdict,'unclassified');
  assert.equal(run('AssertionError',{...ci,observedRevision:b}).verdict,'stale');
  assert.equal(run('AssertionError',{...ci,sourceChanged:true}).verdict,'source_changed');
  assert.throws(() => run('PASS',{...ci,expectedRevision:'abc'}));
});
test('drops arbitrary audit fields, prototype keys, and unknown events', () => {
  const result = run('{"event":"job.failed","secret":"sample-value"}\n{"event":"__proto__"}\n{"event":"private-name"}\nmalformed',{kind:'audit'});
  assert.deepEqual(result.counts,{'job.failed':1});
  assert.equal(result.ignored,3);
  for (const value of ['sample-value','__proto__','private-name','malformed']) assert.ok(!JSON.stringify(result).includes(value));
});
test('skips partial first line and oversized lines', () => {
  const report = run('AssertionError truncated\n'+('x'.repeat(20000))+'\nArtifact storage quota',{...ci,truncated:true});
  assert.equal(report.ignored,1);
  assert.deepEqual(report.counts,{setup:0,artifact:1,assertion:0});
});
test('reads a bounded tail, rejects symlinks, and leaves byte-for-byte source intact', async () => {
  const dir=await mkdtemp(join(tmpdir(),'tgg-superlog-'));
  try {
    const path=join(dir,'sample.log'), link=join(dir,'alias.log');
    const data=Buffer.concat([Buffer.alloc(MAX_BYTES+3,120),Buffer.from('\nAssertionError example\n')]);
    await writeFile(path,data);
    const r=await inspectFile(path,ci);
    assert.equal(r.bytesRead,MAX_BYTES); assert.ok(r.truncated);
    assert.equal(r.verdict,'assertion_signals');
    assert.deepEqual(await readFile(path),data);
    if (process.platform !== 'win32') {
      await symlink(path,link);
      await assert.rejects(inspectFile(link,ci));
    }
  } finally { await rm(dir,{recursive:true,force:true}); }
});
test('CLI emits sanitized JSON and opaque file or argument errors', async () => {
  const dir=await mkdtemp(join(tmpdir(),'tgg-superlog-cli-'));
  try {
    const path=join(dir,'private-fixture.log');
    await writeFile(path,'AssertionError: opaque-private-value');
    const script=fileURLToPath(new URL('./superlog.mjs',import.meta.url));
    const ok=spawnSync(process.execPath,[script,'ci',path,a,a],{encoding:'utf8'});
    assert.equal(ok.status,0); assert.equal(JSON.parse(ok.stdout).verdict,'assertion_signals');
    assert.ok(!ok.stdout.includes('opaque-private-value'));
    const bad=spawnSync(process.execPath,[script,'ci',path+'-missing',a,a],{encoding:'utf8'});
    assert.equal(bad.status,2); assert.ok(!bad.stderr.includes('private-fixture'));
  } finally { await rm(dir,{recursive:true,force:true}); }
});
