import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const root=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-source-patch-'));
process.env.TGG_SOURCE_ROOT=root;
const source=await import('../tgg-source/repo-store.mjs');

try{
  const repo=await source.createRepo('patch-branch-test');
  const patchBranch='tgg/patch/'+crypto.randomUUID();
  const created=await source.createBranch(repo.name,patchBranch,repo.head);
  const branch=created.find(item=>item.name===patchBranch);
  assert.ok(branch,'hierarchical patch branch should exist');
  assert.equal(branch.sha,repo.head);

  const committed=await source.commitFiles(repo.name,{
    branch:patchBranch,
    expected_head:repo.head,
    message:'test: compare-and-commit patch branch',
    files:[{path:'src/patch.txt',content:'safe patch\n'}]
  });
  assert.equal(committed.ok,true);
  assert.notEqual(committed.head,repo.head);
  assert.equal(committed.branch,patchBranch);

  await assert.rejects(()=>source.commitFiles(repo.name,{
    branch:patchBranch,
    expected_head:repo.head,
    message:'test: stale patch must be rejected',
    files:[{path:'src/stale.txt',content:'must not land\n'}]
  }),/stale_base/);

  const tree=await source.tree(repo.name,patchBranch);
  assert.ok(tree.some(item=>item.path==='src/patch.txt'));
  assert.ok(!tree.some(item=>item.path==='src/stale.txt'));
  const main=await source.log(repo.name,'main',1);
  assert.equal(main[0].sha,repo.head,'main must remain unchanged');
  await assert.rejects(()=>source.createBranch(repo.name,'../escape',repo.head),/invalid_branch_name/);
  process.stdout.write('TGG Source hierarchical patch branch and compare-and-commit checks passed\n');
}finally{
  await fs.rm(root,{recursive:true,force:true});
}
