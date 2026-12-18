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


test('Code Doctor parses Java, Kotlin, Go and Python traceback locations',()=>{
  const result=analyzeBuildLog([
    'src/Main.java:14: error: cannot find symbol',
    'e: src/Main.kt: (21, 5): error: unresolved reference',
    'src/server.go:33:8: undefined: missingThing',
    '  File "app/worker.py", line 47, in run',
    'NameError: name is not defined'
  ].join('\n'));
  assert.equal(result.summary.errors,5);
  assert.ok(result.diagnostics.some(row=>row.file==='src/Main.java'&&row.locations.some(location=>location.line===14)));
  assert.ok(result.diagnostics.some(row=>row.file==='src/Main.kt'&&row.locations.some(location=>location.column===5)));
  assert.ok(result.diagnostics.some(row=>row.file==='src/server.go'&&row.locations.some(location=>location.column===8)));
  assert.ok(result.diagnostics.some(row=>row.file==='app/worker.py'&&row.code==='PY_TRACEBACK'&&row.locations.some(location=>location.line===47)));
});

test('Code Doctor redacts common cloud, chat and AI provider key formats',()=>{
  const result=analyzeBuildLog([
    'error TS9001: AWS key AKIA1234567890ABCDEF rejected',
    'error TS9002: chat token xoxb-1234567890-abcdefghijkl',
    'error TS9003: model token sk-abcdefghijklmnopqrstuvwx'
  ].join('\n'));
  const serialized=JSON.stringify(result);
  assert.doesNotMatch(serialized,/AKIA1234567890ABCDEF|xoxb-1234567890-abcdefghijkl|sk-abcdefghijklmnopqrstuvwx/);
  assert.equal((serialized.match(/REDACTED/g)||[]).length,3);
});

test('Code Doctor locates Kotlin compiler diagnostics from Android builds',()=>{
  const result=analyzeBuildLog([
    '> Task :app:compileDebugKotlin FAILED',
    'e: file:///workspace/android/app/src/main/Main.kt:24:13: Unresolved reference \'screen\'.',
    'w: C:\\Android Project\\build.gradle.kts:8:4: This declaration is deprecated.',
    'i: src/Main.kt:1:2: Compiler note'
  ].join('\r\n'));

  assert.deepEqual(result.summary,{lines:4,parsed:3,groups:3,errors:1,warnings:1,info:1,truncated:false});
  const [error,warning]=result.diagnostics;
  assert.equal(error.file,'/workspace/android/app/src/main/Main.kt');
  assert.equal(error.hint.category,'missing_symbol');
  assert.deepEqual(error.locations,[{line:24,column:13,log_line:2}]);
  assert.equal(warning.file,'C:\\Android Project\\build.gradle.kts');
});

test('Code Doctor locates Vite and Rollup import errors in colorized output',()=>{
  const result=analyzeBuildLog([
    '\x1b[31m[vite]: Rollup failed to resolve import "missing-package" from "/workspace/src/main.ts".\x1b[39m',
    'src/View.ts (7:0): "render" is not exported by "src/helpers.ts", imported by "src/View.ts".',
    'error TS9999: request failed api_\x1b[1mkey=\x1b[0mtest-secret-value'
  ].join('\n'));

  const missingImport=result.diagnostics.find(row=>row.code==='VITE_UNRESOLVED_IMPORT');
  assert.equal(missingImport.file,'/workspace/src/main.ts');
  assert.equal(missingImport.hint.category,'dependency_or_import');
  assert.deepEqual(missingImport.locations,[{line:null,column:null,log_line:1}]);
  const missingExport=result.diagnostics.find(row=>row.code==='ROLLUP_MISSING_EXPORT');
  assert.equal(missingExport.file,'src/View.ts');
  assert.equal(missingExport.hint.category,'dependency_or_import');
  assert.deepEqual(missingExport.locations,[{line:7,column:1,log_line:2}]);
  assert.match(result.diagnostics.find(row=>row.code==='TS9999').message,/REDACTED/);
  assert.doesNotMatch(JSON.stringify(result),/test-secret-value/);
});
