import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inspectStack } from './report.mjs';

const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40);
const repo = 'tgg/example';
const layer = (number, head, base, headSha, baseSha) => ({
  number, head, base, headSha, baseSha, headRepo: repo, baseRepo: repo, state:'open', draft:false,
  requiredChecks:['unit'], checks:[{name:'unit', headSha, baseSha, status:'pass'}],
  review:{state:'approved',headSha}
});
const input = () => ({schema:'tgg.pr-stack.v1',repository:repo,trunk:{branch:'main',sha:a},
  layers:[layer(2,'second','first',c,b),layer(1,'first','main',b,a)]});
const cli = fileURLToPath(new URL('./cli.mjs', import.meta.url));
const run = (snapshot, args = []) => spawnSync(process.execPath,[cli,...args],{
  input: typeof snapshot === 'string' ? snapshot : JSON.stringify(snapshot), encoding:'utf8'
});

test('orders unsorted layers bottom-up and holds the upper layer even if its own checks pass', () => {
  const r = inspectStack(input());
  assert.equal(r.advisoryOnly,true);
  assert.deepEqual(r.layers.map(p=>p.number),[1,2]);
  assert.deepEqual(r.layers.map(p=>p.blockers),[[],['lower_layer_still_targeted:#1']]);
});
test('does not reuse evidence after a base advance or head change', () => {
  const p = input(); p.trunk.sha=c; p.layers[1].headSha='d'.repeat(40);
  assert.deepEqual(inspectStack(p).layers[0].blockers,
    ['base_revision_mismatch','stale_check:unit','stale_review']);
});
test('requires actual passes rather than skipped or neutral outcomes', () => {
  for (const status of ['fail','pending','skipped','neutral','cancelled']) {
    const p=input(); p.layers[1].checks[0].status=status;
    assert.ok(inspectStack(p).layers[0].blockers.includes('check_'+status+':unit'));
  }
});
test('rejects missing and ambiguous evidence and a missing policy', () => {
  let p=input(); p.layers[1].checks=[];
  assert.deepEqual(inspectStack(p).layers[0].blockers,['missing_check:unit']);
  p=input(); p.layers[1].checks.push({...p.layers[1].checks[0]});
  assert.deepEqual(inspectStack(p).layers[0].blockers,['ambiguous_check:unit']);
  p=input(); p.layers[1].requiredChecks=[];
  assert.deepEqual(inspectStack(p).layers[0].blockers,['required_checks_unspecified']);
});
test('reports draft, inactive pull request and review separately', () => {
  const p=input(), x=p.layers[1];
  x.draft=true; x.state='merged'; x.review={state:'required'};
  assert.deepEqual(inspectStack(p).layers[0].blockers,['already_merged_refresh_stack','draft','review_required']);
});
test('rejects forks, branches, incomplete stacks, cycles and duplicate IDs', () => {
  const fixtures=[
    p=>{p.layers[0].headRepo='other/fork';},
    p=>{p.layers.push(layer(3,'third','first',c,b));},
    p=>{p.layers[0].base='missing';},
    p=>{p.layers[1].base='second';},
    p=>{p.layers[0].number=1;}
  ];
  for (const alter of fixtures) { const p=input(); alter(p); assert.throws(()=>inspectStack(p)); }
});
test('CLI displays a text map and machine-readable JSON, holds a stack with exit 2', () => {
  const text=run(input());
  assert.equal(text.status,2);
  assert.match(text.stdout,/#1 first -> main/);
  assert.match(text.stdout,/#2 second -> first/);
  const data=run(input(),['--json']);
  assert.equal(data.status,2);
  assert.equal(JSON.parse(data.stdout).layers[1].dependsOn,1);
});
test('CLI exits zero only when a valid snapshot has no blockers and exits one on bad input', () => {
  const p=input(); p.layers.shift();
  assert.equal(run(p).status,0);
  assert.equal(run('\uFEFF'+JSON.stringify(p)).status,0);
  assert.equal(run('{').status,1);
  assert.equal(run(p,['--merge']).status,1);
});
