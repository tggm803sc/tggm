import test from 'node:test';
import assert from 'node:assert/strict';
import {TARGETS,MODES,validatePlan,validateRelativePath,
  requestAllowed,safePublicLink} from './policy.mjs';

const mock=(url,method='GET',type='document')=>({
  url:()=>url,method:()=>method,resourceType:()=>type
});
test('TGG Fish only has the five explicitly approved public site targets',()=>{
  assert.deepEqual(Object.keys(TARGETS),
    ['tgg-world','tgg-github','mdn','wikipedia','example']);
  assert.deepEqual(MODES,['inspect','extract','compare']);
  assert.throws(()=>validatePlan({site:'__proto__'}),/unapproved_site/);
  assert.throws(()=>validatePlan({site:'localhost'}),/unapproved_site/);
});
test('relative paths never accept URLs, parameters, traversal, or encoded traversal',()=>{
  for(const path of ['https://evil.test/','//evil.test','../etc/passwd','a/../../b',
    'a//b','./hello','%2e%2e/foo','q?token=secret','q#fragment',
    '\\evil','a b','foo:bar','a/'.repeat(130)]){
    assert.throws(()=>validateRelativePath(path),/invalid_relative_path/);
  }
  assert.equal(validateRelativePath('Web/JavaScript.html'),'Web/JavaScript.html');
});
test('plan enforces distinct comparison pages and derives URLs from fixed prefixes',()=>{
  const plan=validatePlan({site:'mdn',mode:'extract',path:'JavaScript/Guide'});
  assert.equal(plan.url,'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide');
  assert.equal(plan.compareURL,null);
  const compare=validatePlan({site:'wikipedia',mode:'compare',
    path:'Computer_programming',comparePath:'Software_engineering'});
  assert.equal(compare.compareURL,'https://en.wikipedia.org/wiki/Software_engineering');
  assert.throws(()=>validatePlan({site:'example',mode:'compare'}),/distinct_pages/);
  assert.throws(()=>validatePlan({site:'example',mode:'compare',path:'a',comparePath:'a'}),/distinct_pages/);
  assert.throws(()=>validatePlan({site:'example',mode:'inspect',comparePath:'b'}),/not_requested/);
  assert.throws(()=>validatePlan({site:'example',mode:'execute'}),/unsupported_mode/);
});
test('browser network policy blocks non-GET mutations and other origins',()=>{
  const plan=validatePlan({site:'example'});
  assert.equal(requestAllowed(mock('https://example.com/test'),plan),true);
  assert.equal(requestAllowed(mock('https://example.com/post','POST'),plan),false);
  assert.equal(requestAllowed(mock('https://example.com/update','DELETE'),plan),false);
  assert.equal(requestAllowed(mock('https://evil.test/'),plan),false);
  assert.equal(requestAllowed(mock('http://example.com/'),plan),false);
  assert.equal(requestAllowed(mock('http://127.0.0.1:8000/'),plan),false);
  assert.equal(requestAllowed(mock('http://169.254.169.254/latest/meta-data/'),plan),false);
  assert.equal(requestAllowed(mock('file:///etc/passwd'),plan),false);
  assert.equal(requestAllowed(mock('ws://example.com/ws','GET','websocket'),plan),false);
});
test('public links omit other hosts, userinfo, query and fragment',()=>{
  const plan=validatePlan({site:'example'});
  assert.equal(safePublicLink('https://example.com/a',plan),'https://example.com/a');
  for(const x of ['https://elsewhere.com/','https://user:pass@example.com/',
    'https://example.com/?password=secret','https://example.com/#private',
    'http://example.com/','file:///etc/shadow']){
    assert.equal(safePublicLink(x,plan),null);
  }
});
