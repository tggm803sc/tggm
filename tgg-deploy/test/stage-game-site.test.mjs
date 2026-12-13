import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {stageGameSite, inspectGameSite} from '../stage-game-site.mjs';
import {hashArtifact} from '../runtime.mjs';

async function fixture(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-stage-test-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const source=path.join(root,'dist');
  await fs.mkdir(path.join(source,'assets'),{recursive:true});
  await fs.writeFile(path.join(source,'index.html'),'TV watch');
  await fs.writeFile(path.join(source,'world.html'),'<title>TGG World</title><script type="module" src="./assets/game.js"></script>');
  await fs.writeFile(path.join(source,'assets/game.js'),'export {};');
  return {root,source};
}

test('stages a large compiled game without activating a release',async t=>{
  const {root,source}=await fixture(t);
  await fs.writeFile(path.join(source,'assets/model.glb'),Buffer.alloc(14*1024*1024));
  const approved=await hashArtifact(source);
  const stage=await stageGameSite({source,stagingRoot:root,expectedSha256:approved.sha256});
  assert.equal(stage.state,'STAGED_NOT_DEPLOYED');
  assert.equal(stage.sha256,approved.sha256);
  assert.equal((await fs.stat(path.join(stage.path,'assets/model.glb'))).size,14*1024*1024);
});
test('rejects a bundle above its capacity and a missing compiled module',async t=>{
  const {source}=await fixture(t);
  await assert.rejects(inspectGameSite(source,{file:32,total:200,entries:50}),/file limit/);
  await fs.rm(path.join(source,'assets/game.js'));
  await assert.rejects(inspectGameSite(source),/compiled TGG World/);
});
test('removes only its staging copy when digest does not match',async t=>{
  const {root,source}=await fixture(t);
  await assert.rejects(stageGameSite({source,stagingRoot:root,expectedSha256:'a'.repeat(64)}),/approved artifact/);
  assert.deepEqual(await fs.readdir(root),['dist']);
  await assert.rejects(stageGameSite({source,stagingRoot:source,expectedSha256:'a'.repeat(64)}),/outside the source/);
});
