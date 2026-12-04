import test from 'node:test';
import assert from 'node:assert/strict';
import {rankNavigatorPaths} from './navigator.mjs';

const files=[
  {path:'src/world/avatar-config.js',size:1200},
  {path:'src/world/camera-controller.js',size:900},
  {path:'docs/avatar-guide.md',size:300},
  {path:'src/audio/sound-engine.ts',size:500}
];

test('Navigator ranks exact and basename matches above weaker fuzzy matches',()=>{
  const rows=rankNavigatorPaths(files,'avatar-config');
  assert.equal(rows[0].path,'src/world/avatar-config.js');
  assert.ok(rows[0].score>rows[1].score);
});

test('Navigator supports ordered subsequence matching for misspelled or partial paths',()=>{
  const rows=rankNavigatorPaths(files,'camctrl');
  assert.ok(rows.some(row=>row.path==='src/world/camera-controller.js'));
});

test('Navigator filters by extension and enforces a bounded result count',()=>{
  const rows=rankNavigatorPaths(files,'src',{extensions:['js'],limit:1});
  assert.equal(rows.length,1);
  assert.equal(rows[0].path,'src/world/avatar-config.js');
});

test('Navigator rejects empty and oversized queries',()=>{
  assert.throws(()=>rankNavigatorPaths(files,'  '),/query_required/);
  assert.throws(()=>rankNavigatorPaths(files,'x'.repeat(201)),/query_too_long/);
});

test('Navigator safely ignores malformed tree rows and returns deterministic ties',()=>{
  const rows=rankNavigatorPaths([{path:'z/file.js'},{path:'a/file.js'},null,{}],'file');
  assert.deepEqual(rows.map(row=>row.path),['a/file.js','z/file.js']);
});
