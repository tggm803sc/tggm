import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchEvidence } from './evidence-search.mjs';
const revision='ab'.repeat(20);
const guide={path:'world/docs/studio-guide.md',revision,kind:'docs',title:'Studio handoff',
  text:'# Setup\nOpen the Studio workbench.\n# Game-only handoff\nGame grant and explicit consent.'};
const receipt={path:'qa/receipts/bridge.json',revision,kind:'receipt',title:'Game handoff QA',
  text:'Fixture\nGame handoff test passed junction check.'};
test('ranked snippet has exact source, original line and heading',()=>{
  const [hit]=searchEvidence({documents:[guide,receipt],query:'game handoff test'});
  assert.equal(hit.path,receipt.path); assert.equal(hit.revision,revision);assert.equal(hit.line,2);
  const [doc]=searchEvidence({documents:[guide,receipt],query:'handoff consent',kind:'docs'});
  assert.equal(doc.heading,'Game-only handoff');assert.equal(doc.line,4);
});
test('aliases find a grant, no match stays empty, and snippets are bounded',()=>{
  assert.match(searchEvidence({documents:[guide],query:'grant'})[0].snippet,/grant/);
  assert.deepEqual(searchEvidence({documents:[guide],query:'polygon'}),[]);
  const long={...guide,text:'test '.repeat(80)};
  assert.ok(searchEvidence({documents:[long],query:'test'})[0].snippet.length<=260);
});
test('limits, duplicate provenance, scope and query are validated',()=>{
  for (const bad of [{documents:[{...guide,path:'docs/../private.md'}]},
    {documents:[{...guide,revision:'main'}]}, {documents:[guide,guide]}, {limit:0},
    {documents:[{...receipt,kind:'docs'}]}, {query:'a and the'}, {documents:[{...guide,text:'😀'.repeat(5000)}]}]) {
    assert.throws(()=>searchEvidence({documents:[guide],query:'handoff',...bad}));
  }
});
test('common credential shapes are redacted and original text is not returned',()=>{
  const [hit]=searchEvidence({documents:[{...guide,text:'Studio handoff token=secret-value Do not paste.'}],query:'handoff'});
  assert.match(hit.snippet,/\[redacted\]/);assert.doesNotMatch(JSON.stringify(hit),/secret-value/);
  assert.equal(hit.text,undefined);
});
