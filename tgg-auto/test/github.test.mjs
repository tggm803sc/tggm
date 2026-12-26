import test from 'node:test';
import assert from 'node:assert/strict';
import {githubStatus, branchOwnershipReport, getRepoInfo} from '../github.mjs';

const calls = [];
function stubGh(args) {
  calls.push(args);
  if (args[0] === 'repo' && args[1] === 'view') {
    return Promise.resolve(JSON.stringify({nameWithOwner: 'tggm803sc/tggm', defaultBranchRef: {name: 'main'}, isPrivate: false, url: 'https://github.com/tggm803sc/tggm'}));
  }
  if (args[0] === 'api') {
    return Promise.resolve(['main', 'kilo/tgg-world-2027-parallel', 'kilo/tgg-flow-phase4-autonomous-coordination', 'freebuff/tgg-auto-suite-2027', 'feat/new-ui'].join('\n') + '\n');
  }
  if (args[0] === 'run' && args[1] === 'list') {
    return Promise.resolve(JSON.stringify([{databaseId: 1, workflowName: 'TGG Auto', status: 'completed', conclusion: 'success', headSha: 'abcdef1234567890', createdAt: '2026-12-24T00:00:00Z'}]));
  }
  throw new Error('unexpected gh call: ' + args.join(' '));
}

test('github status is read-only and reports Kilo branches without write access', async () => {
  calls.length = 0;
  const status = await githubStatus({repo: 'tggm803sc/tggm', runGh: stubGh});
  assert.equal(status.ok, true);
  assert.equal(status.repo, 'tggm803sc/tggm');
  assert.equal(status.defaultBranch, 'main');
  assert.equal(status.writesAllowed, false);
  assert.equal(status.readOnly, true);
  assert.equal(status.recentRuns.length, 1);
  assert.equal(status.branches.byOwner.kilo, 2);
  assert.equal(status.branches.kiloBranchCount, 2);
  assert.equal(status.branches.writerBranchPresent, true);
  assert.equal(status.branches.writerCanEditKilo, false);
  for (const args of calls) {
    assert.ok(['repo', 'api', 'run'].includes(args[0]), 'unexpected gh group ' + args[0]);
    if (args[0] === 'repo') assert.equal(args[1], 'view');
    if (args[0] === 'api') {
      assert.ok(args.includes('--paginate'));
      assert.ok(!args.includes('-X') && !args.includes('--method') && !args.includes('-f'));
    }
    if (args[0] === 'run') assert.equal(args[1], 'list');
    assert.ok(!/\b(merge|create|delete|push|edit)\b/.test(args.join(' ')));
  }
});

test('recent run conclusions and branch ownership report stay read-only', async () => {
  const report = await branchOwnershipReport({repo: 'tggm803sc/tggm', runGh: stubGh});
  assert.equal(report.ok, true);
  assert.equal(report.readOnly, true);
  assert.equal(report.writesAllowed, false);
  assert.equal(report.kiloBranchCount, 2);
  assert.ok(report.kiloBranches.includes('kilo/tgg-world-2027-parallel'));
});

test('invalid repo names are rejected before any gh call and gh failure fails closed', async () => {
  await assert.rejects(() => getRepoInfo({repo: 'bad repo name', runGh: stubGh}), /invalid_repo/);
  const failed = await githubStatus({repo: 'tggm803sc/tggm', runGh: () => { throw new Error('gh_not_available'); }});
  assert.equal(failed.ok, false);
  assert.equal(failed.error, 'gh_not_available');
  assert.equal(failed.writesAllowed, false);
});


test('missing or malformed GitHub workflow listing is not a green empty list', async () => {
  for (const mode of ['error','empty','object']) {
    const runGh = (args) => args[0] !== 'run' ? stubGh(args) : mode === 'error' ? Promise.reject(new Error('workflow_access_denied')) : Promise.resolve(mode === 'empty' ? '' : '{}');
    const status = await githubStatus({runGh});
    assert.equal(status.ok,false);
    assert.equal(status.recentRuns,undefined);
    assert.equal(status.writesAllowed,false);
  }
});

test('successful workflow evidence retains full commit identity', async () => {
  const result=await githubStatus({runGh:stubGh});
  assert.equal(result.recentRuns[0].headSha,'abcdef1234567890');
});
