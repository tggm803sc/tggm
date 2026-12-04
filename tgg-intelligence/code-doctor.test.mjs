import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeBuildLog} from './code-doctor.mjs';

test('Code Doctor parses GCC, MSVC and TypeScript diagnostics',()=>{
  const result=analyzeBuildLog([
    'src/main.cpp:12:4: error: unknown type name',
    'src\\main.cpp(18,7): warning C4100: unused parameter',
    'src/app.ts(22,3): error TS2322: Type mismatch',
    'error TS2307: Cannot find module'
  ].join('\n'));
  assert.equal(result.summary.errors,3);
  assert.equal(result.summary.warnings,1);
  assert.equal(result.diagnostics.length,4);
  assert.equal(result.diagnostics.find(row=>row.code==='TS2322').hint.category,'type_mismatch');
});

test('Code Doctor groups duplicate diagnostics and preserves bounded locations',()=>{
  const result=analyzeBuildLog(Array.from({length:8},()=> 'src/app.ts(2,1): error TS2307: Cannot find module').join('\n'));
  assert.equal(result.summary.parsed,8);
  assert.equal(result.summary.groups,1);
  assert.equal(result.diagnostics[0].count,8);
  assert.equal(result.diagnostics[0].locations.length,5);
});

test('Code Doctor redacts secrets before returning diagnostics',()=>{
  const result=analyzeBuildLog('error TS9999: request failed api_key=super-secret-value');
  assert.match(result.diagnostics[0].message,/REDACTED/);
  assert.doesNotMatch(JSON.stringify(result),/super-secret-value/);
});

test('Code Doctor adds cautious, low-confidence test failure hints',()=>{
  const result=analyzeBuildLog('not ok 4 - avatar saves selected outfit');
  assert.equal(result.diagnostics[0].hint.category,'test_assertion');
  assert.equal(result.diagnostics[0].hint.confidence,'low');
});

test('Code Doctor validates input and bounds log size',()=>{
  assert.throws(()=>analyzeBuildLog({}),/log_must_be_text/);
  assert.throws(()=>analyzeBuildLog('x'.repeat(200001)),/log_too_large/);
});
