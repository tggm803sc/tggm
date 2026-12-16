import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewGuide,guideMarkdown} from './guide.mjs';
const base='1'.repeat(40),old='2'.repeat(40),head='3'.repeat(40);
const hit=(path,line=1,severity='high')=>({path,line,severity,role:'shield',rule:'sample-signal'});
const report=(sha,findings=[],files=[],root=base)=>({schema:'tgg.review.v1',engine:'static',
  change:{base:root,head:sha,partiallyReviewedFiles:files.filter(f=>f.partialReview).length},findings,files});
test('risk-first chapters retain signals in tests and generated files',()=>{
  const files=[{path:'world/src/ok.js'},{path:'docs/generated/manifest.json',partialReview:true},
    {path:'.github/workflows/test.yml'},{path:'world/test/example.test.js'}];
  const guide=reviewGuide(report(head,[hit('world/test/example.test.js'),hit('docs/generated/manifest.json')],files));
  assert.equal(guide.chapters[0].name,'Documentation');
  assert.equal(guide.chapters[0].files[0].kind,'generated-or-lock');
  assert.equal(guide.chapters[0].findings.length,1);
  assert.equal(guide.chapters[1].files[1].kind,'test-and-fixture');
  assert.equal(guide.chapters[1].findings.length,1);
  assert.match(guideMarkdown(guide),/1 partial files/);
});
test('exact locations, severity changes and disappearing lines are separate',()=>{
  const path='world/test/x.js',files=[{path,partialReview:true}];
  const guide=reviewGuide(report(head,[hit(path,1),hit(path,2,'low'),hit(path,5)],files),
    report(old,[hit(path,1),hit(path,2),hit(path,4)],files));
  assert.deepEqual(guide.comparison,{previousHead:old,newAtThisLocation:1,seenAtThisLocation:1,
    severityChanged:1,notSeenAtThisLocation:1,previousPartial:1});
  assert.match(guide.limitations,/not confirmed fixes/);
  assert.equal(guide.chapters[0].findings[0].id,reviewGuide(report(old,[hit(path,1)],files)).chapters[0].findings[0].id);
});
test('rejects wrong base, same head, different engine and unlisted finding',()=>{
  const current=report(head);
  assert.throws(()=>reviewGuide(current,report(old,[],[],'a'.repeat(40))),/incompatible/);
  assert.throws(()=>reviewGuide(current,current),/incompatible/);
  assert.throws(()=>reviewGuide(current,{...report(old),engine:'different'}),/incompatible/);
  assert.throws(()=>reviewGuide(report(head,[hit('world/ghost.js')])),/outside/);
});
test('guide drops previous free text and escapes link-like filenames',()=>{
  const path='world/[a](https:example).js';
  const guide=reviewGuide(report(head,[{...hit(path),why:'RAW_SECRET_TEXT'}],[{path}]));
  const md=guideMarkdown(guide);
  assert.ok(!md.includes('RAW_SECRET_TEXT')); assert.ok(!md.includes('[a]('));
  assert.throws(()=>reviewGuide(report(head,[],[{path:'../hidden'}])),/unsafe/);
});
