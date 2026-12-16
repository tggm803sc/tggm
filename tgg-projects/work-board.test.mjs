import test from 'node:test';
import assert from 'node:assert/strict';
import { workBoard, parseQueue, toMarkdown } from './work-board.mjs';
const markdown='# Queue\n## Opening\n| 001 | Test trunk. **Pass:** old fixture. |\n| 002 | Repair camera. |\n';
const q='a'.repeat(40);
const build='b'.repeat(40);
const pass={queueRevision:q,queueId:'001',status:'verified_qa',note:'Local Chrome','method':'browser',
  buildRevision:build,reference:'https://github.com/tggm803sc/tggm/actions/runs/42/job/7'};
test('prose pass does not promote task',()=>{
  const b=workBoard({markdown,queueRevision:q});
  assert.equal(b.total,2);assert.equal(b.counts.needs_evidence,2);assert.equal(b.counts.verified_qa,0);
});
test('QA provenance is retained, stale queue evidence cannot move a ticket',()=>{
  const b=workBoard({markdown,queueRevision:q,evidence:[pass,{...pass,queueId:'002',queueRevision:build}]});
  assert.equal(b.counts.verified_qa,1);assert.deepEqual(b.staleEvidence,['002']);
  assert.equal(b.lanes.verified_qa[0].evidence.buildRevision,build);
  assert.equal(b.releaseAuthorizations,0);
});
test('explicit nonverification status keeps independent ticket lanes',()=>{
  const b=workBoard({markdown,queueRevision:q,evidence:[{queueRevision:q,queueId:'002',status:'blocked',note:'Camera proof missing'}]});
  assert.equal(b.counts.blocked,1);assert.equal(b.counts.needs_evidence,1);
});
test('invalid, missing or conflicting receipts fail closed',()=>{
  for (const evidence of [[{...pass,status:'released'}],[{...pass,buildRevision:'main'}],
    [{...pass,reference:'https://example.com/secret'}],[{...pass,queueId:'999'}],[pass,pass]])
    assert.throws(()=>workBoard({markdown,queueRevision:q,evidence}));
  assert.throws(()=>parseQueue(markdown+markdown));
});
test('Voice-compatible ticket draft requires review and does not create a queue row',()=>{
  const b=workBoard({markdown,queueRevision:q,drafts:[{kind:'ticket_draft',title:'Add <proof>',
    description:'See actual head.',queueId:'001'}]});
  assert.equal(b.total,2);assert.equal(b.proposals[0].submitted,false);
  assert.match(toMarkdown(b),/Add &lt;proof&gt;/);assert.match(toMarkdown(b),/not a release decision/);
});

test('Voice Actions full-length context stays within the proposal contract',()=>{
  const description='Input '.padEnd(4000,'a')+'\n\nReferences: '+'c'.repeat(1600);
  assert.equal(workBoard({markdown,queueRevision:q,drafts:[{kind:'ticket_draft',title:'Full Voice brief',
    description, queueId:'002'}]}).proposals[0].description,description);
  assert.throws(()=>workBoard({markdown,queueRevision:q,drafts:[{title:'Too long',description:'x'.repeat(6001)}]}));
});
