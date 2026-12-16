import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { stageCandidate, treeDigest } from './package-local-qa-candidate.mjs';

const build = 'b'.repeat(40);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fake = 'Not an executable. This is a packaging contract fixture.';
async function fixture(t) {
  const base = await mkdtemp(join(tmpdir(),'tgg-stage-contract-'));
  t.after(() => rm(base,{recursive:true,force:true}));
  const output = join(base,'private'), portable = join(base,'portable'), runtime = join(base,'prepared');
  const place = async (file, bytes=fake) => {
    await mkdir(join(file,'..'),{recursive:true});
    await writeFile(file,bytes);
  };
  await mkdir(output);
  await place(join(portable,'TGG-Engine-Studio.exe'));
  await place(join(portable,'web','world.html'),'<title>Disposable local QA</title>');
  await place(join(portable,'web','game-studio','index.html'));
  await place(join(portable,'web','tgg-desktop-build.json'),JSON.stringify({commit:build}));
  await place(join(runtime,'node.exe'));
  const version = '1.2.3';
  const lock = join(base,'package-lock.json');
  await place(lock,JSON.stringify({packages:{'node_modules/playwright':{version},'node_modules/playwright-core':{version}}}));
  for (const name of ['playwright','playwright-core']) {
    await place(join(runtime,'node_modules',name,'package.json'),JSON.stringify({name,version}));
  }
  const browsers = [
    ['chromium','12','chrome-win/chrome.exe'],['chromium-headless-shell','12','chrome-win/headless_shell.exe'],
    ['ffmpeg','34','ffmpeg-win64.exe'],['winldd','56','PrintDeps.exe']
  ];
  for (const [name,revision,file] of browsers) {
    const dir = join(runtime,'browsers',name.replaceAll('-','_')+'_'+revision);
    await place(join(dir,...file.split('/')));
    await place(join(dir,'INSTALLATION_COMPLETE'),'');
  }
  await place(join(runtime,'node_modules','playwright-core','browsers.json'),JSON.stringify({
    browsers:browsers.map(([name,revision])=>({name,revision}))
  }));
  const receipt=join(base,'trusted-input.json');
  const stamp=async (overrides={})=>{
    const bytes=JSON.stringify({schema:'tgg-engine-studio-qa-inputs/v1',buildId:build,
      studioTreeSha256:await treeDigest(portable),runtimeTreeSha256:await treeDigest(runtime),...overrides});
    await writeFile(receipt,bytes);
    return {portable,runtime,output,receipt,receiptSha256:hash(bytes)};
  };
  return {base,output,portable,runtime,lock,stamp};
}

test('stages a new separate candidate and five fixed helpers without executing or touching the input', async t => {
  const f=await fixture(t), inputs=await f.stamp();
  const r=await stageCandidate(inputs,{lock:f.lock});
  assert.match(r.candidate,/Tgg-Studio-QA-/);
  assert.equal(await treeDigest(f.portable),r.studioTreeSha256);
  await assert.rejects(lstat(join(f.portable,'qa')),{code:'ENOENT'});
  assert.equal(await readFile(join(r.candidate,'qa','node.exe'),'utf8'),fake);
  assert.equal(Object.keys(r.helpers).length,5);
  const receipt=JSON.parse(await readFile(join(r.candidate,'qa-candidate-receipt.json'),'utf8'));
  assert.equal(receipt.buildId,build);
  assert.equal(receipt.inputReceiptSha256,inputs.receiptSha256);
});

test('rejects receipt tampering, altered runtime, and wrong pinned package', async t => {
  const f=await fixture(t), inputs=await f.stamp();
  await assert.rejects(stageCandidate({...inputs,receiptSha256:'1'.repeat(64)},{lock:f.lock}),/receipt checksum mismatch/);
  await writeFile(join(f.runtime,'node.exe'),'not trusted');
  await assert.rejects(stageCandidate(inputs,{lock:f.lock}),/did not match the trusted/);
  await assert.rejects(stageCandidate(await f.stamp({buildId:'c'.repeat(40)}),{lock:f.lock}),/differs/);
});

test('rejects wrong Playwright lock or incomplete headed browser even when the input tree is stamped', async t => {
  const f=await fixture(t);
  const lock=await readFile(f.lock, 'utf8');
  await writeFile(f.lock,lock.replaceAll('1.2.3','9.9.9'));
  await assert.rejects(stageCandidate(await f.stamp(),{lock:f.lock}),/does not match the checked-in lock/);
  await writeFile(f.lock,lock);
  const browser=join(f.runtime,'browsers','chromium_12','chrome-win','chrome.exe');
  await rm(browser);
  await assert.rejects(stageCandidate(await f.stamp(),{lock:f.lock}),{code:'ENOENT'});
});

test('rejects overlapping output and a runtime link', {skip:process.platform==='win32'}, async t => {
  const f=await fixture(t), inputs=await f.stamp();
  await assert.rejects(stageCandidate({...inputs,output:f.portable},{lock:f.lock}),/must be separate/);
  await symlink(join(f.runtime,'node.exe'),join(f.portable,'web','link.exe'));
  await assert.rejects(treeDigest(f.portable),/links and special files/);
});
